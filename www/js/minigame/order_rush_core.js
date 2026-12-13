// 선택형 3분 오븐-주문 미니게임 전용 선별 재사용 코어 (PR #12에서 메인 코어와 완전 격리 추출).
// 메인 게임 루프(반자동 오토 돈벌이 + 꾸미기/관리)를 건드리지 않고, 미니게임 세션 상태에서만 사용한다.

export const BAKE_QUEUE_MAX = 3; // 오븐이 꽉 찼을 때 미리 걸어 둘 수 있는 굽기 예약 수
export const FRESH_SEC = 5;      // 갓 구워진 뒤 이 시간 안에 플레이어가 직접 꺼내면 덤 +1
export const COMBO_SEC = 7;      // 연속 계산 콤보 유지 시간(초)
export const COMBO_MAX = 5;      // 콤보 최대 단계 (단계당 +10%, 최대 +50%)
export const BIG_ORDER = { after: 6, chance: 0.22, pay: 1.35, patience: [22, 28] };
export const GREET = { patience: 6, tip: 0.25 };

/** 연속 계산 콤보 보너스 비율 */
export const comboBonus = (n) => (n < 2 ? 0 : Math.min(n - 1, COMBO_MAX - 1) * 0.1);

/** 큰 주문 손님이 원하는 개수 */
export const bigOrderQty = (ovenLv = 1) => Math.min(4, 3 + (ovenLv >= 4 ? 1 : 0));

/** 3분 미니게임 세션 초기 상태 (메인 세이브 state.js에 오염 없이 격리) */
export function createOrderRushSession(ovenSlotCount = 2) {
  return {
    ovenSlots: Array.from({ length: Math.max(1, ovenSlotCount) }, () => null),
    bakeQueue: [],
    combo: { n: 0, t: 0 },
    stock: {},
    customers: [],
    served: 0,
    gold: 0,
  };
}

/** 특정 빵의 오븐 굽는 중 + 예약 합계 */
export function pendingOf(session, breadId) {
  const active = session.ovenSlots.reduce((a, s) => a + (s && s.breadId === breadId ? s.count : 0), 0);
  const queued = session.bakeQueue.reduce((a, q) => a + (q.breadId === breadId ? q.count : 0), 0);
  return active + queued;
}

/** 아직 빵을 못 집은 미니게임 손님들의 총 수요 */
export function demandOf(session, breadId) {
  return session.customers.reduce(
    (a, c) => a + (!c.has && c.state !== 'leave' && c.want === breadId ? c.qty : 0),
    0,
  );
}

/** 수요 > 현재 재고 + 굽기/예약 여부 */
export function needsBake(session, breadId) {
  return demandOf(session, breadId) > (session.stock[breadId] || 0) + pendingOf(session, breadId);
}

/** 오븐 빈 칸이 있으면 즉시 굽기, 가득 차면 BAKE_QUEUE_MAX까지 예약 */
export function enqueueBake(session, breadId, { count = 1, bakeSec = 4 } = {}) {
  const emptyIdx = session.ovenSlots.findIndex((s) => !s);
  if (emptyIdx >= 0) {
    session.ovenSlots[emptyIdx] = { breadId, count, remain: bakeSec, total: bakeSec, doneT: 0 };
    return { status: 'baking', slot: emptyIdx };
  }
  if (session.bakeQueue.length >= BAKE_QUEUE_MAX) {
    return { status: 'full', slot: -1 };
  }
  session.bakeQueue.push({ breadId, count, bakeSec });
  return { status: 'queued', slot: -1 };
}

