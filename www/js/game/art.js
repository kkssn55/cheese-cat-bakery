// 이미지 로딩 + 캔버스로 만드는 임시 아트(동물 손님, 코인, 액세서리).
import { HELPERS } from '../data/meta.js';
import { DESSERTS, DESSERT_DIR } from '../data/gpt_art2.js';
import { BREADS } from '../data/breads.js';
import { CUSTOMERS } from '../data/customers.js';
import { RIGS, rigSprite, openBakedWink, CREAM_FACE_EYES } from './puppet.js';
const CRITTER_EYES = RIGS.critter.eyes; // 동물 손님 눈 자리(3/4 얼굴) — 퍼펫 눈꺼풀과 같은 곳
import { loadGuestArt } from './guest_art.js';
import { loadStickers } from './stickers.js';
import { loadMyCatParts } from './mycat_compose.js';

export const LINE = '#96644a'; // 크레용 외곽선 색
// 12-16 GPT 손그림(tools/gpt_art_import.py): 크림 표정 9종 · 액세서리 그림 8종
export const CREAM_FACES = ['happy', 'joy', 'wink', 'surprised', 'sleepy', 'worried', 'love', 'tongue', 'calm'];
export const ACC_ART = ['ribbon_pink', 'ribbon_red', 'glasses', 'star_glasses', 'chef_hat', 'beret', 'bell'];
export const img = {};         // 이름 → Image/Canvas

/** 그림을 side × side 캔버스 가운데에 비율대로(남는 곳은 투명) */
function squareCanvas(im, side) {
  const c = document.createElement('canvas'); c.width = c.height = side;
  const k = side / Math.max(im.width, im.height), w = im.width * k, hh = im.height * k;
  c.getContext('2d').drawImage(im, (side - w) / 2, (side - hh) / 2, w, hh);
  return c;
}

function load(name, src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => { img[name] = im; resolve(); };
    im.onerror = () => reject(new Error('이미지 로드 실패: ' + src));
    im.src = src;
  });
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

