// 마을 에셋 팩: 첫 마을 진입 때 기기에 받아 두고(IndexedDB), 다음부터는 기기 캐시에서 읽는다.
// - 앱 본체에는 소형본(assets/models/lite/)만 들어 있다 → 받기 실패 · 오프라인 · '작게 보고 들어가기'면 소형본
// - 팩 목록(town_pack.json)의 version 이 바뀌면(에셋이 바뀌면) 해시가 달라진 파일만 다시 받는다
// - 받은 파일은 sha256 으로 확인한 뒤에만 쓴다(중간에 끊긴 파일 · CDN 캐시 어긋남 방지)
import { PACK_SCHEMA, PACK_MANIFEST } from './town_pack_spec.js';
import { isNative } from '../platform/native.js';

export const PACK_DIR = 'assets/models/pack/';
export const LITE_DIR = 'assets/models/lite/';
/** 앱(네이티브)은 저장소 main 의 팩을 받는다 — 앱을 다시 내지 않아도 마을 에셋을 바꿀 수 있다 */
export const PACK_REMOTE = 'https://raw.githubusercontent.com/kkssn55/cheese-cat-bakery/main/www/assets/models/pack/';
export const PACK_PAR = 4, MANIFEST_MS = 6000, FILE_MS = 30000;
const DB = 'cheese-town-pack', META = 'current';

/** 팩 주소: 테스트는 globalThis.__TOWN_PACK_BASE 로 바꾼다. 웹(미리보기)은 같은 서버의 팩, 앱은 원격 */
export const packBase = () => globalThis.__TOWN_PACK_BASE ?? (isNative() ? PACK_REMOTE : PACK_DIR);

