// 옆 가게 라이벌 오픈 이벤트 로직 (데이터: data/rival_event.js, 기획: docs/rival-share-growth/README.md)
// 순수 함수 + 상태 S 만 만진다. 저장 · 화면 · 네트워크는 부르는 쪽이 한다.
//
// 상태: S.events.rival (세이브 기본값을 고치지 않으려고 없으면 여기서 만든다 — core/state.js 는 #104 와 겹치는 핫스팟)
//   { id, day(마지막으로 본 이벤트 날), base{metric}, days[{ picks[id], done[bool], result }], stamps, spent, owned{}, ending, bundle }
//   carry: 앞 개최(RIVAL_REMATCH.carryFrom)에서 이어 온 승리 수 — 엔딩 판정에 더한다
//   S.events.neighbors: [이웃 id] — 엔딩으로 생긴 마을 이웃(마롱). 다음 개최로 S.events.rival 이 새로 시작돼도 남는다
import { giveDeco } from '../data/town_deco.js';
import {
  RIVAL_EVENT, RIVAL_CHALLENGES, RIVAL_CHALLENGE_BY_ID, CHALLENGES_PER_DAY, WIN_AT, DRAW_AT, STAMPS,
  RIVAL_SHOP_BY_ID, RIVAL_BUNDLE, RIVAL_ENDING, RIVAL_EVENTS,
} from '../data/rival_event.js';

const DAY_MS = 86400000, KST_MS = 9 * 3600000;
/** KST 날짜 번호(1970-01-01 KST = 0). 기기 시간대와 상관없이 같은 날은 같은 번호 */
export const kstDayNo = (t) => Math.floor((t + KST_MS) / DAY_MS);
/** 'YYYY-MM-DD'(KST) → 날짜 번호 */
export const dayNoOf = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS); };

/**
 * 지금 화면이 쓰는 개최: 시작한(0일째 이후) 개최 중 가장 늦게 시작한 것. 아무것도 시작 전이면 첫 개최(그대로 'closed' · 'before').
 * 1회차가 끝나 여운 기간이어도 2회차가 시작되면 2회차로 넘어간다. 개최일(start)은 사람이 정한다
 */
export function currentRivalEvent(now = Date.now(), list = RIVAL_EVENTS) {
  let best = null;
  for (const ev of list) if (ev.start && eventDay(now, ev) >= 0 && (!best || dayNoOf(ev.start) > dayNoOf(best.start))) best = ev;
  return best || list[0];
}

/** 이벤트 날: -1 시작 전 · 0..days-1 진행 · days 이상 끝남. start 가 없으면 열리지 않은 것(null) */
export function eventDay(now, ev = RIVAL_EVENT) {
  if (!ev.start) return null;
  return kstDayNo(now) - dayNoOf(ev.start);
}
/** 이벤트가 화면에 보이는 기간인가(진행 · 여운). 마을 가판 · 이벤트 카드 · 마을 버튼이 같은 기준을 쓴다 */
/** 엔딩(4승)으로 마롱이 마을 이웃이 됐는가 — 이벤트가 끝나도, 다음 개최로 이벤트 상태가 새로 시작돼도 그대로다 */
export const rivalNeighbor = (S) => !!(S?.events?.neighbors?.includes(RIVAL_ENDING.neighbor) || S?.events?.rival?.ending);
function addNeighbor(S, id) { const n = (S.events.neighbors ||= []); if (!n.includes(id)) n.push(id); }
export const rivalOpen = (now = Date.now(), ev = currentRivalEvent(now)) => ['active', 'after'].includes(eventPhase(now, ev));

export function eventPhase(now, ev = currentRivalEvent(now)) {
  const d = eventDay(now, ev);
  if (d === null) return 'closed';
  return d < 0 ? 'before' : d < ev.days ? 'active' : 'after';
}

