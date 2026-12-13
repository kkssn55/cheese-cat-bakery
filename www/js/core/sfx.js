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

export const sfx = {
  tap: () => tone(520, 0.07, 'triangle'),
  pop: () => tone(380, 0.12, 'sine', 0.09, 1.8),
  coin: () => { haptic(); tone(988, 0.08, 'square', 0.04); setTimeout(() => tone(1319, 0.14, 'square', 0.04), 70); },
  ding: () => { haptic('MEDIUM'); tone(784, 0.12, 'triangle'); setTimeout(() => tone(1047, 0.2, 'triangle'), 110); },
  meow: () => tone(700, 0.25, 'sawtooth', 0.04, 0.6),
  no: () => tone(200, 0.15, 'square', 0.04),
};
