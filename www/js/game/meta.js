// 메타 시스템: 젤리(유료 재화), 행동력, 아르바이트생, 가게 확장, 테마, 출석/미션, 냥패스, 광고 보상.
// 씬 시뮬레이션(world.js)과 분리해 두고, 진행도는 bus 의 'progress' 이벤트로 받는다.
import { S, saveState } from '../core/state.js';
import { emit, on } from '../core/bus.js';
import { sfx } from '../core/sfx.js';
import * as R from '../core/rules.js';
import * as M from '../data/meta.js';
import { currentGoal } from '../data/goals.js';
import { world, addHelperActor, fxSparkle, say } from './world.js';
import { showRewarded } from '../platform/ads.js';
import { addToken, giveDeco, passLandmark } from '../data/town_deco.js';

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const seasonKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const seasonDaysLeft = (d = new Date()) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;

/** 보상 지급 (골드/냥젤리/행동력/테마/시즌 토큰/장식). source 는 운영 로그용. */
export function grant(r, source = '') {
  if (r.token) addToken(S, r.token);
  if (r.deco) r.deco.forEach((id) => giveDeco(S, id));
  if (r.landmark) { const id = passLandmark(); if (id) giveDeco(S, id); }
  if (r.gold) { S.gold += r.gold; S.stats.earned += r.gold; }
  if (r.gems) S.gems += r.gems;
  if (r.energy) S.energy = S.energy + r.energy; // 보상으로는 최대치를 넘겨 쌓을 수 있다
  if (r.theme) S.themes[r.theme] = true;
  if (r.themes) r.themes.forEach((t) => { S.themes[t] = true; });
  emit('grant', r, source);
  saveState();
}

export function spendGems(n, what) {
  if (S.gems < n) { sfx.no(); emit('needGems', n - S.gems); return false; }
  S.gems -= n;
  emit('spend', { gems: n }, what);
  return true;
}

// ── 날짜/시즌 전환, 행동력 회복 ──
export function tickMeta() {
  const today = dayKey();
  if (S.daily.day !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const kept = S.daily.day === dayKey(y) && S.daily.attended;
    S.daily = { day: today, streak: kept ? S.daily.streak : 0, attended: false, prog: {}, claimed: {}, ads: {} };
  }
  if (S.pass.season !== seasonKey()) S.pass = { season: seasonKey(), xp: 0, premium: false, free: {}, paid: {} };
  // 월간 냥젤리: 기간 안이면 하루에 한 번 그날 몫
  const mo = S.monthly;
  if (mo && mo.until > Date.now() && mo.last !== today) { mo.last = today; grant({ gems: mo.daily }, 'monthly'); emit('toast', `월간 냥젤리 오늘 몫 ${mo.daily}개를 받았어요`); }
  if (S.energy >= M.ENERGY_MAX) { S.energyAt = Date.now(); return; }
  const n = Math.floor((Date.now() - S.energyAt) / (M.ENERGY_REGEN_SEC * 1000));
  if (n > 0) { S.energy = Math.min(M.ENERGY_MAX, S.energy + n); S.energyAt += n * M.ENERGY_REGEN_SEC * 1000; }
}
export const energyWait = () => (S.energy >= M.ENERGY_MAX ? 0 : Math.max(0, M.ENERGY_REGEN_SEC - (Date.now() - S.energyAt) / 1000));

export function useEnergy(n) {
  tickMeta();
  if (S.energy < n) { sfx.no(); return false; }
  if (S.energy >= M.ENERGY_MAX) S.energyAt = Date.now();
  S.energy -= n;
  return true;
}

// ── 출석 ──
export const attendIndex = () => S.daily.streak % M.ATTEND.length;
export function claimAttend() {
  tickMeta();
  if (S.daily.attended) return null;
  const r = M.ATTEND[attendIndex()];
  S.daily.attended = true;
  S.daily.streak++;
  grant(r, 'attend');
  addPassXp(20);
  sfx.ding();
  return r;
}

// ── 일일 미션 ──
on('progress', (id, n) => {
  if (!S) return;
  tickMeta();
  S.daily.prog[id] = (S.daily.prog[id] || 0) + n;
  if (id === 'sell') addPassXp(n);
});
export const missionState = (m) => ({ now: Math.min(m.goal, S.daily.prog[m.id] || 0), done: (S.daily.prog[m.id] || 0) >= m.goal, claimed: !!S.daily.claimed[m.id] });
export function claimMission(id) {
  const m = M.MISSIONS.find((x) => x.id === id), st = missionState(m);
  if (!st.done || st.claimed) return false;
  S.daily.claimed[id] = true;
  grant({ gems: m.gems, token: m.token ?? M.MISSION_TOKEN }, 'mission:' + id);
  addPassXp(m.xp);
  sfx.ding();
  return true;
}

