// 2.5D 퍼펫: 한 장짜리 고양이 그림을 레이어(몸 · 귀 · 꼬리 · 눈꺼풀)로 나눠 Live2D 처럼 움직인다.
//  - 숨쉬기(몸이 부풀었다 줄기) · 머리 흔들림(위로 갈수록 더 기울어지는 가로 띠 변형)
//  - 눈 깜빡임 / 눈 감기(쓰다듬을 때) · 꼬리 살랑
// 좌표는 원본 그림 픽셀. 새 고양이 그림을 넣을 때는 RIGS 에 눈 · 꼬리 · 목 위치만 적으면 된다.
export const RIGS = {
  // ears: 귀 조각 [x, y, w, h, 피벗x, 피벗y, 방향(-1 왼쪽 / 1 오른쪽)]. 모자 · 리본에 가린 귀는 넣지 않는다
  cheese: { eyes: [[101, 133, 9], [169, 146, 9]], neck: 172, ears: [[50, 52, 58, 58, 88, 108, -1]], tail: { x: 214, y: 232, w: 76, h: 88, px: 226, py: 276, under: 16 } }, // under: 꼬리 칸 위쪽에 걸친 스카프는 제자리에도 깔아 둔다
  choco:  { eyes: [[92, 108, 9], [169, 107, 9]],  neck: 150, ears: [[50, 22, 52, 52, 80, 72, -1]], tail: { x: 256, y: 158, w: 64, h: 82, px: 264, py: 226 }, eyeShine: true },
  milk:   { eyes: [[142, 107, 9]],                neck: 150, ears: [[88, 28, 52, 50, 115, 76, -1], [212, 30, 52, 50, 236, 78, 1]] },
  calico: { eyes: [[112, 98, 9], [180, 97, 9]],   neck: 138, ears: [[52, 8, 66, 62, 95, 68, -1], [172, 6, 66, 62, 200, 66, 1]], tail: { x: 264, y: 182, w: 56, h: 72, px: 270, py: 240 } },
};
const STRIPS = 24;
const LID_LW = 3.4; // 감은 눈 선 굵기(원본 px): 크레용 외곽선과 비슷하게

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// 눈 한 개의 레이어를 만든다.
//  - patch: 눈을 지운 털 조각. 눈 둘레의 털 무늬를 안쪽으로 접어 넣어(반사) 크레용 질감이 그대로 이어진다.
//  - ink: 눈동자 색(감은 눈 선에 쓴다), rd: 실제 눈동자 반지름
function eyeLayer(src, ex, ey, r, shine) {
  const W = src.width, H = src.height, d = src.data;
  const at = (px, py) => (Math.max(0, Math.min(H - 1, Math.round(py))) * W + Math.max(0, Math.min(W - 1, Math.round(px)))) * 4;
  const lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  // 눈동자 색 = 눈 안에서 가장 어두운 점들의 평균
  let dark = 255;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) dark = Math.min(dark, lum(at(ex + x, ey + y)));
  // 둘레 털 밝기(눈에서 조금 떨어진 고리)와 견주어 눈동자 범위를 잰다
  let ring = 0, rn = 0;
  for (let a = 0; a < 24; a++) { ring += lum(at(ex + Math.cos(a * 0.262) * (r + 5), ey + Math.sin(a * 0.262) * (r + 5))); rn++; }
  ring /= rn;
  const cut = dark + (ring - dark) * 0.55;
  let rd = 0, ink = [0, 0, 0], n = 0;
  if (ring - dark > 40) {
    for (let y = -r - 3; y <= r + 3; y++) for (let x = -r - 3; x <= r + 3; x++) {
      const i = at(ex + x, ey + y), q = Math.hypot(x, y);
      if (q <= r + 3 && lum(i) < cut) { rd = Math.max(rd, q); if (lum(i) < dark + 30) { ink[0] += d[i]; ink[1] += d[i + 1]; ink[2] += d[i + 2]; n++; } }
    }
  }
  rd = n ? Math.min(r, Math.max(4, rd * 0.86)) : r * 0.7;
  ink = n ? ink.map((v) => Math.round(v / n)) : [70, 42, 30];
  const ri = (n ? rd : r) + 3;           // 지울 반지름
  const rp = shine ? r + 4 : ri;       // 덮을 반지름(반짝이 눈은 흰자까지)
  const half = Math.ceil(rp + 2), size = half * 2 + 1;
  const [pc, pxx] = mk(size, size), out = pxx.createImageData(size, size), o = out.data;
  for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) {
    const q = Math.hypot(x, y);
    if (q > rp + 1) continue;
    let sx = ex + x, sy = ey + y;
    if (q < ri) { // 눈 안쪽: 바깥 고리를 안으로 접어 넣는다
      const m = (ri + (ri - q) * 0.75 + 0.5) / (q || 1);
      sx = ex + (q ? x : 1) * m; sy = ey + y * m;
    }
    const i = at(sx, sy), j = ((y + half) * size + (x + half)) * 4;
    o[j] = d[i]; o[j + 1] = d[i + 1]; o[j + 2] = d[i + 2];
    o[j + 3] = d[i + 3] * Math.max(0, Math.min(1, (rp - q) / 1.8 + 0.4)); // 가장자리는 부드럽게 섞는다
  }
  pxx.putImageData(out, 0, 0);
  // 접어 넣은 자국이 보이지 않게 가운데를 살짝 뭉갠다(자기 자신을 조금 어긋나게 겹쳐 그림)
  const [sc, sx2] = mk(size, size);
  sx2.drawImage(pc, 0, 0);
  sx2.globalAlpha = 0.35;
  for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sx2.drawImage(pc, ox, oy);
  sx2.globalAlpha = 1; sx2.globalCompositeOperation = 'destination-in'; sx2.drawImage(pc, 0, 0);
  return { patch: sc, half, rd, ink: `rgb(${ink.join(',')})` };
}

