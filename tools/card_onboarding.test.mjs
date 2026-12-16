// 카드 전달과 첫 가게. 네이티브 시트 · 클립보드 · 저장소는 모의 객체만 사용한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COATS } from '../www/js/data/coats.js';
import { WELCOME_WINDOW_MS, WELCOME_DECO, CAMPAIGN, cardCode, parseCardCode, parseInbound, pastedCardCode, recordInbound, claimWelcome } from '../www/js/data/growth.js';
import { buildCardModel, shareCard, sharePayload, shareUrl, intentUrl, CARD_KINDS, SHARE_CHANNELS } from '../www/js/core/share_card.js';
import { advanceOnboarding, onboardingStep, receiveCard } from '../www/js/core/onboarding.js';
import { S, defaultState, loadState, saveState, writeLocal, exportSave, importSave } from '../www/js/core/state.js';

const HOUR = 3600000, start = Date.UTC(2026, 11, 31, 21);
const base = 'https://example.org/card';
const profile = { kind: 'profile', coat: 'milk' };
const code = cardCode(profile, 'threads', start);
const deep = 'cheesecat://card?code=' + code;
const fresh = () => ({ ...defaultState(), createdAt: start });

function stub(t, name, value) {
  const old = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
}

function device(t, initial) {
  let disk = JSON.stringify(initial), now = start;
  stub(t, 'localStorage', { getItem: () => disk, setItem: (_, raw) => { disk = raw; } });
  t.mock.method(Date, 'now', () => now);
  loadState();
  return (elapsed) => { now = start + elapsed; };
}

test('콜드 스타트 수신 시각이 저장 생성보다 이르면 이번 첫 실행 안에서만 인정한다', t => {
  let disk;
  stub(t, 'localStorage', { getItem: () => disk, setItem: (_, raw) => { disk = raw; } });
  t.mock.method(Date, 'now', () => start + 792);
  loadState(start);
  assert.equal(S.createdAt, start);
  assert.equal(S.lastSeen, start + 792);
  assert.equal(receiveCard(S, deep, start - 1), null);
  assert.equal(receiveCard(S, deep, start + 12).coat, 'milk');
  assert.equal(S.growth.first.at, start + 12);
  writeLocal();
  loadState(start - HOUR);
  assert.equal(S.createdAt, start);
  assert.equal(receiveCard(S, deep, start + 20), null);
  assert.equal(S.deco.inv[WELCOME_DECO.milk], 1);
});

test('공개 코드: 3종 × 전 채널 × 모든 털색이 문구 · HTTPS · 딥링크에서 같은 경로로 돌아온다', () => {
  const seen = new Set();
  for (const kind of CARD_KINDS) for (const source of SHARE_CHANNELS) for (const { id: coat } of COATS) {
    const s = fresh();
    Object.assign(s.cat, { name: '밤이', coat });
    const m = buildCardModel(s, { kind, showName: true });
    const payload = sharePayload(m, source, base + '?uid=private#fragment', start);
    const fields = { kind, coat, source, campaign: CAMPAIGN[kind] };
    const url = new URL(payload.url);
    assert.equal(url.hash, '');
    assert.equal(url.searchParams.get('code'), payload.code);
    assert.ok(payload.text.includes(payload.code));
    assert.deepEqual(parseCardCode(payload.code.toLowerCase(), start), fields);
    assert.deepEqual(parseInbound(url.href, start, base), fields);
    assert.deepEqual(parseInbound('cheesecat://card?code=' + payload.code, start), fields);
    assert.equal(cardCode({ kind, coat, uid: 'other' }, source, start + HOUR - 1), payload.code);
    assert.equal(seen.has(payload.code), false);
    seen.add(payload.code);
    const receiver = fresh();
    assert.equal(receiveCard(receiver, payload.code, start).deco, WELCOME_DECO[coat]);
    assert.equal(receiver.cat.coat, coat);
  }
});

