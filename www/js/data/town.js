// 마을(탑뷰) 데이터와 순수 계산: 구역 · 길 · 카메라 투영 · 패닝 한계 · 탭/드래그 구분.
// 화면(ui/town.js)과 테스트가 같은 값을 쓴다. DOM · three.js 에 의존하지 않는다.
//
// 좌표: 땅은 XZ 평면(1 단위 ≈ 고양이 한 마리 폭). +X 는 동쪽(화면 오른쪽), +Z 는 남쪽(화면 아래), Y 는 높이.
// 가게 문은 남쪽(큰길)을 보고 있어서, 2D 베이커리 화면의 오른쪽 문으로 나가면 '문 앞 마당'에 선다.

// 섬의 실제 끝. 패닝과 렌더러가 같은 값을 쓴다.
export const PLATEAU = Object.freeze({ x0: -35, z0: -18, x1: 35, z1: 24, h: 2.4 });
export const TOWN = { x0: -32, x1: 32, z0: -22, z1: 22 };
// 12-15 아이소메트릭: 카메라를 45° 돌려(남동쪽 위) 땅이 마름모로 보이게, 35° 로 낮게 내려다봐 건물 정면 · 옆면이 함께 보인다
export const PITCH = (35 * Math.PI) / 180; // 내려다보는 각도 (90° = 완전한 탑뷰)
export const YAW = (45 * Math.PI) / 180;   // 카메라가 도는 각도: +X(동) 는 화면 오른쪽 아래, +Z(남) 는 왼쪽 아래
// 프레임이 늦을 때 손님이 벽을 건너뛰지 않게 보행 시간만 제한한다.
// 카메라 줌과 관성은 지난 시간 전체를 적분해 같은 시간 뒤 같은 자리에 온다.
const FRICTION = 6; // 초당 감속률
export function townFrame(previousMs, nowMs) {
  const elapsed = Math.max(0, (nowMs - previousMs) / 1000);
  return {
    dt: Math.min(.05, elapsed),
    follow: -Math.expm1(-7 * elapsed),
    decay: Math.exp(-FRICTION * elapsed),
    travel: -Math.expm1(-FRICTION * elapsed) / FRICTION,
  };
}

export const VIEW_UNITS = 22;              // 화면 세로에 들어오는 길이(단위)
export const ZOOM_MIN = 0.8, ZOOM_MAX = 2.6; // 핀치 · 휠 줌 범위
export const PAN_MARGIN = 3;               // 내 땅 끝에서 이만큼까지 화면 가운데를 밀 수 있다
export const TAP_SLOP = 9;                 // 이보다 적게 움직이고 (화면 px)
export const TAP_MS = 600;                 // 이보다 짧게 누르면 탭, 아니면 드래그/길게 누름
export const ROAD_Z = 3;                   // 큰길(동서) 중심선
export const ROAD_X = 3;                   // 남쪽 길(남북) 중심선
export const ROAD_W = 3;                   // 큰길 폭(곡선 길 그림 · 걷는 줄 · 놓기 금지 띠)

/**
 * 구역. rect = [x0, z0, x1, z1], at = 이름표/카메라가 맞추는 지점, gate = 길에서 들어오는 지점(ROADS 의 노드).
 * act: enter(가게 안으로) | panel(메뉴 창) | station(가게로 돌아가 설비 창) · unlock: data/goals.js 의 UNLOCK_AT 키
 */
