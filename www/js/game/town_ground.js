// 마을 지면(잔디 · 길 · 구역 바닥 · 꽃밭 · 풀숲 · 풀포기 · 나무 그늘)을 한 묶음으로 그린다.
// 마을 브랜치(ui/town.js buildTown)의 '땅 상자 · 구역 바닥 · 길 · 큰길 점선 · 횡단보도' 를 이것으로 바꾼다(docs/merge-checklist-v07.md 6.3 14번).
//   - 땅: 큰 판 하나에 낮은 해상도 색 지도(잔디 색 얼룩 · 구역 결 · 길가 밟힌 풀 · 나무 그늘 · 건물 바닥 둘레 그림자) +
//         그 위에 반복되는 풀결 판(풀잎 · 클로버 · 작은 꽃, 반투명) — 가까이 봐도 '찰흙' 처럼 매끈하지 않게.
//   - 길: 큰길 = 둥근 돌 + 양쪽 연석 · 샛길 = 흙길(너덜한 가장자리에 풀이 덮임) / 포장 구역으로 가는 길은 디딤 판석(틈에 잔디).
//         가장자리는 텍스처 알파로 오려(alphaTest) 잔디와 경계가 자연스럽다. 교차로는 연석 없는 돌판, 문 앞 횡단보도는 밝은 돌띠.
//   - 구역 바닥: 광장 판석 · 상점가 벽돌 · 베이커리 타일 · 문 앞 데크 · 공사터 흙 · 정류장 돌판, 둥근 모서리 + 테두리 돌.
//   - 꽃밭(땅에 붙은 판) · 풀숲(낮은 덤불, 몇 개는 꽃) · 풀포기(잎 세 장)는 data/town_ground.js 의 고정 자리.
// 그림은 모두 캔버스로 그린 텍스처(이미지 파일 없음, 시드 고정 → 늘 같은 모습). 삼각형은 GROUND_TRIS_MAX(3,000) 안 — 마을 코드 도형 몫에서 센다.
// 재질은 모두 MeshLambertMaterial(빛 · 낮밤을 마을과 같이 받는다). 금속 · 광택 없음.
import { GROUND_EXTENT, GROUND_TOWN, GROUND_SURFACE, GROUND_Y, GROUND_BEDS, GROUND_BUSHES, GROUND_TUFTS, GROUND_FILL_BUSHES, GROUND_FILL_TUFTS, groundPaths, groundHintsFromBoxes,
  ZONE_GROUND_THEME, themeAt, themeZoneAt, GROUND_FILL_TREES, FILL_TREE, GROUND_FILL_FLOWERS } from '../data/town_ground.js';

/** 시드 고정 난수 (mulberry32) */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** 이음매 없이 반복되는 그림: 가장자리 근처면 반대편에도 그린다 */
function wrap(size, x, y, r, fn) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    const X = x + dx, Y = y + dy;
    if (X > -r && X < size + r && Y > -r && Y < size + r) fn(X, Y);
  }
}
function blob(g, x, y, rx, ry, color, a0) {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, color.replace('A', a0)); gr.addColorStop(1, color.replace('A', 0));
  g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }

// ── 텍스처 그림 ──
/** 잔디 바탕색(마을 브랜치 땅 상자 #bfe09a 보다 밝고 맑은 봄 연두 — 12-14 실제 마을 화면 재검증 뒤 한 톤 더 밝게) */
export const GRASS_BASE = '#d4f5aa';
/** 땅 색 지도: 땅 전체(GROUND_EXTENT)를 한 장에. 낮은 주파수만(얼룩 · 그늘 · 길가) — 잔디 결은 풀결 판이 맡는다 */
function paintGroundMap(map, paths, hints, seed) {
  const E = GROUND_EXTENT, PX = 8, W = Math.round((E.x1 - E.x0) * PX), H = Math.round((E.z1 - E.z0) * PX);
  const c = canvas(W, H), g = c.getContext('2d'), r = rng(seed);
  const X = (x) => (x - E.x0) * PX, Z = (z) => (z - E.z0) * PX;
  // 12-14 20:23 사용자 피드백 "마을 잔디 · 바닥 색 밝게": 바탕 · 얼룩 · 그늘을 한 톤씩 밝고 맑게(전: 잔디 밝기가 옛 한 색 땅 상자보다 10% 어두웠다)
  g.fillStyle = GRASS_BASE; g.fillRect(0, 0, W, H);
  // 마을 밖은 조금 짙은 들판
  const T = map.town || GROUND_TOWN;
  g.fillStyle = 'rgba(172,218,126,0.4)'; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = GRASS_BASE; g.shadowBlur = 9 * PX; g.fillStyle = GRASS_BASE; rrect(g, X(T.x0 - 1), Z(T.z0 - 1), (T.x1 - T.x0 + 2) * PX, (T.z1 - T.z0 + 2) * PX, 8 * PX); g.fill(); g.restore();
  // 색 얼룩: 연두 · 풀색 · 노란기 도는 잔디가 크게 섞인다
  const tints = ['rgba(216,244,170,A)', 'rgba(196,236,148,A)', 'rgba(228,244,162,A)', 'rgba(190,232,142,A)', 'rgba(210,242,162,A)', 'rgba(234,246,178,A)'];
  for (let i = 0; i < 420; i++) {
    const x = r() * W, y = r() * H, rad = (1.8 + r() * 5.5) * PX;
    blob(g, x, y, rad, rad * (0.6 + r() * 0.5), pick(r, tints), 0.3 + r() * 0.32);
  }
  // 구역 결(ZONE_GROUND_THEME.tint): 공원은 싱그러운 연두, 농장은 밀빛, 이웃 마을은 맑은 잔디 — 구역 판 안을 고르게 덮고 가장자리만 번지게(12-15 구역별 차별화)
  for (const zn of zoneListOf(map.zones)) {
    const t = ZONE_GROUND_THEME[zn.id]?.tint; if (!t) continue;
    const [x0, z0, x1, z1] = zn.rect;
    g.save(); g.shadowColor = t.replace('A', 0.55); g.shadowBlur = 1.6 * PX; g.fillStyle = t.replace('A', 0.55);
    rrect(g, X(x0 + 0.4), Z(z0 + 0.4), (x1 - x0 - 0.8) * PX, (z1 - z0 - 0.8) * PX, 2.5 * PX); g.fill(); g.restore();
    if (ZONE_GROUND_THEME[zn.id].motif === 'lawn') { // 이웃 마을: 잔디 깎은 줄(동서로 1.2 단위마다 밝은 띠 — 마당 잔디처럼)
      g.save(); rrect(g, X(x0 + 0.4), Z(z0 + 0.4), (x1 - x0 - 0.8) * PX, (z1 - z0 - 0.8) * PX, 2.5 * PX); g.clip();
      g.fillStyle = 'rgba(234,255,168,0.5)'; for (let zz = z0; zz < z1; zz += 3) g.fillRect(X(x0), Z(zz), (x1 - x0) * PX, 1.5 * PX);
      g.restore();
    }
  }
  // 마을 밖 들판(12-15 11차): 줌 1 에서 큰 화면 가장자리(동 · 서 x 34 너머, 남 z 22 너머)가 한 색 풀밭으로 비어 보였다 →
  // 파스텔 꽃밭 · 밭 조각보(라벤더 · 유채 · 튤립 · 밀 · 새싹 이랑) + 산울타리 · 흙길. 땅 색 지도에 그리므로 삼각형 · draw call 그대로
  {
    const FIELDS = [ // [바탕, 이랑 줄, 점 꽃]
      ['#e4d8f8', '#c9b3f0', '#b49be8'], ['#fbf0a8', '#f4dc6a', '#ffffff'], ['#ffdbe6', '#ffb8cc', '#ffffff'],
      ['#f6e6b4', '#ecd08c', '#f9f1d2'], ['#d6f2b0', '#b4e486', '#fff6b8'], ['#ffe6c8', '#ffcd96', '#fff4e4'],
    ];
    const M = 1, inTown = (x0, z0, x1, z1) => x1 > T.x0 - M && x0 < T.x1 + M && z1 > T.z0 - M && z0 < T.z1 + M;
    // 밭 사이 · 나무줄 바깥 풀밭: 들꽃 점 · 클로버(밭이 위에 덮인다)
    for (let i = 0; i < 22000; i++) {
      const x = E.x0 + r() * (E.x1 - E.x0), z = E.z0 + r() * (E.z1 - E.z0); if (inTown(x, z, x, z)) continue;
      if (r() < 0.35) { g.fillStyle = 'rgba(118,204,74,0.6)'; g.beginPath(); g.arc(X(x), Z(z), 1.8, 0, Math.PI * 2); g.fill(); continue; }
      g.fillStyle = pick(r, ['#ffffff', '#ffe45a', '#ff9fbb', '#c3a6ff', '#ffc070']); g.beginPath(); g.arc(X(x), Z(z), 1 + r() * 0.6, 0, Math.PI * 2); g.fill();
    }
    // 나무줄 밑 띠(마을 테두리 바깥 4칸): 밭이 닿지 않아 맨 풀로 남던 곳 → 클로버 · 들꽃을 더 촘촘히
    for (let i = 0; i < 9000; i++) {
      const x = T.x0 - M - 4 + r() * (T.x1 - T.x0 + 2 * M + 8), z = T.z0 - M - 4 + r() * (T.z1 - T.z0 + 2 * M + 8); if (inTown(x, z, x, z)) continue;
      if (r() < 0.45) { g.fillStyle = pick(r, ['rgba(118,204,74,0.6)', 'rgba(104,192,66,0.55)']); g.beginPath(); g.arc(X(x), Z(z), 1.6 + r() * 0.8, 0, Math.PI * 2); g.fill(); continue; }
      g.fillStyle = pick(r, ['#ffe45a', '#ff9fbb', '#c3a6ff', '#ffc070', '#ffffff']); g.beginPath(); g.arc(X(x), Z(z), 1 + r() * 0.7, 0, Math.PI * 2); g.fill();
    }
    for (let fz = E.z0; fz < E.z1; fz += 7) for (let fx = E.x0; fx < E.x1; fx += 9) {
      const x0 = fx + r() * 0.8, z0 = fz + r() * 0.8, x1 = fx + 9 - 0.6 - r() * 0.8, z1 = fz + 7 - 0.6 - r() * 0.8;
      if (inTown(x0, z0, x1, z1)) continue;
      const [base, row, dot] = pick(r, FIELDS), w = (x1 - x0) * PX, h = (z1 - z0) * PX, vert = r() < 0.5;
      // 산울타리(짙은 풀색 테) → 밭
      g.save(); g.shadowColor = 'rgba(90,150,70,0.35)'; g.shadowBlur = 0.4 * PX; g.fillStyle = '#9fd27c'; rrect(g, X(x0) - 3, Z(z0) - 3, w + 6, h + 6, 1.2 * PX); g.fill(); g.restore();
      g.save(); rrect(g, X(x0), Z(z0), w, h, PX); g.clip();
      g.fillStyle = base; g.fillRect(X(x0), Z(z0), w, h);
      g.fillStyle = row; const step = 0.7 * PX;
      if (vert) for (let x = X(x0) + 2; x < X(x1); x += step) g.fillRect(x, Z(z0), step * 0.45, h);
      else for (let y = Z(z0) + 2; y < Z(z1); y += step) g.fillRect(X(x0), y, w, step * 0.45);
      g.fillStyle = dot; for (let k = 0; k < (x1 - x0) * (z1 - z0) * 3; k++) { g.beginPath(); g.arc(X(x0) + r() * w, Z(z0) + r() * h, 1 + r() * 0.8, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    // 밭 사이 흙길(마을 큰길 높이에서 바깥으로 이어지는 듯 동서 · 남북 한 줄씩)
    g.strokeStyle = 'rgba(236,214,168,0.85)'; g.lineWidth = 0.55 * PX; g.lineCap = 'round';
    // 나무줄 밑 띠(4칸)는 들꽃 풀밭으로 남긴다
    for (const zz of [-6.5, 10.5]) for (const [xa, xb] of [[E.x0, T.x0 - M - 4], [T.x1 + M + 4, E.x1]]) { g.beginPath(); g.moveTo(X(xa), Z(zz)); g.lineTo(X(xb), Z(zz)); g.stroke(); }
    for (const xx of [-9.5, 12.5]) { g.beginPath(); g.moveTo(X(xx), Z(T.z1 + M)); g.lineTo(X(xx), Z(E.z1)); g.stroke(); g.beginPath(); g.moveTo(X(xx), Z(E.z0)); g.lineTo(X(xx), Z(T.z0 - M)); g.stroke(); }
  }
  // 연못 둘레는 촉촉한 짙은 잔디
  if (map.pond) blob(g, X(map.pond.x), Z(map.pond.z), (map.pond.rx + 1.6) * PX, (map.pond.rz + 1.4) * PX, 'rgba(142,202,108,A)', 0.45);
  // 길가: 사람이 다녀 살짝 밟힌 풀(길보다 양쪽 0.5 넓게, 흐리게)
  for (const s of [...paths.main, ...paths.side]) {
    const [x0, z0, x1, z1] = s.rect, p = 0.55;
    g.save(); g.shadowColor = 'rgba(190,212,132,0.4)'; g.shadowBlur = 0.6 * PX; g.fillStyle = 'rgba(214,232,158,0.42)';
    rrect(g, X(x0 - p), Z(z0 - p), (x1 - x0 + 2 * p) * PX, (z1 - z0 + 2 * p) * PX, 0.8 * PX); g.fill(); g.restore();
  }
  // 포장 구역 둘레 그림자(판이 떠 보이지 않게)
  for (const zn of zoneListOf(map.zones)) {
    if (!GROUND_SURFACE[zn.id]) continue;
    const [x0, z0, x1, z1] = zn.rect;
    g.save(); g.shadowColor = 'rgba(84,128,68,0.38)'; g.shadowBlur = 0.5 * PX; g.fillStyle = 'rgba(132,166,98,0.34)';
    rrect(g, X(x0 - 0.12), Z(z0 - 0.12), (x1 - x0 + 0.24) * PX, (z1 - z0 + 0.24) * PX, 0.75 * PX); g.fill(); g.restore();
  }
  // 나무 그늘: 해가 서남쪽 위(마을 해 -8, 20, 12)라 그늘은 갓 아래에서 동북쪽으로 조금 밀린다
  for (const [x, z, rad] of hints.shade) blob(g, X(x + rad * 0.28), Z(z - rad * 0.36), rad * 1.6 * PX, rad * 1.3 * PX, 'rgba(66,126,56,A)', 0.42);
  // 건물 바닥 둘레 그림자
  for (const [x0, z0, x1, z1] of hints.contact) {
    g.save(); g.shadowColor = 'rgba(62,104,52,0.4)'; g.shadowBlur = 0.9 * PX; g.shadowOffsetX = 0.25 * PX; g.shadowOffsetY = -0.18 * PX;
    g.fillStyle = 'rgba(74,116,62,0.26)'; g.fillRect(X(x0), Z(z0), (x1 - x0) * PX, (z1 - z0) * PX); g.restore();
  }
  return c;
}
const zoneListOf = (zones) => (Array.isArray(zones) ? zones : Object.entries(zones).map(([id, rect]) => ({ id, rect })));

/** 풀결 판(512 px = 4 단위, 반복): 풀잎 · 클로버 · 아주 작은 꽃. 배경은 투명 — 땅 색 지도 위에 얹는다 */
function paintGrassDetail(seed) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(seed);
  g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, len = 5 + r() * 9, ang = -Math.PI / 2 + (r() - 0.5) * 0.9, dark = r() < 0.52;
    g.strokeStyle = dark ? `rgba(104,168,76,${0.18 + r() * 0.16})` : `rgba(244,252,210,${0.26 + r() * 0.22})`;
    g.lineWidth = 1.1 + r() * 1.1;
    wrap(S, x, y, 14, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(ang) * len * 0.5 + (r() - 0.5) * 2, Y + Math.sin(ang) * len * 0.5, X + Math.cos(ang) * len, Y + Math.sin(ang) * len); g.stroke(); });
  }
  for (let i = 0; i < 60; i++) { // 클로버
    const x = r() * S, y = r() * S;
    wrap(S, x, y, 8, (X, Y) => { g.fillStyle = 'rgba(112,174,82,0.32)'; for (let k = 0; k < 3; k++) { const a = k * 2.1; g.beginPath(); g.arc(X + Math.cos(a) * 2.6, Y + Math.sin(a) * 2.6, 2.4, 0, Math.PI * 2); g.fill(); } });
  }
  const petals = ['#ffffff', '#fff3a8', '#ffc9d6', '#dccbff'];
  for (let i = 0; i < 16; i++) { // 작은 꽃 (드문드문)
    const x = r() * S, y = r() * S, col = pick(r, petals);
    wrap(S, x, y, 8, (X, Y) => { g.fillStyle = col; for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(X + Math.cos(a) * 2.4, Y + Math.sin(a) * 2.4, 1.9, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(X, Y, 1.4, 0, Math.PI * 2); g.fill(); });
  }
  return c;
}