test('공유 정제: 동의한 이름도 그림에만 · 링크, 인텐트, 문구에 자유 입력과 식별자가 섞이지 않음', () => {
  const s = fresh();
  Object.assign(s.cat, { name: '밤이', coat: 'constructor', accessory: '__proto__', level: '잘못된 값' });
  const m = buildCardModel(s, { showName: true });
  assert.deepEqual([m.name, m.coat, m.accessory, m.level], ['밤이', 'cheese', null, 1]);
  assert.equal(buildCardModel(s, { showName: 'true' }).name, null);
  const dirty = { ...m, uid: 'private', email: 'a@b.c', coatName: 'private', title: 'private', accessory: 'private' };
  const p = sharePayload(dirty, 'x', base + '?email=private#secret', start);
  for (const value of [p.text, p.url, intentUrl('x', p.text, p.url), intentUrl('threads', p.text, p.url)]) {
    assert.doesNotMatch(decodeURIComponent(value), /밤이|private|uid|email|secret|a@b.c/);
  }
  assert.equal(shareUrl({ ...m, coat: 'milk&uid=private' }, 'x', base), null);
  for (const win of [-1, '5551234', 5551234, 3.14, NaN]) {
    const opts = { kind: 'rival_win', record: { win, draw: 0, lose: 0 } };
    assert.equal(buildCardModel(s, opts).record, null);
    assert.doesNotMatch(sharePayload({ ...m, ...opts }, 'x', base, start).text, /승|5551234/);
  }
  for (const bad of ['not a url', 'http://example.org/card', 'https://user@example.org/card']) assert.equal(shareUrl(m, 'x', bad), null);
  assert.equal(sharePayload(m, 'x').url, null, '랜딩 미등록 시 임의 주소를 붙이지 않음');
});

