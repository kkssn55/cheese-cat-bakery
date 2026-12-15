// 마을 섬 윗면 그림(12-15 아이소메트릭 재설계): 섬 위 땅 전체를 캔버스 한 장에 그린다 → 판 하나(삼각형 2)에 붙인다.
// 직사각형 색 판 없이: 잔디 바탕(큰 얼룩 그라데이션 + 풀결) 위에 큰길(둥근 돌) · 교차 광장(원) · 구역 바닥(물결 테두리 둥근 모양 + 꽃 가장자리)
// · 곡선 길 · 연못 · 밀밭 · 꽃밭(불규칙 덩어리) · 그림자(해 반대 한 방향)를 그린다. 잠긴 땅은 짙은 들풀(위에 구름이 덮인다).
// 좌표는 땅 단위(data/town_plots.js PLATEAU 기준). 브라우저 전용(캔버스).
import { PLATEAU, PLOTS, PAINT, SHADOW_DIR } from '../data/town_plots.js';

export const PAINT_PX = 32; // 땅 1 단위 = 32 px (줌 1 화면 1 단위 ≈ 33 px)

function rng(seed) {
  let h = seed >>> 0 || 1;
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

/** 매끈한 닫힌/열린 곡선(캐트멀-롬 → 베지어) */
function smoothPath(g, pts, closed = false) {
  const n = pts.length, P = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.moveTo(...P(0));
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) g.closePath();
}

/** 물결 테두리 둥근 모양(초타원 + 잔물결): 가운데 (cx, cy) px, 반폭 rx · 반깊이 ry px */
function blobPts(r, cx, cy, rx, ry, wob = 0.07, n = 28, sharp = 4) {
  const ph = [r() * 6, r() * 6, r() * 6];
  return [...Array(n)].map((_, i) => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const k = 1 + wob * (Math.sin(a * 3 + ph[0]) * 0.6 + Math.sin(a * 5 + ph[1]) * 0.3 + Math.sin(a * 7 + ph[2]) * 0.2);
    const e = 2 / sharp; // 초타원: 모서리가 둥근 네모
    return [cx + Math.sign(c) * Math.abs(c) ** e * rx * k, cy + Math.sign(s) * Math.abs(s) ** e * ry * k];
  });
}

/** 큰길 가운데 선: 곧은 선분 대신 완만한 물결(진폭 ROAD_WAVE · 길이 22 단위 한 번) — 걷는 줄(가운데)은 길 폭 안에 남는다 */
export const ROAD_WAVE = 0.7;
export function wavyRoad(ax, az, bx, bz, step = 1) {
  const L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L, n = Math.max(2, Math.ceil(L / step));
  return [...Array(n + 1)].map((_, i) => { const t = i / n, w = Math.sin(t * L / 22 * Math.PI * 2 + 0.6) * ROAD_WAVE * Math.min(1, t * L / 3, (1 - t) * L / 3); return [ax + (bx - ax) * t + nx * w, az + (bz - az) * t + nz * w]; });
}

const GRASS = { base: '#bfe7a0', light: '#d2f2b2', dark: '#a9d98c', blade: ['#a6d685', '#b4e092', '#c9eea8', '#98cc79'] };
const WILD = { base: '#a3cf86', blade: ['#8fbf73', '#9dcb7f', '#b2d996'] };
const FLOWERS = [['#ffb3c6', '#fff'], ['#ffe08a', '#ffb870'], ['#c8b6ff', '#fff'], ['#ff9c9c', '#ffd0c4'], ['#a8dcff', '#fff']];
const SURF = {
  deck: { base: '#e7c69c', line: '#cfa577', edge: '#c49a70' },
  paving: { base: '#f3e6cf', line: '#dcc9a8', edge: '#d6c4a0' },
  brick: { base: '#f0cdb8', line: '#d9a68c', edge: '#d8a68c' },
  dirt: { base: '#e6d0a6', line: '#d4b98a', edge: '#ccb084' },
  slate: { base: '#d9dee8', line: '#bcc4d2', edge: '#b8c0cd' },
  stone: { base: '#efe3cc', line: '#d8c6a4', edge: '#cdb894' },
};

