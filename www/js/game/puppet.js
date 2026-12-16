// 2.5D 퍼펫: 한 장짜리 고양이 그림을 레이어(몸 · 귀 · 꼬리 · 눈꺼풀)로 나눠 Live2D 처럼 움직인다.
//  - 숨쉬기(몸이 부풀었다 줄기) · 머리 흔들림(위로 갈수록 더 기울어지는 가로 띠 변형)
//  - 눈 깜빡임 / 눈 감기(쓰다듬을 때) · 꼬리 살랑
// 좌표는 원본 그림 픽셀. 새 고양이 그림을 넣을 때는 RIGS 에 눈 · 꼬리 · 목 위치만 적으면 된다.
export const RIGS = {
  // face: 원본 그림이 바라보는 쪽(-1 왼쪽 · 1 오른쪽). 걷는 방향(a.dir)으로 얼굴이 향하게 뒤집을 때 쓴다 (render.js actorScaleX)
  //  → 그림의 눈 가운데가 몸통(불투명 픽셀) 무게중심보다 어느 쪽에 있는지와 같아야 한다 (스모크 테스트가 그림에서 잰다)
  // glint: 크레용 점눈 위에 작은 반짝임(하이라이트)을 얹어 멍해 보이지 않게 한다 (감으면 눈꺼풀 조각이 함께 덮는다)
  // ears: 귀 조각 [x, y, w, h, 피벗x, 피벗y, 방향(-1 왼쪽 / 1 오른쪽), 윤곽?]. 모자 · 리본에 가린 귀는 넣지 않는다
  //  윤곽(원본 px 좌표 [x0,y0, x1,y1, …]) 이 있으면 그 다각형이 귀, 없으면 칸에 꼭 맞는 타원 중 피벗 위쪽이 귀 (earLayer)
  //  윤곽은 바깥(배경) 쪽으로 넉넉히: 귀의 흰 테두리가 몸에 한 줄이라도 남으면 귀가 움직일 때 그 줄이 잔상(두 번째 윤곽)으로 보인다
  // fx: 그림에 같이 그려진 효과선(!) 칸 [x, y, w, h]. 귀 마스크에서 빼서 귀와 함께 움직이지 않게 한다 (귀 파츠와 효과선이 겹쳐 두 겹으로 보이지 않게)
  // 치즈 귀: 오른쪽 귀는 모자 아래라 왼쪽 귀만. 옆의 노란 효과선 · 모자 챙은 넣지 않는다. 아래 변(119,92 → 43,112)이 머리와 만나는 귀뿌리
  cheese: { face: -1, glint: true, eyes: [[101, 133, 9], [169, 146, 9]], neck: 172, fx: [[0, 38, 53, 42], [0, 70, 41, 42]],
    ears: [[43, 45, 78, 68, 82, 102, -1, [43, 112, 45, 104, 48, 96, 50, 88, 54, 80, 58, 71, 64, 62, 72, 53, 81, 47, 90, 45, 97, 50, 103, 58, 109, 64, 114, 69, 118, 76, 120, 84, 119, 92]]], tail: { x: 214, y: 232, w: 76, h: 88, px: 226, py: 276, under: 16 } }, // under: 꼬리 칸 위쪽에 걸친 스카프는 제자리에도 깔아 둔다
  choco:  { face: -1, eyes: [[92, 108, 9], [169, 107, 9]],  neck: 150, ears: [[50, 22, 52, 52, 80, 72, -1]], tail: { x: 256, y: 158, w: 64, h: 82, px: 264, py: 226 }, eyeShine: true },
  // 밀크 원본은 오른눈이 윙크(>)로 그려져 있다 → 불러올 때 털로 덮고 왼눈을 옮겨 그려 두 눈을 뜬 얼굴로 만든다(openBakedWink).
  // 윙크는 이제 가끔만(WINK_P) 깜빡임 대신 나온다
  milk:   { face: 1, glint: true, eyes: [[142, 107, 9], [216, 107, 9]], neck: 150, fx: [[272, 40, 45, 60]], ears: [[88, 28, 52, 50, 115, 76, -1], [212, 30, 52, 50, 236, 78, 1]],
    bakedWink: { erase: [203, 92, 27, 26], fur: [-34, -22], copy: [142, 108.5], to: [216, 107], r: 10 } },
  calico: { face: -1, glint: true, eyes: [[112, 98, 9], [180, 97, 9]],   neck: 138, ears: [[52, 8, 66, 62, 95, 68, -1], [172, 6, 66, 62, 200, 66, 1]], tail: { x: 264, y: 182, w: 56, h: 72, px: 270, py: 240 } },
  // 코드로 그린 동물 손님(art.js makeCritter, 140x160): 얼굴을 오른쪽으로 돌린 3/4 그림(CRITTER_TURN 11px — 가까운 눈 49→60, 먼 눈 91→99).
  // 예전 정면 대칭 그림은 어느 쪽으로 걸어도 앞만 봤다. 눈 없는 밑그림(base)으로 눈꺼풀을 뜬다. 눈 자리는 그림(art.js)도 여기 값을 쓴다
  // 크림(12-16 GPT 몸통 시트 · 정면, 꼬리 왼쪽 → 오른쪽을 본다): 눈 자리는 tools/gpt_art_import.py 가 잰 값(gpt_art.json cream.eyes)
  //  귀 · 꼬리는 몸과 붙어 그려져 떼지 않는다(숨쉬기 · 깜빡임 · 표정만). 표정 9종은 같은 크기 전신 그림을 통째로 바꾼다(art.js CREAM_FACES)
  cream: { face: 1, glint: true, eyes: [[126.6, 117.5, 8], [212.3, 116.6, 8]], neck: 172 },
  critter: { face: 1, eyes: [[60, 92, 6], [99, 92, 5.5]], neck: 118 },
};
// 크림 표정 그림(cats/cream_<표정>.webp)의 뜬 점눈 자리(tools/gpt_art_import.py 가 잰 값 · gpt_art.json cream.faces.*.eyes).
//  여기 없는 표정(joy · wink · sleepy)은 눈을 감고 그려져 깜빡이지 않는다 → 퍼펫 rig.shut(눈 조각 0개, 방향은 rig.look 로 잰다)
export const CREAM_FACE_EYES = {
  happy: [[120.3, 130.0, 8], [208.9, 129.9, 8.5]], surprised: [[134.4, 120.7, 8], [215.9, 120.6, 7.5]], worried: [[119.2, 127.0, 8], [208.0, 127.0, 8]],
  love: [[120.3, 129.0, 8], [208.9, 129.1, 8]], tongue: [[118.7, 127.6, 8.5], [209.0, 127.6, 8.5]], calm: [[118.4, 127.1, 8], [207.6, 127.9, 8]],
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

// 그림에 박힌 윙크(>)를 털로 덮고 반대쪽 뜬 눈을 옮겨 그린다 → 두 눈을 다 뜬 얼굴(캔버스)
//  erase: 윙크 선이 든 상자 [x, y, w, h] · fur: 덮을 털을 떠 올 곳(상자에서의 어긋남) · copy → to: 뜬 눈 가운데 · r: 옮길 반지름
export function openBakedWink(im, { erase: [bx, by, bw, bh], fur: [fx, fy], copy: [sx, sy], to: [tx, ty], r }) {
  const [c, x] = mk(im.width, im.height);
  x.drawImage(im, 0, 0);
  const W = c.width, H = c.height, src = x.getImageData(0, 0, W, H), d = src.data, out = x.getImageData(0, 0, W, H), o = out.data;
  const at = (px, py) => (Math.max(0, Math.min(H - 1, Math.round(py))) * W + Math.max(0, Math.min(W - 1, Math.round(px)))) * 4;
  const lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const pink = (i) => d[i] - d[i + 2] > 40 && lum(i) > 150; // 볼터치는 남긴다
  const ink = [];
  for (let y = by; y < by + bh; y++) for (let xx = bx; xx < bx + bw; xx++) { const i = at(xx, y); if (d[i + 3] && lum(i) < 215 && !pink(i)) ink.push([xx, y]); }
  const mix = (j, i, w) => { for (let k = 0; k < 4; k++) o[j + k] = Math.round(o[j + k] * (1 - w) + d[i + k] * w); };
  for (let y = by - 3; y < by + bh + 3; y++) for (let xx = bx - 3; xx < bx + bw + 3; xx++) {
    let q = 9;
    for (const [ix, iy] of ink) q = Math.min(q, Math.hypot(xx - ix, y - iy));
    let w = q <= 1.2 ? 1 : Math.max(0, 1 - (q - 1.2) / 1.8); // 선 둘레는 부드럽게 섞는다
    if (w <= 0) continue;
    if (pink(at(xx, y)) && q > 1) w *= 0.3;
    mix(at(xx, y), at(xx + fx, y + fy), w);
  }
  for (let y = Math.floor(ty - r - 2); y <= ty + r + 2; y++) for (let xx = Math.floor(tx - r - 2); xx <= tx + r + 2; xx++) {
    const w = Math.max(0, Math.min(1, (r - Math.hypot(xx - tx, y - ty)) / 2.5));
    if (w > 0) mix(at(xx, y), at(xx - tx + sx, y - ty + sy), w);
  }
  x.putImageData(out, 0, 0);
  return c;
}

// 귀 레이어. 예전엔 몸에 낸 구멍(흐린 타원)이 귀 조각보다 작아, 원래 귀의 윤곽이 몸에 남은 채 그 위에서 돌아가는 귀가 겹쳐
// 귀가 두 겹(이중 윤곽)으로 보였다. 이제는
//  - 마스크: 귀 윤곽(다각형) 또는 타원 ∩ 피벗 위쪽. 0/1 로 딱 떨어지게 → 귀 조각 = 몸 구멍 (가만히 있으면 원본과 똑같다)
//  - 귀 조각: 마스크 + 그 아래 귀뿌리 줄(EAR_ROOT). 몸 아래에 그리므로 뿌리는 머리에 가려지고, 귀가 돌아도 머리와 떨어져 보이지 않는다
//  - 밑판(back): 비운 자리를 둘레 픽셀로 바깥부터 채운 '귀 없는 머리'. 귀가 비켜난 틈에는 배경 · 흰 테두리 · 털이 그대로 이어진다
//  그리는 순서: 밑판 → 귀 → 몸 (drawPuppet)
const EAR_ROOT = 0.3; // 귀뿌리 줄: 귀 높이의 30%
const EAR_STRIP = 2;  // 귀를 휠 때 가로 띠 높이(원본 px)
const EAR_GROW = 0.4; // 타원 마스크를 바깥 · 위로 넓히는 비율 (칸 크기 기준)
const EAR_OUT = 8;    // …단 칸 밖으로는 이만큼(px)까지만 (귀의 흰 테두리 폭 정도)
function earLayer(src, bx, e) {
  const W = src.width, H = src.height, d = src.data;
  const [, mx] = mk(W, H);
  mx.beginPath();
  if (e.poly) { mx.moveTo(e.poly[0], e.poly[1]); for (let i = 2; i < e.poly.length; i += 2) mx.lineTo(e.poly[i], e.poly[i + 1]); mx.closePath(); }
  // 타원: 바깥(배경) 쪽 · 위로만 넓힌다(EAR_GROW) → 귀의 외곽선 · 흰 테두리를 자르지 않고 통째로 담는다. 안쪽(머리 가운데 · 모자 · 리본) 쪽은 칸 안에
  else mx.ellipse(e.ex + e.ew * (0.5 + EAR_GROW * 0.5 * e.side), e.ey + e.eh * (0.5 - EAR_GROW * 0.5), e.ew * (0.5 + EAR_GROW / 2), e.eh * (0.5 + EAR_GROW / 2), 0, 0, 7);
  mx.fill();
  if (!e.poly) { // 피벗(귀뿌리) 아래는 머리. 칸 밖으로는 바깥 · 위로 EAR_OUT px 까지만: 옆의 효과선(밀크 오른쪽의 파란 선 등)은 귀에 넣지 않는다
    mx.clearRect(0, e.py, W, H); mx.clearRect(0, 0, W, Math.max(0, e.ey - EAR_OUT));
    mx.clearRect(0, 0, Math.max(0, e.ex - (e.side < 0 ? EAR_OUT : 0)), H); mx.clearRect(e.ex + e.ew + (e.side > 0 ? EAR_OUT : 0), 0, W, H);
  }
  for (const [fx, fy, fw, fh] of e.fx || []) mx.clearRect(fx, fy, fw, fh); // 효과선은 귀가 아니다
  const md = mx.getImageData(0, 0, W, H).data, M = new Uint8Array(W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < W * H; i++) {
    if (md[i * 4 + 3] < 128) continue;
    M[i] = 1; const x = i % W, y = (i / W) | 0;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return null;
  const copy = (out, s, t) => { for (let c = 0; c < 4; c++) out[t * 4 + c] = d[s * 4 + c]; };
  // 귀 조각 (+ 열마다 마스크 바로 아래 귀뿌리 줄)
  const root = Math.round(e.eh * EAR_ROOT), w = x1 - x0 + 1, h = y1 - y0 + 1 + root;
  const [pc, pcx] = mk(w, h), pd = pcx.createImageData(w, h);
  for (let x = x0; x <= x1; x++) {
    let bot = -1;
    for (let y = y0; y <= y1; y++) if (M[y * W + x]) { bot = y; copy(pd.data, y * W + x, (y - y0) * w + x - x0); }
    if (bot >= 0) for (let y = bot + 1; y <= Math.min(H - 1, bot + root); y++) if (!M[y * W + x]) copy(pd.data, y * W + x, (y - y0) * w + x - x0);
  }
  pcx.putImageData(pd, 0, 0);
  // 몸에서 귀 자리를 비운다
  const hh = y1 - y0 + 1, bd = bx.getImageData(x0, y0, w, hh), m = new Uint8Array(w * hh);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (M[y * W + x]) { bd.data[((y - y0) * w + x - x0) * 4 + 3] = 0; m[(y - y0) * w + x - x0] = 1; }
  bx.putImageData(bd, x0, y0);
  // 밑판: 둘레 PAD 칸을 더 보고, 아는 이웃 픽셀의 평균(투명도 곱)으로 한 겹씩 안쪽으로 채운다.
  // 마스크 밖 PAD 칸(원본 그대로)까지 밑판에 넣어 둔다: 그림을 키우고 줄일 때 몸 · 귀 경계가 반투명해져 생기는 가는 이음선을 밑에서 메운다
  const PAD = 2, gx = Math.max(0, x0 - PAD), gy = Math.max(0, y0 - PAD), gw = Math.min(W - 1, x1 + PAD) - gx + 1, gh = Math.min(H - 1, y1 + PAD) - gy + 1;
  const F = new Float32Array(gw * gh * 4), known = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const gi = (y + gy) * W + x + gx, li = y * gw + x;
    if (M[gi]) continue;
    const a = d[gi * 4 + 3] / 255; known[li] = 1;
    F[li * 4] = d[gi * 4] * a; F[li * 4 + 1] = d[gi * 4 + 1] * a; F[li * 4 + 2] = d[gi * 4 + 2] * a; F[li * 4 + 3] = a;
  }
  for (let add = [null]; add.length;) {
    add = [];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const li = y * gw + x;
      if (known[li]) continue;
      const v = [0, 0, 0, 0]; let n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const xx = x + ox, yy = y + oy, q = yy * gw + xx;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh || !known[q]) continue;
        for (let c = 0; c < 4; c++) v[c] += F[q * 4 + c];
        n++;
      }
      if (n) add.push([li, v.map((u) => u / n)]);
    }
    for (const [li, v] of add) { known[li] = 1; F.set(v, li * 4); }
  }
  const near = (x, y) => { // 마스크에서 PAD 칸 안
    for (let oy = -PAD; oy <= PAD; oy++) for (let ox = -PAD; ox <= PAD; ox++) {
      const xx = x + gx + ox, yy = y + gy + oy;
      if (xx >= 0 && yy >= 0 && xx < W && yy < H && M[yy * W + xx]) return true;
    }
    return false;
  };
  const [kc, kcx] = mk(gw, gh), kd = kcx.createImageData(gw, gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const li = y * gw + x, a = F[li * 4 + 3];
    if (a <= 0 || !near(x, y)) continue;
    if (!M[(y + gy) * W + x + gx] && a < 0.98) continue; // 마스크 밖은 불투명한 곳만: 반투명 가장자리를 몸과 두 번 그리면 진해진다
    if (M[(y + gy) * W + x + gx] && d[((y + gy) * W + x + gx) * 4 + 3] < 250) continue; // 귀의 반투명 가장자리 밑은 비워 둔다: 가만히 있을 때 원본과 똑같게
    for (let c = 0; c < 3; c++) kd.data[li * 4 + c] = F[li * 4 + c] / a;
    kd.data[li * 4 + 3] = a * 255;
  }
  kcx.putImageData(kd, 0, 0);
  return { img: pc, x: x0, y: y0, w, h, m, back: kc, bx: gx, by: gy, bw: gw, bh: gh, px: e.px, py: e.py, side: e.side }; // m: 귀 자리(조각 왼쪽 위 기준, w × 마스크 높이)
}

