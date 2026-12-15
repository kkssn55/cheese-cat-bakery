// 마을 섬 윗면 그림(12-15 아이소메트릭 재설계): 섬 위 땅 전체를 캔버스 한 장에 그린다 → 판 하나(삼각형 2)에 붙인다.
// 직사각형 색 판 없이: 잔디 바탕(큰 얼룩 그라데이션 + 풀결) 위에 꽃밭 · 클로버 · 허브 밭(빈 땅 채움, data/town_plots.js PAINT.meadows) · 밀밭 · 구역 바닥(물결 둥근 모양)
// · 연못 · 곡선 길(큰길 · 샛길 · 공원 둘레 길) · 교차 광장(원) · 그림자(해 반대 한 방향)를 그린다. 모양은 모두 data/town_plots.js blobShape 로 같은 값을 쓴다.
// 잠긴 땅(12-17 검수 '잠긴 땅이 넓은 빈 잔디'): map.preview 면 그 땅의 길 · 바닥 · 꽃밭도 다 그리고 맨 위를 안개로 덮는다(lockedHaze —
// 그 위에 선 미리보기 건물 · 나무는 game/town_haze.js 가 같은 안개 빛으로 흐리게). preview 가 없으면 예전처럼 덤불숲 + 안개(lockedHedge).
// 좌표는 땅 단위(data/town_plots.js PLATEAU 기준). 브라우저 전용(캔버스).
import { PLATEAU, PLOTS, PAINT, SHADOW_DIR, blobShape, floorShape, fieldShape, pondShape, meadowShape, isRoadside, inPoly } from '../data/town_plots.js';
import { HAZE_RGB, HAZE_MIX } from './town_haze.js';

export const PAINT_PX = 32; // 땅 1 단위 = 32 px (줌 1 화면 1 단위 ≈ 33 px)

