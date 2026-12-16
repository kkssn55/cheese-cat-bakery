// 교감 화면의 2.5D 고양이: 손그림을 퍼펫(game/puppet.js)으로 움직인다.
// 리깅된 3D 모델(pet_cat GLB)이 준비되기 전까지의 기본 화면이며, cat3d.js 와 같은 인터페이스를 쓴다.
//  쓰다듬으면: 손 쪽으로 머리를 기울이고 · 눈을 웃는 눈(⌒)으로 감고 · 살짝 눌리며 · 골골 떨림이 붙는다.
//  부위별(12-16 QA '교감 파츠별 모션'): 머리 → 귀가 눕는다 · 몸 / 꼬리 → 귀는 서 있고 꼬리가 크게 살랑.
//  골골이 오를수록 볼터치가 진해지고(행복 표정), 손을 떼면 잠깐 눈을 감은 채 있다가 한 번에(깜빡임처럼) 뜬다 —
//  예전엔 눈이 0.4초 넘게 반쯤 감긴 채(갈색 덩어리처럼) 천천히 떠졌다.
import { clientPoint } from '../platform/viewport.js';
import { img } from '../game/art.js';
import { drawPuppet } from '../game/puppet.js';

const EYE_HOLD = 0.45; // 손을 뗀 뒤 눈을 감은 채 있는 시간(초) — 만족해서 잠깐 그대로
const EYE_SNAP = 0.1;  // 눈을 감거나 뜨는 데 걸리는 시간(초) — 저절로 깜빡일 때(0.07 ~ 0.14초)와 비슷하게
const BLUSH_MAX = 0.6;  // 골골이 가득일 때 볼터치 덧칠 불투명도