/**
 * 귀에 걸친 액세서리 조각(12-16 교감 QA '파츠 모션'): 예전에는 액세서리를 몸에 붙여 두고 귀만 그 밑에서 움직여서,
 *  귀가 쫑긋하거나 쓰다듬어 눕을 때 귀 끝이 리본 · 꽃핀 밖으로 삐져나오고 액세서리는 허공에 떠 보였다.
 * over(액세서리만 그린 레이어)의 이어진 덩어리 중 무게중심이 귀 칸(조금 넓힌) 안에 있는 것 = 귀에 꽂힌 액세서리 →
 *  덩어리째 떼어 귀 번호(ear)와 함께 돌려준다(drawPuppet 이 귀와 똑같은 변형으로 맨 위에 그린다).
 *  안경 · 별 안경처럼 얼굴에 걸친 것(무게중심이 귀 밑동보다 아래이거나 귀보다 훨씬 넓은 것)은 그대로 둔다.
 * 몸(bx)에서는 그 자리를 원래 털(base = 액세서리 없는 그림)로 되돌린다. 귀 자리(마스크)는 비워 둔 채(귀 레이어가 보이는 구멍).
 * 돌려주는 배열의 .rest = 떼어 내고 남은 액세서리 레이어(감은 눈 위에 다시 얹는 rig.over 로 쓴다)
 */