export async function loadArt() {
  await Promise.all([
    ...['cheese', 'choco', 'milk', 'calico', 'cream'].map((n) => load(n, `assets/img/cats/${n}.png`)),
    // 치즈 pose_idle의 양 볼과 pose_joy의 발밑 원화를 잘라 사용한다.
    load('pet_blush', 'assets/img/pet/blush.webp'),
    load('pet_shadow', 'assets/img/pet/ground.webp'),
    ...CREAM_FACES.map((f) => load('cream_' + f, `assets/img/cats/cream_${f}.webp`)),
    ...ACC_ART.map((a) => load('acc_' + a, `assets/img/acc/acc_${a}.webp`)),
    load('logo_emblem', 'assets/img/logo/logo_emblem.webp'),
    // GPT 에셋 2차: 이웃 가게 배경 · 디저트(놀이) · 알바생 그림. 못 읽어도 게임은 지금 그림으로 간다
    ...[['interior', 'assets/img/ui/interior.webp'], ['shop_bg', 'assets/img/ui/shop_bg.webp'], ...DESSERTS.map((d) => ['ds_' + d.id, DESSERT_DIR + d.id + '.webp']),
      ...HELPERS.filter((d) => d.art).map((d) => [d.art, `assets/img/cats/${d.art}.webp`])].map(([n, s]) => load(n, s).catch(() => {})),
    // GPT 에셋 3차: 밤 이웃 가게 · 재료 손그림(창고 선반 · 오븐 러시)
    ...[['interior_night', 'assets/img/ui/interior_night.webp'], ...['flour', 'milk', 'egg'].map((k) => ['ingart_' + k, `assets/img/ingredients/${k}.webp`])]
      .map(([n, s]) => load(n, s).catch(() => {})),
    ...BREADS.map((b) => load(b.id, `assets/img/breads/${b.id}.png`)),
  ]);
  // 밀크 원본의 윙크(>)를 뜬 눈으로 고친 그림으로 바꾼다: 직원 모집 · 알바(라떼 · 베리) · 비밀 손님(달냥) · 포토카드가 모두 이 그림을 쓴다
  img.milk = await canvasImage(openBakedWink(img.milk, RIGS.milk.bakedWink));
  BREADS.forEach((b) => { img[b.id + '_sil'] = silhouette(img[b.id]); });
  // 동물 손님도 눈을 깜빡인다: 눈을 뺀 밑그림으로 눈꺼풀 조각을 뜬다
  CUSTOMERS.forEach((c) => { if (!c.base) img[c.id] = rigSprite(makeCritter(c), RIGS.critter, 0, { base: makeCritter(c, false) }); });
  // 파스텔 스티커 손님(data/customers.js sticker): 그림이 있으면 그 그림으로(코드 동물 그림은 못 읽었을 때만)
  const stk = await loadStickers(CUSTOMERS.filter((c) => c.sticker).map((c) => c.sticker));
  CUSTOMERS.forEach((c) => { if (c.sticker && stk[c.sticker]) img[c.id] = stk[c.sticker]; });
  await loadGuestArt(img); // 손님 파츠 시트(27~70): 반입된 손님만 그림을 바꾸거나 새로 온다. 없거나 깨지면 지금 그림 그대로
  img.coin = makeCoin();
  img.gem = makeGem();
  Object.assign(img, makeIcons());
  // 재료 손그림(GPT 3차)이 있으면 코드 그림 대신 — 정사각 캔버스에 가운데 맞춰(선반 칸 · toDataURL 그대로 쓰도록)
  for (const k of ['flour', 'milk', 'egg']) { const a = img['ingart_' + k]; if (a) img['ing_' + k] = squareCanvas(a, 128); }
  HELPERS.forEach((d) => {
    const a = d.art && img[d.art];
    if (a) { a.face = d.face; img['h_' + d.id] = a; } // 손그림 알바생: 퍼펫 없이 그림 그대로(뒤집어서 가는 쪽을 본다)
    else img['h_' + d.id] = rigSprite(tinted(img[d.base], d.tint, d.base !== 'choco'), RIGS[d.base]);
  });
  CUSTOMERS.forEach((c) => { if (c.base) img[c.id] = rigSprite(tinted(img[c.base], c.tint, c.base !== 'choco'), RIGS[c.base]); }); // 비밀 고양이
  // 직원 고양이: 원본 그림은 img.<이름>_src 로 남기고, 장면에는 퍼펫(레이어 분리본)을 쓴다
  img.cream = dressCream(img.cream); // 셰프 모자 · 방울 목걸이(액세서리 시트 그림)를 씌운 크림
  for (const n of ['milk', 'choco', 'calico', 'cream']) { img[n + '_src'] = img[n]; img[n + '_pup'] = rigSprite(img[n], RIGS[n], n === 'cream' ? CREAM_PAD : 0); }
  // 크림 표정: 뜬 눈 표정은 그 표정 그림의 눈 자리로 깜빡이고, 감은 눈 표정(^^ · 윙크 · 졸음)은 깜빡이지 않고 숨쉬기만(rig.shut)
  for (const f of CREAM_FACES) {
    const eyes = CREAM_FACE_EYES[f];
    img[`cream_${f}_pup`] = rigSprite(dressCream(img['cream_' + f]), eyes ? { ...RIGS.cream, eyes } : { ...RIGS.cream, eyes: [], glint: false, shut: true, look: RIGS.cream.eyes }, CREAM_PAD);
  }
  await loadMyCatParts(); // 나만의 고양이 파츠(assets/img/mycat/mycat.json). ready 가 비어 있으면 아무것도 안 읽는다 → 원화 치즈 그대로
  composeMyCat('none');
}

// 크림(310 × 320)에 셰프 모자 · 방울 목걸이를 씌운다. 모자가 머리 위로 올라가는 만큼 위에 CREAM_PAD 를 둔다(퍼펫 눈 자리도 그만큼 내린다)
const CREAM_PAD = 44;
function dressCream(src) {
  const [c, x] = canvas(src.width, src.height + CREAM_PAD);
  x.drawImage(src, 0, CREAM_PAD);
  stick('bell', 166, 206 + CREAM_PAD, 118)(x);
  stick('chef_hat', 166, 4 + CREAM_PAD, 124, 0.04)(x);
  return c;
}