/** 꽃밭 덮개 범위(마을 + 1) · 해상도(1 단위 = 20 px — 풀결 판처럼 반복하지 않아 무늬가 되풀이돼 보이지 않는다) */
export const MEADOW = { x0: -33, x1: 33, z0: -23, z1: 23, px: 20 };
export const MEADOW_COLORS = [
  ['#ffffff', '#fff7d6'], ['#fff07a', '#ffd84a'], ['#ffb3c7', '#ff8fae'], ['#d9c6ff', '#bba3ff'], ['#a9d8ff', '#8cc4ff'], ['#ffcf9e', '#ffb06b'],
];
/**
 * 꽃밭 덮개(12-14 사용자 피드백 "마을이 너무 초라함 — 잔디 · 바닥 · 길 · 꽃밭을 풍성하게"): 마을 잔디 전체에 깔리는 투명 판 한 장(삼각형 2).
 * 들꽃 무리 · 클로버 무리 · 풀잎 결 + 길가 · 포장 구역 둘레 꽃 테두리. 땅에 그린 그림이라 아무것도 가리지 않고, 소품이 나중에 서도 그 밑에 깔릴 뿐이다.
 * 길 · 포장 구역 위는 비운다(그 판들이 위에 덮인다).
 */
function paintMeadow(map, paths, hints, seed) {
  const M = MEADOW, PX = M.px, W = (M.x1 - M.x0) * PX, H = (M.z1 - M.z0) * PX;
  const c = canvas(W, H), g = c.getContext('2d'), r = rng(seed);
  const X = (x) => (x - M.x0) * PX, Z = (z) => (z - M.z0) * PX;
  const paved = zoneListOf(map.zones).filter((zn) => GROUND_SURFACE[zn.id]).map((zn) => zn.rect); // 바닥 판이 덮는 구역(흙 빈터 포함)
  const roads = [...paths.main, ...paths.side].map((s) => s.rect);
  const inside = (x, z, rs, p = 0) => rs.some(([x0, z0, x1, z1]) => x > x0 - p && x < x1 + p && z > z0 - p && z < z1 + p);
  const blocked = (x, z, p = 0) => inside(x, z, paved, p) || inside(x, z, roads, p);
  const flower = (x, z, size, [petal, center]) => { // 다섯 잎 꽃(size = 지름, 단위)
    const R = (size * PX) / 2, cx = X(x), cy = Z(z), a0 = r() * 6.3;
    g.fillStyle = petal;
    for (let k = 0; k < 5; k++) { const a = a0 + k * 1.2566; g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.55, cy + Math.sin(a) * R * 0.55, R * 0.48, 0, 6.3); g.fill(); }
    g.fillStyle = petal === '#ffffff' || petal === '#a9d8ff' ? '#ffd23f' : center; g.beginPath(); g.arc(cx, cy, R * 0.3, 0, 6.3); g.fill();
  };
  const leaf = (x, z, len, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(X(x), Z(z), len * PX * 0.5, len * PX * 0.22, r() * 3.14, 0, 6.3); g.fill(); };
  const leafCols = ['rgba(150,216,104,0.75)', 'rgba(164,224,112,0.75)', 'rgba(138,208,96,0.7)'];
  const theme = (x, z) => themeAt(map.zones, x, z);
  const themeCol = (x, z) => MEADOW_COLORS[pick(r, theme(x, z).flowers)]; // 그 자리 구역의 꽃 색 하나
  // 1) 풀잎 결(밝은 잎 위주 — 잔디가 어두워지지 않게)
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = M.x0 + r() * (M.x1 - M.x0), z = M.z0 + r() * (M.z1 - M.z0);
    if (blocked(x, z)) continue;
    const len = (0.18 + r() * 0.22) * PX, ang = -1.57 + (r() - 0.5) * 1.0;
    g.strokeStyle = r() < 0.72 ? `rgba(236,250,196,${0.35 + r() * 0.3})` : `rgba(140,204,100,${0.22 + r() * 0.18})`;
    g.lineWidth = 1 + r() * 1.2; g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x) + Math.cos(ang) * len, Z(z) + Math.sin(ang) * len); g.stroke();
  }
  // 2) 클로버 무리
  for (let i = 0; i < 260; i++) {
    const cx = M.x0 + r() * (M.x1 - M.x0), cz = M.z0 + r() * (M.z1 - M.z0), n = 5 + Math.floor(r() * 9), rad = 0.25 + r() * 0.45;
    if (blocked(cx, cz, 0.2)) continue;
    for (let k = 0; k < n; k++) {
      const x = cx + (r() - 0.5) * 2 * rad, z = cz + (r() - 0.5) * 2 * rad; if (blocked(x, z)) continue;
      g.fillStyle = 'rgba(128,198,94,0.6)';
      for (let j = 0; j < 3; j++) { const a = j * 2.094 + r(); g.beginPath(); g.arc(X(x) + Math.cos(a) * 2.2, Z(z) + Math.sin(a) * 2.2, 2.1, 0, 6.3); g.fill(); }
      if (r() < 0.25) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(x), Z(z) - 3, 2.2, 0, 6.3); g.fill(); } // 토끼풀 꽃
    }
  }
  // 2-1) 구역 무늬(ZONE_GROUND_THEME.motif)
  for (const zn of zoneListOf(map.zones)) {
    const motif = ZONE_GROUND_THEME[zn.id]?.motif, [x0, z0, x1, z1] = zn.rect;
    const rx = () => x0 + 0.4 + r() * (x1 - x0 - 0.8), rz = () => z0 + 0.4 + r() * (z1 - z0 - 0.8);
    if (motif === 'hay') { // 농장: 밀 그루터기 결(짧은 금빛 획이 동서 줄로) + 흩어진 밀짚
      for (let zz = z0 + 0.5; zz < z1 - 0.3; zz += 0.55) for (let xx = x0 + 0.4; xx < x1 - 0.4; xx += 0.16 + r() * 0.14) {
        const x = xx, z = zz + (r() - 0.5) * 0.12; if (blocked(x, z)) continue;
        g.strokeStyle = `rgba(${226 + Math.floor(r() * 20)},${196 + Math.floor(r() * 24)},${104 + Math.floor(r() * 30)},${0.45 + r() * 0.3})`; g.lineWidth = 1.4 + r();
        g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x) + (r() - 0.5) * 3, Z(z) - (0.12 + r() * 0.1) * PX); g.stroke();
      }
      for (let i = 0; i < 160; i++) { const x = rx(), z = rz(); if (blocked(x, z)) continue; g.strokeStyle = 'rgba(244,222,140,0.8)'; g.lineWidth = 1.6; const a = r() * 3.14, L = 0.25 * PX; g.beginPath(); g.moveTo(X(x) - Math.cos(a) * L, Z(z) - Math.sin(a) * L); g.lineTo(X(x) + Math.cos(a) * L, Z(z) + Math.sin(a) * L); g.stroke(); }
    } else if (motif === 'rings') { // 공원: 꽃 동그라미(요정 고리) + 민들레 솜털
      for (let i = 0; i < 40; i++) {
        const cx = rx(), cz = rz(), R = 0.6 + r() * 0.5, col = themeCol(cx, cz); if (blocked(cx, cz, R)) continue;
        for (const [k, sz] of [[1, 0.22], [0.72, 0.18]]) for (let a = r(); a < 6.28 + r(); a += 0.42 / (R * k)) { const x = cx + Math.cos(a) * R * k, z = cz + Math.sin(a) * R * k * 0.85; leaf(x, z, 0.24, pick(r, leafCols)); flower(x, z, sz + r() * 0.05, col); }
      }
      for (let i = 0; i < 180; i++) { const x = rx(), z = rz(); if (blocked(x, z)) continue; g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(X(x), Z(z), 2.6, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; g.beginPath(); g.arc(X(x), Z(z), 4.2, 0, 6.3); g.stroke(); }
    } else if (motif === 'lawn') { // 이웃 마을: 집 앞(남쪽) 꽃 테두리 — 건물 바닥 상자 중 이 구역에 든 것
      for (const [bx0, bz0, bx1, bz1] of hints.contact) {
        const mx = (bx0 + bx1) / 2, mz = (bz0 + bz1) / 2; if (!(mx > x0 && mx < x1 && mz > z0 && mz < z1)) continue;
        const col = themeCol(mx, mz);
        for (let x = bx0 - 0.2; x <= bx1 + 0.2; x += 0.3) for (const z of [bz1 + 0.3, bz1 + 0.55]) { if (blocked(x, z, 0.05)) continue; leaf(x, z, 0.26, pick(r, leafCols)); if (r() < 0.85) flower(x, z, 0.18 + r() * 0.06, col); }
        for (const x of [bx0 - 0.35, bx1 + 0.35]) for (let z = bz0; z <= bz1; z += 0.32) { if (blocked(x, z, 0.05)) continue; leaf(x, z, 0.24, pick(r, leafCols)); if (r() < 0.6) flower(x, z, 0.16, col); }
      }
    }
  }
  // 2-2) 입체 장식 밑 그늘(12-15 2차: 풀숲 · 채움 나무 · 꽃무더기 · 풀포기가 땅에 붙어 보이게 — 해가 서남쪽 위라 동북쪽으로 조금 밀림)
  const shadow = (x, z, rad, a) => blob(g, X(x + rad * 0.2), Z(z - rad * 0.25), rad * 1.25 * PX, rad * 0.95 * PX, 'rgba(110,170,78,A)', a);
  for (const [x, z, rad] of [...GROUND_BUSHES, ...GROUND_FILL_BUSHES]) shadow(x, z, rad, 0.2);
  for (const [x, z, k] of GROUND_FILL_TREES) shadow(x, z, FILL_TREE.crownR * k * 1.1, 0.24);
  for (const [x, z, k] of [...GROUND_TUFTS, ...GROUND_FILL_TUFTS, ...GROUND_FILL_FLOWERS]) shadow(x, z, 0.2 * k, 0.12);
  // 2-3) 들꽃 띠(12-15 2차 "여전히 초라함"): 한 빛깔 꽃이 길쭉하게 몰려 핀 띠 220 줄기(12-15 02:14: 150 → 220) — 멀리서도 색 덩어리로 보이게(구역 테마 색)
  for (let i = 0; i < 220; i++) {
    const cx = M.x0 + 1 + r() * (M.x1 - M.x0 - 2), cz = M.z0 + 1 + r() * (M.z1 - M.z0 - 2);
    if (blocked(cx, cz, 0.6)) continue;
    const col = themeCol(cx, cz), L = 1.6 + r() * 2.2, W = 0.45 + r() * 0.4, a = r() * 3.14, ca = Math.cos(a), sa = Math.sin(a);
    for (let k = 0; k < 90 * L * W + 16; k++) {
      const u = (r() - 0.5) * L, v = (r() - 0.5) * W * (1 - Math.abs(u) / L * 1.2), x = cx + u * ca - v * sa, z = cz + u * sa + v * ca;
      if (blocked(x, z, 0.05)) continue;
      if (r() < 0.2) leaf(x, z, 0.2 + r() * 0.1, pick(r, leafCols)); else flower(x, z, 0.2 + r() * 0.09, col);
    }
  }
  // 3) 들꽃 무리: 잎 + 한 빛깔 꽃(무리마다 색 하나 — 섞으면 얼룩처럼 보였다). 색 · 밀도는 그 자리 구역 테마(구역 사이 잔디는 모든 색 · 1600 무리(12-15 2차: 1100 → 1600),
  //    테마 구역은 덧 무리 900 번 중 (밀도 - 1) / 0.9 만큼 더 — 공원 1.9 배 · 축제 광장 1.5 배)
  for (let i = 0; i < 2500; i++) {
    const cx = M.x0 + r() * (M.x1 - M.x0), cz = M.z0 + r() * (M.z1 - M.z0), rad = 0.3 + r() * 0.7;
    if (blocked(cx, cz, 0.25)) continue;
    if (i >= 1600 && r() > (theme(cx, cz).density - 1) / 0.9) continue;
    const col = themeCol(cx, cz), n = 5 + Math.floor(r() * 12 * rad);
    for (let k = 0; k < n + 3; k++) { const x = cx + (r() - 0.5) * 2.2 * rad, z = cz + (r() - 0.5) * 1.8 * rad; if (!blocked(x, z)) leaf(x, z, 0.22 + r() * 0.14, pick(r, leafCols)); }
    for (let k = 0; k < n; k++) { const x = cx + (r() - 0.5) * 2 * rad, z = cz + (r() - 0.5) * 1.6 * rad; if (!blocked(x, z, 0.05)) flower(x, z, 0.16 + r() * 0.1, col); }
  }
  // 4) 길가 꽃 테두리: 샛길 · 큰길 양쪽 가장자리 바깥 0.2 ~ 0.6 에 0.32 간격(교차로 · 포장 구역 · 다른 길 위는 건너뜀)
  const border = (x0, z0, x1, z1, axis) => {
    const len = axis === 'x' ? x1 - x0 : z1 - z0;
    for (let t = 0.2; t < len - 0.2; t += 0.32) for (const side of [-1, 1]) {
      const off = 0.22 + r() * 0.35;
      const x = axis === 'x' ? x0 + t + (r() - 0.5) * 0.12 : side < 0 ? x0 - off : x1 + off;
      const z = axis === 'x' ? (side < 0 ? z0 - off : z1 + off) : z0 + t + (r() - 0.5) * 0.12;
      if (blocked(x, z, 0.12)) continue;
      leaf(x, z, 0.26, pick(r, leafCols));
      if (r() < 0.8) flower(x, z, 0.17 + r() * 0.08, r() < 0.8 ? themeCol(x, z) : pick(r, MEADOW_COLORS)); // 길가 · 구역 둘레 꽃도 그 구역 색
    }
  };
  for (const s of [...paths.main, ...paths.side]) border(...s.rect, s.axis);
  // 5) 포장 구역 둘레 꽃 테두리(구역 테두리 돌 바깥)
  for (const [x0, z0, x1, z1] of paved) { border(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, 'x'); border(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, 'z'); }
  return c;
}