/**
 * 그림(im)에 리그를 붙인다: 꼬리를 떼어 낸 몸 레이어, 꼬리 레이어, 눈 레이어. dy = 위쪽 여백(액세서리용)
 * opt.base = 액세서리를 얹기 전 그림(눈 둘레 털을 여기서 뜬다), opt.over = 액세서리만 그린 레이어(감은 눈 위에 다시 얹는다)
 */
export function rigSprite(im, rig, dy = 0, opt = {}) {
  const [body, bx] = mk(im.width, im.height);
  bx.drawImage(opt.base || im, 0, 0);
  const src = bx.getImageData(0, 0, body.width, body.height);
  const eyes = rig.eyes.map(([ex, ey, r]) => ({ x: ex, y: ey + dy, r, ...eyeLayer(src, ex, ey + dy, r, rig.eyeShine) }));
  if (opt.base) { bx.clearRect(0, 0, body.width, body.height); bx.drawImage(im, 0, 0); }
  // 두 눈을 잇는 선의 기울기 = 얼굴 기울기. 감은 눈 선도 이만큼 기울인다
  const tilt = eyes.length > 1 ? Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x) : 0;
  // 검은 고양이처럼 털이 어두우면 눈이 묻힌다: 눈동자를 또렷하게 다시 그리고 반짝임을 넣는다
  if (rig.eyeShine) for (const e of eyes) drawShineEye(bx, e.x, e.y, e.r, 0);
  let tail = null;
  if (rig.tail) {
    const t = rig.tail, [tc, tx] = mk(t.w, t.h);
    tx.drawImage(body, t.x, t.y + dy, t.w, t.h, 0, 0, t.w, t.h);
    tail = tc;
    // 몸 레이어에서는 꼬리를 지우되, 붙는 자리(피벗 쪽 가장자리)는 조금 남겨 틈이 보이지 않게 한다
    bx.save(); bx.globalCompositeOperation = 'destination-out';
    const g = bx.createLinearGradient(t.x, 0, t.x + 16, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    bx.fillStyle = g; bx.fillRect(t.x, t.y + dy, t.w, t.h);
    bx.restore();
  }
  // 귀: 조각으로 떼어 내고, 몸에서는 지우되 머리에 붙는 아래쪽은 남겨 이음매가 보이지 않게 한다
  const earL = (rig.ears || []).map(([ex, ey, ew, eh, px, py, side]) => {
    const [ec, ecx] = mk(ew, eh);
    ecx.drawImage(body, ex, ey + dy, ew, eh, 0, 0, ew, eh);
    // 귀 조각과 몸의 구멍을 같은 타원(가장자리는 흐리게)으로 뜬다: 귀가 돌아가도 네모난 이음매가 보이지 않는다
    const oval = (c, cx, cy, op, inner, outer) => {
      c.save(); c.globalCompositeOperation = op;
      c.translate(cx, cy); c.scale(ew / 2, eh / 2);
      const g = c.createRadialGradient(0, 0, inner, 0, 0, outer);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.restore();
    };
    oval(ecx, ew / 2, eh / 2, 'destination-in', 0.82, 1);   // 조각: 가운데는 꽉 차고 가장자리만 흐리게
    oval(bx, ex + ew / 2, ey + dy + eh / 2, 'destination-out', 0.3, 0.7); // 구멍: 조각보다 작게 → 겹치는 곳이 비지 않는다
    return { img: ec, x: ex, y: ey + dy, w: ew, h: eh, px, py: py + dy, side };
  });
  body.rig = { ...rig, dy, earL, tailImg: tail, eyeL: eyes, tilt, over: opt.over || null, src: im };
  body.puppet = true;
  return body;
}

