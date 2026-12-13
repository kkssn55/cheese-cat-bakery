// 2.5D 퍼펫: 한 장짜리 고양이 그림을 레이어(몸 · 꼬리 · 눈꺼풀)로 나눠 Live2D 처럼 움직인다.
//  - 숨쉬기(몸이 부풀었다 줄기) · 머리 흔들림(위로 갈수록 더 기울어지는 가로 띠 변형)
//  - 눈 깜빡임 / 눈 감기(쓰다듬을 때) · 꼬리 살랑
// 좌표는 원본 그림 픽셀. 새 고양이 그림을 넣을 때는 RIGS 에 눈 · 꼬리 · 목 위치와 face 만 적으면 된다.
//  - face: 원본 그림이 바라보는 쪽 (1 = 오른쪽, -1 = 왼쪽. 꼬리가 있는 쪽의 반대). 장면에서 걷는 방향으로
//    뒤집을 때 기준이 된다 (render.js drawActor). 적지 않으면 오른쪽(1)을 보는 그림으로 친다.
export const RIGS = {
  cheese: { face: -1, eyes: [[101, 133, 9], [169, 146, 9]], neck: 172, tail: { x: 214, y: 232, w: 76, h: 88, px: 226, py: 276 } },
  choco:  { face: -1, eyes: [[92, 108, 9], [169, 107, 9]],  neck: 150, tail: { x: 256, y: 158, w: 64, h: 82, px: 264, py: 226 }, eyeShine: true },
  milk:   { face: 1,  eyes: [[142, 107, 9]],                neck: 150 },
  calico: { face: -1, eyes: [[112, 98, 9], [180, 97, 9]],   neck: 138, tail: { x: 264, y: 182, w: 56, h: 72, px: 270, py: 240 } },
};
const STRIPS = 12;

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

/** 그림(im)에 리그를 붙인다: 꼬리를 떼어 낸 몸 레이어, 꼬리 레이어, 눈 주변 털색. dy = 위쪽 여백(액세서리용) */
export function rigSprite(im, rig, dy = 0) {
  const [body, bx] = mk(im.width, im.height);
  bx.drawImage(im, 0, 0);
  // 검은 고양이처럼 털이 어두우면 눈이 묻힌다: 눈동자를 또렷하게 다시 그리고 반짝임을 넣는다
  if (rig.eyeShine) {
    for (const [ex, ey, r] of rig.eyes) {
      const y = ey + dy;
      bx.fillStyle = 'rgba(255,236,214,0.9)'; bx.beginPath(); bx.ellipse(ex, y, r + 3.5, r + 4, 0, 0, 7); bx.fill();
      bx.fillStyle = '#2b1710'; bx.beginPath(); bx.ellipse(ex, y + 0.5, r - 0.5, r + 0.5, 0, 0, 7); bx.fill();
      bx.fillStyle = '#fff'; bx.beginPath(); bx.arc(ex - 2.8, y - 3.2, 2.8, 0, 7); bx.fill();
      bx.beginPath(); bx.arc(ex + 2.6, y + 2.6, 1.3, 0, 7); bx.fill();
    }
  }
  // 눈꺼풀 색: 눈 바로 위 털색
  const px = bx.getImageData(0, 0, body.width, body.height);
  const lids = rig.eyes.map(([ex, ey, r]) => {
    if (rig.eyeShine) return 'rgb(255,236,214)';
    const i = ((Math.round(ey + dy + r + 7)) * body.width + Math.round(ex)) * 4; // 눈 바로 아래(볼 위) 털색
    return `rgb(${px.data[i]},${px.data[i + 1]},${px.data[i + 2]})`;
  });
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
  body.rig = { ...rig, dy, tailImg: tail, lids, src: im };
  body.puppet = true;
  return body;
}

/**
 * 퍼펫 그리기. (dx, dy, w, h) 는 drawImage 와 같은 목적지 사각형.
 * pose: { t 시간, sway 머리 기울임(-1~1), closed 눈 감김(0~1), tail 꼬리 세기, breathe 숨 세기 }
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
    x.translate(dx + tl.px * k, dy + (tl.py + rig.dy) * k); x.rotate(a);
    x.drawImage(rig.tailImg, (tl.x - tl.px) * k, (tl.y - tl.py) * k, tl.w * k, tl.h * k);
    x.restore();
  }
  const sh = im.height / STRIPS; // 가로 띠로 나눠 위쪽일수록 더 민다
  for (let i = 0; i < STRIPS; i++) {
    const sy = i * sh, off = lean(sy + sh / 2) * k;
    x.drawImage(im, 0, sy, im.width, sh + (i < STRIPS - 1 ? 1 : 0), dx + off, dy + sy * k, w, (sh + (i < STRIPS - 1 ? 1 : 0)) * k);
  }
  // 눈꺼풀: 깜빡임(짧게) 또는 감은 눈(쓰다듬는 동안)
  const blink = pose.closed ?? ((t + (pose.seed || 0)) % 3.7 < 0.13 ? 1 : 0);
  if (blink > 0.05) {
    rig.eyes.forEach(([ex, ey, r], i) => {
      const cx = dx + (ex + lean(ey + rig.dy)) * k, cy = dy + (ey + rig.dy) * k, rr = (r + 3) * k;
      x.fillStyle = rig.lids[i];
      x.beginPath(); x.ellipse(cx, cy - rr * (1 - blink) * 0.9, rr * 1.15, rr * 1.2 * blink, 0, 0, 7); x.fill();
      if (blink > 0.6) { // 웃는 눈 ⌒
        x.strokeStyle = '#6b3f2a'; x.lineWidth = Math.max(1.5, 3.2 * k); x.lineCap = 'round';
        x.beginPath(); x.arc(cx, cy + rr * 0.35, rr * 0.75, Math.PI * 1.15, Math.PI * 1.85); x.stroke();
      }
    });
  }
  x.restore();
}
