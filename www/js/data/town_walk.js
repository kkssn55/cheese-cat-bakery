// 마을 산책 선물: 날마다 마을 곳곳(마을 안 길 1 · 동쪽 이웃 동네 1 · 서쪽 이웃 동네 1)에 반짝이는 선물 상자가 놓인다.
// 눌러서 열면 코인(지금 반자동 수익 몇 분어치), 그날 마지막 상자는 젤리 조금 — 마을에 나가 둘러볼 이유.
// 자리는 날짜로 정해진다(같은 날은 어느 기기에서나 같은 자리). 보상은 작게: 서버 이상 감지(goldBurst · gemsFreePerDay)와 먼 값.
import { NODES, ROADS } from './town.js';
import { HAMLET_LANES_Z } from './town_ground.js';

export const TOWN_WALK = {
  perDay: 3,
  coinTicks: 30,   // 상자 하나 = 반자동 수익 30틱(약 4분)어치
  minCoins: 20,
  lastGems: 2,     // 그날 세 번째 상자
  tapPx: 48,       // 화면에서 이만큼 안을 누르면 연다(VIEW px)
};

/** 마을 안: 길 한가운데(길은 늘 비어 있다) */
export const WALK_TOWN_SPOTS = ROADS.map(([a, b]) => [(NODES[a][0] + NODES[b][0]) / 2, (NODES[a][1] + NODES[b][1]) / 2])
  .filter(([x, z]) => Math.abs(x) < 31 && Math.abs(z) < 21);
/** 이웃 동네: 동네 오솔길 위(빌보드 · 집은 오솔길을 비켜 서 있다 — 선물이 그림을 가리지 않게) */
export const WALK_BAND_SPOTS = [];
for (const z of HAMLET_LANES_Z) for (let x = 40; x <= 62; x += 2) WALK_BAND_SPOTS.push([x, z], [-x, z]);

function rng(seedStr) {
  let h = 2166136261;
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** 그날의 선물 자리 [{ id, x, z }] — 마을 안 1 · 동 1 · 서 1 */
export function walkSpots(day) {
  const r = rng('walk:' + day), pick = (list) => list[Math.floor(r() * list.length)];
  const east = WALK_BAND_SPOTS.filter(([x]) => x > 0), west = WALK_BAND_SPOTS.filter(([x]) => x < 0);
  return [['town', pick(WALK_TOWN_SPOTS)], ['east', pick(east)], ['west', pick(west)]].map(([k, [x, z]]) => ({ id: `${k}:${x},${z}`, x, z }));
}

/** 선물 하나 열 때 보상: 코인(수익 30틱 어치, 최소 20), 그날 마지막 상자면 젤리도 */
export function walkReward(coinsPerTick, gotBefore) {
  const r = { gold: Math.max(TOWN_WALK.minCoins, Math.round(coinsPerTick * TOWN_WALK.coinTicks)) };
  if (gotBefore + 1 === TOWN_WALK.perDay) r.gems = TOWN_WALK.lastGems;
  return r;
}
