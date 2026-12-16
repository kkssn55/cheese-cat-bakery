// 마을 산책 선물: 날마다 내 땅 길 위 한 곳에 반짝이는 선물 상자 세 개가 더미로 놓인다(12-15 땅 넓히기: 잠긴 땅 · 카메라가 못 가는 곳엔 안 놓는다).
// 눌러서 열면 코인(지금 반자동 수익 몇 분어치), 그날 마지막 상자는 젤리 조금 — 마을에 나가 둘러볼 이유.
// 자리는 날짜로 정해진다(같은 날은 어느 기기에서나 같은 자리). 보상은 작게: 서버 이상 감지(goldBurst · gemsFreePerDay)와 먼 값.
import { NODES, ROADS } from './town.js';
import { PLOTS, ownedBox, LAYOUT } from './town_plots.js';

export const TOWN_WALK = {
  perDay: 3,
  coinTicks: 30,   // 상자 하나 = 반자동 수익 30틱(약 4분)어치
  minCoins: 20,
  lastGems: 2,     // 그날 세 번째 상자
  tapPx: 48,       // 화면에서 이만큼 안을 누르면 연다(VIEW px)
};

/** 길 한가운데(길은 늘 비어 있다) — 길 조각마다 가운데 · 1/4 · 3/4. 상자 더미의 가운데 후보 */
export const WALK_TOWN_SPOTS = ROADS.flatMap(([a, b]) => [0.25, 0.5, 0.75].map((t) => [+(NODES[a][0] + (NODES[b][0] - NODES[a][0]) * t).toFixed(2), +(NODES[a][1] + (NODES[b][1] - NODES[a][1]) * t).toFixed(2)]))
  .filter(([x, z]) => Math.abs(x) < 31 && Math.abs(z) < 21);
/** 상자 더미(12-17 검수 '선물상자가 잔디 곳곳에 단독으로 흩뿌려져'): 세 상자를 한 자리에 길 방향으로 WALK_PILE_GAP 씩 붙여 놓는다 */
export const WALK_PILE_GAP = 1.0;
const PILES = ROADS.flatMap(([a, b]) => {
  const [ax, az] = NODES[a], [bx, bz] = NODES[b], len = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / len, uz = (bz - az) / len;
  return [0.25, 0.5, 0.75].map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]).filter(([x, z]) => Math.abs(x) < 31 && Math.abs(z) < 21)
    .map(([x, z]) => [-1, 0, 1].map((k) => [+(x + ux * k * WALK_PILE_GAP).toFixed(2), +(z + uz * k * WALK_PILE_GAP).toFixed(2)]));
}).filter((pile) => pile.every(([x, z]) => !LAYOUT.some((i) => i.r > 0 && Math.hypot(i.x - x, i.z - z) < Math.max(1, i.r) + 0.5))); // 길가에 선 물체를 가리지 않게

/** 내 땅(owned)에서 갈 수 있는 자리: 카메라 범위(내 땅 상자) 안 · 잠긴 땅 밖 */
const reachable = (owned) => {
  const box = ownedBox(owned), locked = Object.entries(PLOTS).filter(([id]) => !owned.includes(id)).map(([, r]) => r);
  return ([x, z]) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1 && !locked.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
};
export function walkSpotsFor(owned) { return WALK_TOWN_SPOTS.filter(reachable(owned)); }
/** 내 땅에 다 들어가는 상자 더미 [[x, z] × 3] */
export function walkPilesFor(owned) { const ok = reachable(owned); return PILES.filter((p) => p.every(ok)); }

function rng(seedStr) {
  let h = 2166136261;
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** 그날의 선물 자리 [{ id, x, z }] — 내 땅 길 위 한 곳에 세 상자 더미. 날마다 더미 자리가 돈다(이어진 날은 다른 자리) */
export function walkSpots(day, owned = Object.keys(PLOTS)) {
  const piles = walkPilesFor(owned);
  if (!piles.length) return [];
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) || Math.floor(rng('walk:' + day)() * 1e6);
  const order = piles.map((p, i) => [rng('walkpile:' + i)(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p); // 자리 순서는 고정으로 섞는다
  const pile = order[((n % order.length) + order.length) % order.length];
  return pile.slice(0, TOWN_WALK.perDay).map(([x, z]) => ({ id: `town:${x},${z}`, x, z }));
}

/** 세 상자가 있는 곳에 한 개씩 노출한다. 땅 확장으로 자리가 바뀌어도 그날 연 개수는 그대로 차감한다. */
export function remainingGifts(walk, owned) {
  const pile = walkSpots(walk.day, owned);
  if (!pile.length) return [];
  const center = pile[Math.floor(pile.length / 2)];
  return pile.filter(p => !walk.got.includes(p.id))
    .slice(0, Math.max(0, TOWN_WALK.perDay - walk.got.length))
    .map(({ id }) => ({ id, x: center.x, z: center.z }));
}

/** 선물 하나 열 때 보상: 코인(수익 30틱 어치, 최소 20), 그날 마지막 상자면 젤리도 */
export function walkReward(coinsPerTick, gotBefore) {
  const r = { gold: Math.max(TOWN_WALK.minCoins, Math.round(coinsPerTick * TOWN_WALK.coinTicks)) };
  if (gotBefore + 1 === TOWN_WALK.perDay) r.gems = TOWN_WALK.lastGems;
  return r;
}
