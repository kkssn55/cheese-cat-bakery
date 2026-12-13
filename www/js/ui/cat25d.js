// 교감 화면의 2.5D 고양이: 손그림을 퍼펫(game/puppet.js)으로 움직인다.
// 리깅된 3D 모델(pet_cat GLB)이 준비되기 전까지의 기본 화면이며, cat3d.js 와 같은 인터페이스를 쓴다.
//  쓰다듬으면: 손 쪽으로 머리를 기울이고 · 눈을 감고 · 살짝 눌리며 · 꼬리가 빨라지고 · 골골 떨림이 붙는다.
import { img } from '../game/art.js';
import { drawPuppet } from '../game/puppet.js';

export function createCat25D(canvas, { onPurr = () => {} } = {}) {
  const x = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const st = { t: 0, sway: 0, swayV: 0, target: 0, closed: 0, purr: 0, press: 0, hop: 0, petting: false, lastPet: 0 };
  let raf = 0, last = performance.now(), dead = false, lastPurr = -1;

  const box = () => { // 고양이가 그려지는 사각형(캔버스 좌표)
    const im = img.mycat, w = W * 0.9, h = w * im.height / im.width;
    return { im, w, h, x: (W - w) / 2, y: H - 18 - h };
  };
  const toLocal = (cx, cy) => {
    const r = canvas.getBoundingClientRect(), b = box();
    const px = ((cx - r.left) / r.width) * W, py = ((cy - r.top) / r.height) * H;
    return { nx: (px - b.x) / b.w, ny: (py - b.y) / b.h };
  };

  function frame(now) {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    st.t += dt;
    if (st.petting && now - st.lastPet > 500) st.petting = false; // 손을 멈추면 서서히 풀린다
    // 머리 기울임: 스프링으로 목표를 따라가 말랑하게 흔들린다
    st.swayV += ((st.target - st.sway) * 60 - st.swayV * 9) * dt; st.sway += st.swayV * dt;
    st.closed += ((st.petting ? 1 : 0) - st.closed) * Math.min(1, dt * (st.petting ? 10 : 4));
    st.press += ((st.petting ? 1 : 0) - st.press) * Math.min(1, dt * 8);
    st.purr = Math.max(0, Math.min(1, st.purr + (st.petting ? 0.45 : -0.3) * dt));
    if (!st.petting) st.target *= 1 - Math.min(1, dt * 2);
    st.hop = Math.max(0, st.hop - dt * 1.8);
    const lv = Math.round(st.purr * 20) / 20;
    if (lv !== lastPurr) { lastPurr = lv; onPurr(st.purr); }

    const b = box();
    x.clearRect(0, 0, W, H);
    const hop = Math.sin(st.hop * Math.PI) * 46, tremble = Math.sin(st.t * 42) * st.purr * 1.3;
    x.fillStyle = 'rgba(150,100,74,0.16)';
    x.beginPath(); x.ellipse(W / 2, H - 22, b.w * 0.36 * (1 - hop / 300), 14, 0, 0, 7); x.fill();
    x.save();
    x.translate(W / 2 + tremble, H - 18 - hop);
    x.scale(1 + st.press * 0.025, 1 - st.press * 0.035); // 손에 눌려 살짝 납작해진다
    drawPuppet(x, b.im, -b.w / 2, -b.h, b.w, b.h, {
      t: st.t, sway: st.sway, idle: 1 - st.press, closed: st.closed > 0.08 ? st.closed : undefined, tail: 1 + st.purr * 2.2, breathe: 1.8,
    });
    x.restore();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    is25D: true,
    /** 쓰다듬기. 닿은 부위('head' | 'body' | 'tail') 또는 고양이 밖이면 null */
    pet(cx, cy) {
      const { nx, ny } = toLocal(cx, cy);
      if (nx < 0.02 || nx > 0.98 || ny < 0.02 || ny > 1) return null;
      st.petting = true; st.lastPet = performance.now();
      st.target = Math.max(-1, Math.min(1, (nx - 0.5) * 2.2));
      return nx > 0.78 && ny > 0.68 ? 'tail' : ny < 0.58 ? 'head' : 'body';
    },
    look(cx, cy) { if (!st.petting) st.target = Math.max(-0.35, Math.min(0.35, (toLocal(cx, cy).nx - 0.5) * 0.7)); },
    release() { st.petting = false; },
    cheer() { st.hop = 1; },
    setAccessory() { /* img.mycat 을 매 프레임 읽으므로 따로 할 일이 없다 */ },
    purr: () => st.purr,
    state: st,
    dispose() { dead = true; cancelAnimationFrame(raf); onPurr(0); },
  };
}