function earAccessories(over, base, bx, earL) {
  const W = over.width, H = over.height, od = over.getContext('2d').getImageData(0, 0, W, H), o = od.data;
  const lab = new Int32Array(W * H).fill(-1), comps = [];
  for (let i = 0; i < W * H; i++) {
    if (lab[i] >= 0 || o[i * 4 + 3] < 8) continue;
    const id = comps.length, q = [i], c = { px: [], sx: 0, sy: 0, x0: W, y0: H, x1: 0, y1: 0 }; lab[i] = id;
    while (q.length) {
      const j = q.pop(), x = j % W, y = (j / W) | 0;
      c.px.push(j); c.sx += x; c.sy += y; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const xx = x + ox, yy = y + oy, k = yy * W + xx;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && lab[k] < 0 && o[k * 4 + 3] >= 8) { lab[k] = id; q.push(k); }
      }
    }
    comps.push(c);
  }
  const out = [], restD = new ImageData(new Uint8ClampedArray(o), W, H);
  const bd = bx.getImageData(0, 0, W, H), b = base.data;
  for (const c of comps) {
    const cx = c.sx / c.px.length, cy = c.sy / c.px.length;
    // 귀 칸(조금 넓힌) 안 + 귀 피벗(밑동)보다 위 + 귀보다 크게 넓지 않음 → 안경 · 별 안경처럼 얼굴에 걸친 건 몸에 남는다
    const ear = earL.findIndex((e) => cx >= e.x - e.w * 0.25 && cx <= e.x + e.w * 1.25 && cy >= e.y - e.h * 0.25 && cy < e.py && c.x1 - c.x0 < e.w * 1.5);
    if (ear < 0) continue;
    const e = earL[ear], mh = e.m.length / e.w, w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
    const [ac, acx] = mk(w, h), ad = acx.createImageData(w, h);
    for (const j of c.px) {
      const x = j % W, y = (j / W) | 0, t = ((y - c.y0) * w + x - c.x0) * 4;
      for (let k = 0; k < 4; k++) { ad.data[t + k] = o[j * 4 + k]; restD.data[j * 4 + k] = 0; }
      const mx = x - e.x, my = y - e.y, inEar = mx >= 0 && my >= 0 && mx < e.w && my < mh && e.m[my * e.w + mx];
      if (!inEar) for (let k = 0; k < 4; k++) bd.data[j * 4 + k] = b[j * 4 + k]; // 액세서리 밑 털을 되살린다
    }
    acx.putImageData(ad, 0, 0);
    out.push({ img: ac, x: c.x0, y: c.y0, w, h, ear });
  }
  if (!out.length) return out;
  bx.putImageData(bd, 0, 0);
  const [rc, rcx] = mk(W, H); rcx.putImageData(restD, 0, 0);
  out.rest = rc;
  return out;
}