// 반짝이 눈(흰자 + 눈동자 + 하이라이트). c = 감긴 정도: 세로로 눌리며 닫힌다
function drawShineEye(x, ex, ey, r, c) {
  const sq = 1 - c;
  // 흰자는 얇은 테두리만: 눈동자는 원래 크기 그대로 작게, 큰 안구처럼 보이지 않게
  x.fillStyle = 'rgba(255,236,214,0.88)'; x.beginPath(); x.ellipse(ex, ey, r + 1.4, Math.max(0.01, (r + 1.6) * sq), 0, 0, 7); x.fill();
  x.fillStyle = '#2b1710'; x.beginPath(); x.ellipse(ex, ey + 0.5, r - 0.5, Math.max(0.01, (r + 0.5) * sq), 0, 0, 7); x.fill();
  if (sq > 0.45) {
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ex - 2.8, ey - 3.2 * sq, 2.8 * sq, 0, 7); x.fill();
    x.beginPath(); x.arc(ex + 2.6, ey + 2.6 * sq, 1.3 * sq, 0, 7); x.fill();
  }
}

const ease = (v) => v * v * (3 - 2 * v);
// 귀 쫑긋: 5~7초에 한 번, 0.3초 동안 두 번 턴다
function earTwitch(t, seed) {
  const T = 5.2 + (seed * 0.61) % 2, u = (t + seed * 2.7) % T;
  return u < 0.3 ? Math.sin((u / 0.3) * Math.PI * 2) * (1 - u / 0.3) : 0;
}
// 저절로 깜빡이는 눈: 빠르게 감고(0.07초) 잠깐 멈췄다가 천천히 뜬다. 세 번에 한 번은 두 번 연달아 깜빡인다.
function autoBlink(t, seed) {
  const T = 3.3 + (seed * 0.37) % 1.3, tt = t + seed * 1.9, u = tt % T, n = Math.floor(tt / T);
  const one = (v) => (v < 0 ? 0 : v < 0.07 ? v / 0.07 : v < 0.1 ? 1 : v < 0.24 ? 1 - (v - 0.1) / 0.14 : 0);
  return ease(Math.max(one(u), n % 3 === 2 ? one(u - 0.3) : 0));
}

/**
 * 퍼펫 그리기. (dx, dy, w, h) 는 drawImage 와 같은 목적지 사각형.
 * pose: { t 시간, sway 머리 기울임(-1~1), closed 눈 감김(0~1), smile 감은 눈 모양(0 = 졸린 ‿ … 1 = 웃는 ⌒),
 *         tail 꼬리 세기, breathe 숨 세기 }
 */