// 손그림 액세서리 그림(acc_<이름>)을 (cx, cy) 가운데 · 폭 w · 기울기 rot 로 붙이는 그리기 함수
function stick(name, cx, cy, w, rot = 0) {
  return (x) => {
    const im = img['acc_' + name];
    if (!im) return;
    const h = w * im.height / im.width;
    x.save(); x.translate(cx, cy); x.rotate(rot); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore();
  };
}

// 캔버스 → <img> (src 가 있어야 하는 화면: 포토카드 · 직원 카드)
function canvasImage(c) {
  return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = c.toDataURL(); });
}

function silhouette(src) {
  const [c, x] = canvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#d9b99a';
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

// 재료 3종과 하트 아이콘 (64px)
function makeIcons() {
  const mk = (draw) => { const [c, x] = canvas(64, 64); x.lineWidth = 4; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = LINE; draw(x); return c; };
  const rrect = (x, l, t, w, h, r) => { x.beginPath(); x.roundRect(l, t, w, h, r); x.fill(); x.stroke(); };
  return {
    ing_flour: mk((x) => { // 밀가루 포대
      x.fillStyle = '#fff4dc'; rrect(x, 10, 14, 44, 44, 12);
      x.fillStyle = '#f3dcb0'; rrect(x, 16, 6, 32, 12, 5);
      x.fillStyle = '#e8b25a'; x.beginPath(); x.ellipse(32, 38, 5, 11, 0, 0, 7); x.fill();
      x.beginPath(); x.ellipse(24, 40, 4, 8, -0.5, 0, 7); x.fill(); x.beginPath(); x.ellipse(40, 40, 4, 8, 0.5, 0, 7); x.fill();
    }),
    ing_milk: mk((x) => { // 우유병
      x.fillStyle = '#ffffff'; rrect(x, 18, 20, 28, 38, 9);
      x.fillStyle = '#bcdcf5'; rrect(x, 23, 6, 18, 16, 5);
      x.fillStyle = '#d6ebfb'; x.beginPath(); x.roundRect(22, 34, 20, 14, 4); x.fill();
    }),
    ing_egg: mk((x) => { // 달걀
      x.fillStyle = '#fff7ea'; x.beginPath(); x.ellipse(32, 35, 19, 23, 0, 0, 7); x.fill(); x.stroke();
      x.fillStyle = '#ffe9c4'; x.beginPath(); x.ellipse(26, 27, 5, 7, -0.4, 0, 7); x.fill();
    }),
    heart: mk((x) => {
      x.fillStyle = '#ff8fa0'; x.strokeStyle = '#c0607c';
      x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(2, 34, 10, 8, 32, 22); x.bezierCurveTo(54, 8, 62, 34, 32, 54); x.fill(); x.stroke();
      x.fillStyle = '#ffd3db'; x.beginPath(); x.ellipse(22, 24, 5, 4, -0.6, 0, 7); x.fill();
    }),
  };
}

function makeGem() {
  const [c, x] = canvas(48, 48);
  x.lineWidth = 4; x.strokeStyle = '#c0607c'; x.fillStyle = '#ff9db5'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(24, 6); x.bezierCurveTo(44, 6, 44, 30, 38, 40); x.lineTo(10, 40); x.bezierCurveTo(4, 30, 4, 6, 24, 6); x.fill(); x.stroke();
  x.fillStyle = '#ffe3ea';
  x.beginPath(); x.ellipse(17, 18, 5, 7, 0.5, 0, 7); x.fill();
  return c;
}

// 색조/채도/명도를 돌려 다른 털색의 고양이를 만든다 (ctx.filter 는 구형 iOS 에서 못 써서 직접 계산)
// keepLine: 크레용 외곽선(따뜻한 갈색의 어두운 선)은 물들이지 않는다. 선까지 색이 바뀌면 그림이 떠 보인다
function tinted(src, { h = 0, s = 0, l = 0 }, keepLine = true) {
  const [c, x] = canvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn;
    let L = (mx + mn) / 2, H = 0, Sa = 0;
    const line = keepLine && L < 0.64 && r > g && g > b && (r - b) > 0.12 && (r - g) < 0.34; // 갈색 외곽선
    const blush = r > 0.9 && g > 0.55 && g < 0.8 && b > 0.5 && b < 0.82 && r - g > 0.12; // 볼터치 · 귀 안쪽 분홍은 그대로 둔다
    if (blush) continue;
    if (df > 0.03 && L < 0.93 && !line) { // 흰 부분과 무채색은 그대로
      Sa = df / (1 - Math.abs(2 * L - 1));
      H = mx === r ? ((g - b) / df) % 6 : mx === g ? (b - r) / df + 2 : (r - g) / df + 4;
      H = ((H * 60 + h) % 360 + 360) % 360;
      Sa = Math.max(0, Math.min(1, Sa * (1 + s)));
      L = Math.max(0, Math.min(1, L + l));
      const C = (1 - Math.abs(2 * L - 1)) * Sa, X = C * (1 - Math.abs((H / 60) % 2 - 1)), m = L - C / 2;
      const [R, G, B] = H < 60 ? [C, X, 0] : H < 120 ? [X, C, 0] : H < 180 ? [0, C, X] : H < 240 ? [0, X, C] : H < 300 ? [X, 0, C] : [C, 0, X];
      p[i] = (R + m) * 255; p[i + 1] = (G + m) * 255; p[i + 2] = (B + m) * 255;
    }
  }
  x.putImageData(d, 0, 0);
  return c;
}