export const ZONES = [
  { id: 'bakery', name: '치즈냥 베이커리', rect: [-15, -13, -4, -5], at: [-9.5, -8.5], gate: 'door', color: '#f6c98f',
    use: '우리 가게. 빵을 굽고 파는 곳이에요.', move: '손님은 큰길 → 문 앞 마당 → 문으로 들어와 계산대에 줄을 서요.',
    act: 'enter', label: '가게로 들어가기' },
  { id: 'front', name: '문 앞 마당', rect: [-15, -5, -4, 1], at: [-9.5, -2], gate: 'yard', color: '#f3dfc0',
    use: '입간판과 테라스 자리. 손님이 들어가기 전에 모이고, 빵을 산 손님이 쉬어 가요.', move: '큰길과 가게 문을 잇는 길목이에요.',
    act: 'panel', panel: 'dex', label: '손님 도감' },
  { id: 'lot', name: '확장 예정지', rect: [-3, -12, 5, -2], at: [1, -6.5], gate: 'lot', color: '#e6d2a8',
    use: '가게를 넓힐 빈터. 확장할수록 건물이 올라가요.', move: '공사 자재가 큰길에서 들어와요.',
    act: 'panel', panel: 'expand', unlock: 'expand', label: '가게 확장' },
  { id: 'plaza', name: '분수 광장', rect: [7, -14, 18, -1], at: [12.5, -7], gate: 'plaza', color: '#f1e4cf',
    use: '마을 한가운데. 출석 선물과 이벤트 소식이 열려요.', move: '손님들이 빵을 들고 분수 둘레를 돌며 쉬어요.',
    act: 'panel', panel: 'events', unlock: 'events', label: '선물 · 이벤트' },
  { id: 'shops', name: '상점가', rect: [20, -13, 31, -1], at: [25.5, -6.5], gate: 'shops', color: '#f5d9c9',
    use: '꽃집 · 잡화점 · 젤리 가게. 꾸미기 묶음과 젤리를 사요.', move: '큰길 동쪽 끝. 장을 본 손님이 베이커리로 건너와요.',
    act: 'panel', panel: 'shop', unlock: 'shop', label: '상점 가기' },
  { id: 'farm', name: '재료 농장', rect: [-31, -14, -17, -2], at: [-24, -8], gate: 'farm', color: '#d9e6a3',
    use: '밀밭과 풍차. 재료 창고로 밀가루가 들어오는 곳이에요.', move: '수레가 큰길 서쪽에서 가게 뒷문으로 다녀요.',
    act: 'station', station: 'pantry', label: '재료 창고 보기' },
  { id: 'station', name: '정류장', rect: [-31, 6, -21, 14], at: [-26, 9.5], gate: 'station', color: '#dfe3ee',
    use: '먼 동네 손님과 알바생이 버스에서 내려요.', move: '정류장 → 큰길 → 베이커리. 희귀 손님도 여기로 와요.',
    act: 'panel', panel: 'helpers', unlock: 'helpers', label: '알바생 모집' },
  { id: 'park', name: '냥냥 공원', rect: [-19, 7, 0, 20], at: [-9.5, 13.5], gate: 'park', color: '#bfe3a1',
    use: '연못과 놀이터. 미니게임을 하러 가요.', move: '빵을 산 손님이 남쪽 길로 내려와 벤치에서 먹어요.',
    act: 'panel', panel: 'mini', unlock: 'mini', label: '놀이 하러 가기' },
  { id: 'homes', name: '이웃 마을', rect: [7, 7, 31, 20], at: [18.5, 13.5], gate: 'homes', color: '#f4d6b8',
    use: '이웃 고양이들의 집. 놀러 가서 하트를 주고받아요.', move: '아침마다 집에서 나온 손님이 남쪽 길로 올라와요.',
    act: 'panel', panel: 'social', unlock: 'social', label: '이웃 만나기' },
];
export const zoneById = (id) => ZONES.find((z) => z.id === id);

/**
 * 큰길은 곧은 십자가 아니라 완만한 곡선(12-15 합격 기준 "곡선 길 · 광장"): 동서 큰길은 z = ROAD_Z 를 중심으로 물결,
 * 남쪽 길은 x = ROAD_X 를 중심으로 물결. 두 길은 교차 광장(ROAD_X, ROAD_Z)에서 만난다(그 자리에서 물결 = 0).
 * 땅 조각(data/town_plots.js PLOTS)은 큰길 띠(z 0 ~ 6 · x 0 ~ 6) 밖에 있다.
 */
export const ROAD_WAVE = { amp: 2.1, len: 40, southAmp: 1.5, southLen: 26 };
export const roadZAt = (x) => ROAD_Z + ROAD_WAVE.amp * Math.sin((2 * Math.PI * (x - ROAD_X)) / ROAD_WAVE.len);
export const southXAt = (z) => ROAD_X + ROAD_WAVE.southAmp * Math.sin((2 * Math.PI * (z - ROAD_Z)) / ROAD_WAVE.southLen);
/** (x, z) 가 큰길(동서 · 남쪽) 위인가. m = 더 띄울 여유 */
export const onMainRoad = (x, z, m = 0) => Math.abs(z - roadZAt(x)) < ROAD_W / 2 + m || (z > ROAD_Z && Math.abs(x - southXAt(z)) < ROAD_W / 2 + m);
/** 큰길 가운데 선(그림용): [[x, z] …] */
export const mainRoadLine = (x0 = TOWN.x0 - 4, x1 = TOWN.x1 + 4, step = 1) => { const o = []; for (let x = x0; x <= x1 + 1e-9; x += step) o.push([+x.toFixed(3), +roadZAt(x).toFixed(3)]); return o; };
export const southRoadLine = (z0 = ROAD_Z, z1 = TOWN.z1 + 3, step = 1) => { const o = []; for (let z = z0; z <= z1 + 1e-9; z += step) o.push([+southXAt(z).toFixed(3), +z.toFixed(3)]); return o; };