/** 오븐 · 콤보 타이머 틱 진행. FRESH_SEC 경과 시 자동 진열 목록 반환 */
export function tickOven(session, dt) {
  const autoShelved = [];
  session.ovenSlots.forEach((s, i) => {
    if (!s) return;
    if (s.remain > 0) {
      s.remain = Math.max(0, s.remain - dt);
      if (s.remain === 0) s.doneT = 0;
    } else {
      s.doneT = (s.doneT || 0) + dt;
      if (s.doneT >= FRESH_SEC) {
        session.ovenSlots[i] = null;
        session.stock[s.breadId] = (session.stock[s.breadId] || 0) + s.count;
        autoShelved.push({ ...s, slot: i, freshBonus: 0 });
      }
    }
  });
  while (session.bakeQueue.length && session.ovenSlots.some((s) => !s)) {
    const q = session.bakeQueue.shift();
    const idx = session.ovenSlots.findIndex((s) => !s);
    session.ovenSlots[idx] = { breadId: q.breadId, count: q.count, remain: q.bakeSec, total: q.bakeSec, doneT: 0 };
  }
  if (session.combo.t > 0) {
    session.combo.t = Math.max(0, session.combo.t - dt);
    if (session.combo.t === 0) session.combo.n = 0;
  }
  return autoShelved;
}

/** 플레이어가 직접 오븐을 탭해 완성 빵 수거: FRESH_SEC 이내이면 갓 구운 덤 +1 */
export function collectFreshOven(session, shelfCap = Infinity) {
  const collected = [];
  session.ovenSlots.forEach((s, i) => {
    if (!s || s.remain > 0) return;
    session.ovenSlots[i] = null;
    const cur = session.stock[s.breadId] || 0;
    const freshBonus = (s.doneT || 0) < FRESH_SEC && cur + s.count < shelfCap ? 1 : 0;
    const totalCount = s.count + freshBonus;
    session.stock[s.breadId] = cur + totalCount;
    collected.push({ ...s, slot: i, count: totalCount, freshBonus });
  });
  return collected;
}

/** 갓 구운 보너스 시간이 지난 빵이 있는지 확인 */
export function ovenHasStale(session) {
  return session.ovenSlots.some((s) => s && s.remain <= 0 && (s.doneT || 0) >= FRESH_SEC);
}

/** 미니게임 손님 계산 점수 계산(연속 콤보 + 큰 주문 배율 + 인사 팁) */
export function scoreCheckout(session, { basePrice, qty = 1, big = false, byPlayer = true, greeted = false, tipRoll = 1, baseTipChance = 0 }) {
  let pay = basePrice * qty;
  let combo = 0;
  if (byPlayer) {
    session.combo.n = session.combo.t > 0 ? session.combo.n + 1 : 1;
    session.combo.t = COMBO_SEC;
    combo = Math.min(session.combo.n, COMBO_MAX);
    pay = Math.round(pay * (1 + comboBonus(session.combo.n)));
  }
  if (big) pay = Math.round(pay * BIG_ORDER.pay);
  const tip = tipRoll < baseTipChance + (greeted ? GREET.tip : 0);
  if (tip) pay = Math.round(pay * 1.2);
  session.served += 1;
  session.gold += pay;
  return { pay, combo, tip };
}

/** 미니게임 손님에게 인사: 인내심 보충 + 팁 확률 보너스 플래그 */
export function greetCustomer(customer) {
  if (!customer || customer.greeted || customer.state === 'leave') return false;
  customer.greeted = true;
  customer.patience = customer.patience0
    ? Math.min(customer.patience0, customer.patience + GREET.patience)
    : (customer.patience || 0) + GREET.patience;
  return true;
}

/** 미니게임 주문 말풍선 겹침 방지 스택 배치 계산 */
export function layoutOrderBubbles(items) {
  const placed = [];
  const sorted = [...items].sort((p, q) => q.y - p.y || (p.id || 0) - (q.id || 0));
  return sorted.map((o) => {
    let lift = 0;
    for (let n = 0; n < 4; n++) {
      const y1 = o.top - 6 - lift;
      const y0 = y1 - o.h;
      const hit = placed.find((q) => Math.abs(q.x - o.x) < (q.w + o.w) / 2 + 6 && y0 < q.y1 + 6 && q.y0 < y1 + 14);
      if (!hit) break;
      lift = o.top - 6 - hit.y0 + 14;
    }
    placed.push({ x: o.x, w: o.w, y1: o.top - 6 - lift, y0: o.top - 6 - lift - o.h });
    return { ...o, lift };
  });
}