/** 둥근 돌 채우기 (x0, y0) ~ (x1, y1) 칸에. 반복 방향(wrapX)이면 이음매 없이 */
function cobbles(g, r, x0, y0, x1, y1, size, wrapX, W) {
  const stones = ['#f4e8cc', '#eedcba', '#f8efdc', '#e9d5b0', '#f2e2c2', '#f6ebd3']; // 12-14 재검증: 회색 돌 → 따뜻하고 밝은 크림 돌(옛 큰길 #d8c4a2 보다 밝게)
  g.fillStyle = '#d9c59e'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let y = y0 + size * 0.5, row = 0; y < y1 + size * 0.2; y += size * 0.86, row++) {
    for (let x = x0 + (row % 2 ? size * 0.5 : 0); x < x1 + size; x += size * (0.9 + r() * 0.25)) {
      const w = size * (0.78 + r() * 0.2), h = size * (0.66 + r() * 0.16), col = pick(r, stones);
      const draw = (X) => {
        if (X - w / 2 > x1 && !wrapX) return;
        g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
        rrect(g, X - w / 2, y - h / 2, w, h, h * 0.45); g.fillStyle = col; g.fill();
        g.fillStyle = 'rgba(255,255,255,0.22)'; rrect(g, X - w / 2 + 2, y - h / 2 + 1.5, w * 0.7, h * 0.35, h * 0.2); g.fill();
        g.fillStyle = 'rgba(150,112,64,0.1)'; rrect(g, X - w / 2 + w * 0.15, y + h * 0.12, w * 0.8, h * 0.32, h * 0.2); g.fill();
        g.restore();
      };
      draw(x); if (wrapX) { draw(x - W); draw(x + W); }
    }
  }
}
/** 큰길 띠(가로 = 길 방향 512 px = 4 단위 반복, 세로 = 길 폭 4 단위 — 가로세로 같은 비율): 가운데 둥근 돌 + 양쪽 연석 */
function paintMainStrip(seed) {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rng(seed), curb = H * 0.07;
  cobbles(g, r, 0, curb, W, H - curb, 40, true, W);
  for (const y of [0, H - curb]) { // 연석: 밝은 돌 블록, 0.5 단위마다 틈
    g.fillStyle = '#dccca8'; g.fillRect(0, y, W, curb);
    for (let x = 0; x < W; x += W / 4) { g.fillStyle = r() < 0.5 ? '#f3ebda' : '#ece2cd'; rrect(g, x + 2, y + 2, W / 4 - 4, curb - 4, 4); g.fill(); }
  }
  g.fillStyle = 'rgba(150,120,80,0.16)'; g.fillRect(0, curb, W, 3); g.fillRect(0, H - curb - 3, W, 3); // 연석 안쪽 물길 그늘
  return c;
}
/** 교차로 판: 연석 없는 둥근 돌만(양쪽 반복, 512 px = 4 단위 — 큰길과 같은 돌 크기) */
function paintCobblePatch(seed) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  cobbles(g, rng(seed), 0, 0, S, S, 40, true, S);
  return c;
}
/** 너덜한 가장자리(길 양옆): 가로 위치마다 안쪽으로 들어온 깊이 */
function raggedEdge(r, W, base, amp) {
  const k = 24, pts = [...Array(k)].map(() => base + r() * amp);
  return (x) => { const f = ((x / W) * k) % k, i = Math.floor(f), t = f - i, a = pts[i], b = pts[(i + 1) % k]; return a + (b - a) * (t * t * (3 - 2 * t)); };
}
/** 흙길 띠(가로 512 px = 3.6 단위 반복, 세로 256 px = 폭 1.8): 흙 + 바퀴 자국 · 자갈, 가장자리는 오려 내고 풀잎이 덮는다 */
function paintDirtStrip(seed) {
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), r = rng(seed);
  const top = raggedEdge(r, W, H * 0.06, H * 0.12), bot = raggedEdge(r, W, H * 0.06, H * 0.12);
  g.beginPath(); g.moveTo(0, top(0));
  for (let x = 0; x <= W; x += 8) g.lineTo(x, top(x % W));
  for (let x = W; x >= 0; x -= 8) g.lineTo(x, H - bot(x % W));
  g.closePath(); g.fillStyle = '#e8d2a2'; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 140; i++) { const x = r() * W, y = r() * H, s = 6 + r() * 22; wrap(W, x, y, s, (X) => blob(g, X, y, s, s * 0.6, r() < 0.5 ? 'rgba(216,190,140,A)' : 'rgba(242,224,182,A)', 0.5)); }
  g.strokeStyle = 'rgba(180,146,100,0.2)'; g.lineWidth = 9; for (const y of [H * 0.36, H * 0.64]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let i = 0; i < 220; i++) { const x = r() * W, y = H * 0.15 + r() * H * 0.7, s = 2 + r() * 3.5; wrap(W, x, y, 6, (X) => { g.fillStyle = pick(r, ['#c4b294', '#d9ccb4', '#b9a684']); g.beginPath(); g.ellipse(X, y, s, s * 0.7, 0, 0, Math.PI * 2); g.fill(); }); }
  g.restore();
  grassFringe(g, r, W, H, top, bot);
  return c;
}
/** 디딤 판석 띠(포장 구역으로 가는 샛길, 흙길과 같은 비율): 둥근 판석 두 줄, 틈은 오려 내 잔디가 보인다 */
function paintStoneStrip(seed) {
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), r = rng(seed);
  const cols = ['#efe5d0', '#e7dcc4', '#f4ecdb', '#e2d5ba'];
  for (let x = 0, k = 0; x < W; k++) {
    const w = 70 + r() * 40;
    for (const [y0, y1] of k % 2 ? [[H * 0.1, H * 0.5], [H * 0.53, H * 0.9]] : [[H * 0.12, H * 0.88]]) {
      const col = pick(r, cols), ww = w - 8, hh = y1 - y0 - 6;
      wrap(W, x + w / 2, 0, w, (X) => {
        rrect(g, X - ww / 2, y0 + 3, ww, hh, 18); g.fillStyle = col; g.fill();
        g.fillStyle = 'rgba(255,255,255,0.3)'; rrect(g, X - ww / 2 + 5, y0 + 6, ww * 0.6, hh * 0.25, 10); g.fill();
        g.fillStyle = 'rgba(130,110,80,0.14)'; rrect(g, X - ww / 2 + 8, y0 + 3 + hh * 0.7, ww - 16, hh * 0.24, 8); g.fill();
      });
    }
    x += w;
  }
  return c;
}
/** 길 가장자리 풀잎: 오린 경계를 따라 안쪽으로 풀이 기어든다 */
function grassFringe(g, r, W, H, top, bot) {
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = r() * W, up = r() < 0.5, e = up ? top(x) : H - bot(x), len = 6 + r() * 12, ang = (up ? 1 : -1) * (Math.PI / 2 + (r() - 0.5) * 1.2);
    g.strokeStyle = pick(r, ['#8cc468', '#9fd27a', '#7ab557']); g.lineWidth = 2 + r() * 1.6;
    wrap(W, x, e, 20, (X, Y) => { g.beginPath(); g.moveTo(X, Y - Math.sin(ang) * 3); g.lineTo(X + Math.cos(ang) * len * 0.4, Y + Math.sin(ang) * len); g.stroke(); });
  }
}
/** 길 끝 둥근 마감(흙 · 판석): 256 × 256, 가운데 원 */
function paintCap(kind, seed) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(seed);
  if (kind === 'dirt') {
    g.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 18) { const rad = S * (0.4 + r() * 0.06); g.lineTo(S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad); }
    g.closePath(); g.fillStyle = '#e8d2a2'; g.fill();
    g.save(); g.clip(); for (let i = 0; i < 30; i++) blob(g, r() * S, r() * S, 10 + r() * 20, 8 + r() * 10, r() < 0.5 ? 'rgba(216,190,140,A)' : 'rgba(242,224,182,A)', 0.5); g.restore();
  } else {
    for (const [x, y, w, h] of [[S * 0.2, S * 0.18, S * 0.6, S * 0.3], [S * 0.16, S * 0.52, S * 0.68, S * 0.3]]) { rrect(g, x, y, w, h, 18); g.fillStyle = pick(r, ['#efe5d0', '#e7dcc4', '#f4ecdb']); g.fill(); }
  }
  return c;
}
/** 구역 바닥 무늬 (512 px 반복, 한 장 = tile 단위) */
export const SURFACE_TILE = { paving: 3, brick: 2.4, tile: 3, deck: 3, dirt: 4, slate: 3 };
export const SURFACE_EDGE = { paving: '#d6c4a0', brick: '#d8a68c', tile: '#ddb07c', deck: '#c49a70', dirt: '#ccb084', slate: '#b8c0cd' };
function paintSurface(kind, seed) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(seed), u = S / SURFACE_TILE[kind];
  const stones = (cols, mortar, rows, minW, maxW, rad) => {
    g.fillStyle = mortar; g.fillRect(0, 0, S, S);
    const rh = S / rows;
    for (let row = 0; row < rows; row++) {
      for (let x = (row % 2) * minW * 0.5; x < S;) {
        const w = minW + r() * (maxW - minW), col = pick(r, cols);
        wrap(S, x + w / 2, row * rh + rh / 2, w, (X, Y) => {
          rrect(g, X - w / 2 + 2, Y - rh / 2 + 2, w - 4, rh - 4, rad); g.fillStyle = col; g.fill();
          g.fillStyle = 'rgba(255,255,255,0.18)'; rrect(g, X - w / 2 + 4, Y - rh / 2 + 3, (w - 8) * 0.7, (rh - 6) * 0.3, rad * 0.6); g.fill();
          g.fillStyle = 'rgba(110,84,60,0.1)'; rrect(g, X - w / 2 + 4, Y + rh * 0.18, w - 8, rh * 0.26, rad * 0.6); g.fill();
        });
        x += w;
      }
    }
  };
  if (kind === 'paving') stones(['#f1e5cc', '#ebdcc0', '#f5ecd8', '#e6d5b6', '#efe0c4'], '#d4c19d', 6, u * 0.55, u * 1.0, 10);
  else if (kind === 'brick') stones(['#f0c9b2', '#eabda4', '#f4d3be', '#e5b49b'], '#e0bda6', 16, u * 0.32, u * 0.36, 5);
  else if (kind === 'slate') stones(['#dfe3ea', '#d5dae3', '#e6e9ef', '#cfd5df'], '#bec5d1', 4, u * 0.7, u * 0.8, 8);
  else if (kind === 'tile') { // 크림 · 살구 타일 체크
    const n = 6, s = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? '#f4d6ae' : '#efcb9d'; g.fillRect(i * s, j * s, s, s); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(i * s + 3, j * s + 3, s - 6, s * 0.25); }
    g.strokeStyle = '#ddb07c'; g.lineWidth = 3; for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, S); g.moveTo(0, k * s); g.lineTo(S, k * s); g.stroke(); }
  } else if (kind === 'deck') { // 동서로 깐 나무 판
    const n = 8, h = S / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = pick(r, ['#e8c59c', '#e2bb90', '#edcfaa', '#dfb586']); g.fillRect(0, i * h, S, h);
      g.strokeStyle = 'rgba(160,112,72,0.18)'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { const y = i * h + h * (0.25 + r() * 0.5); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + 3, S * 0.6, y - 3, S, y); g.stroke(); }
      const off = r() * S; g.fillStyle = '#c49a70'; g.fillRect(0, i * h, S, 3); for (const x of [off % S, (off + S / 2) % S]) { g.fillRect(x, i * h, 3, h); g.beginPath(); g.arc(x + 9, i * h + h / 2, 2.2, 0, Math.PI * 2); g.fill(); }
    }
  } else { // dirt: 다진 흙 + 자갈
    g.fillStyle = '#e6d1a4'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) { const x = r() * S, y = r() * S, s = 8 + r() * 26; wrap(S, x, y, s, (X, Y) => blob(g, X, Y, s, s * 0.7, r() < 0.5 ? 'rgba(204,176,128,A)' : 'rgba(236,220,180,A)', 0.5)); }
    for (let i = 0; i < 120; i++) { const x = r() * S, y = r() * S, s = 2 + r() * 4; wrap(S, x, y, 6, (X, Y) => { g.fillStyle = pick(r, ['#c4b294', '#e2d6c0', '#b7a585']); g.beginPath(); g.ellipse(X, Y, s, s * 0.7, r(), 0, Math.PI * 2); g.fill(); }); }
  }
  return c;
}
/** 구역 꾸밈(12-15 4차 · 5차 · 6차): 구역 판(잔디 구역은 잔디) 위에 얹는 투명 그림(1 단위 = 24 px, 구역당 삼각형 2). 어느 구역을 꾸미는지는 ZONE_DRESS.
 *  4차 정류장 · 확장 예정지, 5차 분수 광장 · 문 앞 마당, 6차 베이커리 · 상점가 · 재료 농장 · 이웃 마을, 10차 냥냥 공원(실빌드 구역별 맨바닥 실측 상위). 글자 없음 */