function rng(seed) {
  let h = seed >>> 0 || 1;
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
/** 꽃밭 종류별 바탕 · 꽃 색 */
const MEADOW = {
  wildflower: { base: '#c9fb9d', dots: [['#ffb3c6', '#fff'], ['#ffe08a', '#ffb870'], ['#c8b6ff', '#fff'], ['#a8dcff', '#fff']], size: 2.4, dens: 1 },
  // 클로버 · 허브: 흰 점만으로는 줌 1 화면에서 빈 잔디로 보였다(12-16 검수) → 바탕 빛을 바꾸고 점을 크고 촘촘하게
  clover: { base: '#aeea8a', dots: [['#ffffff', '#ffe3ee']], size: 2.4, dens: 1.3, leaf: '#86c867' },
  lavender: { base: '#c8f99d', dots: [['#b49ae6', '#cdb6f5'], ['#a58ad9', '#d8c6fb']], size: 2.0, dens: 1.2, stalk: true },
  tulip: { base: '#caf99e', dots: [['#ff8fa8', '#ffd0dc'], ['#ffd36a', '#fff0b8'], ['#ff9c7a', '#ffd6c4']], size: 2.8, dens: 0.8, cup: true },
  herb: { base: '#d9f59a', dots: [['#fff27a', '#ffffff'], ['#ffd36a', '#fff6c8']], size: 2.2, dens: 1.1, leaf: '#93c46f' },
  daisy: { base: '#ccfd9e', dots: [['#ffffff', '#fff7c8']], size: 2.2, dens: 1, eye: '#ffd24a' },
};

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

const GRASS = { base: '#c8fa9c', light: '#d7fcb2', dark: '#b6ea8e', blade: ['#b4e98b', '#c1f098', '#d2f9aa', '#a9df83'] }; // 12-14 "잔디 밝게": 옛 한 색 땅(#bfe09a)보다 밝고 맑게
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
 * @param map  { roads: [{ pts: [[x, z]…], w, kind }] 큰길 · 샛길 곡선, cross: [x, z, r] 교차 광장, owned: [구역 id], shadows: [[x, z, rx, rz]] 물체 바닥 }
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
  const preview = !!map.preview; // 잠긴 땅 미리보기: 잠긴 땅도 그 땅 그림을 그리고 안개로 덮는다
  const mine = (zone) => preview || !zone || isRoadside(zone) || owned.has(zone); // 길가 띠는 누구 땅도 아니고 늘 보인다
  const wildAt = (x, z) => !preview && inLocked(x, z);

  // 1) 잔디 바탕: 큰 얼룩으로 밝기 결(그라데이션), 잠긴 땅은 짙은 들풀
  g.fillStyle = GRASS.base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = r() * W, y = r() * H, rad = (3 + r() * 7) * PX, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const c = r() < 0.5 ? GRASS.light : GRASS.dark;
    gr.addColorStop(0, c + 'aa'); gr.addColorStop(1, c + '00'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (const [x0, z0, x1, z1] of preview ? [] : locked) {
    const gr = g.createLinearGradient(0, Z(z0), 0, Z(z1)); gr.addColorStop(0, WILD.base); gr.addColorStop(1, '#9cc980');
    g.fillStyle = gr; g.beginPath(); smoothPath(g, blobPts(r, X((x0 + x1) / 2), Z((z0 + z1) / 2), (x1 - x0) * PX / 2 + 10, (z1 - z0) * PX / 2 + 10, 0.05, 32, 2.6), true); g.fill();
  }
  // 풀결: 짧은 잎 획 (잠긴 땅은 길고 짙게)
  g.lineCap = 'round';
  for (let i = 0; i < 26000; i++) {
    const x = r() * W, y = r() * H, wx = P.x0 + x / PX, wz = P.z0 + y / PX, wild = wildAt(wx, wz);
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

  // 4) 꽃밭 · 클로버 · 허브 밭: 빈 땅을 재서 채운 자리(data/town_design.js → PAINT.meadows), 내 땅만
  const px = (pts) => pts.map(([x, z]) => [X(x), Z(z)]);
  for (const m of PAINT.meadows) {
    if (!mine(m[0])) continue;
    const st = MEADOW[m[1]] || MEADOW.wildflower, pts = px(meadowShape(m)), mr = rng(m[6]);
    g.fillStyle = st.base; g.beginPath(); smoothPath(g, pts, true); g.fill();
    g.save(); g.beginPath(); smoothPath(g, pts, true); g.clip();
    const [, , cx, cz, rx, rz] = m, n = rx * rz * PX * PX / 14 * st.dens;
    for (let k = 0; k < n; k++) {
      const fx = X(cx) + (mr() - 0.5) * rx * 2 * PX, fy = Z(cz) + (mr() - 0.5) * rz * 2 * PX, [c1, c2] = pick(mr, st.dots), sz = st.size * (0.8 + mr() * 0.5);
      if (st.leaf) { g.fillStyle = st.leaf; g.beginPath(); g.ellipse(fx + 1.5, fy + 1.5, sz * 1.3, sz * 0.9, mr() * 3, 0, 7); g.fill(); }
      else if (st.stalk) { g.strokeStyle = '#86bd69'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(fx, fy + sz * 2.2); g.lineTo(fx, fy); g.stroke(); }
      else { g.fillStyle = '#7fb862'; g.beginPath(); g.arc(fx + 1, fy + 2, sz * 1.1, 0, 7); g.fill(); }
      g.fillStyle = mr() < 0.72 ? c1 : c2;
      if (st.cup) { g.beginPath(); g.ellipse(fx, fy, sz * 0.9, sz * 1.2, 0, 0, 7); g.fill(); }
      else if (st.stalk) { g.beginPath(); g.ellipse(fx, fy - sz * 0.4, sz * 0.7, sz * 1.3, 0, 0, 7); g.fill(); }
      else { g.beginPath(); g.arc(fx, fy, sz, 0, 7); g.fill(); }
      if (st.eye) { g.fillStyle = st.eye; g.beginPath(); g.arc(fx, fy, sz * 0.4, 0, 7); g.fill(); }
    }
    g.restore();
  }

  // 4-2) 꽃 풀밭: 내 땅의 남은 잔디를 넓은 꽃 풀밭으로 덮는다(맨 잔디 구역당 15% 이하 — 12-15 합격 기준 g).
  //   색은 큰 얼룩(노이즈) 단위로 바뀌어 한 덩어리 풀밭처럼 보이고(점 흩뿌리기 아님), 건물 · 길 · 바닥 판 · 그림자 자리는 비켜서 그 둘레에 잔디 띠만 남긴다.
  //   길 · 바닥 판을 다 그린 뒤 부르므로 덮지 않는다(isBare: 그 자리 픽셀이 아직 잔디색인가).
  const meadowFill = () => {
    const img = g.getImageData(0, 0, W, H).data;
    const isGrass = (px, py) => { const i = (Math.round(py) * W + Math.round(px)) * 4, R = img[i], Gc = img[i + 1], B = img[i + 2]; return Gc > R + 18 && Gc > B + 30; };
    const pal = [[FLOWERS[0], FLOWERS[2]], [FLOWERS[1], FLOWERS[3]], [FLOWERS[4], FLOWERS[0]], [FLOWERS[2], FLOWERS[1]]];
    const nz = (x, z) => Math.sin(x * 0.21 + 1.3) + Math.sin(z * 0.27 + 0.4) + Math.sin((x + z) * 0.13 + 2.1);
    // 꽃밭(PAINT.meadows) 안은 비운다 — 풀밭이 꽃밭까지 덮으면 꽃밭 · 빈 잔디가 똑같아 보인다(12-16 검수)
    const beds = PAINT.meadows.filter((m) => mine(m[0])).map((m) => { const p = meadowShape(m); return { p, x0: m[2] - m[4] * 1.3, x1: m[2] + m[4] * 1.3, z0: m[3] - m[5] * 1.3, z1: m[3] + m[5] * 1.3 }; });
    const inBed = (x, z) => beds.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly(b.p, x, z));
    // 땅 조각 직사각형 안만 채우면 조각 사이 틈(구역 경계 띠)이 맨 잔디 띠로 남는다(12-16 검수) → 섬 전체를 훑고 잠긴 땅만 뺀다
    {
      const [x0, z0, x1, z1] = [P.x0, P.z0, P.x1, P.z1];
      for (let z = z0 + 0.4; z < z1 - 0.2; z += 0.42) for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.42) {
        const jx = x + (r() - 0.5) * 0.4, jz = z + (r() - 0.5) * 0.4;
        if (wildAt(jx, jz) || inBed(jx, jz) || !isGrass(X(jx), Z(jz)) || (map.shadows || []).some(([ax, az, rx, rz]) => ((ax - jx) / (rx + 0.2)) ** 2 + ((az - jz) / (rz + 0.2)) ** 2 < 1)) continue; // 물체 바로 밑만 비운다(둘레 잔디 띠 없이)
        const k = nz(jx, jz), [c1, c2] = pal[Math.floor(((k + 3) / 6) * 3.999)];
        // 잎 덤불(아래) + 꽃 3 ~ 5 송이
        g.fillStyle = k > 0.8 ? '#bdf292' : '#cbf8a4'; g.beginPath(); g.ellipse(X(jx), Z(jz), 11 + r() * 4, 8 + r() * 3, 0, 0, 7); g.fill();
        for (let f = 0, n = 3 + Math.floor(r() * 2); f < n; f++) { // 풀밭은 성기게(꽃밭이 도드라지게)
          const fx = X(jx) + (r() - 0.5) * 18, fy = Z(jz) + (r() - 0.5) * 13;
          g.fillStyle = '#a8e083'; g.beginPath(); g.arc(fx + 1, fy + 2, 2.6, 0, 7); g.fill();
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

  // 4-4) 잠긴 땅 안개(미리보기): 잠긴 땅 모양 가면(이웃한 잠긴 땅끼리 겹쳐 한 덩어리 — 겹친 자리가 더 짙어지지 않게 불투명 가면 하나)을
  //   작은 캔버스(1/HZ)에 그려 키워 붙이면 가장자리가 1 단위쯤 부드럽게 번진다(ctx.filter 블러는 iOS 사파리에서 안 될 수 있다).
  //   가면 안에서 안개 짙기가 얼룩마다 다르다(짙은 흰 뭉치 · 옅은 틈) — 같은 그림 판 되풀이 없이 땅마다 다른 모양.
  const HAZE_BASE = 0.6; // 바탕 안개 = HAZE_MIX(물체 안개와 같은 세기), 가장자리 둑 · 안개 결은 그보다 짙게(최대 HAZE_MIX / HAZE_BASE)
  const lockedHaze = () => {
    if (!locked.length) return;
    const HZ = 12, mw = Math.ceil(W / HZ), mh = Math.ceil(H / HZ);
    const m = document.createElement('canvas'); m.width = mw; m.height = mh;
    const mg = m.getContext('2d'), [hr, hg, hb] = HAZE_RGB.map((v) => Math.round(v * 255));
    mg.scale(1 / HZ, 1 / HZ);
    const edges = locked.map(([x0, z0, x1, z1]) => blobPts(r, X((x0 + x1) / 2), Z((z0 + z1) / 2), (x1 - x0) * PX / 2 + 6, (z1 - z0) * PX / 2 + 6, 0.02, 44, 5));
    // 바탕 안개(조금 비침) — 이웃 땅끼리 한 덩어리
    mg.fillStyle = `rgba(${hr},${hg},${hb},${HAZE_BASE})`;
    mg.beginPath(); for (const e of edges) smoothPath(mg, e, true); mg.fill();
    mg.globalCompositeOperation = 'source-atop';
    // 가장자리 안개 둑: 땅 끝을 따라 짙은 흰 띠(안쪽으로 번진다) — 어디까지가 잠긴 땅인지 한눈에
    mg.strokeStyle = 'rgba(255,255,255,1)'; mg.lineJoin = 'round';
    for (const e of edges) { mg.lineWidth = 2.6 * PX; mg.beginPath(); smoothPath(mg, e, true); mg.stroke(); }
    // 흐르는 안개 결: 길고 얇은 흰 띠(바람 한 방향 — 해 그림자와 같은 동북동), 땅마다 다른 자리 · 길이
    const [ux, uz] = SHADOW_DIR, ang = Math.atan2(uz, ux);
    for (const [x0, z0, x1, z1] of locked) for (let i = 0, n = Math.max(2, Math.round((x1 - x0) * (z1 - z0) / 55)); i < n; i++) {
      const x = X(x0 + r() * (x1 - x0)), y = Z(z0 + r() * (z1 - z0)), L = (3 + r() * 5) * PX, T = (0.7 + r() * 0.8) * PX;
      mg.save(); mg.translate(x, y); mg.rotate(ang + (r() - 0.5) * 0.4); mg.scale(1, T / L);
      const gr = mg.createRadialGradient(0, 0, 0, 0, 0, L); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      mg.fillStyle = gr; mg.beginPath(); mg.arc(0, 0, L, 0, 7); mg.fill(); mg.restore();
    }
    // 옅은 틈: 땅 가운데 쪽 몇 곳은 미리보기가 더 비친다
    mg.globalCompositeOperation = 'destination-out';
    for (const [x0, z0, x1, z1] of locked) for (let i = 0, n = Math.max(1, Math.round((x1 - x0) * (z1 - z0) / 70)); i < n; i++) {
      const x = X(x0 + 2.5 + r() * (x1 - x0 - 5)), y = Z(z0 + 2.5 + r() * (z1 - z0 - 5)), R = (2 + r() * 2.5) * PX;
      const gr = mg.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      mg.fillStyle = gr; mg.beginPath(); mg.ellipse(x, y, R * 1.4, R, 0, 0, 7); mg.fill();
    }
    g.save(); g.globalAlpha = HAZE_MIX / HAZE_BASE; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(m, 0, 0, mw, mh, 0, 0, mw * HZ, mh * HZ); g.restore();
  };

  // 5) 밀밭: 물결 가장자리 안에 황금 줄
  for (const f of PAINT.wheat) {
    const [zone, fcx, fcz, frx, frz] = f, x0 = fcx - frx, x1 = fcx + frx, z0 = fcz - frz, z1 = fcz + frz;
    if (!mine(zone)) continue;
    const pts = px(fieldShape(f));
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
  for (const f of PAINT.floors) {
    const [zone, kind, cx, cz, rx, rz] = f;
    if (!mine(zone)) continue;
    const S = SURF[kind], pts = px(floorShape(f));
    g.fillStyle = S.edge; g.beginPath(); smoothPath(g, px(floorShape([zone, kind, cx, cz, rx + 0.22, rz + 0.22])), true); g.fill();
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
    flowerEdge(ring(px(floorShape([zone, kind, cx, cz, rx + 0.5, rz + 0.45]))), 10, 0.9);
  }

  // 7) 연못
  for (const pd of PAINT.ponds) {
    const [zone, cx, cz, rx, rz] = pd;
    if (!mine(zone)) continue;
    const shore = px(pondShape([zone, cx, cz, rx + 0.38, rz + 0.32])), water = px(pondShape(pd));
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
  const stroke = (pts, w, kind, closed = false) => {
    const S = SURF[kind] || SURF.stone;
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = S.edge; g.lineWidth = w * PX + 6; g.beginPath(); smoothPath(g, pts, closed); g.stroke();
    g.strokeStyle = S.base; g.lineWidth = w * PX; g.beginPath(); smoothPath(g, pts, closed); g.stroke();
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
  for (const [zone, kind, w, pts, closed] of PAINT.paths) {
    if (!mine(zone)) continue;
    const pp = px(pts);
    stroke(pp, w, kind, closed);
    if (kind === 'stone') for (let i = 0; i < pp.length - 1; i++) for (let t = 0.2; t < 1; t += 0.4) { const x = pp[i][0] + (pp[i + 1][0] - pp[i][0]) * t, y = pp[i][1] + (pp[i + 1][1] - pp[i][1]) * t; g.fillStyle = '#f7efe0'; g.strokeStyle = '#d3c09c'; g.beginPath(); g.ellipse(x, y, 11, 8, r(), 0, 7); g.fill(); g.stroke(); }
  }
  // 큰길 · 샛길: 곡선(점 목록을 매끈하게). 큰길은 연석 + 둥근 돌 + 양쪽 꽃 가장자리
  const offset = (pts, d) => pts.map(([x, y], i) => { const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(bx - ax, by - ay) || 1; return [x - ((by - ay) / L) * d, y + ((bx - ax) / L) * d]; });
  // 예전 선분 꼴 [ax, az, bx, bz, w, kind] 도 받는다(두 점짜리 곡선)
  const roadList = (map.roads || []).map((r) => (Array.isArray(r) ? { pts: [[r[0], r[1]], [r[2], r[3]]], w: r[4], kind: r[5] } : r));
  for (const { pts, w, kind } of roadList) {
    const pp = px(pts);
    if (kind === 'cobble') {
      flowerEdge(offset(pp, w * PX / 2 + 9), 9, 1.1); flowerEdge(offset(pp, -(w * PX / 2 + 9)), 9, 1.1);
      g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = '#d9c8a6'; g.lineWidth = w * PX + 10; g.beginPath(); smoothPath(g, pp); g.stroke();
      g.strokeStyle = '#eadcc0'; g.lineWidth = w * PX; g.beginPath(); smoothPath(g, pp); g.stroke();
      cobbleFill(pp, w);
    } else stroke(pp, w, kind);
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
  if (preview) { shadows(); lockedHaze(); } else { lockedHedge(); shadows(); }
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
