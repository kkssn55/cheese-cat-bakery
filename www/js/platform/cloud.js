// Firebase 연결 (REST). SDK 를 싣지 않고 Identity Toolkit / Firestore REST 를 직접 부른다.
//   - 게스트: 익명 계정으로 조용히 시작
//   - Google/Apple: 네이티브 로그인으로 받은 ID 토큰을 익명 계정에 "연결"(같은 uid 유지)
//   - www/firebase-config.json 에 apiKey/projectId 가 없으면 꺼진 상태(오프라인 전용)로 동작
import { isNative, plugin } from './native.js';

const AUTH_KEY = 'cheesecat.auth.v1';
let cfg = null, auth = null;

export async function initCloud() {
  try {
    const c = await (await fetch('firebase-config.json')).json();
    if (c.apiKey && c.projectId) cfg = c;
  } catch { /* 설정 없음 → 오프라인 */ }
  try { auth = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch { auth = null; }
  return enabled();
}
export const enabled = () => !!cfg;
export const uid = () => auth?.uid || null;
export const provider = () => auth?.provider || 'guest';
const keep = () => localStorage.setItem(AUTH_KEY, JSON.stringify(auth));

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error?.message || `HTTP ${res.status}`), { code: json.error?.message, status: res.status });
  return json;
}
const idt = (path) => `https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${cfg.apiKey}`;
function adopt(r, prov) {
  auth = { uid: r.localId, idToken: r.idToken, refreshToken: r.refreshToken, exp: Date.now() + (Number(r.expiresIn) || 3600) * 1000, provider: prov };
  keep();
  return auth;
}

/** 로그인 상태 보장: 없으면 익명(게스트) 계정을 만든다 */
export async function ensureAuth() {
  if (!cfg) return null;
  if (!auth) adopt(await post(idt('signUp'), { returnSecureToken: true }), 'guest');
  return auth;
}

async function token() {
  await ensureAuth();
  if (auth.exp - Date.now() < 5 * 60 * 1000) {
    const r = await post(`https://securetoken.googleapis.com/v1/token?key=${cfg.apiKey}`, { grant_type: 'refresh_token', refresh_token: auth.refreshToken });
    auth.idToken = r.id_token; auth.refreshToken = r.refresh_token; auth.exp = Date.now() + Number(r.expires_in) * 1000;
    keep();
  }
  return auth.idToken;
}

/**
 * Google/Apple ID 토큰으로 계정 연결. 이미 그 계정으로 만든 데이터가 있으면 그 계정으로 로그인한다.
 * 반환: { uid, existing } (existing = 다른 기기에서 쓰던 계정으로 들어온 경우)
 */
export async function linkWith(prov, idToken, nonce) {
  const providerId = prov === 'apple' ? 'apple.com' : 'google.com';
  const postBody = `id_token=${encodeURIComponent(idToken)}&providerId=${providerId}` + (nonce ? `&nonce=${encodeURIComponent(nonce)}` : '');
  const base = { postBody, requestUri: 'http://localhost', returnSecureToken: true, returnIdpCredential: true };
  await ensureAuth();
  try {
    const r = await post(idt('signInWithIdp'), { ...base, idToken: await token() });
    if (r.errorMessage) throw Object.assign(new Error(r.errorMessage), { code: r.errorMessage });
    adopt(r, prov);
    return { uid: auth.uid, existing: false };
  } catch (e) {
    if (!/ALREADY_EXISTS|ALREADY_IN_USE/.test(e.code || e.message)) throw e;
    adopt(await post(idt('signInWithIdp'), base), prov); // 기존 계정으로 로그인
    return { uid: auth.uid, existing: true };
  }
}

/** 네이티브 로그인 창을 띄워 ID 토큰을 받는다. 플러그인이 없으면 null. */
export async function nativeIdToken(prov) {
  const sl = plugin('SocialLogin');
  if (!isNative() || !sl) return null;
  const r = await sl.login({ provider: prov, options: { scopes: ['email'] } });
  return r?.result?.idToken ? { idToken: r.result.idToken, nonce: r.result.nonce } : null;
}

export function signOutLocal() { auth = null; localStorage.removeItem(AUTH_KEY); }

// ── Firestore ──
const enc = (v) => {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
};
const dec = (v) => {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
};
const docOut = (d) => ({ id: d.name.split('/').pop(), ...dec({ mapValue: { fields: d.fields || {} } }) });
const base = () => `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents`;
async function call(method, url, body) {
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (res.status === 404) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error?.message || json[0]?.error?.message || `HTTP ${res.status}`), { status: res.status });
  return json;
}

export const fs = {
  async get(path) { const d = await call('GET', `${base()}/${path}`); return d ? docOut(d) : null; },
  /** merge=true 면 넘긴 필드만 바꾼다 */
  async set(path, data, merge = true) {
    const mask = merge ? '?' + Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&') : '';
    return call('PATCH', `${base()}/${path}${mask}`, { fields: enc(data).mapValue.fields });
  },
  async add(collection, data) { return call('POST', `${base()}/${collection}`, { fields: enc(data).mapValue.fields }); },
  /** where: [[field, 'EQUAL' | 'GREATER_THAN' ..., value]], orderBy: [field, 'desc' | 'asc'] */
  async query(collection, { where = [], orderBy, limit = 30 } = {}) {
    const filters = where.map(([f, op, v]) => ({ fieldFilter: { field: { fieldPath: f }, op, value: enc(v) } }));
    const q = { from: [{ collectionId: collection }], limit };
    if (filters.length) q.where = filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };
    if (orderBy) q.orderBy = [{ field: { fieldPath: orderBy[0] }, direction: orderBy[1] === 'asc' ? 'ASCENDING' : 'DESCENDING' }];
    const rows = await call('POST', `${base()}:runQuery`, { structuredQuery: q });
    return (rows || []).filter((r) => r.document).map((r) => docOut(r.document));
  },
};