// ───────── IndexedDB (files: 이름 → { sha256, buf }, meta: 'current' → { version, files: { 이름: sha256 } }) ─────────
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((ok, no) => {
    if (typeof indexedDB === 'undefined') return no(new Error('IndexedDB 없음'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('files'); r.result.createObjectStore('meta'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function store(name, mode = 'readonly') { return (await db()).transaction(name, mode).objectStore(name); }
const idbGet = async (s, k) => req((await store(s)).get(k));
const idbPut = async (s, k, v) => req((await store(s, 'readwrite')).put(v, k));
const idbDel = async (s, k) => req((await store(s, 'readwrite')).delete(k));
const idbKeys = async (s) => req((await store(s)).getAllKeys());

async function sha256(buf) {
  const sub = globalThis.crypto?.subtle;
  if (!sub) return null; // 보안 컨텍스트가 아니면 크기만 확인
  return [...new Uint8Array(await sub.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function fetchT(url, ms, signal, opt = {}) {
  if (signal?.aborted) throw new DOMException('마을 받기 중단', 'AbortError');
  const c = new AbortController(), kill = () => c.abort();
  const timer = setTimeout(kill, ms); signal?.addEventListener('abort', kill);
  try {
    const r = await fetch(url, { ...opt, signal: c.signal });
    if (!r.ok) throw new Error(String(r.status));
    // 본문 수신 중에도 건너뛰기와 장면 종료에 반응한다.
    return await r.arrayBuffer();
  }
  finally { clearTimeout(timer); signal?.removeEventListener('abort', kill); }
}

/** 기기에 받아 둔 팩 상태(설정 · 테스트용) */
export async function townPackInfo() {
  try {
    const meta = await idbGet('meta', META);
    return { version: meta?.version ?? null, files: Object.keys(meta?.files || {}).length, complete: !!meta?.complete, bytes: meta?.bytes || 0 };
  } catch { return { version: null, files: 0, complete: false, bytes: 0 }; }
}

/** 기기 캐시 지우기(설정 · 테스트) */
export async function clearTownPack() {
  try { for (const k of await idbKeys('files')) await idbDel('files', k); await idbDel('meta', META); } catch {}
  checked = null;
}

let checked = null; // 앱을 켠 동안 원격 목록 확인은 한 번(마을을 여닫을 때마다 네트워크를 쓰지 않게)

/**
 * 마을에 쓸 GLB 주소를 정한다. want = 받을 파일 이름(앱이 아는 것만). onProgress({ done, total, files, of }) — 받을 게 있을 때만.
 * skip: 누르면 받기를 멈추고 소형본(받아 둔 파일은 그대로 씀). 반환 { mode, url(id) → Promise<string>, release(), stats }
 */
export async function ensureTownPack({ want, onlyWanted = false, onProgress, skip, fileName = (id) => `town_${id}.glb` } = {}) {
  const t0 = performance.now();
  const stats = { mode: 'lite', reason: '', version: null, downloaded: 0, bytes: 0, cached: 0, ms: 0, failed: 0 };
  const urls = new Set();
  const lite = (id) => LITE_DIR + fileName(id);
  let meta = null;
  try { meta = (await idbGet('meta', META)) || null; } catch (e) { stats.reason = 'no-idb'; }
  const have = { ...(meta?.files || {}) };
  const ctl = new AbortController();
  skip?.then?.(() => ctl.abort());
  if (stats.reason !== 'no-idb') {
    try {
      const base = packBase();
      const m = checked?.base === base ? checked.m
        : JSON.parse(new TextDecoder().decode(await fetchT(base + PACK_MANIFEST, MANIFEST_MS, ctl.signal, { cache: 'no-store' })));
      if (m?.schema !== PACK_SCHEMA || !m.files) throw new Error('팩 목록 형식이 다름');
      checked = { base, m };
      stats.version = m.version;
      const names = Object.keys(m.files).filter((n) => !want || want.has(n));
      const need = names.filter((n) => have[n] !== m.files[n].sha256);
      const total = need.reduce((a, n) => a + m.files[n].bytes, 0);
      let done = 0, nDone = 0;
      if (need.length) onProgress?.({ done, total, files: 0, of: need.length });
      const queue = need.slice();
      await Promise.all(Array.from({ length: Math.min(PACK_PAR, queue.length) }, async () => {
        for (let n; (n = queue.shift()) !== undefined;) {
          if (ctl.signal.aborted) return;
          try {
            const buf = await fetchT(base + n, FILE_MS, ctl.signal);
            const f = m.files[n], h = await sha256(buf);
            if (buf.byteLength !== f.bytes || (h && h !== f.sha256)) throw new Error('해시/크기 다름');
            await idbPut('files', n, { sha256: f.sha256, buf });
            have[n] = f.sha256; stats.downloaded++; stats.bytes += buf.byteLength;
          } catch (e) { stats.failed++; }
          done += m.files[n].bytes; nDone++;
          onProgress?.({ done, total, files: nDone, of: need.length });
        }
      }));
      // 팩에서 빠진 파일은 지운다
      for (const n of Object.keys(have)) if (!m.files[n]) { delete have[n]; idbDel('files', n).catch(() => {}); }
      // 한 구역이 다 받아졌더라도 전체 팩 완료로 기록하지 않는다.
      const all = Object.keys(m.files);
      const complete = all.every(n => have[n] === m.files[n].sha256);
      const ready = names.every(n => have[n] === m.files[n].sha256);
      const bytes = all.reduce((a, n) => a + (have[n] ? m.files[n].bytes : 0), 0);
      await idbPut('meta', META, { version: m.version, files: have, complete, bytes, at: Date.now() });
      stats.reason = ctl.signal.aborted ? 'skipped' : ready ? (need.length ? 'downloaded' : 'cache') : 'partial';
    } catch (e) {
      stats.reason = ctl.signal.aborted ? 'skipped' : 'offline'; // 목록을 못 받음 → 받아 둔 것(있으면) + 소형본
    }
  }
  const url = async (id) => {
    const n = fileName(id);
    // 이전에 전 구역을 캐시한 기기도 먼 구역은 내장 경량본으로 연다.
    if ((onlyWanted && want && !want.has(n)) || !have[n]) return lite(id);
    try {
      const rec = await idbGet('files', n);
      if (!rec?.buf) return lite(id);
      stats.cached++;
      const u = URL.createObjectURL(new Blob([rec.buf], { type: 'model/gltf-binary' }));
      urls.add(u);
      return u;
    } catch { return lite(id); }
  };
  url.release = u => { if (urls.delete(u)) URL.revokeObjectURL(u); };
  stats.mode = Object.keys(have).length ? 'pack' : 'lite';
  stats.ms = Math.round(performance.now() - t0);
  return { mode: stats.mode, url, stats, release: () => { for (const u of urls) url.release(u); } };
}
