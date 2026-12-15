// 유입 설계: 공유 카드 링크 · 딥링크 해석과 첫 유입 기록 (기획: docs/rival-share-growth/README.md 6장)
// 원칙: 허용 목록 값만 읽는다. 기기 안(S.growth)에만 남기고 서버로 보내지 않는다.
// 사용자 · 기기 · 추천인 식별자는 없다 — 그래서 추천인 보상도 없다. 새로 온 사람의 환영 선물은 누가 공유했는지와 상관없다.
import { COATS } from './coats.js';

export const INBOUND_KINDS = ['profile', 'rival_win', 'collection'];
export const INBOUND_SOURCES = ['x', 'threads', 'share_sheet'];
export const INBOUND_CAMPAIGNS = ['cat_card', 'rival_win', 'collection'];
/** 딥링크 스킴 · 호스트(등록은 needs:human). 랜딩 주소는 core/share_card.js SHARE_LINK_BASE */
export const DEEPLINK = { scheme: 'cheesecat:', host: 'card' };
/** 환영 선물: 카드 털색과 닮은 이웃 고양이 장식 1개(마을 꾸미기 보관함, 외형만). 첫 실행 뒤 이만큼 안에 들어온 링크만 '새로 온 사람'으로 본다 */
export const WELCOME_WINDOW_MS = 24 * 3600000;
/** 털색 → 환영 장식(data/town_deco.js 상시 장식 id) */
export const WELCOME_DECO = { cheese: 'p_cat_baker', milk: 'w_cat_apron', calico: 'p_cat_calico', choco: 'p_cat_black', grey: 'p_cat_calico' };

const one = (v, allowed) => (allowed.includes(v) ? v : null);

/**
 * 들어온 주소를 허용 목록으로 읽는다. 모르는 키 · 값은 버린다. 읽을 것이 하나도 없으면 null.
 *   cheesecat://card?c=rival_win&coat=milk
 *   https://<랜딩>/?utm_source=x&utm_campaign=rival_win&utm_content=rival_win-milk
 */
export function parseInbound(href) {
  let u;
  try { u = new URL(String(href)); } catch { return null; }
  const q = u.searchParams, coatIds = COATS.map((c) => c.id);
  const content = (q.get('utm_content') || '').split('-');
  const out = {
    kind: one(q.get('c'), INBOUND_KINDS) || one(content[0], INBOUND_KINDS),
    coat: one(q.get('coat'), coatIds) || one(content[1], coatIds),
    source: one(q.get('utm_source'), INBOUND_SOURCES),
    campaign: one(q.get('utm_campaign'), INBOUND_CAMPAIGNS),
  };
  return Object.values(out).some(Boolean) ? out : null;
}

/** 첫 유입만 기기 안에 기록한다(덮어쓰지 않음). 반환: 기록했으면 true */
export function recordInbound(S, inbound, now = Date.now()) {
  if (!inbound) return false;
  S.growth ||= { first: null, welcome: false };
  if (S.growth.first) return false;
  S.growth.first = { kind: inbound.kind, coat: inbound.coat, source: inbound.source, campaign: inbound.campaign, at: now };
  return true;
}

/** 환영 선물을 줄 수 있으면 { deco, coat }(장식 id = WELCOME_DECO[털색]) (한 번만). 새로 시작한 지 WELCOME_WINDOW_MS 안에 링크로 들어온 경우만 */
export function claimWelcome(S, now = Date.now()) {
  const f = S.growth?.first;
  if (!f || S.growth.welcome) return null;
  if (f.at - (S.createdAt || 0) > WELCOME_WINDOW_MS || now < f.at) return null;
  S.growth.welcome = true;
  const coat = f.coat || 'cheese';
  return { deco: WELCOME_DECO[coat] || WELCOME_DECO.cheese, coat };
}

/** 인트로 털색 선택에서 먼저 골라 둘 털색(카드 속 고양이). 없으면 null */
export const suggestedCoat = (S) => S.growth?.first?.coat || null;
