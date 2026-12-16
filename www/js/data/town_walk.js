// 마을 산책 선물: 날마다 내 땅 길 위 세 곳에 반짝이는 선물 상자가 놓인다(12-15 땅 넓히기: 잠긴 땅 · 카메라가 못 가는 곳엔 안 놓는다).
// 눌러서 열면 코인(지금 반자동 수익 몇 분어치), 그날 마지막 상자는 젤리 조금 — 마을에 나가 둘러볼 이유.
// 자리는 날짜로 정해진다(같은 날은 어느 기기에서나 같은 자리). 보상은 작게: 서버 이상 감지(goldBurst · gemsFreePerDay)와 먼 값.
import { NODES, ROADS } from './town.js';
import { PLOTS, ownedBox } from './town_plots.js';

export const TOWN_WALK = {
  perDay: 3,
  coinTicks: 30,   // 상자 하나 = 반자동 수익 30틱(약 4분)어치
  minCoins: 20,
  lastGems: 2,     // 그날 세 번째 상자
  tapPx: 48,       // 화면에서 이만큼 안을 누르면 연다(VIEW px)
};

/** 길 한가운데(길은 늘 비어 있다) — 길 조각마다 가운데 · 1/4 · 3/4 */
export const WALK_TOWN_SPOTS = ROADS.flatMap(([a, b]) => [0.25, 0.5, 0.75].map((t) => [+(NODES[a][0] + (NODES[b][0] - NODES[a][0]) * t).toFixed(2), +(NODES[a][1] + (NODES[b][1] - NODES[a][1]) * t).toFixed(2)]))
  .filter(([x, z]) => Math.abs(x) < 31 && Math.abs(z) < 21);

/** 내 땅(owned)에서 갈 수 있는 자리: 카메라 범위(내 땅 상자) 안 · 잠긴 땅 밖 */
export function walkSpotsFor(owned) {
  const box = ownedBox(owned), locked = Object.entries(PLOTS).filter(([id]) => !owned.includes(id)).map(([, r]) => r);
  return WALK_TOWN_SPOTS.filter(([x, z]) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1
    && !locked.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1));
}

function rng(seedStr) {
  let h = 2166136261;
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** 그날의 선물 자리 [{ id, x, z }] — 내 땅 길 위 서로 다른 세 곳 */
export function walkSpots(day, owned = Object.keys(PLOTS)) {
  const r = rng('walk:' + day), pool = walkSpotsFor(owned).slice(), out = [];
  while (out.length < TOWN_WALK.perDay && pool.length) { const [x, z] = pool.splice(Math.floor(r() * pool.length), 1)[0]; out.push({ id: `town:${x},${z}`, x, z }); }
  return out;
}

/** 선물 하나 열 때 보상: 코인(수익 30틱 어치, 최소 20), 그날 마지막 상자면 젤리도 */
export function walkReward(coinsPerTick, gotBefore) {
  const r = { gold: Math.max(TOWN_WALK.minCoins, Math.round(coinsPerTick * TOWN_WALK.coinTicks)) };
  if (gotBefore + 1 === TOWN_WALK.perDay) r.gems = TOWN_WALK.lastGems;
  return r;
}
