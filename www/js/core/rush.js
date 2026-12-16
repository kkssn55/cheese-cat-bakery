// 오븐 러시 규칙(순수 로직). 화면은 ui/ovenrush.js, 밸런스 검증은 tools/idle_sim.mjs 가 같은 함수를 쓴다.
//   오븐 창 6칸에 빵 · 재료 · 탄 빵이 잠깐씩 나타난다. 빵을 톡하면 점수, 재료 3종을 모으면 빈 칸이 모두 빵(한 판 더).
//   주문 카드의 빵을 모으면 주문 완료 보너스, 주문 RUSH_STAGE_ORDERS 개마다 스테이지가 오르고 빨라진다.
export const RUSH_SEC = 60;            // 한 판 길이(초). v0.7 의 3분에서 1분으로 줄였다
export const RUSH_STAGE_ORDERS = 2;    // 주문 몇 개마다 스테이지 UP (3분일 때는 3개)
// 점수: 빵 1개 = 1점(RUSH_COMBO_AT 연속부터 +1), 주문 완료 = +RUSH_ORDER_PTS. 스테이지는 속도만 올리고 점수는 곱하지 않는다.
//   (3분 판은 빵 1개 = 스테이지 점수, 주문 완료 = 5 × 스테이지여서 스테이지가 오를수록 점수가 눈덩이처럼 불었다.)
//   1점 = 틱 수익 1번. 보통 플레이어의 1분 한 판이 설계 기준(성장 시뮬레이션의 '한 판 120점')에 오도록 맞춘 값이다.
export const RUSH_COMBO_AT = 8;
export const RUSH_ORDER_PTS = 2;
export const RUSH_GEMS = [[220, 3], [120, 1]]; // [점수, 젤리] 높은 것부터
export const RUSH_TYPICAL = 120;       // 보통 플레이어의 한 판 점수. tools/idle_sim.mjs 가 플레이어 모델로 확인한다
export const RUSH_MAX = 500;           // 한 판에 나올 수 있는 점수의 상한(넘으면 잘라 낸다) — 이상 감지 한도 계산에도 쓴다
export const RUSH_CELLS = 6;
export const RUSH_ING = ['flour', 'milk', 'egg'];

/** 스테이지별 난이도: 등장 간격 · 머무는 시간 · 탄 빵 등장 비율. 1분 안에 기승전결이 나오도록 3분 때보다 조금 빠르게 시작한다 */
export const stageDef = (n) => ({ every: Math.max(0.32, 0.72 - 0.09 * (n - 1)), life: Math.max(0.9, 2.0 - 0.18 * (n - 1)), burnt: Math.min(0.22, 0.06 + 0.03 * (n - 1)) });
export const rushGems = (points) => (RUSH_GEMS.find(([p]) => points >= p) || [0, 0])[1];

const pickOf = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];
const between = (a, b, rnd) => a + rnd() * (b - a);

/** 새 판. breads = 고를 수 있는 빵 id 들, guests = 주문 카드에 나올 손님 id 들 */
export function newRush(breads, guests = ['guest'], rnd = Math.random, sec = RUSH_SEC) {
  const st = { t: sec, points: 0, stage: 1, orders: 0, combo: 0, ing: { flour: 0, milk: 0, egg: 0 }, order: null, spawn: 0.4, cells: Array(RUSH_CELLS).fill(null), caught: 0, burnt: 0, breads, guests };
  newOrder(st, rnd);
  return st;
}
export function newOrder(st, rnd = Math.random) {
  st.order = { who: pickOf(st.guests, rnd), bread: pickOf(st.breads, rnd), need: 2 + Math.min(3, Math.floor(st.stage / 2)) + (rnd() < 0.3 ? 1 : 0), got: 0 };
}

/** 빈 칸 하나에 빵/재료/탄 빵을 올린다. 올린 칸 번호(없으면 -1) */
export function spawnItem(st, rnd = Math.random) {
  const free = st.cells.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
  if (!free.length) return -1;
  const i = pickOf(free, rnd), sd = stageDef(st.stage), r = rnd();
  const type = r < sd.burnt ? 'burnt' : r < sd.burnt + 0.2 ? 'ing' : 'bread';
  // 주문한 빵이 조금 더 자주 나온다
  const id = type === 'ing' ? pickOf(RUSH_ING, rnd) : type === 'burnt' ? pickOf(st.breads, rnd) : (rnd() < 0.45 ? st.order.bread : pickOf(st.breads, rnd));
  st.cells[i] = { type, id, life: sd.life * between(0.85, 1.15, rnd), age: 0 };
  return i;
}

/** 시간 진행. { spawned: 칸 | -1, expired: [칸…] } */
export function stepRush(st, dt, rnd = Math.random) {
  st.t -= dt;
  let spawned = -1; const expired = [];
  if ((st.spawn -= dt) <= 0) { st.spawn = stageDef(st.stage).every * between(0.8, 1.2, rnd); spawned = spawnItem(st, rnd); }
  st.cells.forEach((c, i) => { if (c && i !== spawned && (c.age += dt) >= c.life) { if (c.type === 'bread') st.combo = 0; st.cells[i] = null; expired.push(i); } });
  return { spawned, expired };
}

/**
 * 칸을 톡. 빈 칸이면 null.
 * 돌려주는 값: { kind: 'burnt' | 'ing' | 'bonus'(재료 3종 완성) | 'bread' | 'order'(주문 완료), pts, stageUp, filled: [새로 빵이 올라온 칸] }
 */
export function tapCell(st, i, rnd = Math.random) {
  const c = st.cells[i];
  if (!c) return null;
  st.cells[i] = null;
  if (c.type === 'burnt') { st.combo = 0; st.burnt++; return { kind: 'burnt', pts: 0 }; }
  if (c.type === 'ing') {
    st.ing[c.id] = 1;
    if (!RUSH_ING.every((k) => st.ing[k])) return { kind: 'ing', pts: 0 };
    st.ing = { flour: 0, milk: 0, egg: 0 }; // 한 판 더: 빈 칸 모두에 빵이 나온다
    const filled = [];
    st.cells.forEach((cc, k) => { if (!cc) { st.cells[k] = { type: 'bread', id: rnd() < 0.6 ? st.order.bread : pickOf(st.breads, rnd), life: 2.4, age: 0 }; filled.push(k); } });
    return { kind: 'bonus', pts: 0, filled };
  }
  st.combo++; st.caught++;
  let pts = 1 + (st.combo >= RUSH_COMBO_AT ? 1 : 0), kind = 'bread', stageUp = false;
  if (c.id === st.order.bread && ++st.order.got >= st.order.need) { // 주문 완료
    pts += RUSH_ORDER_PTS; st.orders++; kind = 'order';
    if (st.orders % RUSH_STAGE_ORDERS === 0) { st.stage++; stageUp = true; }
    newOrder(st, rnd);
  }
  st.points = Math.min(RUSH_MAX, st.points + pts);
  return { kind, pts, stageUp, matched: c.id === st.order.bread || kind === 'order' };
}