/** 몸 레이어(bx)에서 효과선 덩어리를 떼어 낸다: rects 밖으로 이어지지 않는 불투명 덩어리 = 효과선. 가까운 귀 번호(ear)를 붙인다 */
function fxLayers(bx, rects, ears) {
  if (!rects.length) return [];
  const W = bx.canvas.width, H = bx.canvas.height, id = bx.getImageData(0, 0, W, H), d = id.data;
  const inR = (x, y) => rects.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh);
  const seen = new Uint8Array(W * H), out = [];
  for (const [rx, ry, rw, rh] of rects) for (let y = Math.max(0, ry); y < Math.min(H, ry + rh); y++) for (let x = Math.max(0, rx); x < Math.min(W, rx + rw); x++) {
    const i0 = y * W + x;
    if (seen[i0] || d[i0 * 4 + 3] < 16) continue;
    const comp = [], st = [i0]; let leak = false; seen[i0] = 1;
    while (st.length) {
      const i = st.pop(), cx = i % W, cy = (i / W) | 0; comp.push(i);
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + ox, ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (seen[j] || d[j * 4 + 3] < 16) continue;
        if (!inR(nx, ny)) { leak = true; continue; }
        seen[j] = 1; st.push(j);
      }
    }
    if (leak || comp.length < 12) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const i of comp) { const px = i % W, py = (i / W) | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, [c, cx] = mk(w, h), cd = cx.createImageData(w, h);
    for (const i of comp) { const px = i % W, py = (i / W) | 0, t = ((py - y0) * w + px - x0) * 4; for (let k = 0; k < 4; k++) cd.data[t + k] = d[i * 4 + k]; d[i * 4 + 3] = 0; }
    cx.putImageData(cd, 0, 0);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let ear = -1, best = 1e9;
    ears.forEach((e, k) => { const q = Math.hypot(e.x + e.w / 2 - mx, e.y + e.h / 2 - my); if (q < best) { best = q; ear = k; } });
    out.push({ img: c, x: x0, y: y0, w, h, ear });
  }
  bx.putImageData(id, 0, 0);
  return out;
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
  if (rig.glint) for (const e of eyes) drawGlint(bx, e.x, e.y, e.rd);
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
  // 귀: 귀 모양 그대로(딱 떨어지는 경계) 떼어 내고 몸에서는 그 자리를 비운다 → earLayer. 귀에 꽂힌 액세서리는 아래 earAccessories 가 따로 뗀다
  const earL = (rig.ears || []).map(([ex, ey, ew, eh, px, py, side, poly]) =>
    earLayer(src, bx, { ex, ey: ey + dy, ew, eh, px, py: py + dy, side, poly: poly && poly.map((v, i) => (i % 2 ? v + dy : v)), fx: (rig.fx || []).map(([fx, fy, fw, fh]) => [fx, fy + dy, fw, fh]) })).filter(Boolean);
  // 귀에 걸친 액세서리(꽃핀 · 리본): 귀와 한 몸으로 움직이게 떼어 낸다(earAccessories). 몸에는 액세서리 밑 원래 털을 되살려 둔다
  const accL = opt.over && earL.length ? earAccessories(opt.over, src, bx, earL) : [];
  // 효과선(!) 덩어리: fx 칸 안에서 몸과 이어지지 않은 불투명 덩어리만 떼어 따로 그린다(drawPuppet). 몸에 남겨 두면
  //  귀가 털 때 귀 위로 노란 선이 겹쳐 보인다 → 가까운 귀가 휜 만큼 같이 밀려 늘 같은 틈을 둔다
  const fxL = fxLayers(bx, (rig.fx || []).map(([fx, fy, fw, fh]) => [fx, fy + dy, fw, fh]), earL);
  // 귀에 걸치지 않은 액세서리(안경 · 브로치 등)가 귀 자리를 비울 때 같이 지워졌으면 그 자리에 다시 그려 둔다(머리에 꽂힌 채)
  const over = accL.length ? accL.rest : opt.over;
  if (over) for (const e of earL) {
    const mh = e.m.length / e.w, [mc, mcx] = mk(e.w, mh), md = mcx.createImageData(e.w, mh);
    e.m.forEach((v, i) => { md.data[i * 4 + 3] = v ? 255 : 0; });
    mcx.putImageData(md, 0, 0); mcx.globalCompositeOperation = 'source-in';
    mcx.drawImage(over, e.x, e.y, e.w, mh, 0, 0, e.w, mh);
    bx.drawImage(mc, e.x, e.y);
  }
  body.rig = { ...rig, dy, earL, fxL, accL, tailImg: tail, eyeL: eyes, tilt, over: over || null, src: im };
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