/** 길 그래프: 노드 좌표와 이어진 길. 손님은 이 길만 따라 걷는다. 큰길 노드는 곡선 위(사이사이 굽이 노드), 구역으로 드는 샛길은 한 번 굽는다 */
const MAIN_STOPS = [['west', -32.5], ['stationG', -26], ['farmG', -22], ['yardG', -9.5], ['lotG', 1], ['cross', ROAD_X], ['plazaG', 12.5], ['shopsG', 25.5], ['east', 32.5]];
const SOUTH_STOPS = [['cross', ROAD_Z], ['south', 13.5], ['southEnd', 22.5]];
/** 샛길: [길 노드, 구역 노드, 구역 노드 좌표, 굽이(옆으로 밀기)] */
export const SPURS = [['stationG', 'station', [-26, 8.6], 0.9], ['farmG', 'farm', [-22, -2.2], -0.8], ['yardG', 'yard', [-9.5, -1.2], 0], ['yard', 'door', [-9.5, -4.4], 0],
  ['lotG', 'lot', [1, -1.8], 0.7], ['plazaG', 'plaza', [12.5, -2.6], -0.8], ['shopsG', 'shops', [25.5, -2.2], 0.8], ['south', 'park', [-2.6, 13.5], 0.9], ['south', 'homes', [8.7, 13.5], -0.9]];
export const NODES = {};
export const ROADS = [];
/** 큰길(동서 · 남쪽) 노드 이름 */
export const MAIN_NODES = new Set();
{
  const chain = (stops, at, prefix) => {
    stops.forEach(([n, v]) => { NODES[n] ||= at(v); MAIN_NODES.add(n); });
    for (let i = 0; i < stops.length - 1; i++) {
      const [a, va] = stops[i], [b, vb] = stops[i + 1], k = Math.max(1, Math.ceil(Math.abs(vb - va) / 2.5));
      let prev = a;
      for (let j = 1; j < k; j++) { const n = `${prefix}${a}_${j}`; NODES[n] = at(va + ((vb - va) * j) / k); MAIN_NODES.add(n); ROADS.push([prev, n]); prev = n; }
      ROADS.push([prev, b]);
    }
  };
  chain(MAIN_STOPS, (x) => [x, +roadZAt(x).toFixed(3)], 'm_');
  chain(SOUTH_STOPS, (z) => [+southXAt(z).toFixed(3), z], 's_');
  for (const [g, n, at, bend] of SPURS) {
    NODES[n] = at;
    const [gx, gz] = NODES[g], mid = `${n}_bend`, dx = at[0] - gx, dz = at[1] - gz, L = Math.hypot(dx, dz) || 1;
    if (!bend) { ROADS.push([g, n]); continue; }
    NODES[mid] = [+(gx + dx / 2 - (dz / L) * bend).toFixed(3), +(gz + dz / 2 + (dx / L) * bend).toFixed(3)];
    ROADS.push([g, mid], [mid, n]);
  }
}
/** 손님이 나타나는 곳(마을 밖 · 집 · 정류장)과 빵을 산 뒤 가는 곳 */
export const ORIGINS = ['west', 'east', 'southEnd', 'station', 'homes', 'homes', 'shops'];
export const LEISURE = ['plaza', 'plaza', 'park', 'park', 'homes', 'station', 'east', 'yard'];

const ADJ = (() => {
  const adj = Object.fromEntries(Object.keys(NODES).map((k) => [k, []]));
  for (const [a, b] of ROADS) { adj[a].push(b); adj[b].push(a); }
  return adj;
})();

/** a → b 로 가는 노드 이름 목록 (너비 우선: 길이 트리라서 곧 유일한 경로) */
export function route(a, b) {
  const prev = { [a]: null }, q = [a];
  while (q.length) {
    const n = q.shift();
    if (n === b) break;
    for (const m of ADJ[n]) if (!(m in prev)) { prev[m] = n; q.push(m); }
  }
  if (!(b in prev)) return [];
  const out = [];
  for (let n = b; n != null; n = prev[n]) out.unshift(n);
  return out;
}
export const routeLength = (names) => names.slice(1).reduce((s, n, i) => s + Math.hypot(NODES[n][0] - NODES[names[i]][0], NODES[n][1] - NODES[names[i]][1]), 0);

