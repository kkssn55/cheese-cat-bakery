// 아주 작은 이벤트 버스 (게임 로직 → UI 알림용)
const handlers = {};
export const on = (ev, fn) => { (handlers[ev] ||= []).push(fn); };
export const emit = (ev, ...args) => { (handlers[ev] || []).forEach((fn) => fn(...args)); };