/**
 * @param map  { roads: [[ax, az, bx, bz, w, kind]] 큰길 · 샛길 선분, cross: [x, z, r] 교차 광장, owned: [구역 id], shadows: [[x, z, rx, rz]] 물체 바닥 }
 * @returns HTMLCanvasElement
 */
export function paintPlateau(map, seed = 1215) {
  const P = PLATEAU, PX = PAINT_PX, W = Math.round((P.x1 - P.x0) * PX), H = Math.round((P.z1 - P.z0) * PX);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), r = rng(seed);
  const X = (x) => (x - P.x0) * PX, Z = (z) => (z - P.z0) * PX;
  const owned = new Set(map.owned);
  const locked = Object.entries(PLOTS).filter(([id]) => !owned.has(id) && !(id === 'bakery' && owned.has('front'))).map(([, rc]) => rc);
  const inLocked = (x, z) => locked.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  const mine = (zone) => !zone || owned.has(zone);

  // 1) 잔디 바탕: 큰 얼룩으로 밝기 결(그라데이션), 잠긴 땅은 짙은 들풀
  g.fillStyle = GRASS.base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = r() * W, y = r() * H, rad = (3 + r() * 7) * PX, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const c = r() < 0.5 ? GRASS.light : GRASS.dark;
    gr.addColorStop(0, c + 'aa'); gr.addColorStop(1, c + '00'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (const [x0, z0, x1, z1] of locked) {
    const gr = g.createLinearGradient(0, Z(z0), 0, Z(z1)); gr.addColorStop(0, WILD.base); gr.addColorStop(1, '#9cc980');
    g.fillStyle = gr; g.beginPath(); smoothPath(g, blobPts(r, X((x0 + x1) / 2), Z((z0 + z1) / 2), (x1 - x0) * PX / 2 + 10, (z1 - z0) * PX / 2 + 10, 0.03, 32, 8), true); g.fill();
  }
  // 풀결: 짧은 잎 획 (잠긴 땅은 길고 짙게)
  g.lineCap = 'round';
  for (let i = 0; i < 26000; i++) {
    const x = r() * W, y = r() * H, wx = P.x0 + x / PX, wz = P.z0 + y / PX, wild = inLocked(wx, wz);
    g.strokeStyle = pick(r, wild ? WILD.blade : GRASS.blade); g.lineWidth = wild ? 2 : 1.5;
    const len = (wild ? 7 : 4) + r() * 4, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }

  // 2) 그림자(해 반대 한 방향, 동북동으로 길게) — 바닥 그림보다 먼저 깔면 길 위로 안 올라온다 → 나중에(맨 위) 옅게
  const shadows = () => {
    for (const [x, z, rx, rz, hgt = 2] of map.shadows || []) {
      const L = Math.min(2.2, hgt * 0.35), cx = X(x + SHADOW_DIR[0] * L * 0.6), cy = Z(z + SHADOW_DIR[1] * L * 0.6);
      const R = Math.max(rx, rz) * PX * 1.15 + L * PX * 0.4, gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
      gr.addColorStop(0, 'rgba(70,90,50,0.30)'); gr.addColorStop(0.6, 'rgba(70,90,50,0.16)'); gr.addColorStop(1, 'rgba(70,90,50,0)');
      g.fillStyle = gr; g.save(); g.translate(cx, cy); g.scale((rx * 1.1 + L * 0.5) / Math.max(rx, rz), (rz * 1.0 + L * 0.3) / Math.max(rx, rz)); g.translate(-cx, -cy);
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill(); g.restore();
    }
  };

  // 3) 꽃 가장자리: 선(점 목록)을 따라 꽃 점
  const flowerEdge = (pts, spread, dens = 1) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 7 * dens);
      for (let k = 0; k < n; k++) {
        const t = r(), x = ax + (bx - ax) * t + (r() - 0.5) * spread, y = ay + (by - ay) * t + (r() - 0.5) * spread;
        const [c1, c2] = pick(r, FLOWERS);
        g.fillStyle = '#8cc46c'; g.beginPath(); g.arc(x + 1.5, y + 2.5, 3, 0, 7); g.fill();
        g.fillStyle = r() < 0.7 ? c1 : c2; g.beginPath(); g.arc(x, y, 2.4 + r() * 1.6, 0, 7); g.fill();
      }
    }
  };
  const ring = (pts) => [...pts, pts[0]];

  // 4) 꽃밭(불규칙 덩어리): 내 땅 잔디 빈 곳에 — 물체 바닥 · 길 · 바닥 판을 비켜서
  const avoid = [...(map.shadows || []).map(([x, z, rx, rz]) => [x, z, Math.max(rx, rz) + 0.8]),
    ...PAINT.floors.filter(([z]) => mine(z)).map(([, , x, z, rx, rz]) => [x, z, Math.max(rx, rz) + 0.6]),
    ...PAINT.ponds.filter(([z]) => mine(z)).map(([, x, z, rx]) => [x, z, rx + 1.2])];
  const onRoad = (x, z) => (map.roads || []).some(([ax, az, bx, bz, w]) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < w / 2 + 0.9;
  }) || (map.cross && Math.hypot(x - map.cross[0], z - map.cross[1]) < map.cross[2] + 1)
    || PAINT.paths.some(([zone, , w, pts]) => mine(zone) && pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < w + 1.4))
    || PAINT.wheat.some(([zone, x0, z0, x1, z1]) => mine(zone) && x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1);
  for (const [id, [x0, z0, x1, z1]] of Object.entries(PLOTS)) {
    if (!owned.has(id)) continue;
    const n = Math.round((x1 - x0) * (z1 - z0) / 60); // 꽃밭은 적게 · 크게(흩뿌린 점처럼 보이지 않게)
    for (let i = 0; i < n; i++) {
      const x = x0 + 1 + r() * (x1 - x0 - 2), z = z0 + 1 + r() * (z1 - z0 - 2);
      if (onRoad(x, z) || avoid.some(([ax, az, ar]) => Math.hypot(ax - x, az - z) < ar)) continue;
      const rx = (1.8 + r() * 1.6) * PX, rz = rx * (0.5 + r() * 0.25), pal = [pick(r, FLOWERS), pick(r, FLOWERS)];
      const pts = blobPts(r, X(x), Z(z), rx, rz, 0.18, 20, 2);
      g.fillStyle = '#b3df92'; g.beginPath(); smoothPath(g, pts, true); g.fill(); // 덩어리 바탕(잎)
      g.save(); g.beginPath(); smoothPath(g, pts, true); g.clip();
      for (let k = 0; k < rx * rz / 10; k++) {
        const fx = X(x) + (r() - 0.5) * rx * 2, fy = Z(z) + (r() - 0.5) * rz * 2, [c1, c2] = pick(r, pal);
        g.fillStyle = '#7fb862'; g.beginPath(); g.arc(fx + 1, fy + 2, 2.6, 0, 7); g.fill();
        g.fillStyle = r() < 0.75 ? c1 : c2; g.beginPath(); g.arc(fx, fy, 2.2 + r() * 1.5, 0, 7); g.fill();
      }
      g.restore();
    }
  }

  // 4-2) 꽃 풀밭: 내 땅의 남은 잔디를 넓은 꽃 풀밭으로 덮는다(맨 잔디 구역당 15% 이하 — 12-15 합격 기준 g).
  //   색은 큰 얼룩(노이즈) 단위로 바뀌어 한 덩어리 풀밭처럼 보이고(점 흩뿌리기 아님), 건물 · 길 · 바닥 판 · 그림자 자리는 비켜서 그 둘레에 잔디 띠만 남긴다.
  //   길 · 바닥 판을 다 그린 뒤 부르므로 덮지 않는다(isBare: 그 자리 픽셀이 아직 잔디색인가).
  const meadowFill = () => {
    const img = g.getImageData(0, 0, W, H).data;
    const isGrass = (px, py) => { const i = (Math.round(py) * W + Math.round(px)) * 4, R = img[i], Gc = img[i + 1], B = img[i + 2]; return Gc > R + 18 && Gc > B + 30; };
    const pal = [[FLOWERS[0], FLOWERS[2]], [FLOWERS[1], FLOWERS[3]], [FLOWERS[4], FLOWERS[0]], [FLOWERS[2], FLOWERS[1]]];
    const nz = (x, z) => Math.sin(x * 0.21 + 1.3) + Math.sin(z * 0.27 + 0.4) + Math.sin((x + z) * 0.13 + 2.1);
    for (const [id, [x0, z0, x1, z1]] of Object.entries(PLOTS)) {
      if (!owned.has(id) && !(id === 'bakery' && owned.has('front'))) continue;
      for (let z = z0 + 0.4; z < z1 - 0.2; z += 0.42) for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.42) {
        const jx = x + (r() - 0.5) * 0.4, jz = z + (r() - 0.5) * 0.4;
        if (!isGrass(X(jx), Z(jz)) || (map.shadows || []).some(([ax, az, rx, rz]) => ((ax - jx) / (rx + 0.2)) ** 2 + ((az - jz) / (rz + 0.2)) ** 2 < 1)) continue; // 물체 바로 밑만 비운다(둘레 잔디 띠 없이)
        const k = nz(jx, jz), [c1, c2] = pal[Math.floor(((k + 3) / 6) * 3.999)];
        // 잎 덤불(아래) + 꽃 3 ~ 5 송이
        g.fillStyle = k > 0.8 ? '#9fd486' : '#aedd92'; g.beginPath(); g.ellipse(X(jx), Z(jz), 11 + r() * 4, 8 + r() * 3, 0, 0, 7); g.fill();
        for (let f = 0, n = 5 + Math.floor(r() * 3); f < n; f++) {
          const fx = X(jx) + (r() - 0.5) * 18, fy = Z(jz) + (r() - 0.5) * 13;
          g.fillStyle = '#7fb862'; g.beginPath(); g.arc(fx + 1, fy + 2, 2.6, 0, 7); g.fill();
          g.fillStyle = r() < 0.72 ? c1[0] : c2[0]; g.beginPath(); g.arc(fx, fy, 2.3 + r() * 1.6, 0, 7); g.fill();
          if (r() < 0.4) { g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(fx, fy, 0.9, 0, 7); g.fill(); }
        }
      }
    }
  };
  // 4-3) 잠긴 땅: 풀숲(가장자리 덤불 띠) + 옅은 안개 — 같은 그림 판(구름 스티커)을 되풀이하지 않고 땅마다 다른 모양으로 그린다
  const lockedHedge = () => {
    // 잠긴 땅 = 덤불숲 + 안개(색 판 아님): 땅 끝까지 덤불 뭉치가 빽빽이 겹치고, 그 위로 흰 안개가 흐른다.
    // 이웃한 잠긴 땅의 덤불이 서로 맞닿아 한 숲으로 이어져 네모 경계가 안 보인다.
    for (const [x0, z0, x1, z1] of locked) {
      const cx = X((x0 + x1) / 2), cy = Z((z0 + z1) / 2), rx = (x1 - x0) * PX / 2 + 12, ry = (z1 - z0) * PX / 2 + 12; // 이웃 덤불과 겹치게 조금 넘친다
      const edge = blobPts(r, cx, cy, rx, ry, 0.025, 40, 3.2);
      g.save(); g.beginPath(); smoothPath(g, edge, true); g.clip();
      g.fillStyle = '#9fcb84'; g.fillRect(cx - rx - 20, cy - ry - 20, rx * 2 + 40, ry * 2 + 40);
      const st = 24;
      for (let y = cy - ry - st; y < cy + ry + st; y += st * 0.8) for (let x = cx - rx - st; x < cx + rx + st; x += st) {
        const px = x + (r() - 0.5) * st * 0.9 + ((y / st) % 2) * st * 0.5, py = y + (r() - 0.5) * st * 0.6;
        const n = 0.5 + (Math.sin(px * 0.011 + 1.3) + Math.sin(py * 0.014 + 0.4) + Math.sin((px + py) * 0.007 + 2.1)) / 6, R = 11 + r() * 9 + n * 6;
        const col = n > 0.62 ? pick(r, ['#78b25e', '#6fa957']) : n > 0.35 ? pick(r, ['#8cc46f', '#86bf6a', '#93c978']) : pick(r, ['#a3d083', '#9bcc7c']);
        g.fillStyle = 'rgba(60,100,45,0.25)'; g.beginPath(); g.ellipse(px + 3, py + 5, R, R * 0.7, 0, 0, 7); g.fill();
        g.fillStyle = col; g.beginPath(); g.arc(px, py, R, 0, 7); g.arc(px + R * 0.7, py + R * 0.2, R * 0.7, 0, 7); g.fill();
        g.fillStyle = 'rgba(220,242,186,0.5)'; g.beginPath(); g.arc(px - R * 0.3, py - R * 0.35, R * 0.42, 0, 7); g.fill();
        if (r() < 0.12) { g.fillStyle = pick(r, FLOWERS)[0]; g.beginPath(); g.arc(px + (r() - 0.5) * R, py + (r() - 0.5) * R * 0.6, 2.8, 0, 7); g.fill(); }
      }
      // 안개: 땅 가운데에 흰 안개 뭉치 몇 개(모양 · 크기 제각각), 가장자리 덤불은 또렷하게
      for (let i = 0; i < 6; i++) {
        const x = cx + (r() - 0.5) * rx * 1.3, y = cy + (r() - 0.5) * ry * 1.3, R = (0.3 + r() * 0.35) * Math.min(rx, ry);
        const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(250,252,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, R * 1.4, R, 0, 0, 7); g.fill();
      }
      g.restore();
    }
  };

  // 5) 밀밭: 물결 가장자리 안에 황금 줄
  for (const [zone, x0, z0, x1, z1] of PAINT.wheat) {
    if (!mine(zone)) continue;
    const pts = blobPts(r, X((x0 + x1) / 2), Z((z0 + z1) / 2), (x1 - x0) * PX / 2, (z1 - z0) * PX / 2, 0.1, 32, 3); // 물결진 둥근 밭
    g.fillStyle = '#e9c862'; g.beginPath(); smoothPath(g, pts, true); g.fill();
    g.save(); g.beginPath(); smoothPath(g, pts, true); g.clip();
    for (let y = Z(z0); y < Z(z1); y += PX * 0.75) {
      g.fillStyle = '#d9b04a'; g.fillRect(X(x0) - 10, y, (x1 - x0) * PX + 20, PX * 0.22);
      for (let x = X(x0); x < X(x1); x += 5) { g.strokeStyle = r() < 0.5 ? '#f6dc84' : '#e2bd58'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + PX * 0.5); g.lineTo(x + (r() - 0.5) * 3, y + PX * 0.1); g.stroke(); }
    }
    g.restore();
    g.strokeStyle = '#c9a24c'; g.lineWidth = 4; g.beginPath(); smoothPath(g, pts, true); g.stroke();
    flowerEdge(ring(pts), 14, 0.6);
  }

  // 6) 구역 바닥: 물결 둥근 모양 + 결 무늬 + 테두리 + 꽃 가장자리
  for (const [zone, kind, cx, cz, rx, rz] of PAINT.floors) {
    if (!mine(zone)) continue;
    const S = SURF[kind], sharp = kind === 'paving' ? 2 : 3, pts = blobPts(r, X(cx), Z(cz), rx * PX, rz * PX, 0.09, 36, sharp); // 둥근 모양(직사각형 판 아님)
    g.fillStyle = S.edge; g.beginPath(); smoothPath(g, blobPts(rng(seed + cx * 7), X(cx), Z(cz), rx * PX + 7, rz * PX + 7, 0.09, 36, sharp), true); g.fill();
    g.fillStyle = S.base; g.beginPath(); smoothPath(g, pts, true); g.fill();
    g.save(); g.beginPath(); smoothPath(g, pts, true); g.clip();
    g.strokeStyle = S.line; g.lineWidth = 2;
    const x0 = X(cx - rx), x1 = X(cx + rx), y0 = Z(cz - rz), y1 = Z(cz + rz);
    if (kind === 'deck') for (let y = y0; y < y1; y += 18) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); for (let x = x0 + (y / 18 % 2) * 40; x < x1; x += 80) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 18); g.stroke(); } }
    else if (kind === 'brick') for (let y = y0; y < y1; y += 14) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); for (let x = x0 + ((y - y0) / 14 % 2) * 14; x < x1; x += 28) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 14); g.stroke(); } }
    else if (kind === 'paving') { // 둥근 판석: 가운데서 퍼지는 고리
      for (let rr = 26; rr < Math.max(rx, rz) * PX * 1.1; rr += 26) { g.beginPath(); g.ellipse(X(cx), Z(cz), rr, rr * rz / rx, 0, 0, 7); g.stroke(); for (let a = 0; a < 6.28; a += 30 / rr) { g.beginPath(); g.moveTo(X(cx) + Math.cos(a) * rr, Z(cz) + Math.sin(a) * rr * rz / rx); g.lineTo(X(cx) + Math.cos(a) * (rr + 26), Z(cz) + Math.sin(a) * (rr + 26) * rz / rx); g.stroke(); } }
    } else if (kind === 'slate') for (let y = y0; y < y1; y += 24) for (let x = x0 + (y / 24 % 2) * 18; x < x1; x += 36) { g.beginPath(); g.roundRect(x + 2, y + 2, 32, 20, 5); g.stroke(); }
    else for (let i = 0; i < (x1 - x0) * (y1 - y0) / 300; i++) { g.fillStyle = r() < 0.5 ? '#d8bf92' : '#efdcb6'; g.beginPath(); g.arc(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 1.5 + r() * 2.5, 0, 7); g.fill(); }
    g.restore();
    flowerEdge(ring(blobPts(rng(seed + cz * 13), X(cx), Z(cz), rx * PX + 16, rz * PX + 14, 0.09, 36, sharp)), 10, 0.9);
  }

  // 7) 연못
  for (const [zone, cx, cz, rx, rz] of PAINT.ponds) {
    if (!mine(zone)) continue;
    const shore = blobPts(r, X(cx), Z(cz), rx * PX + 12, rz * PX + 10, 0.08, 30, 2), water = blobPts(r, X(cx), Z(cz), rx * PX, rz * PX, 0.08, 30, 2);
    g.fillStyle = '#efe0bd'; g.beginPath(); smoothPath(g, shore, true); g.fill();
    const gr = g.createRadialGradient(X(cx), Z(cz), 4, X(cx), Z(cz), rx * PX); gr.addColorStop(0, '#7fc8ee'); gr.addColorStop(1, '#a9def6');
    g.fillStyle = gr; g.beginPath(); smoothPath(g, water, true); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = r() * 0.6; g.beginPath(); g.ellipse(X(cx + Math.cos(a) * rx * d), Z(cz + Math.sin(a) * rz * d), 14, 5, 0, 0, 3.14); g.stroke(); }
    for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = 0.55 + r() * 0.3; g.fillStyle = '#8fcf76'; g.beginPath(); g.arc(X(cx + Math.cos(a) * rx * d), Z(cz + Math.sin(a) * rz * d), 9, 0.4, 6.0); g.lineTo(X(cx + Math.cos(a) * rx * d), Z(cz + Math.sin(a) * rz * d)); g.fill(); }
    for (const [px, py] of shore) if (r() < 0.45) for (let k = 0; k < 4; k++) { g.strokeStyle = '#6fae58'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(px + k * 3, py); g.lineTo(px + k * 3 + (r() - 0.5) * 6, py - 14 - r() * 8); g.stroke(); }
    flowerEdge(ring(blobPts(r, X(cx), Z(cz), rx * PX + 22, rz * PX + 18, 0.08, 30, 2)), 12, 0.7);
  }

  // 8) 길: 큰길 · 샛길(둥근 돌 + 물결 가장자리 + 연석), 곡선 길(흙 · 돌)
  const stroke = (pts, w, kind) => {
    const S = SURF[kind] || SURF.stone;
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = S.edge; g.lineWidth = w * PX + 6; g.beginPath(); smoothPath(g, pts); g.stroke();
    g.strokeStyle = S.base; g.lineWidth = w * PX; g.beginPath(); smoothPath(g, pts); g.stroke();
  };
  const cobbleFill = (pts, w) => { // 길 안쪽에 둥근 돌
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
      for (let d = 0; d < L; d += 15) for (let o = -w * PX / 2 + 8; o < w * PX / 2 - 6; o += 15) {
        const x = ax + (bx - ax) * d / L + nx * o + (r() - 0.5) * 4, y = ay + (by - ay) * d / L + ny * o + (r() - 0.5) * 4;
        g.fillStyle = r() < 0.5 ? '#e6d6b8' : '#f2e6cf'; g.strokeStyle = '#d3c09c'; g.lineWidth = 1.2;
        g.beginPath(); g.ellipse(x, y, 6 + r() * 1.5, 5 + r() * 1.2, r() * 3, 0, 7); g.fill(); g.stroke();
      }
    }
  };
  for (const [zone, kind, w, pts] of PAINT.paths) {
    if (!mine(zone)) continue;
    const px = pts.map(([x, z]) => [X(x), Z(z)]);
    flowerEdge(px.map(([x, y]) => [x, y - w * PX * 0.75]), 8, 0.5); flowerEdge(px.map(([x, y]) => [x, y + w * PX * 0.75]), 8, 0.5);
    stroke(px, w, kind);
    if (kind === 'stone') for (let i = 0; i < px.length - 1; i++) for (let t = 0.2; t < 1; t += 0.4) { const x = px[i][0] + (px[i + 1][0] - px[i][0]) * t, y = px[i][1] + (px[i + 1][1] - px[i][1]) * t; g.fillStyle = '#f7efe0'; g.strokeStyle = '#d3c09c'; g.beginPath(); g.ellipse(x, y, 11, 8, r(), 0, 7); g.fill(); g.stroke(); }
  }
  for (const [ax, az, bx, bz, w, kind] of map.roads || []) {
    if (kind === 'cobble') { // 큰길: 완만한 곡선(ROAD_WAVE) · 연석 + 둥근 돌 + 양쪽 꽃 가장자리
      const pts = wavyRoad(ax, az, bx, bz).map(([x, z]) => [X(x), Z(z)]);
      const off = w * PX / 2 + 9, side = (k) => pts.map(([x, y], i) => { const [p, q] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [x - (q[1] - p[1]) / L * off * k, y + (q[0] - p[0]) / L * off * k]; });
      flowerEdge(side(1), 9, 1.1); flowerEdge(side(-1), 9, 1.1);
      g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#d9c8a6'; g.lineWidth = w * PX + 10; g.beginPath(); smoothPath(g, pts); g.stroke();
      g.strokeStyle = '#eadcc0'; g.lineWidth = w * PX; g.beginPath(); smoothPath(g, pts); g.stroke();
      cobbleFill(pts, w);
    } else stroke([[X(ax), Z(az)], [X(bx), Z(bz)]], w, kind);
  }
  if (map.cross) { // 교차 광장: 원형 판석 + 꽃 고리 무늬
    const [x, z, rad] = map.cross, cx = X(x), cy = Z(z), R = rad * PX;
    g.fillStyle = '#d9c8a6'; g.beginPath(); g.arc(cx, cy, R + 6, 0, 7); g.fill();
    g.fillStyle = '#f4e9d4'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.strokeStyle = '#ddcaa6'; g.lineWidth = 2;
    for (let rr = 22; rr < R; rr += 22) { g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.stroke(); for (let a = 0; a < 6.28; a += 26 / rr) { g.beginPath(); g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); g.lineTo(cx + Math.cos(a) * (rr + 22), cy + Math.sin(a) * (rr + 22)); g.stroke(); } }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.fillStyle = i % 2 ? '#ffc7d4' : '#ffe39a'; g.beginPath(); g.ellipse(cx + Math.cos(a) * R * 0.55, cy + Math.sin(a) * R * 0.55, 9, 6, a, 0, 7); g.fill(); }
    g.fillStyle = '#f2b8c6'; g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.fill();
  }
  meadowFill();
  lockedHedge();
  shadows();
  return cv;
}

/** 섬 옆면(흙 · 잔디 입술) 그림: 가로 반복 한 칸 */
export function paintCliff() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d'), r = rng(77);
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#c99a6b'); gr.addColorStop(1, '#a87a52');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  for (let y = 40; y < 128; y += 28) { g.fillStyle = 'rgba(120,80,50,.25)'; g.fillRect(0, y, 256, 5); }
  for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? '#d8ad80' : '#9a6c46'; g.beginPath(); g.ellipse(r() * 256, 30 + r() * 95, 5 + r() * 7, 3 + r() * 4, 0, 0, 7); g.fill(); }
  g.fillStyle = '#9fd27f'; g.fillRect(0, 0, 256, 16); // 잔디 입술
  for (let x = 0; x < 256; x += 10) { g.beginPath(); g.ellipse(x + 5, 16, 7, 6 + r() * 5, 0, 0, Math.PI); g.fill(); }
  return cv;
}
