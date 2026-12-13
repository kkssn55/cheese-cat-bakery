// 낮밤 변화. 게임 시간(기본, 하루 = 10분) 또는 실제 시계를 따른다.
import { S } from '../core/state.js';

export const DAY_SEC = 600;      // 게임 속 하루 길이(초)
const DAYLIGHT_SHARE = 0.65;     // 그중 낮(06~18시)이 차지하는 비율

export function advanceDay(dt) { S.dayT = (S.dayT + dt) % DAY_SEC; }

export function currentHour() {
  if (S.settings.clock === 'real') {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }
  const k = S.dayT / DAY_SEC;
  return k < DAYLIGHT_SHARE ? 6 + (k / DAYLIGHT_SHARE) * 12 : (18 + ((k - DAYLIGHT_SHARE) / (1 - DAYLIGHT_SHARE)) * 12) % 24;
}

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
export function mix(a, b, t) {
  const p = hex(a), q = hex(b);
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`;
}
const mix3 = (day, sunset, night, warm, dark) => {
  const a = hex(day), b = hex(sunset), c = hex(night);
  return '#' + a.map((v, i) => {
    const w = v + (b[i] - v) * warm;
    return Math.round(w + (c[i] - w) * dark).toString(16).padStart(2, '0');
  }).join('');
};

/** 현재 시각의 조명 상태 */
export function dayState() {
  const hour = currentHour();
  const dark = hour >= 12 ? smooth(17.6, 20, hour) : 1 - smooth(4.6, 7, hour);      // 0 낮 → 1 밤
  const warm = Math.exp(-((hour - 18.2) ** 2) / 1.4) + Math.exp(-((hour - 6.2) ** 2) / 1.0); // 노을/새벽
  return {
    hour, dark, warm: Math.min(1, warm),
    isNight: dark > 0.5,
    skyTop: mix3('#a9d8f5', '#ff9d7c', '#232c5c', Math.min(1, warm), dark),
    skyBot: mix3('#e6f4fb', '#ffd9a0', '#4b5796', Math.min(1, warm), dark),
    // 씬 전체에 multiply 로 입히는 색
    tint: mix3('#ffffff', '#ffd2b4', '#8088c8', Math.min(1, warm) * 0.7, dark * 0.8),
  };
}
