// Always exercise the pinned modules, including when the PR is reviewed on main.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const revision = '288b7bac43141b2683f6a098b5bf2009e493211f';
const cwd = join(import.meta.dirname, '../..');
const dir = mkdtempSync(join(tmpdir(), 'town-economy-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const manifest = 'www/assets/img/guests/guests.json';
try {
  const input = execFileSync('git', ['archive', revision, 'www/js', manifest], { cwd, maxBuffer: 8 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', dir], { input });
} catch (cause) {
  throw Error('Need Git, tar and the pinned snapshot. Run git fetch origin ' + revision, { cause });
}

// Run the sensitivity case in a separate process. Only the temporary archive is changed.
export const probe = process.argv.includes('--repeat-probe');
if (probe) {
  const path = join(dir, 'www/js/game/world.js');
  const source = readFileSync(path, 'utf8');
  const term = 'I.coinsPerTick(S) * 15 * who.pay';
  if (source.split(term).length !== 2) throw Error('Re-audit the guest gift formula');
  // guestLeaves increments S.dex before calculating the gift.
  writeFileSync(path, source.replace(term, 'I.coinsPerTick(S) * (S.dex[c.kind] > 1 ? 3 : 15) * who.pay'));
}

process.env.TZ = 'Asia/Seoul';
const Clock = Date;
export const start = Clock.parse('2029-01-01T15:00:00+09:00'); // Monday, outside brunch
let now = start, seed;
export const at = seconds => { now = start + seconds * 1000; };
globalThis.Date = class extends Clock {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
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
export const G = await load('game/world');
export const M = await load('game/meta');
export const D = await load('data/meta');
export const { emit, on } = await load('core/bus');
export const rush = await load('core/rush');
export const oven = await load('ui/ovenrush');
export const town = await load('data/town_content');
export const { GOALS, UNLOCK_AT } = await load('data/goals');
export const { CUSTOMERS, SECRET_CHANCE } = await load('data/customers');
export const { GUEST_SHEETS } = await load('data/guest_sheets');
export const { dayState } = await load('game/daynight');
export const { ready } = JSON.parse(readFileSync(join(dir, manifest), 'utf8'));

export function reset(value = 1) {
  at(0);
  seed = value;
  store.clear();
  const s = state.loadState();
  s.cat.name = '모찌';
  s.settings.sound = false;
  M.tickMeta();
  G.initWorld();
  // Keep the actual guest lane, checkout and heart flights. No optional pop-ups or naps.
  Object.assign(G.world, { time: 0, guestT: 1.5, invite: null, giftT: Infinity,
    playT: Infinity, shiftT: Infinity, flyerT: Infinity, flyer: 0, lastTick: 0 });
  G.world.cat.t = Infinity;
  return s;
}