/** (x, z) 가 속한 구역 (없으면 null) */
export function zoneAt(x, z) {
  return ZONES.find(({ rect: [x0, z0, x1, z1] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1) || null;
}

// ───────── 카메라 (직교 투영, 남쪽 위에서 PITCH 각도로 내려다본다) ─────────
/** 화면 크기(w, h) 에서 1 단위가 몇 px 인지 */
export function viewSpan(w, h, zoom = 1, pitch = PITCH) {
  const ppu = (h / VIEW_UNITS) * zoom;
  return { ppu, vw: w / ppu, vd: h / (ppu * Math.sin(pitch)) };
}
const CY = Math.cos(YAW), SY = Math.sin(YAW);
/** 땅 위 변위(dx, dz) → 화면 가로 a · 화면 세로(땅 깊이) b 축 성분 */
export const toView = (dx, dz) => ({ a: dx * CY - dz * SY, b: dx * SY + dz * CY });
/** 땅 위 움직임(vx, vz) 의 화면 가로 성분(+ = 오른쪽) */
export const screenDX = (vx, vz) => toView(vx, vz).a;
/** 땅 위 진행 방향 dir(= atan2(ux, uz), ui/town.js 걷는 것) 의 화면 가로 성분(-1 ~ 1) */
export const screenSide = (dir) => screenDX(Math.sin(dir), Math.cos(dir));
/**
 * 걷는 스티커의 좌우 배율: 화면에서 가는 쪽 × 그림이 원래 보는 쪽(stickers.json face, 1 = 오른쪽 · -1 = 왼쪽) → 얼굴이 늘 가는 쪽을 본다.
 *  side = 화면 가로로 가는 빠르기(+ = 오른쪽 — ui/town.js 는 실제로 움직인 속도를 넣는다: 길 모퉁이에서 옆걸음 · 멈춰 자리 잡기까지 맞게)
 *  |side| 가 min 이하(거의 서 있거나 화면 세로로 걸음)면 보던 쪽(prevRight) 그대로 — 깜빡깜빡 뒤집히지 않게.
 */
export function walkerFlip(side, face = 1, prevRight = true, min = 0.2) {
  const right = Math.abs(side) > min ? side > 0 : prevRight;
  return { right, sx: (right ? 1 : -1) * (face < 0 ? -1 : 1) };
}
/** 화면 축 성분(a, b) → 땅 위 변위 */
export const fromView = (a, b) => ({ dx: a * CY + b * SY, dz: -a * SY + b * CY });

/** 회전된 직교 화면의 네 꼭짓점을 땅에 투영한다. 먼 쪽 모서리만 배경으로 남겨 외곽을 보면서도 길을 잃지 않게 한다. */
export function panLimits(w, h, zoom = 1, box = TOWN, margin = PAN_MARGIN) {
  const { vw, vd } = viewSpan(Math.max(w, 1), Math.max(h, 1), Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)));
  function axis(a, b, lo, hi, reach, coverage) {
    const inset = Math.min(reach * coverage, (hi - lo) * .42);
    const left = Math.max(a - margin, lo + inset), right = Math.min(b + margin, hi - inset);
    if (left <= right) return [left, right];
    // 양 끝 구역 하나만 소유하는 복원 세이브에서도 땅을 볼 수 있어야 한다.
    const center = Math.min(b + margin, Math.max(a - margin, (lo + hi) * .5));
    return [center, center];
  }
  const [x0, x1] = axis(box.x0, box.x1, PLATEAU.x0, PLATEAU.x1, (vw * CY + vd * SY) * .5, .66);
  const [z0, z1] = axis(box.z0, box.z1, PLATEAU.z0, PLATEAU.z1, (vw * SY + vd * CY) * .5, .53);
  return { x0, x1, z0, z1 };
}
export function clampPan(cx, cz, w, h, zoom = 1, box = TOWN, margin = PAN_MARGIN) {
  const { x0, x1, z0, z1 } = panLimits(w, h, zoom, box, margin);
  return { cx: Math.max(x0, Math.min(x1, cx)), cz: Math.max(z0, Math.min(z1, cz)) };
}

/** 핀치 줌: 두 손가락 거리 비율로 줌을 바꾸고, 손가락 가운데(mx, my) 아래 땅 지점(anchor)이 그대로 손가락 아래 남게 카메라를 옮긴다 */
export function pinchCam(cam, zoom0, d0, d, anchor, mx, my, w, h, box = TOWN, pitch = PITCH) {
  const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom0 * (d / Math.max(1, d0))));
  const { ppu } = viewSpan(w, h, zoom, pitch);
  const o = fromView((mx - w / 2) / ppu, (my - h / 2) / (ppu * Math.sin(pitch)));
  const c = clampPan(anchor.x - o.dx, anchor.z - o.dz, w, h, zoom, box);
  return { cx: c.cx, cz: c.cz, zoom };
}