// 날짜 씨앗: 같은 이벤트 · 같은 날이면 모든 유저가 같은 과제 3개(공유 · 이야기하기 좋게)
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export function dayPicks(day, ev = RIVAL_EVENT) {
  const pool = RIVAL_CHALLENGES.map((c) => c.id);
  let h = hash(`${ev.id}:${day}`);
  const out = [];
  while (out.length < CHALLENGES_PER_DAY) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}

/** 가게 단계에 맞춘 목표치(1단계 기준 × (1 + 0.5 × (단계 − 1)), cap 이하) */
export const targetOf = (id, shopLv = 1) => {
  const c = RIVAL_CHALLENGE_BY_ID[id];
  return Math.min(c.cap, Math.round(c.target * (1 + 0.5 * (Math.max(1, shopLv) - 1))));
};

const metricsOf = (S) => Object.fromEntries(RIVAL_CHALLENGES.map((c) => [c.id, c.metric(S)]));

/** 상태(없으면 만든다). 다른 이벤트 id 의 상태면 새로 시작 — 그 상태가 이 개최의 carryFrom 이면 이어 온다(carryOver) */
export function rivalState(S, ev = currentRivalEvent()) {
  S.events ||= {};
  const prev = S.events.rival;
  if (!prev || prev.id !== ev.id) {
    const R = { id: ev.id, day: -1, base: {}, days: [], stamps: 0, spent: 0, owned: {}, ending: false, bundle: false, carry: 0 };
    if (ev.carryFrom && prev?.id === ev.carryFrom) carryOver(S, prev, R, ev);
    S.events.rival = R;
  }
  return S.events.rival;
}
/**
 * 앞 개최 → 이번 개최(기획 2장 '다음 개최 때 이어서 이길 수 있다'):
 *  · 앞 개최를 끝까지 안 열어 판정이 안 된 날은 여기서 판정한다(끝낸 과제 수 그대로). 그래서 4승이 됐으면 그 엔딩(이웃 · 도장)을 먼저 준다
 *  · 엔딩을 못 봤으면 승리를 이어 온다(최대 winsForEnding − 1: 이번 개최에서 적어도 1승은 해야 엔딩)
 *  · 받은 상점 장식 · 기념 세트 표시와 쓰지 않은 도장은 그대로(두 번 받지 않게 · 모은 것을 잃지 않게)
 */
function carryOver(S, prev, R, ev) {
  (prev.days || []).forEach((_, d) => finalize(prev, d));
  if (!prev.ending && record(prev).win >= ev.winsForEnding) { prev.ending = true; prev.stamps += STAMPS.ending; addNeighbor(S, RIVAL_ENDING.neighbor); }
  R.owned = { ...(prev.owned || {}) }; R.bundle = !!prev.bundle;
  R.stamps = Math.max(0, (prev.stamps || 0) - (prev.spent || 0));
  R.carry = prev.ending ? 0 : Math.min(ev.winsForEnding - 1, record(prev).win);
}
/** 엔딩 판정에 쓰는 승리 = 이번 개최 승리 + 이어 온 승리 */
export const rivalWins = (R) => record(R).win + (R?.carry || 0);

const judge = (doneCount) => (doneCount >= WIN_AT ? 'win' : doneCount >= DRAW_AT ? 'draw' : 'lose');
function finalize(R, d) {
  const rec = R.days[d];
  if (!rec || rec.result) return;
  rec.result = judge(rec.done.filter(Boolean).length);
  R.stamps += STAMPS[rec.result];
}
export const record = (R) => R.days.reduce((a, r) => (r?.result ? (a[r.result]++, a) : a), { win: 0, draw: 0, lose: 0 });

/**
 * 이벤트를 지금 시각으로 맞춘다: 지난 날 판정 · 새 날 시작값 찍기 · 끝낸 과제 표시(도장 1).
 * 게임 루프나 이벤트 화면을 열 때 부른다. 시계를 뒤로 돌려도 되돌아가지 않는다.
 * 반환: 그날 보기 { phase, day, picks[{ id, name, target, have, done }], stamps, record, ending, newly[] }
 */
