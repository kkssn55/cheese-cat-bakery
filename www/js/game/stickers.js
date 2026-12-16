// Tripo 이미지 합격본(파스텔 스티커 시트 21장 → 164조각, tools/slice_stickers.py) 로더.
// 그림은 assets/img/stickers/<이름>.webp, 목록은 stickers.json(이름 → group · sheet · w · h).
// 못 읽은 그림은 null — 쓰는 곳마다 그 그림만 빼거나(가게 꾸미기 · 마을 빌보드 · 교감 방) 코드 그림으로 돌아간다(손님). 게임은 멈추지 않는다.
export const STICKER_DIR = 'assets/img/stickers/';
export const WARN_TAG = '[스티커]';
/** 이름 → HTMLImageElement (읽는 중이면 Promise, 못 읽으면 null) */
const cache = new Map();
export const stickerStatus = { loaded: 0, failed: [] };

let manifest = null;
/** stickers.json (못 읽으면 빈 목록 — 그림은 그래도 읽는다) */
export function stickerManifest() {
  return (manifest ??= fetch(STICKER_DIR + 'stickers.json').then((r) => (r.ok ? r.json() : { items: {} })).catch(() => ({ items: {} })));
}

export function loadSticker(name) {
  if (cache.has(name)) return cache.get(name);
  const p = new Promise((ok) => {
    const im = new Image();
    im.face = 1;
    im.decoding = 'async';
    im.onload = () => stickerManifest().then((m) => { // 보는 쪽(face)까지 정해진 뒤에 넘긴다
      im.face = m.items?.[name]?.face ?? 1; im.sticker = name; im.guestSheet = true; cache.set(name, im); stickerStatus.loaded++; ok(im);
    });
    im.onerror = () => { cache.set(name, null); stickerStatus.failed.push(name); ok(null); };
    im.src = (name.includes('/') ? 'assets/img/' : STICKER_DIR) + name + '.webp'; // 'guest_cats/<이름>' = GPT 3차 손님(stickers.json 밖)
  });
  cache.set(name, p);
  return p;
}

/** 이미 읽힌 그림만(그리기 루프용) — 아직이면 읽기를 걸고 null */
export function stickerNow(name) {
  const v = cache.get(name);
  if (v === undefined) { loadSticker(name); return null; }
  return v instanceof Promise ? null : v;
}

/** 여러 장을 한꺼번에 — 실패가 있으면 경고 한 줄 */
export async function loadStickers(names) {
  const res = await Promise.all(names.map(loadSticker));
  const bad = names.filter((n, i) => !res[i]);
  if (bad.length) console.warn(`${WARN_TAG} 못 읽음 ${bad.length}장: ${bad.join(', ')}`);
  return Object.fromEntries(names.map((n, i) => [n, res[i]]));
}
