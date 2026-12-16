// 공유 카드 유입 규칙. 기기 안에 첫 경로만 남긴다. 사용자 · 기기 · 추천인 식별자는 쓰지 않는다.
import { COATS } from './coats.js';

// 공개 코드의 한 글자씩. 목록 순서나 표시 이름이 바뀌어도 같은 코드로 읽힌다.
const KINDS = { P: 'profile', R: 'rival_win', C: 'collection' };
const SOURCES = { X: 'x', T: 'threads', S: 'share_sheet' };
const COAT_IDS = { C: 'cheese', M: 'milk', T: 'calico', B: 'choco', G: 'grey' };
export const CAMPAIGN = { profile: 'cat_card', rival_win: 'rival_win', collection: 'collection' };
export const INBOUND_KINDS = Object.values(KINDS);
export const INBOUND_SOURCES = Object.values(SOURCES);
export const INBOUND_CAMPAIGNS = Object.values(CAMPAIGN);
export const DEEPLINK = { scheme: 'cheesecat:', host: 'card' };
export const SHARE_LINK_BASE = null; // HTTPS 랜딩 주소와 네이티브 스킴 등록은 needs:human
export const WELCOME_WINDOW_MS = 24 * 3600000;
export const WELCOME_DECO = { cheese: 'p_cat_baker', milk: 'w_cat_apron', calico: 'p_cat_calico', choco: 'p_cat_black', grey: 'p_cat_calico' };
const HOUR = 3600000;
const knownCoat = (id) => COATS.some((c) => c.id === id);
const letter = (map, value) => Object.keys(map).find((key) => map[key] === value);

// 시 단위로 묶어서 같은 카드 종류 · 채널 · 털색이면 누구나 같은 코드. 마지막 한 자리는 오타 검사용이다.
export function cardCode({ kind, coat }, source, now = Date.now()) {
  const k = letter(KINDS, kind), s = letter(SOURCES, source), c = letter(COAT_IDS, coat);
  if (!k || !s || !c || !Number.isSafeInteger(now) || now < 0) return null;
  const hour = Math.floor(now / HOUR).toString(36).toUpperCase().padStart(4, '0');
  if (hour.length !== 4) return null;
  let check = 0;
  for (const ch of k + s + c + hour) check = (check * 17 + parseInt(ch, 36)) % 36;
  return 'C1-' + k + s + c + '-' + hour + check.toString(36).toUpperCase();
}

export function parseCardCode(code, now = Date.now()) {
  if (typeof code !== 'string' || !Number.isSafeInteger(now)) return null;
  if (!/^[a-zA-Z0-9-]+$/.test(code.trim())) return null;
  const text = code.trim().toUpperCase();
  const m = /^C1-([A-Z])([A-Z])([A-Z])-([0-9A-Z]{4})[0-9A-Z]$/.exec(text);
  if (!m) return null;
  const issued = parseInt(m[4], 36) * HOUR;
  if (now < issued || now >= issued + WELCOME_WINDOW_MS) return null;
  const kind = KINDS[m[1]], coat = COAT_IDS[m[3]], source = SOURCES[m[2]];
  if (cardCode({ kind, coat }, source, issued) !== text) return null;
  return { kind, coat, source, campaign: CAMPAIGN[kind] };
}

function trustedPage(u, base) {
  if (!base) return false;
  try {
    const page = new URL(base);
    const web = u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname));
    return web && page.origin === u.origin && page.pathname === u.pathname;
  } catch { return false; }
}

function validFields({ kind, coat, source, campaign }) {
  return INBOUND_KINDS.includes(kind) && knownCoat(coat) &&
    ((source === null && campaign === null) || (INBOUND_SOURCES.includes(source) && CAMPAIGN[kind] === campaign));
}

/** 등록된 딥링크 형식, 지정한 랜딩 또는 앱 자체 웹 페이지의 주소만 읽는다. */
export function parseInbound(href, now = Date.now(), base = SHARE_LINK_BASE) {
  let u;
  try { u = new URL(href); } catch { return null; }
  const deep = u.protocol === DEEPLINK.scheme && u.host === DEEPLINK.host && (!u.pathname || u.pathname === '/');
  if (u.username || u.password || (!deep && !trustedPage(u, base) && !trustedPage(u, globalThis.location?.href))) return null;
  const q = u.searchParams;
  const keys = ['code', 'c', 'coat', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  if (keys.some((key) => q.getAll(key).length > 1)) return null;
  if (q.has('utm_medium') && q.get('utm_medium') !== 'social') return null;

  // 코드가 있으면 반드시 검증한다. 만료 · 오타를 다른 쿼리 값으로 우회하지 않는다.
  let fields;
  if (q.has('code')) {
    fields = parseCardCode(q.get('code'), now);
    if (!fields) return null;
  } else {
    // 이전 링크 두 종류: cheesecat://card?coat=milk 또는 출처 · 캠페인 · 카드가 일치하는 웹 링크.
    const [kind, coat] = (q.get('utm_content') || '').split('-');
    fields = { kind: q.get('c') ?? (kind || 'profile'), coat: q.get('coat') ?? coat,
      source: q.get('utm_source'), campaign: q.get('utm_campaign') };
    if (!deep && (!fields.source || (!q.has('utm_content') && !q.has('c')))) return null;
    if (!validFields(fields)) return null;
  }
  const expected = { c: fields.kind, coat: fields.coat, utm_source: fields.source, utm_campaign: fields.campaign,
    utm_content: fields.kind + '-' + fields.coat };
  if (Object.entries(expected).some(([key, value]) => q.has(key) && q.get(key) !== value)) return null;
  return fields;
}

/** 직접 붙여넣은 문구만 처리한다. URL 안의 코드는 주소와 캠페인 검증을 건너뛸 수 없다. */
export function pastedCardCode(text, now = Date.now(), base = SHARE_LINK_BASE) {
  if (typeof text !== 'string') return null;
  const codes = new Set();
  for (let word of text.trim().split(/\s+/)) {
    if (/^(?:https?|cheesecat):/i.test(word)) {
      if (!parseInbound(word, now, base)) return null;
      word = new URL(word).searchParams.get('code');
    } else if (!/^C1-/i.test(word)) continue;
    if (!parseCardCode(word, now)) return null;
    codes.add(word.toUpperCase());
  }
  return codes.size === 1 ? [...codes][0] : null;
}

const inWindow = (S, now) => Number.isSafeInteger(S.createdAt) && Number.isSafeInteger(now) &&
  now >= S.createdAt && now - S.createdAt < WELCOME_WINDOW_MS;

/** 새 게임의 최초 유입만 기록한다. 원본 주소, 코드, 추가 필드는 저장하지 않는다. */
export function recordInbound(S, inbound, now = Date.now()) {
  if (!inbound || !validFields(inbound) || !inWindow(S, now) || !S.onboarding || S.onboarding.done != null) return false;
  if (S.growth?.first || S.growth?.welcome) return false;
  const { kind, coat, source, campaign } = inbound;
  S.growth = { first: { kind, coat, source, campaign, at: now }, welcome: false };
  return true;
}

/** 기존 환영 장식 한 개. 공유한 사람에게는 보상이 없다. */
export function claimWelcome(S, now = Date.now()) {
  const f = S.growth?.first;
  if (!f || S.growth.welcome || !validFields(f) || !inWindow(S, f.at) || !inWindow(S, now) || now < f.at) return null;
  S.growth.welcome = true;
  return { deco: WELCOME_DECO[f.coat], coat: f.coat };
}

export const suggestedCoat = (S) => S.growth?.first?.coat || null;