export function drawPuppet(x, im, dx, dy, w, h, pose = {}) {
  const rig = im.rig;
  if (!rig) return void x.drawImage(im, dx, dy, w, h);
  const k = w / im.width, t = pose.t || 0;
  const neck = rig.neck + rig.dy;
  const sway = (pose.sway || 0) * 9 + Math.sin(t * 1.3) * 1.6 * (pose.idle ?? 1); // 머리 꼭대기에서의 가로 이동(원본 px)
  const lean = (sy) => (sy >= neck ? 0 : sway * ((neck - sy) / neck) ** 1.2);
  const br = 1 + Math.sin(t * 2.1) * 0.012 * (pose.breathe ?? 1);

  x.save();
  x.translate(dx + w / 2, dy + h); x.scale(1 / br, br); x.translate(-(dx + w / 2), -(dy + h)); // 숨쉬기: 발을 기준으로

  if (rig.tailImg) { // 꼬리: 몸 뒤에서 피벗을 중심으로 살랑
    const tl = rig.tail, a = Math.sin(t * 2.4 + 1) * 0.1 * (pose.tail ?? 1);
    x.save();
    if (tl.under) x.drawImage(rig.tailImg, 0, 0, tl.w, tl.under, dx + tl.x * k, dy + (tl.y + rig.dy) * k, tl.w * k, tl.under * k); // 꼬리가 돌아가도 틈이 벌어지지 않게
    x.translate(dx + tl.px * k, dy + (tl.py + rig.dy) * k); x.rotate(a);
    x.drawImage(rig.tailImg, (tl.x - tl.px) * k, (tl.y - tl.py) * k, tl.w * k, tl.h * k);
    x.restore();
  }
  const sh = im.height / STRIPS; // 가로 띠로 나눠 위쪽일수록 더 민다
  const strips = (src, i0 = 0, i1 = STRIPS - 1) => {
    for (let i = i0; i <= i1; i++) {
      const sy = i * sh, off = lean(sy + sh / 2) * k, hh = sh + (i < STRIPS - 1 ? 1 : 0);
      x.drawImage(src, 0, sy, im.width, hh, dx + off, dy + sy * k, w, hh * k);
    }
  };
  strips(im);
  // 귀: 가끔 쫑긋(짧게 털기), 쓰다듬으면(pose.ears) 옆으로 눕는다. 머리와 같이 기울어진다
  for (const e of rig.earL || []) {
    const tw = earTwitch(t, (pose.seed || 0) + e.side), a = e.side * (tw * 0.16 + (pose.ears || 0) * 0.3);
    x.save();
    x.translate(dx + (e.px + lean(e.py)) * k, dy + e.py * k); x.rotate(a);
    x.drawImage(e.img, (e.x - e.px) * k, (e.y - e.py) * k, e.w * k, e.h * k);
    x.restore();
  }

  // 눈: 깜빡임(저절로) 과 감은 눈(쓰다듬는 동안 · 낮잠) 중 더 감긴 쪽
  const c = Math.max(Math.min(1, pose.closed || 0), pose.blink === false ? 0 : autoBlink(t, pose.seed || 0));
  if (c > 0.02) {
    const e = ease(c), a = Math.min(1, c / 0.16), smile = pose.smile ?? 0;
    let top = STRIPS, bot = 0;
    for (const eye of rig.eyeL) {
      const strip = Math.min(STRIPS - 1, Math.floor(eye.y / sh));
      top = Math.min(top, Math.floor((eye.y - eye.half) / sh)); bot = Math.max(bot, Math.floor((eye.y + eye.half) / sh));
      const cx = dx + (eye.x + lean((strip + 0.5) * sh)) * k, cy = dy + eye.y * k; // 눈이 놓인 띠와 똑같이 밀어 어긋나지 않게
      x.save();
      x.translate(cx, cy); x.scale(k, k);
      x.globalAlpha *= a;
      x.drawImage(eye.patch, -eye.half, -eye.half); // 뜬 눈을 털로 덮고
      x.rotate(rig.tilt);
      // 그 위에 눈을 다시 그린다: 동그란 눈동자가 납작해지며 옆으로 길어지고, 끝에서 휜 선(⌒ / ‿)이 된다
      const rd = eye.rd, half = 0.01 + e * rd * 1.3;
      const bend = e * rd * (smile * 1.15 - (1 - smile) * 0.4), yy = e * rd * (0.3 - smile * 0.15);
      const path = (s = 1) => { x.beginPath(); x.moveTo(-half * s, yy + bend * 0.45); x.quadraticCurveTo(0, yy - bend * 1.35, half * s, yy + bend * 0.45); };
      x.lineCap = x.lineJoin = 'round';
      if (rig.eyeShine) {
        const big = (eye.r + 1.6) * 2;
        x.strokeStyle = 'rgb(255,236,214)'; x.lineWidth = big + (LID_LW + 0.6 - big) * e; path(); x.stroke();
        const pw = (eye.r * 2) * (1 - e * 1.25);
        if (pw > 0.6) { x.strokeStyle = '#2b1710'; x.lineWidth = pw; path(0.7); x.stroke(); }
        if (c < 0.4) { x.fillStyle = '#fff'; x.beginPath(); x.arc(-2.8, -3.2 * (1 - e), 2.8 * (1 - e * 1.6), 0, 7); x.fill(); }
      } else {
        x.strokeStyle = eye.ink; x.lineWidth = rd * 2 + (LID_LW - rd * 2) * e; path(); x.stroke();
      }
      x.restore();
    }
    if (rig.over) strips(rig.over, Math.max(0, top), Math.min(STRIPS - 1, bot)); // 안경처럼 눈 위에 걸친 액세서리는 다시 얹는다
  }
  x.restore();
}