export const ZONE_DRESS = { station: 'station', lot: 'lot', plaza: 'plaza', front: 'front', bakery: 'bakery', shops: 'shops', farm: 'farm', homes: 'homes', park: 'park' };
/** 꾸밈 판 높이(기본 구역 판 + 0.002). 분수 광장은 마을 화면(ui/town.js)이 광장 원판(원기둥, 윗면 0.14)을 구역 판 위에 얹으므로 그 위로 */
export const ZONE_DRESS_Y = { plaza: 0.15 };
function paintZoneDress(id, rect, seed) {
  const [x0, z0, x1, z1] = rect, PX = 24, W = Math.round((x1 - x0) * PX), H = Math.round((z1 - z0) * PX);
  const c = canvas(W, H), g = c.getContext('2d'), r = rng(seed);
  const X = (x) => (x - x0) * PX, Z = (z) => (z - z0) * PX;
  const flower = (x, y, rad, col) => { g.fillStyle = col; for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * rad, y + Math.sin(a) * rad, rad * 0.8, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(x, y, rad * 0.55, 0, Math.PI * 2); g.fill(); };
  const leaf = (x, y, rad, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rad, rad * 0.55, r() * 3.14, 0, Math.PI * 2); g.fill(); };
  const leafCols = ['rgba(132,196,96,0.9)', 'rgba(150,208,106,0.9)', 'rgba(118,184,86,0.9)'];
  const petal = ['#ffb3c7', '#fff07a', '#ffffff', '#d9c6ff', '#ffcf9e'];
  // 둘레 꽃 테두리: 판 안쪽 0.25 ~ 0.6 단위 띠에 잎 · 꽃이 드문드문 이어진다(가운데 출입구 쪽은 성기게)
  const edge = (n, dens, lc = leafCols) => {
    for (let i = 0; i < n; i++) {
      const side = Math.floor(r() * 4), t = r(), d = (0.25 + r() * 0.35) * PX;
      const [x, y] = side === 0 ? [t * W, d] : side === 1 ? [t * W, H - d] : side === 2 ? [d, t * H] : [W - d, t * H];
      if (r() > dens) continue;
      leaf(x, y, 4 + r() * 4, pick(r, lc));
      if (r() < 0.55) flower(x + (r() - 0.5) * 6, y + (r() - 0.5) * 6, 2.4 + r() * 1.6, pick(r, petal));
    }
  };
  // 바닥 결(12-15 7차): 포장 바닥이 한 색 판으로 비어 보이지 않게 아주 작은 밝은 · 따뜻한 점을 연하게 촘촘히(밝기는 거의 그대로)
  const grain = (n, warm) => {
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H, light = r() < 0.6;
      g.fillStyle = light ? 'rgba(255,255,255,0.22)' : warm; g.fillRect(x, y, 1 + (r() < 0.3), 1 + (r() < 0.3));
    }
  };
  // 알갱이 무늬(12-15 8차): 결(1 px)은 멀리서 뭉개져 한 색으로 보이므로, 화면에서 한 점으로 남는 크기(2 ~ 4 px)의 꽃잎 · 자갈 · 가루 점을 판마다 흩는다
  const speck = (n, cols, y0 = 0) => {
    for (let i = 0; i < n; i++) { g.fillStyle = pick(r, cols); g.globalAlpha = 0.5 + r() * 0.35; g.beginPath(); g.ellipse(r() * W, H * (y0 + r() * (1 - y0)), 1.8 + r() * 1.8, 1.3 + r() * 1.2, r() * 3.14, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  };
  // 위에서 본 화분(테라코타 + 잎 + 꽃)
  const pot = (x, z, col, R = 0.36 * PX) => {
    const cx = X(x), cy = Z(z);
    g.fillStyle = 'rgba(90,110,80,0.22)'; g.beginPath(); g.ellipse(cx + 3, cy - 2, R * 1.15, R * 1.05, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d98b5f'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8f6244'; g.beginPath(); g.arc(cx, cy, R * 0.78, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 8; k++) leaf(cx + (r() - 0.5) * R * 1.2, cy + (r() - 0.5) * R * 1.2, 3 + r() * 2.5, pick(r, leafCols));
    for (let k = 0; k < 5; k++) flower(cx + (r() - 0.5) * R * 1.1, cy + (r() - 0.5) * R * 1.1, 2.4, col);
  };
  // 꽃무더기(12-15 9차): 잎 바탕 + 한두 색 꽃이 모인 작은 꽃밭(위에서 본 모습). 월드 좌표 · 반지름(단위)
  const bed = (x, z, rad, cols, lc = leafCols) => {
    const cx = X(x), cy = Z(z), R = rad * PX, n = Math.round(rad * rad * 60) + 6;
    for (let k = 0; k < n; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * R; leaf(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 2.6 + r() * 2.4, pick(r, lc)); }
    for (let k = 0; k < n * 0.7; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * 0.9; flower(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 1.8 + r() * 1.2, pick(r, cols)); }
  };
  // 위에서 본 나무 상자(판자 줄 + 테두리) — 과일 · 채소 · 꽃 화분 받침
  const crate = (x, z, w, h, fill) => {
    const cx = X(x), cy = Z(z), Wp = w * PX, Hp = h * PX;
    g.fillStyle = 'rgba(110,84,60,0.2)'; rrect(g, cx - Wp / 2 + 2, cy - Hp / 2 - 1.5, Wp, Hp, 2); g.fill();
    g.fillStyle = '#d9a874'; rrect(g, cx - Wp / 2, cy - Hp / 2, Wp, Hp, 2); g.fill();
    g.strokeStyle = '#b98652'; g.lineWidth = 1; for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(cx - Wp / 2 + 1, cy - Hp / 2 + k * Hp / 3); g.lineTo(cx + Wp / 2 - 1, cy - Hp / 2 + k * Hp / 3); g.stroke(); }
    if (fill) for (let k = 0; k < Math.round(w * h * 40); k++) { g.fillStyle = pick(r, fill); g.beginPath(); g.arc(cx + (r() - 0.5) * Wp * 0.8, cy + (r() - 0.5) * Hp * 0.8, 2, 0, Math.PI * 2); g.fill(); }
  };
  const warm = ['#ffb3c7', '#fff07a', '#ffffff', '#ffcf9e', '#d9c6ff'];
  if (id === 'station') {
    // 햇살 얼룩(돌판을 따뜻하게 밝힌다)
    for (let i = 0; i < 26; i++) blob(g, r() * W, r() * H, (1 + r() * 1.6) * PX, (0.8 + r() * 1.2) * PX, 'rgba(255,246,220,A)', 0.32);
    // 돌 틈 이끼 · 클로버
    for (let i = 0; i < 170; i++) { const x = r() * W, y = r() * H; for (let k = 0; k < 3; k++) leaf(x + (r() - 0.5) * 8, y + (r() - 0.5) * 5, 2 + r() * 2.5, 'rgba(150,204,110,0.55)'); }
    grain(Math.round(W * H / 9), 'rgba(150,150,170,0.16)');
    for (let i = 0; i < 160; i++) { g.fillStyle = pick(r, petal); g.globalAlpha = 0.55 + r() * 0.3; g.beginPath(); g.arc(r() * W, r() * H, 1.2 + r() * 1.1, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    speck(Math.round(W * H / 45), ['#ffffff', '#eef0f6', '#c9cfdc', '#ffb3c7', '#bfe8a6']); // 12차: 70 → 45
    edge(520, 0.8);
    // 큰길에서 정류장 안으로 들어오는 고양이 발자국(시계 자리 앞 빈 돌판 — 지붕 · 버스에 안 가리는 곳)
    for (let k = 0; k < 6; k++) {
      const px = X(-23.0) + (k % 2 ? 6 : -6), y = Z(6.35 + k * 0.3);
      g.fillStyle = 'rgba(214,160,120,0.8)'; g.beginPath(); g.ellipse(px, y, 4.2, 3.6, 0, 0, Math.PI * 2); g.fill();
      for (const [dx, dy] of [[-4, 5], [0, 6.5], [4, 5]]) { g.beginPath(); g.arc(px + dx, y + dy, 1.7, 0, Math.PI * 2); g.fill(); }
    }
    // 둥근 화분 둘(위에서 본 테라코타 화분 + 잎 + 꽃) — 발자국 양옆 빈 돌판
    for (const [x, z, col] of [[-21.85, 7.2, '#ffb3c7'], [-24.1, 6.95, '#fff07a']]) {
      const cx = X(x), cy = Z(z), R = 0.42 * PX;
      g.fillStyle = 'rgba(90,110,80,0.25)'; g.beginPath(); g.ellipse(cx + 3, cy - 2, R * 1.15, R * 1.05, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d98b5f'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8f6244'; g.beginPath(); g.arc(cx, cy, R * 0.78, 0, Math.PI * 2); g.fill();
      for (let k = 0; k < 9; k++) leaf(cx + (r() - 0.5) * R * 1.2, cy + (r() - 0.5) * R * 1.2, 3.5 + r() * 2.5, pick(r, leafCols));
      for (let k = 0; k < 6; k++) flower(cx + (r() - 0.5) * R * 1.1, cy + (r() - 0.5) * R * 1.1, 2.6, col);
    }
  } else if (id === 'plaza') {
    // 축제 광장: 분수 둘레 무지개 타일 고리 · 분수에서 뻗는 따뜻한 돌 줄 · 꽃잎 · 색종이 · 분필 고양이 얼굴 · 둘레 꽃
    const fx = X(12.5), fy = Z(-7.5);
    for (let i = 0; i < 20; i++) blob(g, r() * W, r() * H, (1 + r() * 1.5) * PX, (0.8 + r() * 1.1) * PX, 'rgba(255,240,214,A)', 0.3);
    g.lineCap = 'round';
    for (let k = 0; k < 12; k++) { // 바큇살 줄(분수 → 둘레), 연한 살구빛
      const a = k * Math.PI / 6 + 0.26; g.strokeStyle = 'rgba(236,196,160,0.38)'; g.lineWidth = 0.32 * PX;
      g.beginPath(); g.moveTo(fx + Math.cos(a) * 3.5 * PX, fy + Math.sin(a) * 3.5 * PX); g.lineTo(fx + Math.cos(a) * 6.4 * PX, fy + Math.sin(a) * 6.4 * PX); g.stroke();
    }
    // 돌판 줄눈: 분수 둘레 동심원 넷 · 15° 마다 바큇살 줄눈(연한 살구빛) — 원판 위 넓은 한 색 면을 판석으로 나눈다
    g.strokeStyle = 'rgba(214,176,140,0.34)'; g.lineWidth = 1.4;
    for (const rad of [3.9, 4.6, 5.3, 6.0]) { g.beginPath(); g.arc(fx, fy, rad * PX, 0, Math.PI * 2); g.stroke(); }
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; g.beginPath(); g.moveTo(fx + Math.cos(a) * 3.6 * PX, fy + Math.sin(a) * 3.6 * PX); g.lineTo(fx + Math.cos(a) * 6.3 * PX, fy + Math.sin(a) * 6.3 * PX); g.stroke(); }
    grain(Math.round(W * H / 9), 'rgba(214,170,130,0.18)');
    // 8차: 줄눈을 촘촘히(분수 그릇 바로 바깥 2.4 단위부터, 0.35 단위 간격) · 판석마다 밝은 · 따뜻한 알갱이
    g.strokeStyle = 'rgba(214,176,140,0.3)'; g.lineWidth = 1.2;
    for (let rad = 2.45; rad < 6.6; rad += 0.35) { g.beginPath(); g.arc(fx, fy, rad * PX, 0, Math.PI * 2); g.stroke(); }
    for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24 + 0.065; g.beginPath(); g.moveTo(fx + Math.cos(a) * 2.4 * PX, fy + Math.sin(a) * 2.4 * PX); g.lineTo(fx + Math.cos(a) * 6.6 * PX, fy + Math.sin(a) * 6.6 * PX); g.stroke(); }
    speck(Math.round(W * H / 55), ['#ffffff', '#fff3dc', '#e8c9a4', '#ffd0dc', '#d9c6ff']);
    const rainbow = ['#ffb3c7', '#ffcf9e', '#fff07a', '#bfe8a6', '#a9dcff', '#d9c6ff'];
    for (const [rad, n] of [[2.75, 46], [3.2, 54]]) for (let k = 0; k < n; k++) { // 무지개 타일 고리 두 줄
      const a = k / n * Math.PI * 2 + rad, x = fx + Math.cos(a) * rad * PX, y = fy + Math.sin(a) * rad * PX;
      g.fillStyle = rainbow[k % rainbow.length]; g.globalAlpha = 0.72; rrect(g, x - 4.2, y - 4.2, 8.4, 8.4, 2.6); g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 900; i++) { // 꽃잎 · 색종이
      const x = r() * W, y = r() * H, d = Math.hypot(x - fx, y - fy) / PX; if (d < 2.5) continue;
      g.fillStyle = pick(r, rainbow); g.globalAlpha = 0.55 + r() * 0.3;
      g.beginPath(); g.ellipse(x, y, 1.6 + r() * 1.6, 1 + r(), r() * 3.14, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    { // 분필 고양이 얼굴(글자 없음) — 분수 남서쪽 빈 돌판
      const cx = X(9.9), cy = Z(-11.4), R = 0.5 * PX; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2.2;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(cx - R * 0.85, cy - R * 0.45); g.lineTo(cx - R * 0.7, cy - R * 1.25); g.lineTo(cx - R * 0.25, cy - R * 0.95); g.stroke();
      g.beginPath(); g.moveTo(cx + R * 0.85, cy - R * 0.45); g.lineTo(cx + R * 0.7, cy - R * 1.25); g.lineTo(cx + R * 0.25, cy - R * 0.95); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.85)'; for (const dx of [-0.35, 0.35]) { g.beginPath(); g.arc(cx + dx * R, cy - R * 0.1, 1.8, 0, Math.PI * 2); g.fill(); }
      g.beginPath(); g.arc(cx - R * 0.12, cy + R * 0.25, R * 0.14, 0, Math.PI); g.arc(cx + R * 0.12, cy + R * 0.25, R * 0.14, 0, Math.PI); g.stroke();
      g.fillStyle = 'rgba(255,170,190,0.6)'; for (const dx of [-0.6, 0.6]) { g.beginPath(); g.ellipse(cx + dx * R, cy + R * 0.25, 3, 2, 0, 0, Math.PI * 2); g.fill(); }
    }
    edge(620, 0.8);
  } else if (id === 'front') {
    // 손님 맞이 데크: 햇살 · 분홍 · 흰 꽃잎 · 큰길에서 가게 문으로 들어오는 발자국 · 둘레 꽃
    for (let i = 0; i < 16; i++) blob(g, r() * W, r() * H, (0.9 + r() * 1.3) * PX, (0.7 + r()) * PX, 'rgba(255,244,222,A)', 0.3);
    grain(Math.round(W * H / 9), 'rgba(176,124,84,0.16)'); // 데크 나뭇결
    for (let i = 0; i < 620; i++) { const x = r() * W, y = r() * H; g.fillStyle = pick(r, ['#ffb3c7', '#ffffff', '#ffd0dc']); g.globalAlpha = 0.6 + r() * 0.3; g.beginPath(); g.ellipse(x, y, 1.8 + r() * 1.5, 1.1 + r() * 0.8, r() * 3.14, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    for (let k = 0; k < 8; k++) {
      const px = X(-7.4) + (k % 2 ? 5 : -5), y = Z(0.4 - k * 0.55);
      g.fillStyle = 'rgba(196,140,104,0.55)'; g.beginPath(); g.ellipse(px, y, 3.8, 3.2, 0, 0, Math.PI * 2); g.fill();
      for (const [dx, dy] of [[-3.6, -4.6], [0, -6], [3.6, -4.6]]) { g.beginPath(); g.arc(px + dx, y + dy, 1.5, 0, Math.PI * 2); g.fill(); }
    }
    // 9차: 파라솔 발치 · 마당 모서리 꽃무더기 · 꽃 상자
    for (const [x, z, rad] of [[-13, -1.6, 0.45], [-6, -1.6, 0.45], [-14.3, -4.4, 0.4], [-4.7, -4.4, 0.4], [-14.3, 0.3, 0.4], [-4.7, 0.3, 0.4], [-10.3, -4.3, 0.3], [-8.6, -4.3, 0.3], [-12.0, -0.2, 0.32], [-5.4, -0.6, 0.32], [-6.6, -3.6, 0.34], [-6.6, -0.9, 0.34], [-8.4, -2.0, 0.28], [-11.0, -3.3, 0.3], [-11.6, -1.4, 0.3], [-8.4, -3.9, 0.26]]) bed(x, z, rad, [pick(r, warm), pick(r, warm)]);
    for (const [x, z] of [[-14.2, -3.2], [-4.8, -3.2]]) crate(x, z, 0.6, 0.4, ['#ffb3c7', '#fff07a', '#ffffff']);
    speck(Math.round(W * H / 50), ['#ffffff', '#fff6e6', '#e6b886', '#ffb3c7', '#fff07a'], 0.3); // 12-15 12차: 마당 돌판 사이 작은 꽃잎 · 모래 점
    edge(480, 0.85);
  } else if (id === 'bakery') {
    // 베이커리 타일: 밀가루 발자국 · 따뜻한 햇살 · 빵 부스러기 · 문 앞 화분 둘 · 둘레 꽃
    for (let i = 0; i < 10; i++) blob(g, r() * W, r() * H, (0.7 + r()) * PX, (0.5 + r() * 0.8) * PX, 'rgba(255,244,222,A)', 0.14); // 타일 무늬가 비치게 연하게
    for (let i = 0; i < 160; i++) { g.fillStyle = pick(r, ['rgba(255,250,240,0.85)', 'rgba(240,206,140,0.8)', 'rgba(222,170,110,0.7)']); g.beginPath(); g.ellipse(r() * W, r() * H, 1.2 + r() * 1.6, 1 + r(), r() * 3.14, 0, Math.PI * 2); g.fill(); }
    for (let k = 0; k < 7; k++) { // 가게 문 → 문 앞 마당으로 나가는 하얀 밀가루 발자국
      const px = X(-11.2) + (k % 2 ? 5 : -5), y = Z(-6.9 + k * 0.28);
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(px, y, 3.6, 3, 0, 0, Math.PI * 2); g.fill();
      for (const [dx, dy] of [[-3.4, 4.4], [0, 5.8], [3.4, 4.4]]) { g.beginPath(); g.arc(px + dx, y + dy, 1.4, 0, Math.PI * 2); g.fill(); }
    }
    for (const [x, z, col] of [[-14.3, -5.6, '#ffb3c7'], [-4.7, -5.6, '#fff07a'], [-14.3, -12.4, '#d9c6ff'], [-4.7, -12.4, '#ffcf9e']]) {
      const cx = X(x), cy = Z(z), R = 0.36 * PX;
      g.fillStyle = 'rgba(90,110,80,0.22)'; g.beginPath(); g.ellipse(cx + 3, cy - 2, R * 1.15, R * 1.05, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d98b5f'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8f6244'; g.beginPath(); g.arc(cx, cy, R * 0.78, 0, Math.PI * 2); g.fill();
      for (let k = 0; k < 8; k++) leaf(cx + (r() - 0.5) * R * 1.2, cy + (r() - 0.5) * R * 1.2, 3 + r() * 2.5, pick(r, leafCols));
      for (let k = 0; k < 5; k++) flower(cx + (r() - 0.5) * R * 1.1, cy + (r() - 0.5) * R * 1.1, 2.4, col);
    }
    // 8차: 건물 양옆 타일 띠(-14.6 · -4.4)에 화분 줄 · 밀가루 자루(위에서 본 흰 자루 + 묶은 끈) · 밀가루 · 부스러기 알갱이
    const pc = ['#ffb3c7', '#fff07a', '#d9c6ff', '#ffcf9e', '#ffffff'];
    for (const x of [-14.55, -4.45]) for (const z of [-7.0, -8.4, -9.8, -11.2]) pot(x, z, pick(r, pc), 0.3 * PX);
    for (const [x, z] of [[-14.5, -12.6], [-4.5, -12.6], [-13.8, -12.7]]) {
      const cx = X(x), cy = Z(z);
      g.fillStyle = 'rgba(120,100,80,0.2)'; g.beginPath(); g.ellipse(cx + 2, cy - 1.5, 7.5, 6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fbf3e4'; g.beginPath(); g.ellipse(cx, cy, 7, 5.6, 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e2c9a0'; g.beginPath(); g.arc(cx + 4, cy - 3, 2.2, 0, Math.PI * 2); g.fill();
    }
    // 9차: 건물 모형(GLB)은 코드 건물보다 좁아 양옆 타일 띠가 x -13.4 · -5.7 쯤에 드러난다 → 그 띠에 꽃무더기 · 화분 줄
    for (const x of [-13.35, -5.65]) for (const z of [-6.0, -7.4, -8.8, -10.2, -11.6]) bed(x, z, 0.34, [pick(r, warm), pick(r, warm)]);
    for (const x of [-13.35, -5.65]) for (const z of [-6.7, -9.5, -12.3]) pot(x, z, pick(r, pc), 0.26 * PX);
    speck(Math.round(W * H / 70), ['#ffffff', '#fff6e6', '#e6b886', '#ffb3c7', '#fff07a']);
    edge(520, 0.8);
  } else if (id === 'shops') {
    // 상점가 벽돌: 전구 줄 그림자 띠 · 꽃잎 · 과일 · 바구니 · 물 뿌린 얼룩 · 둘레 꽃
    for (let i = 0; i < 18; i++) blob(g, r() * W, r() * H, (0.9 + r() * 1.4) * PX, (0.7 + r()) * PX, 'rgba(255,240,226,A)', 0.3);
    for (let i = 0; i < 10; i++) blob(g, r() * W, H * (0.5 + r() * 0.5), (0.4 + r() * 0.5) * PX, (0.3 + r() * 0.3) * PX, 'rgba(176,120,120,A)', 0.12);
    g.strokeStyle = 'rgba(170,110,110,0.16)'; g.lineWidth = 0.18 * PX; g.lineCap = 'round';
    for (const zz of [-4.9, -3.0]) { g.beginPath(); g.moveTo(X(20.4), Z(zz)); for (let x = 20.4; x <= 30.6; x += 1.3) g.quadraticCurveTo(X(x + 0.65), Z(zz + 0.35), X(x + 1.3), Z(zz)); g.stroke(); }
    grain(Math.round(W * H / 9), 'rgba(170,110,100,0.16)'); // 벽돌 결
    const fruitCols = ['#ff6f6f', '#ffb347', '#ffe066', '#9be37a', '#c89bff'];
    for (let i = 0; i < 220; i++) { const x = r() * W, y = H * (0.45 + r() * 0.55); g.fillStyle = pick(r, ['#ffb3c7', '#ffffff', '#fff07a', '#ffd0dc']); g.globalAlpha = 0.55 + r() * 0.3; g.beginPath(); g.ellipse(x, y, 1.6 + r() * 1.4, 1 + r() * 0.8, r() * 3.14, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    for (const [x, z] of [[21.0, -1.5], [24.2, -1.5], [26.9, -2.2], [30.4, -1.6], [27.4, -5.4]]) { // 위에서 본 과일 바구니(엮은 테두리 + 과일 알)
      const cx = X(x), cy = Z(z), R = 0.3 * PX;
      g.fillStyle = 'rgba(110,80,70,0.2)'; g.beginPath(); g.ellipse(cx + 2, cy - 2, R * 1.15, R, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c9925c'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#a8703f'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, R * 0.8, 0, Math.PI * 2); g.stroke();
      const fc = pick(r, fruitCols); for (let k = 0; k < 7; k++) { g.fillStyle = fc; g.beginPath(); g.arc(cx + (r() - 0.5) * R * 1.1, cy + (r() - 0.5) * R * 1.1, 2.3, 0, Math.PI * 2); g.fill(); }
    }
    // 9차: 아래 골목에 과일 · 채소 상자 · 꽃무더기 화단(가게 사이)
    for (const [x, z, f] of [[22.6, -1.4, fruitCols.slice(0, 2)], [25.6, -1.3, fruitCols.slice(2, 4)], [28.8, -1.4, ['#ff6f6f', '#9be37a']], [20.7, -3.6, ['#ffe066', '#ffb347']], [30.3, -3.6, ['#c89bff', '#ff6f6f']]]) crate(x, z, 0.55, 0.38, f);
    for (const [x, z] of [[23.3, -2.6], [26.0, -3.4], [29.4, -2.7], [21.6, -2.2], [24.6, -3.9], [28.2, -4.0], [30.6, -2.1]]) bed(x, z, 0.3, [pick(r, warm), pick(r, warm)]);
    // 10차: 골목 한가운데(가로등 둘레) 둥근 꽃 화분 셋 · 작은 꽃무더기
    for (const [x, z] of [[24.1, -2.9], [27.1, -2.9], [25.6, -3.7]]) pot(x, z, pick(r, warm), 0.28 * PX);
    for (const [x, z] of [[23.2, -3.6], [24.9, -2.3], [26.4, -2.4], [27.9, -3.4], [22.4, -3.1]]) bed(x, z, 0.26, [pick(r, warm), '#ffffff']);
    speck(Math.round(W * H / 38), ['#ffffff', '#ffb3c7', '#fff07a', '#e8b8a0', '#ffd0dc'], 0.4); // 12차: 70 → 38 (골목 벽돌 맨바닥 조각 줄이기)
    edge(560, 0.8);
  } else if (id === 'farm') {
    // 재료 농장 잔디: 채소 이랑 · 흩어진 짚 · 닭 발자국 · 클로버 · 둘레 들꽃(밀밭 · 헛간 둘레 빈 풀밭)
    for (const [x0r, z0r, n] of [[-30.4, -4.2, 3], [-21.0, -13.2, 3]]) for (let k = 0; k < n; k++) { // 이랑(흙 줄 + 초록 싹)
      const yy = Z(z0r + k * 0.55), xa = X(x0r), xb = X(x0r + 2.6);
      g.strokeStyle = 'rgba(170,128,88,0.55)'; g.lineWidth = 0.28 * PX; g.lineCap = 'round'; g.beginPath(); g.moveTo(xa, yy); g.lineTo(xb, yy); g.stroke();
      for (let x = xa + 4; x < xb - 2; x += 7) { leaf(x, yy - 1, 3 + r() * 1.6, pick(r, leafCols)); if (r() < 0.35) { g.fillStyle = pick(r, ['#ff8a5c', '#ff6f6f', '#ffe066']); g.beginPath(); g.arc(x + 1.5, yy + 1, 1.6, 0, Math.PI * 2); g.fill(); } }
    }
    g.lineWidth = 1.5;
    for (let i = 0; i < 180; i++) { const x = r() * W, y = r() * H, a = r() * 3.14, l = 4 + r() * 6; g.strokeStyle = pick(r, ['rgba(240,206,110,0.75)', 'rgba(226,186,92,0.7)', 'rgba(250,224,150,0.75)']); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.strokeStyle = 'rgba(190,150,110,0.6)'; g.lineWidth = 1.2;
    for (let k = 0; k < 10; k++) { const x = X(-21.5 + Math.sin(k * 0.9) * 0.4), y = Z(-3.2 - k * 0.32); for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * 4, y - Math.cos(a) * 4); g.stroke(); } }
    for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H; for (let k = 0; k < 3; k++) leaf(x + (r() - 0.5) * 7, y + (r() - 0.5) * 5, 2 + r() * 2, 'rgba(120,190,90,0.5)'); }
    // 9차: 밀밭과 헛간 사이 골목(x -22) · 헛간 앞마당에 둥근 건초 더미(위에서 본 나선) · 채소 상자 · 들꽃 무더기
    const hay = (x, z, rad) => {
      const cx = X(x), cy = Z(z), R = rad * PX;
      g.fillStyle = 'rgba(120,100,60,0.22)'; g.beginPath(); g.arc(cx + 2.5, cy - 2, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2cf6e'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#d9ad4a'; g.lineWidth = 1.2; g.beginPath(); for (let t = 0; t < 14; t += 0.2) { const rr = R * t / 14; g.lineTo(cx + Math.cos(t * 1.6) * rr, cy + Math.sin(t * 1.6) * rr); } g.stroke();
    };
    for (const [x, z, rad] of [[-22.1, -12.6, 0.38], [-22.0, -10.9, 0.34], [-20.4, -5.4, 0.4], [-18.3, -4.6, 0.36]]) hay(x, z, rad);
    for (const [x, z, f] of [[-21.9, -9.2, ['#ff8a5c', '#9be37a']], [-19.2, -3.4, ['#ff6f6f', '#9be37a']], [-17.8, -5.8, ['#ffe066', '#ff8a5c']]]) crate(x, z, 0.55, 0.38, f);
    for (const [x, z, rad] of [[-22.2, -7.6, 0.34], [-21.6, -4.2, 0.36], [-20.0, -2.8, 0.32], [-17.6, -3.0, 0.3], [-21.0, -6.3, 0.3], [-22.3, -13.6, 0.28], [-18.8, -6.4, 0.28]]) bed(x, z, rad, [pick(r, warm), pick(r, warm)]);
    // 10차: 밀밭 오른쪽 골목은 밀 이삭 모형에 가려 x -21.6 쪽이 드러난다 → 골목 줄 꽃무더기 · 헛간 앞마당 들꽃 · 클로버 더
    for (let z = -13.4; z < -6.6; z += 0.75) bed(-21.55 + (r() - 0.5) * 0.3, z, 0.3, [pick(r, warm), '#ffffff']);
    for (const [x, z] of [[-19.4, -4.9], [-18.2, -3.8], [-20.8, -3.6], [-19.0, -2.4], [-17.4, -4.2], [-20.3, -4.4]]) bed(x, z, 0.3, [pick(r, warm), pick(r, warm)]);
    for (let i = 0; i < 60; i++) { const x = X(-22 + r() * 5), y = Z(-6.5 + r() * 4.3); for (let k = 0; k < 3; k++) leaf(x + (r() - 0.5) * 7, y + (r() - 0.5) * 5, 2 + r() * 2, 'rgba(150,210,104,0.6)'); }
    speck(Math.round(W * H / 65), ['#ffffff', '#fff07a', '#ffb3c7', '#d9c6ff']); // 12차: 110 → 65
    edge(600, 0.85);
  } else if (id === 'homes') {
    // 이웃 마을 잔디: 집 여섯 채(ui/town.js: x 10.5 + 7.5k, z 10.2 · 16.8) 문 앞 디딤돌 · 마당 꽃무리 · 두 줄 사이 골목 디딤돌 · 클로버 · 둘레 꽃
    const brightLeaf = ['rgba(176,228,124,0.9)', 'rgba(190,236,138,0.9)', 'rgba(168,222,116,0.9)']; // 잔디 밝기 기준(193.2)을 지키게 밝은 잎만
    const stone = (x, y, rad) => { g.fillStyle = 'rgba(150,160,130,0.14)'; g.beginPath(); g.ellipse(x + 1.5, y + 1.2, rad, rad * 0.78, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = pick(r, ['#f1e7d6', '#e8dcc6', '#f6eee0']); g.beginPath(); g.ellipse(x, y, rad, rad * 0.78, r(), 0, Math.PI * 2); g.fill(); };
    for (let i = 0; i < 6; i++) {
      const hx = 10.5 + (i % 3) * 7.5, hz = 10.2 + ((i / 3) | 0) * 6.6;
      for (let k = 0; k < 3; k++) stone(X(hx - 0.7 + (k % 2 ? 0.12 : -0.12)), Z(hz + 1.95 + k * 0.3), 4.6);
      for (const sx of [-1, 1]) { // 마당 양쪽 꽃무리
        const cx = X(hx + sx * 2.2), cy = Z(hz + 2.1), col = pick(r, petal);
        for (let k = 0; k < 10; k++) leaf(cx + (r() - 0.5) * 18, cy + (r() - 0.5) * 10, 3 + r() * 2.5, pick(r, brightLeaf));
        for (let k = 0; k < 9; k++) flower(cx + (r() - 0.5) * 16, cy + (r() - 0.5) * 9, 2.4 + r(), col);
      }
    }
    for (let x = 8.2; x < 30.2; x += 0.62) stone(X(x), Z(13.55 + Math.sin(x * 0.9) * 0.12), 3.8 + r() * 1.2); // 두 줄 사이 골목
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H; for (let k = 0; k < 3; k++) leaf(x + (r() - 0.5) * 7, y + (r() - 0.5) * 5, 2 + r() * 2, 'rgba(184,232,132,0.55)'); }
    for (let i = 0; i < 240; i++) { const x = r() * W, y = r() * H; g.fillStyle = pick(r, petal); g.globalAlpha = 0.6 + r() * 0.3; g.beginPath(); g.arc(x, y, 1.3 + r() * 1.2, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    // 10차: 집과 집 사이 잔디(x 14.25 · 21.75 · 양 끝) 꽃무더기 — 밝은 잎만
    for (const x of [7.6, 14.25, 21.75, 29.4]) for (const z of [9.3, 11.4, 15.9, 18.0]) bed(x + (r() - 0.5) * 0.4, z + (r() - 0.5) * 0.3, 0.3, [pick(r, warm), '#ffffff'], brightLeaf);
    speck(Math.round(W * H / 90), ['#ffffff', '#fff07a', '#ffe4ec', '#fffbe0']); // 잔디 밝기를 지키게 밝은 점만
    edge(700, 0.85, brightLeaf);
  } else if (id === 'lot') {
    // 다진 흙 위: 수레바퀴 자국 두 줄(출입구 → 공사 자리)
    g.strokeStyle = 'rgba(176,140,96,0.42)'; g.lineWidth = 0.16 * PX; g.lineCap = 'round';
    for (const off of [-0.42, 0.42]) { g.beginPath(); g.moveTo(X(1 + off), Z(-2.2)); g.bezierCurveTo(X(1.6 + off), Z(-3.6), X(0.6 + off), Z(-4.8), X(1 + off), Z(-6.4)); g.stroke(); }
    // 모래 · 자갈 더미
    for (const [x, z, s] of [[3.7, -5.6, 0.75], [-1.9, -6.2, 0.6], [4.2, -2.9, 0.45]]) {
      blob(g, X(x + 0.12), Z(z - 0.1), s * 1.25 * PX, s * 1.0 * PX, 'rgba(150,118,80,A)', 0.3);
      blob(g, X(x), Z(z), s * PX, s * 0.8 * PX, 'rgba(246,226,180,A)', 0.95);
      for (let k = 0; k < 14; k++) { g.fillStyle = pick(r, ['#c4b294', '#e2d6c0', '#b7a585']); g.beginPath(); g.ellipse(X(x) + (r() - 0.5) * s * PX, Z(z) + (r() - 0.5) * s * 0.7 * PX, 1.6 + r() * 2, 1.2 + r() * 1.4, r(), 0, Math.PI * 2); g.fill(); }
    }
    // 흩어진 짚
    g.lineWidth = 1.6;
    grain(Math.round(W * H / 9), 'rgba(160,124,84,0.18)'); // 흙 알갱이
    for (let i = 0; i < 320; i++) { const x = r() * W, y = H * (0.25 + r() * 0.75), a = r() * 3.14, l = 4 + r() * 7; g.strokeStyle = pick(r, ['rgba(240,206,110,0.8)', 'rgba(226,186,92,0.75)', 'rgba(250,224,150,0.8)']); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    // 울타리 밑 풀 · 들꽃(흙 판이 잔디와 이어져 보이게)
    // 9차: 공사 자리 둘레 판자 더미 · 벽돌 더미(위에서 본 모습) · 울타리 밑 들꽃 무더기
    for (const [x, z, a] of [[-2.1, -3.0, 0.2], [3.2, -9.9, -0.3]]) { g.save(); g.translate(X(x), Z(z)); g.rotate(a); for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(110,84,60,0.18)'; g.fillRect(-15 + 1.5, -8 + k * 4 + 1.5, 30, 3.2); g.fillStyle = k % 2 ? '#e3b77f' : '#d6a56c'; g.fillRect(-15, -8 + k * 4, 30, 3.2); } g.restore(); }
    for (const [x, z] of [[-2.2, -10.6], [4.3, -7.6]]) for (let k = 0; k < 9; k++) { g.fillStyle = k % 3 ? '#e58f72' : '#f0a88c'; rrect(g, X(x) + (k % 3) * 6 - 9, Z(z) + ((k / 3) | 0) * 4 - 6, 5.4, 3.4, 0.8); g.fill(); }
    for (const [x, z] of [[-2.5, -2.4], [4.5, -2.4], [-2.5, -11.5], [4.5, -11.5], [0.2, -11.6], [-2.6, -7.0], [4.6, -4.8]]) bed(x, z, 0.32, [pick(r, warm), '#ffffff']);
    speck(Math.round(W * H / 60), ['#c4b294', '#efe4cc', '#b7a585', '#fff6dc', '#d9c08c'], 0.2);
    edge(700, 0.9);
    for (let i = 0; i < 40; i++) { const x = r() * W, y = H * (0.5 + r() * 0.5); leaf(x, y, 3 + r() * 3, 'rgba(150,204,104,0.6)'); }
  } else if (id === 'park') {
    // 10차 냥냥 공원 잔디: 연못(-13.5, 15.5 · 반지름 3.9 × 2.9) 밖에만 클로버 · 들꽃 무더기 · 밝은 꽃잎 점 · 둘레 꽃. 연못 물가는 꽃 띠
    const out = (x, z, m = 0.35) => ((x + 13.5) / (3.9 + m)) ** 2 + ((z - 15.5) / (2.9 + m)) ** 2 > 1;
    for (let i = 0; i < 120; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (!out(x, z)) continue; for (let k = 0; k < 3; k++) leaf(X(x) + (r() - 0.5) * 7, Z(z) + (r() - 0.5) * 5, 2 + r() * 2, 'rgba(170,222,120,0.55)'); }
    for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283, x = -13.5 + Math.cos(a) * 4.45, z = 15.5 + Math.sin(a) * 3.4; if (z < z1 - 0.3 && x > x0 + 0.3) bed(x, z, 0.24, [pick(r, warm), '#ffffff']); }
    for (let i = 0; i < 26; i++) { const x = x0 + 0.6 + r() * (x1 - x0 - 1.2), z = z0 + 0.6 + r() * (z1 - z0 - 1.2); if (out(x, z, 0.9)) bed(x, z, 0.28 + r() * 0.12, [pick(r, warm), pick(r, warm)]); }
    speck(Math.round(W * H / 100), ['#ffffff', '#fff07a', '#ffe4ec', '#d9c6ff']);
    edge(760, 0.85);
  }
  return c;
}
/** 꽃밭 그림 네 칸(256 × 128 씩, 2 × 2): 나무 테두리 · 흙 · 잎 덤불 · 꽃(잎 위로 빽빽하게). 테두리 밖은 투명(오려 냄) */
export const BED_STYLES = [['#ff9fb6', '#ffffff', '#ffc4d2'], ['#ffd34d', '#ffa64d', '#fff1a6'], ['#b9a2ff', '#ffffff', '#d8cbff'], ['#ff6f6f', '#ff9a8a', '#ffd0c4']];
function paintBeds(seed) {
  const CW = 256, CH = 128, c = canvas(CW * 2, CH * 2), g = c.getContext('2d'), r = rng(seed);
  BED_STYLES.forEach((cols, k) => {
    const ox = (k % 2) * CW, oy = Math.floor(k / 2) * CH, m = 8;
    g.save(); g.translate(ox, oy);
    rrect(g, m, m, CW - 2 * m, CH - 2 * m, 44); g.fillStyle = '#b78a5f'; g.fill();            // 나무 테두리
    rrect(g, m + 7, m + 7, CW - 2 * m - 14, CH - 2 * m - 14, 38); g.fillStyle = '#8f6244'; g.fill(); // 흙
    g.save(); rrect(g, m + 7, m + 7, CW - 2 * m - 14, CH - 2 * m - 14, 38); g.clip();
    for (let i = 0; i < 220; i++) { // 잎 덤불(흙이 거의 안 보이게)
      const x = 14 + r() * (CW - 28), y = 14 + r() * (CH - 28);
      g.fillStyle = pick(r, ['#6fae4f', '#82c060', '#5f9f45', '#77b857']); g.beginPath(); g.ellipse(x, y, 11 + r() * 8, 8 + r() * 5, r() * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 46; i++) { // 꽃
      const x = 22 + r() * (CW - 44), y = 20 + r() * (CH - 40), col = pick(r, cols), s = 6 + r() * 3.5;
      if (k === 3) { g.fillStyle = col; g.beginPath(); g.moveTo(x - s, y + s); g.lineTo(x - s, y - s * 0.6); g.lineTo(x - s * 0.3, y - s * 0.1); g.lineTo(x, y - s); g.lineTo(x + s * 0.3, y - s * 0.1); g.lineTo(x + s, y - s * 0.6); g.lineTo(x + s, y + s); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(x - s * 0.35, y - s * 0.1, s * 0.3, 0, Math.PI * 2); g.fill(); continue; }
      g.fillStyle = col; for (let p = 0; p < 5; p++) { const a = p * 1.2566 + r(); g.beginPath(); g.arc(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9, s * 0.72, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(x, y, s * 0.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    g.strokeStyle = 'rgba(255,240,215,0.45)'; g.lineWidth = 2; rrect(g, m + 2, m + 2, CW - 2 * m - 4, CH - 2 * m - 4, 42); g.stroke(); // 테두리 윗면 빛
    g.restore();
  });
  return c;
}

// ── 메시 ──
/** 평면 사각형 여러 개를 한 도형으로: q = { x0, z0, x1, z1, u0, v0, u1, v1, y } (u 는 x 방향, v 는 z 방향에 맞춘다 · rot 이면 u ↔ z) */
function quads(THREE, list) {
  const pos = [], uv = [], nor = [], idx = [];
  for (const q of list) {
    const b = pos.length / 3, y = q.y;
    const corners = [[q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]];
    const uvs = q.rot ? [[q.u0, q.v0], [q.u0, q.v1], [q.u1, q.v1], [q.u1, q.v0]] : [[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]];
    corners.forEach(([x, z], i) => { pos.push(x, y, z); nor.push(0, 1, 0); uv.push(uvs[i][0], 1 - uvs[i][1]); });
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
/** 둥근 모서리 사각형 판(누운 ShapeGeometry). UV = 마을 좌표(단위) → texture.repeat 로 무늬 크기를 정한다 */
function roundedPlate(THREE, [x0, z0, x1, z1], rad, y, hole) {
  const s = new THREE.Shape(), R = Math.min(rad, (x1 - x0) / 2, (z1 - z0) / 2);
  const rr = (p, a0, b0, a1, b1, r0) => { p.moveTo(a0 + r0, b0); p.lineTo(a1 - r0, b0); p.quadraticCurveTo(a1, b0, a1, b0 + r0); p.lineTo(a1, b1 - r0); p.quadraticCurveTo(a1, b1, a1 - r0, b1); p.lineTo(a0 + r0, b1); p.quadraticCurveTo(a0, b1, a0, b1 - r0); p.lineTo(a0, b0 + r0); p.quadraticCurveTo(a0, b0, a0 + r0, b0); };
  rr(s, x0, -z1, x1, -z0, R);
  if (hole) { const h = new THREE.Path(), [hx0, hz0, hx1, hz1] = hole; rr(h, hx0, -hz1, hx1, -hz0, Math.max(0.05, R - (hx0 - x0))); s.holes.push(h); }
  const g = new THREE.ShapeGeometry(s, 3);
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}

/**
 * 마을 지면을 짓는다.
 * @param THREE three.js 모듈
 * @param map 마을 데이터(data/town.js): { town?: TOWN(기본 GROUND_TOWN), zones: ZONES(또는 { id: rect }), nodes: NODES, roads: ROADS, roadW, roadX, roadZ, pond?: { x, z, rx, rz } }
 * @param opts.boxes 마을 상자 [x0, z0, x1, z1, y0, y1, 색] — 나무 그늘 · 건물 둘레 그림자 자리(collectGroundBoxes 로 장면에서 뽑거나 fixture)
 * @param opts.seed 무늬 시드(기본 14)
 * @returns {{ group: import('three').Group, tris: number, paths: object, dispose: () => void }}
 */
export function buildTownGround(THREE, map, { boxes = [], seed = 14 } = {}) {
  const group = new THREE.Group(); group.name = 'townGround';
  group.userData.dyn = true; // 마을 mergeStatic 이 건드리지 않게(이 안에서 재질별로 이미 한 도형)
  const disposables = [];
  const tex = (cv, rep = [1, 1], { clampV = false } = {}) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
    disposables.push(t); return t;
  };
  const lambert = (o) => { const m = new THREE.MeshLambertMaterial(o); disposables.push(m); return m; };
  const mesh = (geo, mat, name) => { disposables.push(geo); const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); return m; };
  const paths = groundPaths({ ...map, zones: map.zones });
  const hints = groundHintsFromBoxes(boxes);
  const E = GROUND_EXTENT, EW = E.x1 - E.x0, ED = E.z1 - E.z0;

  // 1) 땅 + 풀결
  const baseMap = tex(paintGroundMap(map, paths, hints, seed)); baseMap.wrapS = baseMap.wrapT = THREE.ClampToEdgeWrapping;
  mesh(quads(THREE, [{ x0: E.x0, z0: E.z0, x1: E.x1, z1: E.z1, u0: 0, v0: 0, u1: 1, v1: 1, y: GROUND_Y.base }]), lambert({ map: baseMap }), 'groundBase');
  const detail = mesh(quads(THREE, [{ x0: E.x0, z0: E.z0, x1: E.x1, z1: E.z1, u0: 0, v0: 0, u1: EW / 4, v1: ED / 4, y: GROUND_Y.detail }]),
    lambert({ map: tex(paintGrassDetail(seed + 1)), transparent: true, depthWrite: false }), 'groundDetail');
  detail.renderOrder = -1;
  // 1-1) 꽃밭 덮개(마을 잔디 전체 · 삼각형 2)
  const meadowMap = tex(paintMeadow(map, paths, hints, seed + 5)); meadowMap.wrapS = meadowMap.wrapT = THREE.ClampToEdgeWrapping;
  const meadow = mesh(quads(THREE, [{ x0: MEADOW.x0, z0: MEADOW.z0, x1: MEADOW.x1, z1: MEADOW.z1, u0: 0, v0: 0, u1: 1, v1: 1, y: GROUND_Y.meadow }]),
    lambert({ map: meadowMap, transparent: true, depthWrite: false }), 'groundMeadow');
  meadow.renderOrder = -0.5;

  // 2) 구역 바닥: 테두리 돌(둥근 고리) + 무늬 판
  for (const zn of zoneListOf(map.zones)) {
    const kind = GROUND_SURFACE[zn.id]; if (!kind) continue;
    const [x0, z0, x1, z1] = zn.rect, e = 0.22;
    mesh(roundedPlate(THREE, [x0, z0, x1, z1], 0.7, GROUND_Y.zoneEdge, [x0 + e, z0 + e, x1 - e, z1 - e]), lambert({ color: SURFACE_EDGE[kind] }), `zoneEdge_${zn.id}`);
    const t = tex(paintSurface(kind, seed + 10 + kind.length), [1 / SURFACE_TILE[kind], 1 / SURFACE_TILE[kind]]);
    mesh(roundedPlate(THREE, [x0 + e, z0 + e, x1 - e, z1 - e], 0.5, GROUND_Y.zone), lambert({ map: t }), `zone_${zn.id}`);
  }

  // 2-1) 포장 구역 꾸밈 판(12-15 4차 · 5차 "다음으로 성긴 구역"): 맨 바닥이 넓게 비어 보이던 정류장(돌판) · 확장 예정지(흙) · 분수 광장 · 문 앞 마당에 투명 그림 판 한 장씩(삼각형 2).
  //   글자 없이 화분 · 꽃 테두리 · 이끼 · 발자국 / 바퀴 자국 · 짚 · 모래 더미 · 울타리 밑 풀. 땅에 붙은 그림이라 아무것도 가리지 않는다
  //   네 구역 그림은 세로로 이어 붙인 한 장(구역 사이 4 px 투명 띠)에 그리고 한 도형(zoneDress, 사각형 하나씩)으로 그린다 → draw call 1
  {
    const tiles = zoneListOf(map.zones).filter((zn) => ZONE_DRESS[zn.id])
      .map((zn) => ({ zn, cv: paintZoneDress(zn.id, zn.rect, seed + 40 + zn.id.length) }));
    if (tiles.length) {
      const GAP = 4, AW = Math.max(...tiles.map((t) => t.cv.width)), AH = tiles.reduce((a, t) => a + t.cv.height + GAP, -GAP);
      const atlas = canvas(AW, AH), ag = atlas.getContext('2d'); let oy = 0; const qs = [];
      for (const { zn, cv } of tiles) {
        ag.drawImage(cv, 0, oy);
        const [x0, z0, x1, z1] = zn.rect;
        qs.push({ x0, z0, x1, z1, u0: 0.5 / AW, v0: (oy + 0.5) / AH, u1: (cv.width - 0.5) / AW, v1: (oy + cv.height - 0.5) / AH, y: ZONE_DRESS_Y[zn.id] ?? GROUND_Y.zone + 0.002 });
        oy += cv.height + GAP;
      }
      const dm = tex(atlas); dm.wrapS = dm.wrapT = THREE.ClampToEdgeWrapping;
      const dress = mesh(quads(THREE, qs), lambert({ map: dm, transparent: true, depthWrite: false }), 'zoneDress');
      dress.renderOrder = 0.5;
      dress.userData.zones = tiles.map((t) => t.zn.id);
    }
  }

  // 3) 길: 띠 하나 = 사각형 하나(u 는 길 방향 · 한 장 = 큰길 4 · 샛길 3.6 단위, v 는 폭 0 ~ 1)
  const strip = (s, y) => {
    const [x0, z0, x1, z1] = s.rect, len = s.axis === 'x' ? x1 - x0 : z1 - z0, U = len / (s.kind === 'cobble' ? 4 : 3.6);
    return s.axis === 'x' ? { x0, z0, x1, z1, u0: 0, v0: 0, u1: U, v1: 1, y } : { x0, z0, x1, z1, u0: 0, v0: 0, u1: U, v1: 1, y, rot: true };
  };
  const cutout = (cv) => lambert({ map: tex(cv, [1, 1], { clampV: true }), alphaTest: 0.5 });
  for (const kind of ['dirt', 'stone']) {
    const list = paths.side.filter((s) => s.kind === kind); if (!list.length) continue;
    mesh(quads(THREE, list.map((s) => strip(s, GROUND_Y.side))), cutout(kind === 'dirt' ? paintDirtStrip(seed + 20) : paintStoneStrip(seed + 21)), `path_${kind}`);
    // 끝 마감: 안쪽 끝(노드)에 둥근 판 — 길 끝이 칼로 자른 듯 보이지 않게
    const caps = list.map((s) => { const [x, z] = s.end, h = s.w * 0.62; return { x0: x - h, z0: z - h, x1: x + h, z1: z + h, u0: 0, v0: 0, u1: 1, v1: 1, y: GROUND_Y.cap }; });
    const capMap = tex(paintCap(kind, seed + 22)); capMap.wrapS = capMap.wrapT = THREE.ClampToEdgeWrapping;
    mesh(quads(THREE, caps), lambert({ map: capMap, alphaTest: 0.5 }), `pathCap_${kind}`);
  }
  if (paths.main.length) mesh(quads(THREE, paths.main.map((s) => strip(s, GROUND_Y.main))), lambert({ map: tex(paintMainStrip(seed + 30), [1, 1], { clampV: true }) }), 'roadMain');
  if (paths.patch.length) mesh(quads(THREE, paths.patch.map(([x0, z0, x1, z1]) => ({ x0, z0, x1, z1, u0: x0 / 4, v0: z0 / 4, u1: x1 / 4, v1: z1 / 4, y: GROUND_Y.patch }))), lambert({ map: tex(paintCobblePatch(seed + 31)) }), 'roadPatch');
  if (paths.zebra.length) mesh(quads(THREE, paths.zebra.map(([x0, z0, x1, z1]) => ({ x0, z0, x1, z1, u0: 0, v0: 0, u1: 1, v1: 1, y: GROUND_Y.zebra }))), lambert({ color: '#f7f0e2' }), 'roadZebra');

  // 4) 꽃밭: 누운 판(아틀라스 2 × 2 중 한 칸)
  if (GROUND_BEDS.length) {
    mesh(quads(THREE, GROUND_BEDS.map(([x, z, w, d, k]) => {
      const u0 = (k % 2) * 0.5, v0 = Math.floor(k / 2) * 0.5;
      return { x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2, u0, v0, u1: u0 + 0.5, v1: v0 + 0.5, y: GROUND_Y.bed };
    })), lambert({ map: (() => { const t = tex(paintBeds(seed + 40)); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })(), alphaTest: 0.5 }), 'flowerBeds');
  }

  // 5) 풀숲 · 꽃 · 풀포기 (InstancedMesh — 한 종류 한 번 그리기)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color(), e = new THREE.Euler();
  const inst = (geo, list, fn, name, color = '#ffffff') => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, lambert({ color, flatShading: true }), list.length);
    list.forEach((it, i) => { const c = fn(it, i); m.setMatrixAt(i, m4.compose(v.set(...c.p), q.setFromEuler(e.set(...(c.r || [0, 0, 0]))), s.set(...c.s))); m.setColorAt(i, col.set(c.c)); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.frustumCulled = false; m.name = name; disposables.push(geo); group.add(m); return m;
  };
  const r = rng(seed + 50);
  const bushCols = ['#7cbc5a', '#6cae50', '#89c766', '#74b656'];
  const bushes = [...GROUND_BUSHES, ...GROUND_FILL_BUSHES];
  const zt = (x, z) => ZONE_GROUND_THEME[themeZoneAt(map.zones, x, z)]; // 구역 테마(풀숲 · 풀포기 · 덤불 꽃 색)
  inst(new THREE.IcosahedronGeometry(1, 0), bushes, ([x, z, rad]) => ({ p: [x, rad * 0.62, z], s: [rad, rad * 0.72, rad], r: [0, r() * 3, 0], c: pick(r, zt(x, z)?.bush || bushCols) }), 'groundBushes');
  const flowers = bushes.filter((b) => b[3]).flatMap(([x, z, rad], i) => [0, 1, 2].map((k) => [x + Math.cos(k * 2.1 + i) * rad * 0.5, rad * (1.02 + (k % 2) * 0.1), z + Math.sin(k * 2.1 + i) * rad * 0.42,
    zt(x, z) ? MEADOW_COLORS[pick(r, zt(x, z).flowers)][0] : pick(r, ['#ff9db0', '#fff2a8', '#ffffff', '#cdb6ff'])]));
  // 꽃송이(7 cm 점)는 사면체(삼각형 4) — 이 거리에서 팔면체(8)와 구별되지 않아, 아낀 삼각형으로 이웃 마을에 나무 · 꽃무더기를 더 심었다(12-15 3차)
  inst(new THREE.TetrahedronGeometry(1, 0), flowers, ([x, y, z, c]) => ({ p: [x, y, z], s: [0.085, 0.07, 0.085], c }), 'groundBushFlowers');
  // 풀포기: 바깥으로 기운 가는 잎 세 장(열린 삼각뿔 = 잎 하나 3 삼각형)
  const blade = new THREE.ConeGeometry(0.05, 0.42, 3, 1, true); blade.translate(0, 0.21, 0);
  const tuftGeo = (() => {
    const parts = [0, 1, 2].map((k) => { const g = blade.clone(); g.rotateZ(0.32); g.rotateY(k * 2.094); return g; });
    const out = new THREE.BufferGeometry(), pos = [], nor = [];
    for (const g of parts) { const ng = g.toNonIndexed(); pos.push(...ng.attributes.position.array); nor.push(...ng.attributes.normal.array); ng.dispose(); g.dispose(); }
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  })();
  blade.dispose();
  inst(tuftGeo, [...GROUND_TUFTS, ...GROUND_FILL_TUFTS], ([x, z, k]) => ({ p: [x, 0, z], s: [k, k, k], r: [0, r() * 3, 0], c: pick(r, zt(x, z)?.tuft || ['#86c062', '#79b557', '#93ca6d']) }), 'groundTufts');

  // 꽃무더기(GROUND_FILL_FLOWERS): 풀포기 잎 셋 + 꽃송이 셋(구역 테마 꽃 색) — 한 무더기 삼각형 21
  inst(tuftGeo.clone(), GROUND_FILL_FLOWERS, ([x, z, k]) => ({ p: [x, 0, z], s: [k * 0.8, k * 0.8, k * 0.8], r: [0, r() * 3, 0], c: pick(r, ['#86c062', '#93ca6d']) }), 'groundFlowerLeaves');
  const heads = GROUND_FILL_FLOWERS.flatMap(([x, z, k], i) => { const col = MEADOW_COLORS[pick(r, themeAt(map.zones, x, z).flowers)][0];
    return [0, 1, 2].map((j) => [x + Math.cos(j * 2.09 + i) * 0.1 * k, (0.3 + (j % 2) * 0.08) * k, z + Math.sin(j * 2.09 + i) * 0.1 * k, col]); });
  inst(new THREE.TetrahedronGeometry(1, 0), heads, ([x, y, z, c]) => ({ p: [x, y, z], s: [0.08, 0.065, 0.08], c }), 'groundFlowerHeads');
  // 채움 나무(GROUND_FILL_TREES): 줄기 · 동그란 갓 두 인스턴스(나무 한 그루 = 삼각형 30). 갓 색은 구역 테마(tree), 구역 사이는 봄 연두 · 몇 그루는 꽃나무
  const T = FILL_TREE, treeCols = ['#86cf68', '#7cc463', '#94d36d', '#ffc4d6'];
  const trunk = new THREE.CylinderGeometry(T.trunkR * 0.8, T.trunkR, T.trunkH, 5, 1, true); trunk.translate(0, T.trunkH / 2, 0);
  inst(trunk, GROUND_FILL_TREES, ([x, z, k]) => ({ p: [x, 0, z], s: [k, k, k], c: '#b08460' }), 'groundTreeTrunks');
  inst(new THREE.IcosahedronGeometry(1, 0), GROUND_FILL_TREES, ([x, z, k], i) => ({ p: [x, T.crownY * k, z], s: [T.crownR * k, T.crownRy * k, T.crownR * k], r: [0, i * 0.7, 0],
    c: pick(r, zt(x, z)?.tree || treeCols) }), 'groundTreeCrowns');

  let tris = 0;
  group.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n * (o.isInstancedMesh ? o.count : 1); });
  return {
    group, tris, paths,
    dispose() { group.removeFromParent(); disposables.forEach((d) => d.dispose()); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); },
  };
}

/**
 * 마을 장면(합치기 mergeStatic 전)에서 지면 그림에 쓸 상자를 뽑는다: 나무 갓(초록 공) · 큰 건물 몸통.
 * 마을이 tree() · block() 으로 그린 메시의 월드 상자를 [x0, z0, x1, z1, y0, y1, 색] 으로 — fixture(town_village.json)와 같은 형식.
 */
export function collectGroundBoxes(THREE, root) {
  const out = [], b = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.material?.color) return;
    b.setFromObject(o);
    if (b.isEmpty()) return;
    out.push([b.min.x, b.min.z, b.max.x, b.max.z, b.min.y, b.max.y, '#' + o.material.color.getHexString()]);
  });
  return out;
}