function makeCoin() {
  const [c, x] = canvas(48, 48);
  x.lineWidth = 4; x.strokeStyle = '#c98a2b'; x.fillStyle = '#ffd45e';
  x.beginPath(); x.arc(24, 24, 19, 0, 7); x.fill(); x.stroke();
  x.fillStyle = '#fff3b8';
  x.beginPath(); x.arc(18, 17, 6, 0, 7); x.fill();
  return c;
}

const ell = (x, cx, cy, rx, ry, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 7); x.fill(); x.stroke(); };

// 동글동글한 동물 손님 (140 x 160). 정식 아트가 나오면 이미지로 교체.
// 동물 손님은 얼굴을 오른쪽으로 돌린 3/4 얼굴로 그린다(RIGS.critter.face = 1): 몸통 · 발 · 손은 그대로, 눈 · 볼 · 입 · 주둥이는 TURN 만큼,
// 귀 · 머리 깃은 그 절반쯤 오른쪽으로. 먼 쪽(오른쪽) 눈 · 볼은 덜 옮기고 작게 그려 좁아 보이게.
// 걸을 때 render.js actorScaleX 가 뒤집어 늘 가는 쪽을 본다 (예전엔 정면 대칭이라 어느 쪽으로 가도 앞만 봤다)
export const CRITTER_TURN = 11;
function makeCritter({ id, body, accent }, eyes = true) {
  const [c, x] = canvas(140, 160), T = CRITTER_TURN, mx = 70 + T, ex = T * 0.4; // mx: 돌린 얼굴의 가운데(입 · 주둥이), ex: 귀가 옮겨 가는 만큼
  x.lineWidth = 5; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = LINE;
  // 귀 (몸통 뒤)
  x.fillStyle = body;
  if (id === 'bunny') {
    ell(x, 48 + ex, 34, 13, 30, -0.15); ell(x, 92 + ex, 34, 12, 30, 0.15); // 귀도 머리와 같이 조금 돌아간다 (먼 귀는 조금 좁게)
    x.fillStyle = accent; x.strokeStyle = 'transparent';
    ell(x, 48 + ex, 36, 6, 19, -0.15); ell(x, 92 + ex, 36, 5.5, 19, 0.15);
    x.strokeStyle = LINE;
  } else if (id === 'bear') {
    ell(x, 34 + ex, 58, 16, 16); ell(x, 106 + ex, 58, 15, 16);
  } else if (id === 'pig') {
    x.fillStyle = accent;
    x.beginPath(); x.moveTo(26 + ex, 70); x.lineTo(30 + ex, 42); x.lineTo(54 + ex, 56); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(114 + ex, 70); x.lineTo(110 + ex, 42); x.lineTo(88 + ex, 56); x.closePath(); x.fill(); x.stroke();
  }
  // 발
  x.fillStyle = id === 'chick' ? accent : body;
  ell(x, 50, 149, 16, 8); ell(x, 90, 149, 16, 8);
  // 몸통
  x.fillStyle = body;
  ell(x, 70, 100, 56, 50);
  if (id === 'puppy') { // 늘어진 귀
    x.fillStyle = accent;
    ell(x, 22 + ex, 92, 13, 26, 0.25); ell(x, 118 + ex * 0.5, 92, 11, 26, -0.25); // 먼 귀는 머리 옆으로 조금만 보인다
  }
  if (id === 'chick') { // 머리 깃
    const hx = 70 + ex;
    x.beginPath(); x.moveTo(hx, 50); x.quadraticCurveTo(hx - 12, 34, hx - 4, 30); x.moveTo(hx, 50); x.quadraticCurveTo(hx + 10, 32, hx + 6, 28); x.stroke();
  }
  if (id === 'bear') { // 주둥이
    x.fillStyle = accent; x.strokeStyle = 'transparent';
    ell(x, mx, 104, 19, 15);
    x.strokeStyle = LINE;
  }
  // 얼굴 (돌린 쪽 = 오른쪽): 가까운 볼은 크게, 먼 볼은 작게
  x.fillStyle = '#f7a8a0'; x.strokeStyle = 'transparent';
  ell(x, 35 + T, 106, 11, 7); ell(x, 106 + T * 0.45, 106, 8, 6.5);
  if (eyes) { // 점눈 + 반짝임(왼쪽 위 큰 점 · 오른쪽 아래 작은 점): 멍해 보이지 않게 (RIGS.critter.eyes 와 같은 자리)
    x.fillStyle = '#6b4433';
    for (const [eyeX] of CRITTER_EYES) ell(x, eyeX, 92, 5.5, 5.5);
    x.fillStyle = '#fffdf6';
    for (const [eyeX] of CRITTER_EYES) { ell(x, eyeX - 1.9, 90, 1.9, 1.9); ell(x, eyeX + 1.9, 94, 0.9, 0.9); }
  }
  x.strokeStyle = LINE; x.lineWidth = 4;
  if (id === 'chick') {
    x.fillStyle = accent;
    x.beginPath(); x.moveTo(mx - 10, 98); x.lineTo(mx + 10, 98); x.lineTo(mx + 2, 110); x.closePath(); x.fill(); x.stroke();
  } else if (id === 'pig') {
    x.fillStyle = accent; ell(x, mx, 104, 13, 10);
    x.fillStyle = '#b86a75'; x.strokeStyle = 'transparent'; ell(x, mx - 5, 104, 2.5, 3.5); ell(x, mx + 5, 104, 2.3, 3.5);
    x.strokeStyle = LINE;
  } else {
    x.beginPath(); x.arc(mx - 6, 100, 6, 0.1, Math.PI - 0.1); x.stroke();
    x.beginPath(); x.arc(mx + 6, 100, 6, 0.1, Math.PI - 0.1); x.stroke();
  }
  // 손
  x.lineWidth = 5; x.fillStyle = id === 'chick' ? body : '#fffaf3';
  if (id === 'bear' || id === 'pig' || id === 'puppy') x.fillStyle = body;
  ell(x, 38, 128, 11, 10); ell(x, 102, 128, 11, 10);
  return c;
}