test('코드 시각 경계: 발급 시간대 직전 · 시작 · 24시간 직전 · 정확히 만료 · 이후', () => {
  const until = start + WELCOME_WINDOW_MS;
  for (const [now, valid] of [[start - 1, false], [start, true], [until - 1, true], [until, false], [until + 1, false]]) {
    assert.equal(!!parseCardCode(code, now), valid);
    assert.equal(!!parseInbound(deep, now), valid);
    assert.equal(!!parseInbound(shareUrl(profile, 'threads', base, start), now, base), valid);
  }
  assert.equal(parseCardCode(code, NaN), null);
  assert.equal(parseCardCode(code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'), start), null);
});

test('잘못된 호스트 · 중복 키 · 상충하는 UTM · 만료 코드가 첫 귀속과 선물을 선점하지 않음', () => {
  const s = fresh(), original = structuredClone(s);
  const validQuery = '&c=profile&coat=milk&utm_source=threads&utm_campaign=cat_card';
  for (const raw of [
    'bad', 'https://other.invalid/?utm_source=x', 'cheesecat://other?code=' + code,
    'cheesecat://card/other?code=' + code, 'cheesecat://user@card?code=' + code,
    'cheesecat://card?code=bad' + validQuery, 'cheesecat://card?code=' + validQuery,
    'cheesecat://card?code=' + cardCode(profile, 'threads', start - WELCOME_WINDOW_MS) + validQuery,
    deep + '&code=' + code, deep + '&coat=milk&coat=milk', deep + '&c=collection',
    deep + '&utm_source=x', deep + '&utm_campaign=collection', deep + '&utm_medium=paid',
    deep + '&utm_content=profile-milk-extra', 'cheesecat://card?utm_source=x', 'cheesecat://card?coat=unknown',
  ]) assert.equal(receiveCard(s, raw, start), null, raw);
  assert.deepEqual(s, original);
  assert.equal(parseInbound(base + '/else?code=' + code, start, base), null);
  assert.equal(recordInbound(s, { ...profile, source: 'user123', campaign: 'cat_card' }, start), false);
  assert.ok(receiveCard(s, deep + '&uid=private&email=a@b.c', start));
  assert.doesNotMatch(JSON.stringify(s.growth), /private|uid|email|code|C1-|a@b.c/);
});

test('붙여넣기: 문구와 링크가 같은 코드일 때만 채우고 잘못된 주소나 두 코드가 섞이면 거부', () => {
  const p = sharePayload(profile, 'threads', base, start);
  const other = cardCode(profile, 'x', start);
  for (const text of [code, code.toLowerCase(), deep, p.text, p.url, p.text + ' ' + p.url]) {
    assert.equal(pastedCardCode(text, start, base), code);
  }
  for (const text of [null, '', code + '    ' + other, p.url + '&code=' + code,
    deep + '&utm_source=x', 'https://other.invalid/?code=' + code, p.text + ' ' + shareUrl(profile, 'x', base, start)]) {
    assert.equal(pastedCardCode(text, start, base), null);
  }
  assert.equal(pastedCardCode(p.text, start + WELCOME_WINDOW_MS), null);
  assert.equal(cardCode(profile, 'x', Number.MAX_SAFE_INTEGER), null);
});

test('기존 환영 기간: 과거 시계 · 24시간 경계 · 기록과 수령 사이의 만료 차단', () => {
  const inbound = parseCardCode(code, start);
  for (const delta of [-1, WELCOME_WINDOW_MS, WELCOME_WINDOW_MS + 1]) {
    const s = fresh();
    assert.equal(recordInbound(s, inbound, start + delta), false);
    assert.equal(s.growth, undefined);
  }
  const s = fresh();
  assert.ok(recordInbound(s, inbound, start + 1));
  assert.equal(claimWelcome(s, start), null);
  assert.equal(claimWelcome(s, start + WELCOME_WINDOW_MS), null);
  assert.equal(s.growth.welcome, false);
});

test('첫 코드 귀속 한 번: 콜드 스타트 · 딥링크 재수신 · 다른 코드 · 재실행 · 클라우드 복원', (t) => {
  const advance = device(t);
  advance(5000);
  assert.ok(receiveCard(S, code));
  writeLocal();
  const first = structuredClone(S.growth), cloud = JSON.parse(exportSave());
  assert.equal(S.lastSeen, start, '유입 처리로 오프라인 정산 기준을 밀지 않는다');
  assert.equal(Object.hasOwn(cloud, 'onboarding'), false);
  assert.equal(Object.hasOwn(cloud, 'growth'), false);
  advance(8000);
  loadState();
  const another = cardCode({ kind: 'profile', coat: 'grey' }, 'x', start);
  for (const input of [deep, code, another]) assert.equal(receiveCard(S, input), null);
  importSave(JSON.stringify({ ...cloud, growth: { first: { source: 'x' }, welcome: false }, onboarding: { done: 0 } }));
  assert.deepEqual(S.growth, first);
  assert.equal(onboardingStep(S), 'name');
  assert.equal(receiveCard(S, another), null);
  assert.equal(claimWelcome(S), null);
  loadState();
  assert.deepEqual(S.growth, first);
  assert.deepEqual(S.deco.inv, { w_cat_apron: 1 });
  assert.equal(S.cat.coat, 'milk');
});

test('기존 저장 · 다른 가게 클라우드 복원은 첫 실행 제외, 외부 유입 기록을 가져오지 않음', (t) => {
  const old = fresh();
  delete old.onboarding;
  old.cat.name = '기존';
  old.cat.coat = 'grey';
  device(t, old);
  for (const s of [S, loadState()]) {
    assert.equal(onboardingStep(s), null);
    assert.equal(receiveCard(s, code), null);
    assert.equal(s.cat.coat, 'grey');
  }
  importSave(JSON.stringify({ ...old, growth: { first: { source: 'x' } }, onboarding: { open: 0 } }));
  assert.equal(S.growth, undefined);
  assert.equal(onboardingStep(S), null);
  assert.deepEqual(S.deco.inv, {});
});

test('신규 저장에서 기존 계정으로 교체하면 기기 첫 경로만 유지하고 온보딩은 닫는다', (t) => {
  device(t);
  receiveCard(S, code);
  const first = structuredClone(S.growth), remote = fresh();
  remote.createdAt -= WELCOME_WINDOW_MS;
  remote.cat.name = '이전';
  remote.cat.coat = 'calico';
  importSave(JSON.stringify(remote));
  assert.equal(onboardingStep(S), null);
  assert.equal(receiveCard(S, code), null);
  assert.deepEqual(S.growth, first);
  assert.equal(S.cat.coat, 'calico');
  assert.deepEqual(S.deco.inv, {});
});

test('온보딩: 실수입 3회 → 첫 목표 수령 → 꾸미기 → 카드 도달. 매번 재실행해도 이어지며 공유 강제 · 추가 보상 없음', (t) => {
  const advance = device(t);
  const resume = (ms, expected) => {
    advance(ms); saveState(); loadState();
    assert.equal(onboardingStep(S), expected);
  };
  assert.equal(onboardingStep(S), 'name');
  S.cat.name = '봄이';
  resume(1000, 'ticks3');
  S.stats.ticks = 2;
  resume(18000, 'ticks3');
  S.stats.ticks = 3;
  resume(25000, 'firstGoal');
  S.goal.i = 1;
  resume(26000, 'decor1');
  S.decor.plant1 = true;
  resume(90000, 'card');
  advance(95000);
  advanceOnboarding(S, Date.now(), true);
  resume(96000, null);
  assert.deepEqual(S.onboarding, { open: 0, name: 1, ticks3: 25, firstGoal: 26, decor1: 90, card: 95, done: 95 });
  const saved = structuredClone(S.onboarding);
  advance(620000);
  advanceOnboarding(S, Date.now(), true);
  importSave(exportSave());
  assert.deepEqual(S.onboarding, saved);
  assert.equal(receiveCard(S, code), null);
  assert.deepEqual([S.gold, S.gems, S.deco.inv], [0, 0, {}]);
});

test('카드를 먼저 열어도 재열기 불필요 · 늦게 받은 카드로 이미 이름 지은 고양이의 털색을 덮지 않음', () => {
  const s = fresh();
  s.cat.name = '모찌';
  s.cat.coat = 'calico';
  advanceOnboarding(s, start, true);
  assert.ok(receiveCard(s, deep, start + 1));
  assert.equal(s.cat.coat, 'calico');
  assert.equal(onboardingStep(s), 'ticks3');
  s.goal.i = 2;
  advanceOnboarding(s, start + 60000);
  assert.equal(onboardingStep(s), null);
  assert.equal(s.onboarding.card, 0);
  assert.equal(s.onboarding.done, 60);
});

test('공유 시트 실패 → 웹 → 저장과 인텐트. 취소하면 자동 저장이나 게시 창 없음', async (t) => {
  const m = buildCardModel(fresh()), png = 'data:image/png;base64,AAAA';
  const sent = [], saved = [], opened = [];
  const native = {
    Filesystem: { writeFile: async () => ({ uri: 'cache' }) },
    Share: { share: async (p) => { sent.push(p); } },
  };
  const opts = { plugin: (name) => native[name], base, now: start };
  stub(t, 'document', { createElement: () => ({ click() { saved.push(this.download); } }) });
  stub(t, 'window', { open: (url) => opened.push(url) });
  const web = { canShare: () => true, share: async (p) => { sent.push(p); } };
  stub(t, 'navigator', web);
  assert.equal(await shareCard(m, png, 'x', opts), 'sheet');
  assert.equal(parseInbound(sent[0].url, start, base).source, 'x');
  assert.ok(sent[0].text.includes(new URL(sent[0].url).searchParams.get('code')));
  native.Share.share = async () => { throw new Error('Share canceled'); };
  assert.equal(await shareCard(m, png, 'x', opts), 'cancel');
  assert.equal(sent.length, 1);
  native.Share.share = async () => { throw new Error('offline'); };
  assert.equal(await shareCard(m, png, 'threads', opts), 'web');
  assert.match(sent[1].text, /utm_source=threads/);
  web.share = async () => { throw new DOMException('cancel', 'AbortError'); };
  assert.equal(await shareCard(m, png, 'x', opts), 'cancel');
  assert.deepEqual([saved, opened], [[], []]);
  web.share = async () => { throw new Error('file sharing failed'); };
  assert.equal(await shareCard(m, png, 'x', opts), 'download');
  assert.equal(saved.length, 1);
  assert.equal(new URL(opened[0]).searchParams.get('url'), sent[0].url);
});
