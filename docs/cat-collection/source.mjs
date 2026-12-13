// Pinned #14 sources only. Never import the app from the docs branch.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

export const revision = '66cb05889c3871b72c1f66dd17996240e9171378';
const dir = mkdtempSync(join(tmpdir(), 'cat-collection-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const manifest = 'www/assets/img/guests/guests.json';
const detector = 'firebase/functions/detect.js';
try {
  const input = execFileSync('git', ['archive', revision, 'www/js', manifest, detector],
    { cwd: join(import.meta.dirname, '../..'), maxBuffer: 8 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', dir], { input });
} catch (cause) {
  throw Error('Need Git, tar and the pinned commit. Run git fetch origin ' + revision, { cause });
}
export const ready = JSON.parse(readFileSync(join(dir, manifest), 'utf8')).ready;
export const { detect } = createRequire(import.meta.url)(join(dir, detector));

// Monday noon UTC, fixed device clock, deterministic choices. All data is synthetic.
process.env.TZ = 'UTC';
const Clock = Date;
let now = Clock.parse('2026-12-14T12:00:00Z');
globalThis.Date = class extends Clock {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};
export function shift(days) { now += days * 86400000; }
let seed = 4553;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
globalThis.window = globalThis;
globalThis.fetch = () => { throw Error('network disabled'); };
const storage = new Map();
globalThis.localStorage = {
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, v),
  removeItem: k => storage.delete(k),
};
const load = name => import(pathToFileURL(join(dir, 'www/js', name + '.js')));
export const state = await load('core/state');
export const idle = await load('core/idle');
export const world = await load('game/world');
export const meta = await load('game/meta');
export const data = await load('data/meta');
export const goals = await load('data/goals');
export const { DECOR_BY_ID } = await load('data/decor');
export const { BREAD_BY_ID } = await load('data/breads');
export const { STAFF } = await load('data/staff');
export const { CUSTOMERS, DEX_GEMS, SECRET_CHANCE } = await load('data/customers');
export const { CARDS } = await load('data/cat');
export const { COATS } = await load('data/coats');
export const { RUSH_SEC } = await load('core/rush');

export function reset() {
  storage.clear();
  const s = state.loadState();
  s.cat.name = '모찌';
  s.settings.sound = false;
  world.initWorld();
  world.world.guestT = 1e6;
  world.world.invite = null;
  meta.tickMeta();
  return s;
}