// ───────── 내 고양이 꾸미기 ─────────
// 좌표는 cheese.png(290x320) 기준. 위쪽 여백 PAD 를 두고 합성한다.
export const CAT_PAD = 30;
const drawAccessory = {
  none() {},
  flower(x) {
    x.fillStyle = '#fff'; x.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - 1.57;
      ell(x, 78 + Math.cos(a) * 15, 92 + Math.sin(a) * 15, 11, 11);
    }
    x.fillStyle = '#ffd45e'; ell(x, 78, 92, 9, 9);
  },
  // 12-16 손그림 시트 그림(코드로 그리던 선 · 도형 대신): 치즈 원화 좌표 — 리본은 왼쪽 귀 뿌리, 안경은 두 눈(RIGS.cheese.eyes) 위, 베레모는 모자 위
  glasses: stick('glasses', 135, 140, 150, 0.19),
  star_glasses: stick('star_glasses', 135, 138, 156, 0.19),
  ribbon: stick('ribbon_pink', 74, 90, 86, -0.5),
  ribbon_red: stick('ribbon_red', 74, 90, 86, -0.5),
  star(x) {
    x.fillStyle = '#ffd45e'; x.lineWidth = 4;
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - 1.57, r = i % 2 ? 9 : 20;
      x.lineTo(196 + Math.cos(a) * r, 70 + Math.sin(a) * r);
    }
    x.closePath(); x.fill(); x.stroke();
  },
  beret: stick('beret', 150, 24, 134, -0.1), // 딸기 베레모 (의상)
  crown(x) {
    x.fillStyle = '#ffd45e'; x.lineWidth = 4;
    x.save(); x.translate(168, 8); x.rotate(0.12);
    x.beginPath(); x.moveTo(-32, 12); x.lineTo(-36, -22); x.lineTo(-17, -6); x.lineTo(0, -30); x.lineTo(17, -6); x.lineTo(36, -22); x.lineTo(32, 12); x.closePath();
    x.fill(); x.stroke();
    x.fillStyle = '#f79aa8'; ell(x, 0, 0, 5, 5);
    x.restore();
  },
};

