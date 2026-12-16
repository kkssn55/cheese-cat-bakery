// 로딩과 계절 타이틀의 관절 애니메이션. 게임 전체나 모델 로더를 가져오지 않는다.
import { GREETINGS } from '../data/greeting.js';

const tau = 2 * Math.PI;
function pulse(t, at, duration) {
  return t < at || t > at + duration ? 0 : Math.sin(Math.PI * (t - at) / duration) ** 2;
}

// 프레임 수에 의존하지 않는 시간표. 눈 → 귀 → 고개 → 빵을 내미는 앞발 순으로 반응한다.
export function greetingPose(t, open, running = false) {
  const phase = t % 8.2, stride = (t + .07) * tau / .57;
  const breathe = Math.sin(t * 2.53), look = pulse(phase, 1.62, 2.18) - .7 * pulse(phase, 5.68, 1.7);
  const nod = pulse(phase, .38, .96) + pulse(phase, 4.38, .88);
  const offer = pulse(phase, .61, 1.46) + pulse(phase, 4.64, 1.33);
  const flick = x => pulse(x, .13, .19) - pulse(x, .33, .21) * .28 + pulse(x, 3.10, .36) + pulse(x, 6.51, .27);
  const blink = phase > 2.82 && phase < 2.96 || phase > 3.12 && phase < 3.24 || phase > 7.33 && phase < 7.49;
  const smile = phase > .53 && phase < 1.17 || phase > 4.51 && phase < 5.20;
  const iris = !blink && !smile && (open || phase > 1.34 && phase < 6.3);
  return {
    iris, gaze: look * 1.7,
    head: [look * 1.8, -1.7 * breathe + 3.6 * nod, -1.5 * look - 1.15 * nod + (running ? .9 * Math.sin(stride) : .38 * breathe)],
    ear: -7.1 * flick(phase) + look * 1.5,
    earR: 6.8 * flick(phase - .1) - look,
    arm: [look * .8, -4.9 * offer - 1.1 * Math.sin(t * 2.53 - .3), -2.15 * offer + (running ? 2.7 * Math.sin(stride - .6) : 0)],
    tail: (running ? 8 * Math.cos(stride) : 5.5 * Math.sin(3.2 * t)) - offer * 2.6,
    foot: 12 * Math.sin(stride),
    hop: running ? -11 * Math.sin(stride / 2) ** 2 : 0,
  };
}

export async function mountGreeting(host, season, signal) {
  const pose = GREETINGS[season], reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!host || !pose || signal.aborted || reduced.matches) return;
  const sheet = new Image();
  sheet.src = 'assets/img/greeting/' + season + '.webp';
  // 정지 장면은 항상 먼저 보인다. 애니메이션 다운로드나 디코딩은 버튼을 막지 않는다.
  try { await sheet.decode(); } catch { return; }
  if (signal.aborted || !host.isConnected || reduced.matches) return;

  const running = season === 'loading';
  const [width, height] = pose.size;
  const stage = document.createElement('span'), layer = {};
  stage.setAttribute('aria-hidden', 'true');
  stage.className = 'greeting-motion';
  stage.dataset.season = season;
  Object.assign(stage.style, { width: width + 'px', height: height + 'px' });
  const [hx, hy] = pose.parts.head;
  for (const [id, [l, top, w, h, px, py, u, v]] of Object.entries(pose.parts)) {
    const child = /^(ear|iris|shut)/.test(id);
    const part = layer[id] = document.createElement('span');
    part.dataset.joint = id;
    Object.assign(part.style, {
      position: 'absolute', width: w + 'px', height: h + 'px',
      left: (child ? l-hx : l+pose.x) + 'px', top: (child ? top-hy : top+pose.y) + 'px',
      background: 'url("' + sheet.src + '") -' + u + 'px -' + v + 'px no-repeat',
      transformOrigin: px + 'px ' + py + 'px',
    });
    (child ? layer.head : stage).append(part);
  }
  const fit = () => {
    const scale = Math.max(host.clientWidth / width, host.clientHeight / height);
    stage.style.setProperty('--g-scale', scale);
  };
  const resize = new ResizeObserver(fit);
  resize.observe(host);
  fit();

  let id = 0, origin, last = -Infinity, elapsed = 0;
  const shift = ([x, y, a]) => 'translate(' + x + 'px,' + y + 'px) rotate(' + a + 'deg)';
  const rotate = (el, deg) => { if (el) el.style.transform = 'rotate(' + deg + 'deg)'; };
  function paint(t) {
    const p = greetingPose(t, pose.open, running);
    layer.head.style.transform = shift(p.head);
    layer.arm.style.transform = shift(p.arm);
    rotate(layer.ear, p.ear);
    rotate(layer.earR, p.earR);
    rotate(layer.tail, p.tail);
    rotate(layer.foot, p.foot);
    for (let i = 0; i < 2; i++) {
      const eye = layer['iris'+i];
      if (!eye) continue;
      eye.hidden = !p.iris;
      eye.style.transform = 'translateX(' + p.gaze + 'px)';
      layer['shut'+i].hidden = p.iris;
    }
    if (running) stage.style.setProperty('--g-hop', p.hop+'px');
  }
  const original = running && host.querySelector('.ld-cat');
  function finish() {
    cancelAnimationFrame(id);
    resize.disconnect();
    document.removeEventListener('visibilitychange', visible);
    reduced.removeEventListener('change', finish);
    stage.remove();
    if (original) original.style.removeProperty('visibility');
  }
  function tick(now) {
    if (signal.aborted || !host.isConnected) { finish(); return; }
    origin ??= now;
    if (now - last >= 1000 / 30 - .6) {
      last = now;
      elapsed = (now - origin) / 1000;
      paint(elapsed);
    }
    id = requestAnimationFrame(tick);
  }
  function visible() {
    cancelAnimationFrame(id);
    if (document.hidden) return;
    origin = performance.now() - elapsed * 1000;
    id = requestAnimationFrame(tick);
  }
  signal.addEventListener('abort', finish, { once: true });
  reduced.addEventListener('change', finish);
  document.addEventListener('visibilitychange', visible);
  paint(0);
  host.append(stage);
  if (original) original.style.visibility = 'hidden';
  visible();
}
