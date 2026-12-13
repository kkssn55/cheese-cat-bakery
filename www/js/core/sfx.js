// WebAudio 로 만드는 간단한 효과음 (오디오 파일 없음)
import { S } from './state.js';
import { haptic } from '../platform/native.js';

let ac = null;
function tone(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
  if (!S?.settings.sound) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* 오디오 불가 환경 무시 */ }
}

// 골골송: 낮은 톱니파를 저역 필터에 통과시키고, 숨결처럼 느리게 흔든다. level 0~1.
let purrNodes = null, purrTick = 0;
function purr(level) {
  if (!S?.settings.sound) level = 0;
  if (level > 0.3 && performance.now() - purrTick > 420) { purrTick = performance.now(); haptic(); }
  try {
    if (!purrNodes) {
      if (level <= 0.02) return;
      ac ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      const lfo = ac.createOscillator(), lg = ac.createGain(), trem = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 26;
      f.type = 'lowpass'; f.frequency.value = 190;
      lfo.frequency.value = 1.3; lg.gain.value = 0.35; trem.gain.value = 0.65;
      lfo.connect(lg).connect(trem.gain);
      g.gain.value = 0;
      o.connect(f).connect(trem).connect(g).connect(ac.destination);
      o.start(); lfo.start();
      purrNodes = { o, lfo, g };
    }
    if (ac.state === 'suspended') ac.resume();
    purrNodes.g.gain.setTargetAtTime(level * 0.5, ac.currentTime, 0.12);
    if (level <= 0.01) {
      const n = purrNodes; purrNodes = null;
      setTimeout(() => { try { n.o.stop(); n.lfo.stop(); } catch { /* 이미 멈춤 */ } }, 500);
    }
  } catch { /* 오디오 불가 환경 무시 */ }
}

export const sfx = {
  purr,
  tap: () => tone(520, 0.07, 'triangle'),
  pop: () => tone(380, 0.12, 'sine', 0.09, 1.8),
  coin: () => { haptic(); tone(988, 0.08, 'square', 0.04); setTimeout(() => tone(1319, 0.14, 'square', 0.04), 70); },
  ding: () => { haptic('MEDIUM'); tone(784, 0.12, 'triangle'); setTimeout(() => tone(1047, 0.2, 'triangle'), 110); },
  meow: () => tone(700, 0.25, 'sawtooth', 0.04, 0.6),
  no: () => tone(200, 0.15, 'square', 0.04),
};