// 내 고양이 털색(data/coats.js)별 2D 그림: 치즈 손그림의 '털'만 다시 칠한다.
//  털 = 주황 계열(색상 14 ~ 40°, 채도 있음) 픽셀. 빵(가운데 아래 타원) · 효과선(RIGS.cheese.fx) · 외곽선 · 볼터치 · 스카프 · 흰 털은 그대로
//  삼색이: 흰 털 바탕 + 왼쪽 귀 · 이마 주황 얼룩(원래 색 그대로) + 오른쪽 귀 · 머리 짙은 갈색 얼룩, 꼬리는 주황
export const COAT_TINT = {
  milk: { s: -0.94, l: 0.22 },
  grey: { s: -0.9, l: -0.02 },
  choco: { s: -0.72, l: -0.44 },
  calico: { s: -0.94, l: 0.22 },
};
const BREAD = [105, 205, 50, 43];          // cheese.png 안 빵 타원 [x, y, 반지름 x, 반지름 y]
const KEEP = [BREAD, [228, 226, 50, 28], [175, 45, 74, 44]]; // 빵 · 스카프 · 모자(크레용 결에 주황 점이 섞여 있다)
const CALICO_KEEP = [[78, 100, 46, 36], [250, 272, 40, 34]]; // 주황 그대로: 왼쪽 귀 · 이마, 꼬리
const CALICO_DARK = [[205, 118, 42, 34]];  // 짙은 갈색 얼룩: 오른쪽 귀 · 머리
const coatCache = {};
let myCoat = 'cheese';
const inEll = (x, y, [cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
function hsl2rgb(H, Sa, L) {
  const C = (1 - Math.abs(2 * L - 1)) * Sa, X = C * (1 - Math.abs((H / 60) % 2 - 1)), m = L - C / 2;
  const [R, G, B] = H < 60 ? [C, X, 0] : H < 120 ? [X, C, 0] : H < 180 ? [0, C, X] : H < 240 ? [0, X, C] : H < 300 ? [X, 0, C] : [C, 0, X];
  return [(R + m) * 255, (G + m) * 255, (B + m) * 255];
}
function coatSprite(coat) {
  if (coat === 'cheese' || !COAT_TINT[coat]) return img.cheese;
  if (coatCache[coat]) return coatCache[coat];
  const src = img.cheese, [c, x] = canvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, W = c.width, fx = RIGS.cheese.fx || [];
  const tint = COAT_TINT[coat];
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const px = (i / 4) % W, py = (i / 4 / W) | 0;
    if (KEEP.some((e) => inEll(px, py, e)) || (py > 245 && px < 215) || fx.some(([rx, ry, rw, rh]) => px >= rx && px < rx + rw && py >= ry && py < ry + rh)) continue;
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn;
    let L = (mx + mn) / 2;
    if (df < 0.2 || L > 0.93 || mx !== r) continue;        // 크림색 털 · 흰 앞치마는 그대로
    const H = (((g - b) / df) % 6) * 60, Sa = df / (1 - Math.abs(2 * L - 1));
    if (H < 14 || H > 40 || Sa < 0.6) continue;            // 주황 털만 (볼터치 · 스카프는 더 빨갛고, 외곽선은 어둡다)
    if (L < 0.5) continue;                                   // 갈색 외곽선 · 크레용 가장자리
    if (coat === 'calico' && CALICO_KEEP.some((e) => inEll(px, py, e))) continue;
    let t = tint;
    if (coat === 'calico' && CALICO_DARK.some((e) => inEll(px, py, e))) t = { s: -0.45, l: -0.3 };
    const S2 = Math.max(0, Math.min(1, Sa * (1 + t.s))), L2 = Math.max(0, Math.min(1, L + t.l));
    [p[i], p[i + 1], p[i + 2]] = hsl2rgb(H, S2, L2);
  }
  x.putImageData(d, 0, 0);
  return (coatCache[coat] = c);
}

function myCatLayers(accessory, coat) {
  const src = coatSprite(coat);
  const [base, bx] = canvas(src.width, src.height + CAT_PAD);
  bx.drawImage(src, 0, CAT_PAD);
  // 액세서리는 따로 그려 둔다: 눈을 감을 때 안경이 눈꺼풀 아래로 묻히지 않게 퍼펫이 맨 위에 다시 얹는다
  const [over, ox] = canvas(base.width, base.height);
  ox.translate(0, CAT_PAD);
  ox.strokeStyle = LINE; ox.lineJoin = ox.lineCap = 'round';
  (drawAccessory[accessory] || drawAccessory.none)(ox);
  const [c, x] = canvas(base.width, base.height);
  x.drawImage(base, 0, 0); x.drawImage(over, 0, 0);
  return { c, base, over, has: drawAccessory[accessory] && accessory !== 'none' };
}
/** 털색 · 액세서리를 입힌 원화 한 장(게임 안 고양이는 바꾸지 않는다): 나만의 고양이 만들기 화면 · 자랑 카드 미리보기 */
export const previewMyCat = (accessory, coat = myCoat) => myCatLayers(accessory, coat || 'cheese').c;
// 나만의 고양이 파츠 모드(game/mycat_compose.js): fn() 이 스프라이트를 주면 원화 대신 그 그림을 쓴다(null 이면 원화)
let myCatOverride = null;
export function setMyCatOverride(fn) { myCatOverride = fn; }

/** 내 고양이 스프라이트(img.mycat)를 현재 액세서리 · 털색으로 다시 합성 (털색을 안 주면 마지막 털색) */
export function composeMyCat(accessory, coat = myCoat) {
  myCoat = coat || 'cheese';
  const custom = myCatOverride?.();
  if (custom) return (img.mycat = custom);
  const { c, base, over, has } = myCatLayers(accessory, myCoat);
  img.mycat = rigSprite(c, myCoat === 'choco' ? { ...RIGS.cheese, eyeShine: true, glint: false } : RIGS.cheese, CAT_PAD, has ? { base, over } : {});
  return img.mycat;
}