export function createCat25D(canvas, { onPurr = () => {} } = {}) {
  const x = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const st = { t: 0, sway: 0, swayV: 0, target: 0, closed: 0, purr: 0, press: 0, hop: 0, petting: false, lastPet: 0, zone: null, head: 0, afterglow: 0, blush: 0 };
  let raf = 0, last = performance.now(), dead = false, lastPurr = -1;

  const box = () => { // 고양이가 그려지는 사각형(캔버스 좌표)
    const im = img.mycat, w = Math.min(W * .89, (H - 116) * im.width / im.height), h = w * im.height / im.width;
    return { im, w, h, x: (W - w) / 2, y: H - 28 - h };
  };
  const toLocal = (cx, cy) => {
    const p = clientPoint(canvas, cx, cy), b = box();
    const px = p.x * W, py = p.y * H;
    return { nx: (px - b.x) / b.w, ny: (py - b.y) / b.h };
  };

  function frame(now) {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    tick(dt);
    raf = requestAnimationFrame(frame);
  }
  /** 한 걸음(dt 초): 상태를 움직이고 한 장 그린다. 테스트는 step() 으로 시간을 직접 돌린다 */
  function tick(dt) {
    st.t += dt;
    if (st.petting && st.t - st.lastPet > 0.5) st.petting = false; // 손을 멈추면 서서히 풀린다
    // 머리 기울임: 스프링으로 목표를 따라가 말랑하게 흔들린다
    st.swayV += ((st.target - st.sway) * 60 - st.swayV * 9) * dt; st.sway += st.swayV * dt;
    // 눈: 쓰다듬는 동안 감고, 손을 떼면 EYE_HOLD 초 그대로 있다가 EYE_SNAP 초 만에 뜬다(감을 때도 EYE_SNAP) → 반쯤 감긴 눈이 오래 보이지 않는다
    st.afterglow = st.petting ? EYE_HOLD : Math.max(0, st.afterglow - dt);
    const shut = st.petting || st.afterglow > 0 ? 1 : 0;
    st.closed = shut ? Math.min(1, st.closed + dt / EYE_SNAP) : Math.max(0, st.closed - dt / EYE_SNAP);
    st.press += ((st.petting ? 1 : 0) - st.press) * Math.min(1, dt * 8);
    st.head += ((st.petting && st.zone === 'head' ? 1 : 0) - st.head) * Math.min(1, dt * 8); // 귀는 머리를 쓰다듬을 때만 눕는다
    st.blush += (Math.min(1, st.purr * 1.4) - st.blush) * Math.min(1, dt * 3);
    st.purr = Math.max(0, Math.min(1, st.purr + (st.petting ? 0.45 : -0.3) * dt));
    if (!st.petting) st.target *= 1 - Math.min(1, dt * 2);
    st.hop = Math.max(0, st.hop - dt * 1.8);
    const lv = Math.round(st.purr * 20) / 20;
    if (lv !== lastPurr) { lastPurr = lv; onPurr(st.purr); }
    draw();
  }
  /** 지금 상태를 한 장 그린다(시간은 그대로) */
  function draw() {
    const b = box();
    x.clearRect(0, 0, W, H);
    const hop = Math.sin(st.hop * Math.PI) * 46, tremble = Math.sin(st.t * 42) * st.purr * 1.3;
    // 발은 고정된 그림자에서 떼었다가 같은 자리로 돌아온다.
    if (img.pet_shadow) x.drawImage(img.pet_shadow, W * .16, H - 54, W * .68, 52);
    x.save();
    x.translate(W / 2 + tremble, H - 28 - hop);
    x.scale(1 + st.press * 0.025, 1 - st.press * 0.035); // 손에 눌려 살짝 납작해진다
    drawPuppet(x, b.im, -b.w / 2, -b.h, b.w, b.h, {
      t: st.t, sway: st.sway, idle: 1 - st.press, closed: st.closed, smile: 1, blush: st.blush, ears: st.head, breathe: 1.8,
      tail: 1 + st.purr * 2.2 + (st.press - st.head) * 1.6, // 몸 · 꼬리를 쓰다듬으면 꼬리가 더 크게
    });
    if (!b.im.drawParts) blush(b);
    x.restore();
  }
  raf = requestAnimationFrame(frame);

  /** 볼터치: 원화의 볼 자리(눈에서 머리 기울기 rig.tilt 만큼 돌린 바깥 아래)에 골골 세기만큼 분홍을 덧칠한다.
   *  drawPuppet 이 머리 띠를 미는 양(lean) · 숨쉬기 배율(br)을 그대로 따라 그려 볼에서 벗어나지 않는다 */
  function blush(b) {
    const rig = b.im.rig, a = st.blush * BLUSH_MAX;
    if (!rig?.eyeL?.length || !img.pet_blush || a < 0.01) return;
    const k = b.w / b.im.width, neck = rig.neck + rig.dy, idle = 1 - st.press;
    const sway = st.sway * 9 + Math.sin(st.t * 1.3) * 1.6 * idle, lean = (sy) => (sy >= neck ? 0 : sway * ((neck - sy) / neck) ** 1.2);
    const br = 1 + Math.sin(st.t * 2.1) * 0.012 * 1.8, c = Math.cos(rig.tilt), s = Math.sin(rig.tilt);
    const mid = rig.eyeL.reduce((m, e) => m + e.x, 0) / rig.eyeL.length;
    x.save();
    x.scale(1 / br, br);
    for (const e of rig.eyeL) {
      const out = e.x < mid ? -1 : 1, ox = out * e.rd * 3.1, oy = e.rd * 2.4;
      const cx = e.x + ox * c - oy * s, cy = e.y + ox * s + oy * c;
      const px = -b.w / 2 + (cx + lean(cy)) * k, py = -b.h + cy * k, rx = e.rd * 2.6 * k, ry = e.rd * 1.5 * k;
      x.save(); x.translate(px, py); x.rotate(rig.tilt);
      // 원화에 인쇄된 분홍 볼을 흰색으로 덮지 않고 종이결을 살려 겹친다.
      x.globalCompositeOperation = 'multiply';
      x.globalAlpha *= a;
      x.drawImage(img.pet_blush, -rx, -ry, rx * 2, ry * 2);
      x.restore();
    }
    x.restore();
  }

  return {
    is25D: true,
    /** 쓰다듬기. 닿은 부위('head' | 'body' | 'tail') 또는 고양이 밖이면 null */
    pet(cx, cy) {
      const { nx, ny } = toLocal(cx, cy);
      if (nx < 0.02 || nx > 0.98 || ny < 0.02 || ny > 1) return null;
      st.petting = true; st.lastPet = st.t;
      st.target = Math.max(-1, Math.min(1, (nx - 0.5) * 2.2));
      const tailSide = img.mycat.drawParts ? nx < .25 : nx > .78;
      return (st.zone = tailSide && ny > 0.68 ? 'tail' : ny < 0.58 ? 'head' : 'body');
    },
    look(cx, cy) { if (!st.petting) st.target = Math.max(-0.35, Math.min(0.35, (toLocal(cx, cy).nx - 0.5) * 0.7)); },
    release() { st.petting = false; },
    cheer() { st.hop = 1; },
    setAccessory() { /* img.mycat 을 매 프레임 읽으므로 따로 할 일이 없다 */ },
    purr: () => st.purr,
    /** 테스트용: 시간을 dt 초 돌리고 그린다(requestAnimationFrame 과 별개) */
    step: (dt) => tick(dt),
    redraw: () => draw(),
    state: st,
    dispose() { dead = true; cancelAnimationFrame(raf); onPurr(0); },
  };
}