// ── 냥패스 ──
export function addPassXp(n) { S.pass.xp = Math.min(M.PASS.length * M.PASS_XP, S.pass.xp + n); }
export const passLevel = () => Math.floor(S.pass.xp / M.PASS_XP);
export const passClaimable = () => M.PASS.some((_, i) => i < passLevel() && (!S.pass.free[i] || (S.pass.premium && !S.pass.paid[i])));
export function claimPass(i, track) {
  if (i >= passLevel() || S.pass[track][i] || (track === 'paid' && !S.pass.premium)) return false;
  S.pass[track][i] = true;
  grant(M.PASS[i][track], `pass:${track}:${i + 1}`);
  sfx.ding();
  return true;
}

// ── 가게 확장 ──
export function expandShop() {
  const next = R.nextShop(S);
  if (!next || S.gold < next.cost) { sfx.no(); return false; }
  S.gold -= next.cost;
  S.shopLv = next.lv;
  for (let i = 0; i < 12; i++) fxSparkle(100 + Math.random() * 1080, 120 + Math.random() * 420, 3);
  sfx.ding();
  emit('toast', `가게가 '${next.name}'(으)로 커졌어요!`);
  emit('shop', next.lv);
  saveState();
  return true;
}

// ── 아르바이트생 ──
export const helperLocked = (d) => S.shopLv < d.needShop;
export function hireHelper(id, cur) {
  const d = M.HELPER_BY_ID[id];
  if (S.helpers[id] || helperLocked(d)) { sfx.no(); return false; }
  if (cur === 'gold') {
    if (!d.gold || S.gold < d.gold) { sfx.no(); return false; }
    S.gold -= d.gold;
  } else if (!spendGems(d.gems, 'helper:' + id)) return false;
  S.helpers[id] = true;
  const a = addHelperActor(id);
  fxSparkle(a.x, a.y - 60, 12);
  say(a, '열심히 할게요!', 2.5);
  sfx.meow();
  emit('toast', `${d.name}가 알바를 시작했어요!`);
  saveState();
  return true;
}

// ── 테마 ──
export const themeOwned = (id) => !!S.themes[id];
export function buyTheme(id) {
  const t = M.THEME_BY_ID[id];
  if (themeOwned(id) || t.via !== 'gems' || !spendGems(t.gems, 'theme:' + id)) return false;
  S.themes[id] = true;
  setTheme(id);
  sfx.ding();
  return true;
}
export function setTheme(id) {
  if (!themeOwned(id)) return false;
  S.theme = id;
  emit('theme', id);
  saveState();
  return true;
}

// ── 보상형 광고 (전면 광고 없음) ──
export const adLeft = (kind) => M.AD_LIMIT[kind] - (S.daily.ads[kind] || 0);
export async function adReward(kind) {
  tickMeta();
  if (adLeft(kind) <= 0) { sfx.no(); return false; }
  if (!(await showRewarded(kind))) return false;
  S.daily.ads[kind] = (S.daily.ads[kind] || 0) + 1;
  if (kind === 'energy') grant({ energy: M.AD_ENERGY }, 'ad:energy');
  if (kind === 'gems') grant({ gems: M.AD_GEMS }, 'ad:gems');
  if (kind === 'boost') { S.boostUntil = Math.max(Date.now(), S.boostUntil) + M.BOOST_SEC * 1000; saveState(); }
  sfx.ding();
  return true;
}
export function refillEnergyWithGems() {
  if (S.energy >= M.ENERGY_MAX || !spendGems(M.ENERGY_GEM_COST, 'energy')) return false;
  S.energy = M.ENERGY_MAX;
  saveState();
  return true;
}

// ── 미니게임 보상 ──
/** score 0~1 (얼마나 잘했는지). 골드는 현재 가게 수익에 비례. */
export function miniReward(game, score, raw) {
  const gold = Math.round(Math.max(20, R.offlineRate(S) * 240) * (0.3 + 0.7 * score)); // 지금 수익 4분어치 기준
  const gems = score >= 0.85 ? 3 : score >= 0.5 ? 1 : 0;
  const best = (S.mini.best[game] || 0) < raw;
  if (best) S.mini.best[game] = raw;
  S.mini.plays++;
  emit('progress', 'mini', 1);
  addPassXp(15);
  grant({ gold, gems }, 'mini:' + game);
  return { gold, gems, best };
}

// ── 목표 ──
export function goalState() {
  const def = currentGoal(S), now = Math.max(0, Math.min(def.goal, Math.floor(def.now(S))));
  return { def, now, done: now >= def.goal };
}
export function claimGoal() {
  const st = goalState();
  if (!st.done) return null;
  S.goal.i++;
  S.goal.base = S.stats.visits;
  grant(st.def.reward, 'goal:' + st.def.id);
  sfx.coin();
  emit('goal', S.goal.i);
  return st.def.reward;
}

/** 받을 수 있는 보상이 있는지 (HUD 빨간 점) */
export const hasClaimable = () => !S.daily.attended || M.MISSIONS.some((m) => { const s = missionState(m); return s.done && !s.claimed; }) || passClaimable();

export { world };