export function updateRival(S, now = Date.now(), ev = currentRivalEvent(now)) {
  const phase = eventPhase(now, ev);
  if (phase === 'closed' || phase === 'before') return { phase, day: eventDay(now, ev), picks: [], stamps: 0, record: { win: 0, draw: 0, lose: 0 }, carry: 0, ending: false, newly: [] };
  const R = rivalState(S, ev);
  const today = Math.min(eventDay(now, ev), ev.days); // 끝난 뒤는 days 로 고정
  const newly = [];
  if (today > R.day) {
    // 지난 날(안 들어온 날 포함)은 판정만 한다 — 안 들어온 날은 과제 0 → 마롱 승, 잃는 것은 없다
    for (let d = Math.max(0, R.day); d < today; d++) {
      if (d >= 0 && d < ev.days && !R.days[d]) R.days[d] = { picks: dayPicks(d, ev), done: [false, false, false], result: null };
      finalize(R, d);
    }
    R.day = today;
    if (today < ev.days) {
      R.base = metricsOf(S);
      R.days[today] = { picks: dayPicks(today, ev), done: [false, false, false], result: null };
    }
  }
  if (today >= ev.days && !R.ending && rivalWins(R) >= ev.winsForEnding) {
    R.ending = true; R.stamps += STAMPS.ending; newly.push(RIVAL_ENDING.card);
    addNeighbor(S, RIVAL_ENDING.neighbor);
  }
  const rec = R.days[today];
  const picks = [];
  if (rec && !rec.result) {
    const m = metricsOf(S), lv = S.shopLv || 1;
    rec.picks.forEach((id, i) => {
      const target = targetOf(id, lv), have = Math.max(0, (m[id] ?? 0) - (R.base[id] ?? m[id] ?? 0));
      if (!rec.done[i] && have >= target) { rec.done[i] = true; R.stamps += STAMPS.challenge; newly.push(id); }
      picks.push({ id, name: RIVAL_CHALLENGE_BY_ID[id].name, target, have: Math.min(have, target), done: rec.done[i] });
    });
  }
  return { phase, day: today, picks, stamps: R.stamps - R.spent, record: record(R), carry: R.carry || 0, ending: R.ending, newly };
}

/** 오늘(진행 중) 지금까지 끝낸 과제로 본 예상 결과 — 결과 화면 미리보기용 */
export const todayOutlook = (view) => judge(view.picks.filter((p) => p.done).length);

/** 무료 상점 교환. 실패면 이유 문자열, 성공이면 null */
export function rivalShopBuy(S, itemId, ev = currentRivalEvent(), give = giveDeco) {
  const it = RIVAL_SHOP_BY_ID[itemId];
  if (!it) return '없는 상품';
  const R = rivalState(S, ev);
  if (R.owned[itemId]) return '이미 받았어요';
  if (R.stamps - R.spent < it.cost) return '도장이 모자라요';
  R.spent += it.cost; R.owned[itemId] = true;
  give(S, itemId); // 마을 꾸미기 보관함으로(data/town_deco.js giveDeco)
  return null;
}

/** 유료 세트: 스토어 상품 등록 전이면 늘 false. 이벤트 화면에서만 보이고, 진행 · 도장과 상관없다 */
export const canBuyBundle = (S, ev = currentRivalEvent(), bundle = RIVAL_BUNDLE) => !!bundle.registered && !rivalState(S, ev).bundle;
/** 결제 확인 뒤(platform/billing.js) 부른다: 외형만 지급, 도장 · 재화 변화 없음 */
export function grantBundle(S, ev = currentRivalEvent(), bundle = RIVAL_BUNDLE) {
  const R = rivalState(S, ev);
  if (R.bundle) return false;
  R.bundle = true; // 장식은 스토어 결제 지급(data/products.js rivalSet grant.deco)이 넣는다 — 여기서는 받은 표시만(두 번 들어가지 않게)
  for (const it of bundle.items) R.owned[it.id] = true;
  return true;
}