// 점눈 반짝임: 왼쪽 위 큰 점 + 오른쪽 아래 작은 점 (빛은 늘 왼쪽 위에서). 크레용 결에 맞게 아주 살짝 흐리게
function drawGlint(x, ex, ey, rd) {
  x.save();
  x.fillStyle = 'rgba(255,253,246,0.95)'; x.shadowColor = 'rgba(255,253,246,0.6)'; x.shadowBlur = 1.2;
  x.beginPath(); x.arc(ex - rd * 0.34, ey - rd * 0.36, Math.max(1.6, rd * 0.32), 0, 7); x.fill();
  x.beginPath(); x.arc(ex + rd * 0.32, ey + rd * 0.3, Math.max(0.8, rd * 0.14), 0, 7); x.fill();
  x.restore();
}

const ease = (v) => v * v * (3 - 2 * v);
// 귀 쫑긋: 5~7초에 한 번, 0.3초 동안 두 번 턴다
// 귀 쫑긋: 5~7초에 한 번 0.3초 동안 털고 멈춘다 (-1 ~ 1). 나머지(%)는 음수에서 음수가 나와 — 타이틀처럼 t 가 작고 seed 가 음수(왼쪽 귀 = -1)면
// u 가 음수로 '쫑긋 중'으로 잡히고 (1 - u/0.3) 이 10 까지 커져 귀가 77° 넘게 꺾였다 → 0 이상으로 감아 쓴다
const wrap = (v, m) => ((v % m) + m) % m;
export function earTwitch(t, seed) {
  const T = 5.2 + wrap(seed * 0.61, 2), u = wrap(t + seed * 2.7, T);
  return u < 0.3 ? Math.sin((u / 0.3) * Math.PI * 2) * (1 - u / 0.3) : 0;
}
// 저절로 깜빡이는 눈: 두 눈이 함께 빠르게 감고(0.07초) 잠깐 멈췄다가 천천히 뜬다. 세 번에 한 번은 두 번 연달아 깜빡인다.
// 아주 가끔(WINK_P, 깜빡임 열다섯 번에 한 번쯤) 한쪽 눈만 웃는 눈(⌒)으로 찡긋 — 윙크. → { c: 감긴 정도, eye: 윙크하는 눈(-1 = 두 눈) }
export const WINK_P = 0.065;
const hash = (n, s) => { const v = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
export function blinkAt(t, seed = 0, eyes = 2) {
  const T = 3.3 + (seed * 0.37) % 1.3, tt = t + seed * 1.9, u = tt % T, n = Math.floor(tt / T);
  if (eyes > 1 && n % 3 !== 2 && hash(n, seed) < WINK_P) { // 윙크는 조금 더 오래(0.5초) 머문다
    const v = u < 0.09 ? u / 0.09 : u < 0.5 ? 1 : u < 0.68 ? 1 - (u - 0.5) / 0.18 : 0;
    return { c: ease(v), eye: hash(n + 0.5, seed) < 0.5 ? 0 : 1 };
  }
  const one = (v) => (v < 0 ? 0 : v < 0.07 ? v / 0.07 : v < 0.1 ? 1 : v < 0.24 ? 1 - (v - 0.1) / 0.14 : 0);
  return { c: ease(Math.max(one(u), n % 3 === 2 ? one(u - 0.3) : 0)), eye: -1 };
}

/**
 * 퍼펫 그리기. (dx, dy, w, h) 는 drawImage 와 같은 목적지 사각형.
 * pose: { t 시간, sway 머리 기울임(-1~1), closed 눈 감김(0~1), smile 감은 눈 모양(0 = 졸린 ‿ … 1 = 웃는 ⌒),
 *         tail 꼬리 세기, breathe 숨 세기 }
 */
export function drawPuppet(x, im, dx, dy, w, h, pose = {}) {
  if (im.drawParts) return im.drawParts(x, dx, dy, w, h, pose);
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
  // 귀: 가끔 쫑긋(짧게 털기), 쓰다듬으면(pose.ears) 옆으로 눕는다. 몸 아래에 그린다(밑판 → 귀 → 몸): 몸에 비워 둔 귀 자리로만 보이고
  // 뿌리는 머리에 가려진다. 통째로 돌리지 않고 Live2D 처럼 휜다: 뿌리(피벗 높이)는 제자리, 위로 갈수록 더 옆으로(끝이 a 라디안만큼 기운 거리).
  // 머리가 기울면 귀도 몸 띠와 같은 기울기(피벗 → 귀 끝 lean 차이만큼 비스듬히)로 따라간다
  const earOff = [];
  for (const e of rig.earL || []) {
    const tw = earTwitch(t, (pose.seed || 0) + e.side), a = e.side * (tw * 0.16 + (pose.ears || 0) * 0.3);
    const sk = (lean(e.y) - lean(e.py)) / (e.y - e.py || 1), len = e.py - e.y, n = Math.ceil(e.h / EAR_STRIP);
    earOff.push({ a, py: e.py, len, sk, tx: dx + (e.px + lean(e.py)) * k, ty: dy + e.py * k });
    x.save();
    x.translate(dx + (e.px + lean(e.py)) * k, dy + e.py * k); x.transform(1, 0, sk, 1, 0, 0);
    x.drawImage(e.back, (e.bx - e.px) * k, (e.by - e.py) * k, e.bw * k, e.bh * k);
    if (Math.abs(a * len) < 0.05) x.drawImage(e.img, (e.x - e.px) * k, (e.y - e.py) * k, e.w * k, e.h * k); // 가만히: 한 장으로(원본과 똑같이)
    else for (let i = 0; i < n; i++) {
      const sy = i * EAR_STRIP, hs = Math.min(EAR_STRIP, e.h - sy), up = Math.max(0, (e.py - (e.y + sy + hs / 2)) / len);
      const off = a * len * up ** 1.4, hh = hs + (i < n - 1 ? 0.6 : 0); // 띠 사이 틈이 안 보이게 살짝 겹친다
      x.drawImage(e.img, 0, sy, e.w, Math.min(hh, e.h - sy), (e.x - e.px + off) * k, (e.y + sy - e.py) * k, e.w * k, Math.min(hh, e.h - sy) * k);
    }
    x.restore();
  }
  strips(im);
  // 효과선: 몸 띠와 같이 기울고, 가까운 귀 끝이 휜 만큼 같은 쪽으로 밀린다 → 귀와 겹치지 않는다
  for (const f of rig.fxL || []) {
    const eo = earOff[f.ear], up = eo ? Math.max(0, Math.min(1, (eo.py - f.y) / (eo.len || 1))) : 0; // 효과선 윗끝 높이에서 귀가 휜 거리
    const off = lean(f.y + f.h / 2) + (eo ? eo.a * eo.len * up ** 1.4 : 0);
    x.drawImage(f.img, dx + (f.x + off) * k, dy + f.y * k, f.w * k, f.h * k);
  }

  // 눈: 깜빡임(저절로, 두 눈 함께 · 가끔 윙크) 과 감은 눈(쓰다듬는 동안 · 낮잠 · 기쁠 때) 중 더 감긴 쪽. 눈마다 따로 정한다
  const base = Math.min(1, pose.closed || 0);
  const bl = pose.wink != null ? { c: 1, eye: pose.wink } : pose.blink === false ? { c: 0, eye: -1 } : blinkAt(t, pose.seed || 0, rig.eyeL.length);
  const cs = rig.eyeL.map((_, i) => (bl.eye < 0 || bl.eye === i ? Math.max(base, bl.c) : base));
  if (Math.max(...cs) > 0.02) {
    let top = STRIPS, bot = 0;
    for (const [i, eye] of rig.eyeL.entries()) {
      const c = cs[i];
      if (c <= 0.02) continue;
      const e = ease(c), a = Math.min(1, c / 0.16), smile = bl.eye === i && bl.c > base ? 0.85 : pose.smile ?? 0; // 윙크하는 눈은 웃는 눈(⌒)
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
  // 귀에 꽂힌 액세서리: 귀와 똑같은 변형(피벗 · 머리 기울기 · 높이마다 휜 거리)으로 띠마다 그린다 → 귀와 액세서리의 상대 위치가
  //  늘 그대로라 귀 끝이 액세서리 밖으로 삐져나오지 않고 액세서리도 귀에서 떨어지지 않는다. 맨 위에 그린다
  for (const ac of rig.accL || []) {
    const eo = earOff[ac.ear], e = rig.earL[ac.ear];
    if (!eo) continue;
    const bend = Math.abs(eo.a * eo.len) >= 0.05, n = Math.ceil(ac.h / EAR_STRIP);
    x.save();
    x.translate(eo.tx, eo.ty); x.transform(1, 0, eo.sk, 1, 0, 0);
    // 움직이지 않는 순간에는 반투명한 크레용 가장자리에 띠가 두 번 겹치지 않게 원본 한 장으로 합성한다.
    if (!bend) x.drawImage(ac.img, (ac.x - e.px) * k, (ac.y - e.py) * k, ac.w * k, ac.h * k);
    else for (let i = 0; i < n; i++) {
      const sy = i * EAR_STRIP, hs = Math.min(EAR_STRIP, ac.h - sy), up = Math.max(0, (e.py - (ac.y + sy + hs / 2)) / eo.len);
      const off = bend ? eo.a * eo.len * up ** 1.4 : 0, hh = Math.min(hs + (i < n - 1 ? 0.6 : 0), ac.h - sy);
      x.drawImage(ac.img, 0, sy, ac.w, hh, (ac.x - e.px + off) * k, (ac.y + sy - e.py) * k, ac.w * k, hh * k);
    }
    x.restore();
  }
  x.restore();
}

// 화면(패널) 속 살아 있는 고양이: 카드에 퍼펫을 그려 숨 쉬고 · 눈을 깜빡이고 · 가끔 윙크한다. 패널이 닫히면(캔버스가 문서에서 빠지면) 멈춘다
export function livePuppet(im, cssH, cls = 'pup') {
  if (!im?.puppet) return null;
  // 그림은 예전 <img> 와 같은 크기(cssH)로 그리고, 숨쉬기 · 머리 흔들림이 잘리지 않게 캔버스만 둘레로 조금 넓힌다
  const r = Math.min(2, globalThis.devicePixelRatio || 1), c = document.createElement('canvas'), cssW = cssH * im.width / im.height, m = 4;
  c.className = cls; c.style.height = cssH + m + 'px'; c.style.width = Math.round(cssW + m * 2) + 'px'; c.style.margin = `${-m}px ${-m}px 0`;
  c.width = Math.round((cssW + m * 2) * r); c.height = Math.round((cssH + m) * r);
  const x = c.getContext('2d'), seed = Math.random() * 9, t0 = performance.now();
  const frame = (now) => {
    if (!c.isConnected && now - t0 > 1000) return;
    x.clearRect(0, 0, c.width, c.height);
    drawPuppet(x, im, m * r, m * r, cssW * r, cssH * r, { t: (now - t0) / 1000 + seed, seed, breathe: 1 });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return c;
}