/** 화면에서 (px, py) 만큼 끌었을 때 카메라 중심이 움직일 땅 변위 */
export function dragDelta(px, py, zoom, w, h, pitch = PITCH) {
  const { ppu } = viewSpan(w, h, zoom, pitch);
  return fromView(-px / ppu, -py / (ppu * Math.sin(pitch)));
}

/** 월드 (X, Y, Z) → 화면 px */
export function project(X, Y, Z, cam, w, h, pitch = PITCH) {
  const { ppu } = viewSpan(w, h, cam.zoom, pitch), v = toView(X - cam.cx, Z - cam.cz);
  return { x: w / 2 + v.a * ppu, y: h / 2 + (v.b * Math.sin(pitch) - Y * Math.cos(pitch)) * ppu };
}

/** 화면 px → 높이 Y 인 평면 위의 월드 (x, z) */
export function unproject(sx, sy, cam, w, h, Y = 0, pitch = PITCH) {
  const { ppu } = viewSpan(w, h, cam.zoom, pitch);
  const o = fromView((sx - w / 2) / ppu, ((sy - h / 2) / ppu + Y * Math.cos(pitch)) / Math.sin(pitch));
  return { x: cam.cx + o.dx, z: cam.cz + o.dz };
}

/** 카드를 놓을 두 쪽을 실제 카메라 한계까지 대입한다. 가장자리에 있는 정류장도 가리지 않는다. */
export function zoneFraming([x, z], zoom, { w, h, sl, sr, sb }, cardWidth, box) {
  const left = sl + 18, right = w - sr - 18;
  const y = (h - sb) * .54;
  function option(side, zoom) {
    const l = left + (side === 'left' ? cardWidth : 0);
    const r = right - (side === 'right' ? cardWidth : 0);
    const target = (l + r) / 2;
    const offset = unproject(target, y, { cx: 0, cz: 0, zoom }, w, h);
    const goal = { ...clampPan(x - offset.x, z - offset.z, w, h, zoom, box), zoom };
    const p = project(x, 0, z, goal, w, h);
    const inset = Math.min(p.x - l, r - p.x, p.y - 58, h - sb - p.y);
    return { side, goal, inset, error: Math.hypot(p.x - target, p.y - y) };
  }
  // 잠긴 땅은 패닝 범위 밖에 있을 수 있다. 선택 지점이 가려질 때만 한 단계씩 물러난다.
  for (let zoomTo = zoom; ; zoomTo = Math.max(ZOOM_MIN, zoomTo * .85)) {
    const a = option('left', zoomTo), b = option('right', zoomTo);
    const primary = a.error <= b.error + .5 ? a : b;
    const other = primary === a ? b : a;
    if (primary.inset >= 52) return primary;
    if (other.inset >= 52) return other;
    if (zoomTo <= ZOOM_MIN) return primary.inset >= other.inset ? primary : other;
  }
}

/** 카메라 위치(three.js): 바라보는 점(cx, 0, cz)에서 남동쪽 위로 D 만큼 */
export function cameraPos(cam, D = 120, pitch = PITCH) {
  return [cam.cx + SY * Math.cos(pitch) * D, Math.sin(pitch) * D, cam.cz + CY * Math.cos(pitch) * D];
}

/** 누른 뒤 (dx, dy) px 움직이고 ms 만에 뗐을 때 탭인가 */
export const isTap = (dx, dy, ms) => Math.hypot(dx, dy) <= TAP_SLOP && ms <= TAP_MS;

// HUD는 항상 화면 해상도다. 3D는 CSS 픽셀과 1:1로 시작해 실제 렌더 시간에 여유가 있을 때만
// 기기의 고밀도를 사용한다. 두 문턱 사이에서는 유지하여 이동 중 해상도 진동을 막는다.
export function townDensity(state, elapsed, dpr) {
  const max = Math.min(1.5, dpr || 1);
  const current = Math.min(max, state.density || 1);
  state.quickFrames = elapsed > 0 && elapsed <= 22 ? (state.quickFrames || 0) + 1 : 0;
  state.slowFrames = elapsed > 36 ? (state.slowFrames || 0) + 1 : 0;
  if (state.slowFrames >= 8) {
    state.quickFrames = state.slowFrames = 0;
    return Math.max(Math.min(1, max), current - 0.25);
  }
  if (state.quickFrames >= 30) {
    state.quickFrames = state.slowFrames = 0;
    return Math.min(max, current + 0.25);
  }
  return current;
}
