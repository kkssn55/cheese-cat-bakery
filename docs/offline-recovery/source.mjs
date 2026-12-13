import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { checkout } from './checkout.mjs';
export { revision } from './checkout.mjs';
const root = checkout();

// Fixed Sunday brunch time. No real clock, device storage, auth or HTTP.
process.env.TZ = 'UTC';
export const start = Date.parse('2026-12-13T11:00:00Z');
let now = start;
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};
export const at = seconds => { now = start + seconds * 1000; };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.fetch = () => { throw Error('network disabled'); };
export const key = 'cheesecat.save.v1';
const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};

// Just enough DOM to invoke the real showOffline → onTap handlers.
// Dispatch both events before resolving the ad promise, never require a GPU.
const nodes = new Map();
class Element {
  nodeType = 1;
  children = [];
  append(...items) { this.children.push(...items); }
  setAttribute(k, v) { if (k === 'id') nodes.set(v, this); }
  addEventListener(k, fn) { this[k] = fn; }
  remove() { this.removed = true; }
}
globalThis.document = {
  createElement: () => new Element(), createTextNode: text => ({ nodeType: 3, text }),
  querySelector: () => new Element(),
};
export function tap(id) { nodes.get('offline-' + id).pointerdown({ stopPropagation() {} }); }
export const settle = () => new Promise(resolve => setImmediate(resolve));
const load = name => import(pathToFileURL(join(root, 'www/js', name + '.js')));
export const state = await load('core/state');
export const idle = await load('core/idle');
export const world = await load('game/world');
export const online = await load('game/online');
export const meta = await load('game/meta');
export const ui = await load('ui/ui');
export const rush = await load('ui/ovenrush');
export const { RUSH_MAX } = await load('core/rush');
export const { DECOR } = await load('data/decor');
export const { HELPERS } = await load('data/meta');
export const { detect, DEFAULTS } = createRequire(import.meta.url)(join(root, 'firebase/functions/detect.js'));
(await load('game/art')).img.cheese = { src: '' };

// Only use the in-memory queue. Capture checkClock output before any real request.
const cloud = await load('platform/cloud');
export const logs = [];
cloud.fs.add = async (collection, entry) => logs.push([collection, entry.msg, JSON.parse(entry.data)]);
globalThis.fetch = async path => {
  if (path !== 'firebase-config.json') throw Error('network disabled');
  return { json: async () => ({ apiKey: 'local', projectId: 'local' }) };
};
await cloud.initCloud();

export function fresh() {
  const s = state.defaultState();
  s.cat.name = '모찌';
  s.settings.sound = false;
  return s;
}
export function loadLocal(s) {
  localStorage.setItem(key, typeof s === 'string' ? s : JSON.stringify(s));
  return state.loadState();
}
// Same settlement order as startGame in main.js, omitting graphics and the frame loop.
export function open() {
  world.initWorld();
  meta.tickMeta();
  const reward = world.applyOffline();
  if (reward.gold) ui.showOffline(reward);
  state.saveState();
  return reward;
}
