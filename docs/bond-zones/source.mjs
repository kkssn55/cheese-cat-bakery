// Always exercise the pinned modules, including when the PR is reviewed on main.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

export const revision = '66cb05889c3871b72c1f66dd17996240e9171378';
const cwd = join(import.meta.dirname, '../..');
const dir = mkdtempSync(join(tmpdir(), 'bond-zones-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const detector = 'firebase/functions/detect.js';
try {
  const input = execFileSync('git', ['archive', revision, 'www/js', detector], { cwd, maxBuffer: 8 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', dir], { input });
} catch (cause) {
  throw Error('Need Git, tar and the pinned snapshot. Run git fetch origin ' + revision, { cause });
}

export function proposal(ref, folder) {
  return JSON.parse(execFileSync('git', ['show', ref + ':docs/' + folder + '/model.json'], { cwd, encoding: 'utf8' }));
}

process.env.TZ = 'Asia/Seoul';
const Clock = Date;
export const start = Clock.parse('2029-01-01T15:00:00+09:00'); // Monday; D30 is still January
let now = start, seed;
export const at = seconds => { now = start + seconds * 1000; };
globalThis.Date = class extends Clock {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
globalThis.window = globalThis;
globalThis.fetch = () => { throw Error('network disabled'); };
const store = new Map();
globalThis.localStorage = {
  setItem: (k, v) => store.set(k, v),
  getItem: k => store.get(k) ?? null,
  removeItem: k => store.delete(k),
};
const load = name => import(pathToFileURL(join(dir, 'www/js', name + '.js')));
export const state = await load('core/state');
export const idle = await load('core/idle');
export const rules = await load('core/rules');
export const G = await load('game/world');
export const M = await load('game/meta');
export const D = await load('data/meta');
export const town = await load('data/town_content');
export const goals = await load('data/goals');
export const { TREATS, ACCESSORIES, CARDS } = await load('data/cat');
export const { RUSH_SEC } = await load('core/rush');
export const { detect } = createRequire(import.meta.url)(join(dir, detector));

export function reset() {
  at(0);
  seed = 66058;
  store.clear();
  const s = state.loadState();
  s.settings.sound = false;
  s.cat.name = '모찌';
  M.tickMeta();
  G.initWorld();
  // Suppress uncontrolled arrivals, random naps and optional gifts.
  const w = G.world;
  w.cat.t = w.guestT = w.giftT = w.shiftT = w.playT = w.flyerT = Infinity;
  w.time = 0;
  return s;
}

// Use the actual checkout, progress and heart animation callbacks. Skip pathfinding.
export function visitor() {
  G.world.customers.length = 0;
  const c = G.spawnCustomer('bunny');
  c.state = 'browse';
  c.t = 0;
  return c;
}
