// 라이벌 오픈 이벤트 · 공유 카드 · 유입 (docs/rival-share-growth/README.md)
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tools/rival_share_growth.test.mjs
// npm test: tools/run_tests.mjs 의 unit 묶음
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RIVAL_EVENT, RIVAL_CHALLENGES, RIVAL_SHOP, RIVAL_BUNDLE, STAMPS, CHALLENGES_PER_DAY, RIVAL_REMATCH, RIVAL_EVENTS, RIVAL_FRIEND_END,
} from '../www/js/data/rival_event.js';
import {
  kstDayNo, dayNoOf, eventDay, eventPhase, dayPicks, targetOf, rivalState, updateRival, rivalShopBuy, canBuyBundle, grantBundle, record, todayOutlook, rivalNeighbor, currentRivalEvent, rivalWins, rivalOpen,
} from '../www/js/core/rival_event.js';
import {
  buildCardModel, MODEL_KEYS, cleanCatName, shareText, shareUrl, intentUrl, drawCard, catImagePath, breadImagePath, CARD_KINDS, CARD_SIZES, SHARE_LINK_BASE, renderCard,
} from '../www/js/core/share_card.js';
import { parseInbound, recordInbound, claimWelcome, suggestedCoat, WELCOME_WINDOW_MS, WELCOME_DECO } from '../www/js/data/growth.js';
import { DECO_BY_ID } from '../www/js/data/town_deco.js';
import { COATS } from '../www/js/data/coats.js';
import { CARDS } from '../www/js/data/cat.js';
import { defaultState, loadState, saveState, importSave, exportSave } from '../www/js/core/state.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const EV = { ...RIVAL_EVENT, start: '2026-12-21' };
const at = (ymd, hh = 12) => Date.UTC(...ymd.split('-').map((v, i) => (i === 1 ? v - 1 : +v)), hh - 9); // KST hh시
const dayT = (d, hh = 12) => at('2026-12-21', hh) + d * 86400000;
const fresh = (o = {}) => Object.assign(defaultState(), { shopLv: 1 }, o);
/** 그날 과제를 n 개 끝낸다(목표만큼 누적값을 올린다) */
function play(S, d, n, ev = EV) {
  const picks = dayPicks(d, ev);
  for (const id of picks.slice(0, n)) {
    const need = targetOf(id, S.shopLv);
    if (id === 'play') S.mini.plays += need; else S.stats[{ sell: 'sold', serve: 'served', bake: 'baked', pet: 'pets', clean: 'cleans' }[id]] += need;
  }
}

test('라이벌 이벤트: 일정 · KST 날짜 · 열리지 않은 이벤트는 상태를 만들지 않는다', () => {
  assert.equal(kstDayNo(at('2026-12-21', 0)), dayNoOf('2026-12-21'), 'KST 자정 = 그날');
  assert.equal(kstDayNo(at('2026-12-21', 0) - 1), dayNoOf('2026-12-20'), 'KST 자정 1ms 전 = 전날');
  assert.equal(eventPhase(Date.now()), 'closed', '개최일은 사람이 정한다(start null)');
  const S = fresh();
  assert.equal(updateRival(S).phase, 'closed'); assert.equal(S.events, undefined, '닫힌 이벤트는 세이브를 건드리지 않는다');
  assert.equal(eventPhase(dayT(-1), EV), 'before'); assert.equal(eventPhase(dayT(0), EV), 'active');
  assert.equal(eventPhase(dayT(6, 23), EV), 'active'); assert.equal(eventPhase(dayT(7), EV), 'after');
  assert.equal(eventDay(dayT(3), EV), 3);
});

test('라이벌 이벤트: 날짜 씨앗 과제 — 같은 날은 같은 3개(서로 다름), 날마다 바뀐다 · 목표는 가게 단계로 커지고 상한이 있다', () => {
  const ids = RIVAL_CHALLENGES.map((c) => c.id), seen = new Set();
  for (let d = 0; d < EV.days; d++) {
    const p = dayPicks(d, EV);
    assert.deepEqual(p, dayPicks(d, EV), '결정적');
    assert.equal(p.length, CHALLENGES_PER_DAY); assert.equal(new Set(p).size, CHALLENGES_PER_DAY, '겹치지 않음');
    assert.ok(p.every((id) => ids.includes(id)));
    seen.add(p.join());
  }
  assert.ok(seen.size >= 5, `7일 동안 과제 조합이 바뀐다(${seen.size})`);
  assert.equal(targetOf('sell', 1), 30); assert.equal(targetOf('sell', 5), 90);
  assert.equal(targetOf('pet', 5), 8, '쓰다듬기는 하트 상한 안');
  for (const c of RIVAL_CHALLENGES) for (let lv = 1; lv <= 5; lv++) assert.ok(targetOf(c.id, lv) <= c.cap && targetOf(c.id, lv) >= c.target);
});

test('라이벌 이벤트: 그날 시작값 대비 진행 · 과제 2개 = 승, 1개 = 무, 0 = 마롱 승 · 도장 · 져도 골드 · 젤리 · 재료가 줄지 않는다', () => {
  const S = fresh({ gold: 1234, gems: 56 });
  S.stats.sold = 500; S.stats.served = 400; // 이벤트 전 누적은 세지 않는다
  let v = updateRival(S, dayT(0), EV);
  assert.equal(v.phase, 'active'); assert.equal(v.day, 0); assert.ok(v.picks.every((p) => p.have === 0 && !p.done), '시작값에서 0');
  play(S, 0, 2); v = updateRival(S, dayT(0, 20), EV);
  assert.equal(v.picks.filter((p) => p.done).length, 2); assert.equal(v.stamps, 2 * STAMPS.challenge); assert.equal(todayOutlook(v), 'win');
  assert.equal(v.newly.length, 2, '새로 끝낸 과제를 알려 준다');
  assert.equal(updateRival(S, dayT(0, 21), EV).newly.length, 0, '같은 과제 도장은 한 번');
  play(S, 1, 1); updateRival(S, dayT(1), EV); play(S, 1, 1); // 1일: 다음 날 시작값 뒤 1개
  v = updateRival(S, dayT(1, 22), EV);
  // 2일은 안 들어옴 → 3일에 들어오면 1일 무 · 2일 마롱 승
  v = updateRival(S, dayT(3), EV);
  assert.deepEqual(v.record, { win: 1, draw: 1, lose: 1 });
  assert.equal(v.stamps, 2 + STAMPS.win + 1 + STAMPS.draw + STAMPS.lose);
  assert.equal(S.gold, 1234); assert.equal(S.gems, 56, '이벤트는 재화를 빼앗지도 주지도 않는다');
  assert.equal(S.stats.sold >= 500, true);
});

test('라이벌 이벤트: 시계를 뒤로 돌려도 되돌아가지 않는다 · 끝난 뒤 4승이면 엔딩 도장 5(한 번)', () => {
  const S = fresh();
  for (let d = 0; d < 4; d++) { updateRival(S, dayT(d), EV); play(S, d, 2); updateRival(S, dayT(d, 23), EV); }
  const before = JSON.stringify(S.events.rival);
  updateRival(S, dayT(1), EV);
  assert.equal(JSON.stringify(S.events.rival), before, '과거 시각은 무시');
  for (let d = 4; d < 7; d++) { updateRival(S, dayT(d), EV); play(S, d, 1); updateRival(S, dayT(d, 23), EV); }
  const v = updateRival(S, dayT(7), EV);
  assert.equal(v.phase, 'after'); assert.deepEqual(v.record, { win: 4, draw: 3, lose: 0 }); assert.ok(v.ending);
  assert.ok(v.newly.includes('rival_friend'));
  const s1 = v.stamps;
  assert.equal(s1, 4 * (2 + STAMPS.win) + 3 * (1 + STAMPS.draw) + STAMPS.ending, '4승(2개씩) + 3무 + 엔딩 = 31');
  assert.equal(updateRival(S, dayT(9), EV).stamps, s1, '엔딩 도장은 한 번');
  // 기획 약속: 이 도장으로 무료 상점 전부
  const total = RIVAL_SHOP.reduce((n, i) => n + i.cost, 0);
  assert.equal(total, 30); assert.ok(s1 >= total, `무료 상점 ${total} ≤ 도장 ${s1}`);
  for (const it of RIVAL_SHOP) assert.equal(rivalShopBuy(S, it.id, EV), null, it.id);
  assert.equal(rivalShopBuy(S, RIVAL_SHOP[0].id, EV), '이미 받았어요');
  assert.equal(rivalShopBuy(S, 'nope', EV), '없는 상품');
  const T = fresh(); updateRival(T, dayT(0), EV);
  assert.equal(rivalShopBuy(T, RIVAL_SHOP[0].id, EV), '도장이 모자라요');
  assert.deepEqual(record(rivalState(T, EV)), { win: 0, draw: 0, lose: 0 });
});

test('라이벌 엔딩 → 이웃 마롱: 엔딩 전에는 아님 · 엔딩 뒤 이웃(한 번만 기록) · 다음 개최로 이벤트 상태가 새로 시작돼도 이웃은 남는다 · 4승 못 하면 아님', () => {
  const S = fresh();
  assert.equal(rivalNeighbor(S), false, '새 게임');
  for (let d = 0; d < 7; d++) { updateRival(S, dayT(d), EV); play(S, d, 2); updateRival(S, dayT(d, 23), EV); }
  assert.equal(rivalNeighbor(S), false, '마지막 날 판정 전');
  updateRival(S, dayT(7), EV); updateRival(S, dayT(8), EV);
  assert.equal(rivalNeighbor(S), true, '엔딩 뒤 이웃');
  assert.deepEqual(S.events.neighbors, ['marong'], '한 번만 기록');
  const EV2 = { ...EV, id: EV.id + '_2', start: '2027-06-21' };
  rivalState(S, EV2);
  assert.equal(S.events.rival.ending, false, '다음 개최는 새로 시작');
  assert.equal(rivalNeighbor(S), true, '이웃은 그대로');
  const T = fresh();
  for (let d = 0; d < 7; d++) { updateRival(T, dayT(d), EV); play(T, d, d < 3 ? 2 : 1); updateRival(T, dayT(d, 23), EV); }
  updateRival(T, dayT(7), EV);
  assert.equal(rivalNeighbor(T), false, '3승 4무 → 우정 엔딩 짧은 판, 이웃 아님');
  assert.equal(rivalNeighbor(undefined), false);
});

test('라이벌 BM: 유료 세트는 외형만 · 도장 · 재화 · 진행 0 · 스토어 등록 전에는 살 수 없다 · 보상에 능력치가 없다', () => {
  const S = fresh({ gold: 10, gems: 20 });
  assert.equal(RIVAL_BUNDLE.registered, false); assert.equal(canBuyBundle(S, EV), false, '상품 등록 전');
  assert.deepEqual(RIVAL_BUNDLE.grants, {}, '세트는 재화를 주지 않는다');
  assert.equal(canBuyBundle(S, EV, { ...RIVAL_BUNDLE, registered: true }), true);
  updateRival(S, dayT(0), EV);
  const stamps = S.events.rival.stamps;
  assert.equal(grantBundle(S, EV), true); assert.equal(grantBundle(S, EV), false, '한 번만');
  assert.equal(S.events.rival.stamps, stamps, '도장 변화 없음'); assert.equal(S.gold, 10); assert.equal(S.gems, 20);
  for (const it of RIVAL_BUNDLE.items) assert.ok(S.events.rival.owned[it.id]);
  for (const it of [...RIVAL_SHOP, ...RIVAL_BUNDLE.items]) {
    assert.ok(['accessory', 'deco', 'frame'].includes(it.kind), `${it.id}: 외형만`);
    assert.deepEqual(Object.keys(it).filter((k) => !['id', 'kind', 'name', 'cost'].includes(k)), [], `${it.id}: 능력치 · 재화 필드 없음`);
  }
  assert.equal(RIVAL_EVENT.rival.lines.length, RIVAL_EVENT.days, '날마다 마롱 한마디');
});

test('공유 카드: 허용 목록 모델 — 계정 · 결제 · 재화 · 판매량 · 시각이 새지 않는다 · 이름은 켤 때만, 연락처 모양이면 뺀다', () => {
  const S = fresh({ gold: 987654, gems: 4321 });
  Object.assign(S.cat, { name: '치즈', level: 7, coat: 'milk', accessory: 'ribbon' });
  Object.assign(S.account, { provider: 'google', linkedAt: 1700000000000 });
  S.iap.starterPack = true; S.stats.sold = 55555; S.cards = { open: 1, first: 2, bogus: 3 };
  const m = buildCardModel(S);
  assert.deepEqual(Object.keys(m).sort(), [...MODEL_KEYS].sort());
  assert.equal(m.name, null, '이름은 기본으로 숨김'); assert.equal(m.coatName, '크림냥이'); assert.equal(m.accessory, '분홍 리본');
  assert.equal(m.cards, 2, '알려진 포토카드만'); assert.equal(m.title, '단짝 집사');
  const flat = JSON.stringify(m);
  for (const bad of ['987654', '4321', '55555', 'google', '1700000000000', 'starterPack', 'createdAt']) assert.ok(!flat.includes(bad), `${bad} 가 카드에 없다`);
  assert.equal(buildCardModel(S, { showName: true }).name, '치즈');
  for (const [n, want] of [['치즈', '치즈'], ['  모 찌  ', '모 찌'], ['Mochi', 'Mochi'], ['아주아주긴고양이이름', '아주아주긴고양이'],
    ['치즈010', null], ['kakao치즈', null], ['@cheese', null], ['치즈#1', null], ['cheese.com', null], ['http냥', null], ['😺', null], ['', null], [null, null]]) {
    assert.equal(cleanCatName(n), want, `이름 ${JSON.stringify(n)}`);
  }
  const r = buildCardModel(S, { kind: 'rival_win', record: { win: 5, draw: 1, lose: 1, extra: 9 }, ending: true });
  assert.deepEqual(r.record, { win: 5, draw: 1, lose: 1 }); assert.equal(r.title, '라이벌의 친구'); assert.ok(r.ending);
  assert.equal(buildCardModel(S, { kind: 'evil' }).kind, 'profile', '모르는 종류는 기본 카드');
  assert.equal(buildCardModel(fresh({ cat: { ...S.cat, coat: 'zebra' } })).coat, 'cheese', '모르는 털색은 치즈');
});

test('공유 문구 · 링크: 템플릿 문구 + 해시태그 · 랜딩이 없으면 링크 없음 · 링크에는 캠페인 값만(사용자 · 기기 식별자 없음)', () => {
  const S = fresh(); S.cat.coat = 'calico'; S.cat.level = 3;
  const m = buildCardModel(S, { kind: 'rival_win', record: { win: 4, draw: 2, lose: 1 }, ending: true });
  const t = shareText(m);
  assert.match(t, /우리 삼색이랑 옆 가게 라이벌을 이겼어요/); assert.match(t, /4승 2무 1패/); assert.match(t, /#치즈냥베이커리 #고양이게임/);
  assert.equal(SHARE_LINK_BASE, null, '랜딩 주소는 사람이 정한다'); assert.equal(shareUrl(m, 'x'), null);
  const u = new URL(shareUrl(m, 'threads', 'https://example.org/cheesecat'));
  assert.deepEqual([...u.searchParams.keys()].sort(), ['code', 'utm_campaign', 'utm_content', 'utm_medium', 'utm_source']);
  assert.equal(u.searchParams.get('utm_source'), 'threads'); assert.equal(u.searchParams.get('utm_content'), 'rival_win-calico');
  assert.equal(new URL(shareUrl(m, 'evil', 'https://example.org/')).searchParams.get('utm_source'), 'share_sheet');
  const x = new URL(intentUrl('x', t, 'https://example.org/'));
  assert.equal(x.host, 'twitter.com'); assert.equal(x.searchParams.get('text'), t); assert.equal(x.searchParams.get('url'), 'https://example.org/');
  const th = new URL(intentUrl('threads', t));
  assert.equal(th.host, 'www.threads.net'); assert.equal(th.searchParams.get('text'), t);
  assert.equal(intentUrl('mail', t), null, '허용한 채널만');
  for (const kind of CARD_KINDS) assert.ok(shareText(buildCardModel(S, { kind, record: { win: 1, draw: 0, lose: 0 } })).length <= 200, `${kind}: 짧은 문구`);
});

test('공유 카드 그리기: 두 크기 모두 판 안에 글자 · 그림 · 모든 글자는 모델에서만(이름은 켤 때만) · 그림 파일이 있다', async () => {
  for (const c of COATS) assert.ok(fs.existsSync(path.join(ROOT, 'www', catImagePath(c.id))), `${c.id} 고양이 그림`);
  for (const k of CARD_KINDS) assert.ok(fs.existsSync(path.join(ROOT, 'www', breadImagePath(k))), `${k} 빵 그림`);
  const S = fresh(); Object.assign(S.cat, { name: '모찌', level: 9, coat: 'grey', accessory: 'crown' }); S.cards = { open: 1 };
  for (const [size, [w, h]] of Object.entries(CARD_SIZES)) for (const kind of CARD_KINDS) for (const showName of [false, true]) {
    const m = buildCardModel(S, { kind, showName, record: { win: 4, draw: 2, lose: 1 }, ending: true });
    const texts = [], images = [];
    const ctx = new Proxy({}, { get: (o, k) => {
      if (k === 'fillText') return (s, x, y) => texts.push([String(s), x, y]);
      if (k === 'drawImage') return (img, x, y, iw, ih) => images.push([x, y, iw, ih]);
      if (k === 'measureText') return (s) => ({ width: String(s).length * 20 });
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return o[k] ?? (() => {});
    }, set: (o, k, v) => { o[k] = v; return true; } });
    drawCard(ctx, m, w, h, { cat: { width: 300, height: 300 }, bread: { width: 100, height: 100 } });
    const tag = `${size}/${kind}/${showName}`;
    assert.equal(images.length, 2, `${tag}: 고양이 · 빵`);
    for (const [x, y, iw, ih] of images) assert.ok(x >= 0 && y >= 0 && x + iw <= w && y + ih <= h, `${tag}: 그림이 판 안`);
    for (const [s, x, y] of texts) assert.ok(x >= 0 && x < w && y >= 0 && y < h, `${tag}: '${s}' 판 안`);
    const all = texts.map(([s]) => s).join('|');
    assert.ok(showName ? all.includes('모찌') : !all.includes('모찌') && all.includes('우리 회색 태비'), `${tag}: 이름`);
    assert.ok(all.includes('호감도 Lv.9') && all.includes('포토카드 1/') && all.includes('왕관'), `${tag}: 칩`);
    if (kind === 'rival_win') assert.ok(all.includes('4승 2무 1패'), `${tag}: 전적`);
    assert.ok(!/https?:|@|www\./.test(all), `${tag}: 링크 · 계정 글자 없음`);
  }
  // renderCard: 주입한 캔버스 · 그림으로 PNG 를 만든다(그림을 못 읽으면 그림 없이)
  const calls = [];
  const env = { createCanvas: (w, h) => ({ width: w, height: h, getContext: () => new Proxy({}, { get: (o, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : o[k] ?? (() => {})), set: (o, k, v) => { o[k] = v; return true; } }), toDataURL: (t) => `data:${t};base64,AAAA` }),
    loadImage: (p) => { calls.push(p); return Promise.reject(new Error('없음')); } };
  assert.equal(await renderCard(buildCardModel(S), 'threads', env), 'data:image/png;base64,AAAA');
  assert.deepEqual(calls, [catImagePath('grey'), breadImagePath('profile')]);
});

test('유입: 딥링크 · 랜딩 쿼리는 허용 목록만 · 첫 유입만 기기 안에 · 환영 선물은 새로 시작한 사람에게 한 번', () => {
  assert.deepEqual(parseInbound('cheesecat://card?c=rival_win&coat=milk'), { kind: 'rival_win', coat: 'milk', source: null, campaign: null });
  assert.deepEqual(parseInbound('https://example.org/?utm_source=x&utm_campaign=rival_win&utm_content=rival_win-choco&uid=123&email=a@b.c', Date.now(), 'https://example.org/'),
    { kind: 'rival_win', coat: 'choco', source: 'x', campaign: 'rival_win' }, '모르는 키(uid · email)는 버린다');
  assert.deepEqual(parseInbound('cheesecat://card?c=<script>&coat=zebra&utm_source=evil'), null, '허용 값이 하나도 없으면 null');
  assert.equal(parseInbound('not a url'), null);
  const S = fresh(); const t0 = S.createdAt;
  assert.equal(suggestedCoat(S), null);
  assert.equal(recordInbound(S, parseInbound('cheesecat://card?coat=calico'), t0 + 60000), true);
  assert.equal(recordInbound(S, parseInbound('cheesecat://card?coat=milk'), t0 + 120000), false, '첫 유입만');
  assert.equal(suggestedCoat(S), 'calico');
  assert.deepEqual(Object.keys(S.growth.first).sort(), ['at', 'campaign', 'coat', 'kind', 'source']);
  assert.deepEqual(claimWelcome(S, t0 + 180000), { deco: 'p_cat_calico', coat: 'calico' });
  assert.equal(claimWelcome(S, t0 + 240000), null, '한 번만');
  const old = fresh(); recordInbound(old, { kind: 'profile', coat: 'milk', source: 'x', campaign: 'cat_card' }, old.createdAt + WELCOME_WINDOW_MS + 1);
  assert.equal(claimWelcome(old), null, '오래 한 사람이 링크를 눌러도 선물은 없다(보상 노린 공유 방지)');
  assert.equal(recordInbound(fresh(), null), false);
});

test('화면 연결: 이벤트 보상 · 기념 세트 · 환영 선물은 모두 마을 꾸미기 장식(보관함) — 상점에서 팔지 않고 되팔 수 없다', async () => {
  const { catalog, sellPrice, invCount } = await import('../www/js/data/town_deco.js');
  const { PRODUCT_BY_ID, PRICE_KRW } = await import('../www/js/data/products.js');
  const cat = new Set(catalog().map((d) => d.id));
  for (const it of [...RIVAL_SHOP, ...RIVAL_BUNDLE.items]) {
    const d = DECO_BY_ID[it.id];
    assert.ok(d && d.event === 'rival', `${it.id}: 이벤트 장식`);
    assert.equal(d.name, it.name, `${it.id}: 이름이 같다`);
    assert.ok(!cat.has(it.id) && sellPrice(it.id) === 0, `${it.id}: 상점에 없고 되팔 수 없다(도장 · 결제로만)`);
  }
  for (const id of Object.values(WELCOME_DECO)) assert.ok(DECO_BY_ID[id] && !DECO_BY_ID[id].event, `환영 장식 ${id}: 상시 장식`);
  assert.deepEqual(Object.keys(WELCOME_DECO).sort(), COATS.map((c) => c.id).sort(), '털색마다 환영 장식');
  // 도장 상점에서 바꾸면 보관함에 들어간다
  const S = fresh(), EV = { ...RIVAL_EVENT, start: Date.UTC(2026, 11, 1) - 9 * 3600000 };
  rivalState(S, EV).stamps = 30;
  assert.equal(rivalShopBuy(S, 'rv_water_bowl', EV), null);
  assert.equal(invCount(S, 'rv_water_bowl'), 1, '보관함으로');
  // 기념 세트 = 스토어 상품 rivalSet(이벤트 화면 전용 탭), 지급 내용 = 세트 장식 셋, 가격은 PRICE_KRW 한곳
  const P = PRODUCT_BY_ID[RIVAL_BUNDLE.productId];
  assert.equal(P.tab, 'event'); assert.equal(P.type, 'non_consumable');
  assert.deepEqual(P.grant, { deco: RIVAL_BUNDLE.items.map((i) => i.id) }, '세트는 장식만(재화 · 도장 없음)');
  assert.equal(PRICE_KRW.rivalSet, 3300); assert.equal(RIVAL_BUNDLE.priceLabel, undefined, '가격 문자열을 따로 두지 않는다');
});

// ───────── 2회차: 마롱의 리턴 매치(이어 오기 · 짧은 우정 엔딩) ─────────
const EV2 = { ...RIVAL_REMATCH, start: '2027-06-21' };
const day2 = (d, hh = 12) => at('2027-06-21', hh) + d * 86400000;
/** 한 개최를 끝까지: 날마다 과제 n[d] 개, 마지막 다음 날 결과까지 본다 */
function runEvent(S, ev, t, wins) {
  for (let d = 0; d < ev.days; d++) { updateRival(S, t(d), ev); play(S, d, wins[d] ?? 0, ev); updateRival(S, t(d, 23), ev); }
  return updateRival(S, t(ev.days), ev);
}

test('라이벌 종료: KST D+7 직전까지 진행, 자정부터 닫힘 · 미참여자는 종료 뒤 상태를 만들지 않는다', () => {
  for (const [ev, t] of [[EV, dayT], [EV2, day2]]) {
    const end = t(7, 0);
    assert.equal(rivalOpen(t(0, 0) - 1, ev), false);
    assert.equal(rivalOpen(t(0, 0), ev), true);
    assert.equal(rivalOpen(end - 1, ev), true);
    for (const now of [end, end + 1, t(365)]) {
      assert.equal(eventPhase(now, ev), 'after');
      assert.equal(rivalOpen(now, ev), false);
      const S = fresh();
      assert.equal(updateRival(S, now, ev).phase, 'after');
      assert.equal(S.events, undefined);
    }
  }
});

test('라이벌 종료: 마지막 날 4승째 · 종료 1ms 전 / 정확히 / 직후 · 재접속과 시계 역행에도 한 번만 정산', () => {
  const S = fresh(), end = dayT(7, 0);
  for (let d = 0; d < 7; d++) {
    updateRival(S, dayT(d), EV);
    play(S, d, d < 3 ? 1 : 2);
    updateRival(S, dayT(d + 1, 0) - 1, EV);
  }
  const before = updateRival(S, end - 1, EV);
  assert.equal(before.phase, 'active');
  assert.equal(before.record.win, 3);
  assert.equal(S.cards.rival_friend, undefined);
  const v = updateRival(S, end, EV);
  assert.equal(v.phase, 'after');
  assert.deepEqual(v.record, { win: 4, draw: 3, lose: 0 });
  assert.equal(v.stamps, 31);
  assert.deepEqual(v.newly, ['rival_friend']);
  assert.equal(S.cards.rival_friend, end);
  assert.equal(CARDS.filter((c) => c.id === 'rival_friend').length, 1);
  assert.equal(buildCardModel(S, { kind: 'collection' }).cards, 1);
  const saved = JSON.stringify(S);
  for (const now of [end, end + 1, dayT(30), dayT(365), end - 1, dayT(0)]) {
    const T = JSON.parse(saved);
    const again = updateRival(T, now, EV);
    assert.equal(again.phase, 'after');
    assert.equal(again.day, 7);
    assert.deepEqual(again.picks, []);
    assert.deepEqual(again.newly, []);
    assert.equal(again.stamps, 31);
    assert.equal(JSON.stringify(T), saved);
  }
});

test('라이벌 종료: 4승 미만도 닫힘 · 지난 날로 돌아가거나 뒤늦게 과제 수치가 늘어도 새 보상 없음', () => {
  const S = fresh();
  const v = runEvent(S, EV, dayT, [2, 2, 2, 1, 1, 1, 1]);
  assert.equal(v.ending, false);
  assert.equal(S.cards.rival_friend, undefined);
  const closed = structuredClone(S.events);
  play(S, 6, 3);
  for (const now of [dayT(6), dayT(0), dayT(8)]) {
    assert.equal(updateRival(S, now, EV).phase, 'after');
    assert.deepEqual(S.events, closed);
    assert.equal(S.cards.rival_friend, undefined);
  }
  assert.equal(rivalNeighbor(S), false);
});

function localSave(t) {
  const disk = new Map();
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k) => disk.get(k), setItem: (k, v) => disk.set(k, v),
  } });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
}

test('기기 전용 저장: 사진과 최초 유입 기록은 클라우드에 내보내지 않고, 가져올 때도 이 기기 값을 유지', (t) => {
  localSave(t);
  const S = loadState();
  S.photos = [{ t: 100, d: 'local-thumb' }];
  S.growth = { first: { source: 'x' }, welcome: true };
  saveState();
  const cloud = JSON.parse(exportSave());
  assert.deepEqual(cloud.photos, []);
  assert.equal(Object.hasOwn(cloud, 'growth'), false);
  const restored = importSave(JSON.stringify({ ...cloud, gold: 42, photos: [], growth: { first: { source: 'threads' } } }));
  assert.equal(restored.gold, 42);
  const reloaded = loadState();
  assert.deepEqual(reloaded.photos, [{ t: 100, d: 'local-thumb' }]);
  assert.deepEqual(reloaded.growth, { first: { source: 'x' }, welcome: true });
});

test('라이벌 저장: 진행 중 재실행 → 종료 시각에 불러오기 → 다시 시작 · 가져오기에도 같은 정산', (t) => {
  localSave(t);
  let now = dayT(0, 0);
  t.mock.method(Date, 'now', () => now);
  const original = RIVAL_EVENT.start;
  t.after(() => { RIVAL_EVENT.start = original; });
  RIVAL_EVENT.start = EV.start;
  const S = loadState();
  for (let d = 0; d < 7; d++) {
    now = dayT(d);
    updateRival(S);
    play(S, d, d < 3 ? 1 : 2);
    updateRival(S);
  }
  saveState();
  const running = loadState();
  assert.deepEqual(running.events, S.events);
  assert.equal(running.events.rival.stamps, 23);
  assert.equal(running.cards.rival_friend, undefined);
  now = dayT(7, 0);
  const closed = loadState();
  assert.equal(closed.events.rival.day, 7);
  assert.equal(closed.events.rival.stamps, 31);
  assert.equal(closed.cards.rival_friend, now);
  assert.equal(closed.lastSeen, running.lastSeen, '정산으로 오프라인 보상의 기준 시각을 바꾸지 않음');
  now += 1000;
  const titleReload = loadState(); // 게임을 시작하지 않고 타이틀에서 바로 종료
  assert.deepEqual(titleReload.cards, closed.cards);
  assert.equal(titleReload.lastSeen, running.lastSeen);
  now = dayT(3);
  const again = importSave(exportSave());
  assert.equal(rivalOpen(now, EV, again), false, '시계가 뒤로 돌아가도 대결에 재진입하지 않음');
  assert.deepEqual(again.events, closed.events);
  assert.deepEqual(loadState().cards, closed.cards);
});

test('라이벌 앨범: 기존 저장의 엔딩 또는 이웃 흔적으로 누락된 카드 복구 · 개최일 없이도 로컬/클라우드에 한 번만 보존', (t) => {
  localSave(t);
  for (const events of [{ rival: { id: EV.id, day: 7, ending: true, stamps: 31, spent: 8 } }, { neighbors: ['marong'] }]) {
    const old = fresh({ events, cards: { open: 123 } });
    const S = importSave(JSON.stringify(old));
    const got = S.cards.rival_friend;
    assert.ok(Number.isFinite(got) && got > 0);
    assert.equal(S.cards.open, 123);
    assert.deepEqual(S.events.neighbors, ['marong']);
    assert.deepEqual(S.events.rival, events.rival);
    assert.deepEqual(loadState().cards, { open: 123, rival_friend: got });
    saveState();
    assert.deepEqual(importSave(exportSave()).cards, { open: 123, rival_friend: got });
  }
  assert.deepEqual(importSave(JSON.stringify(fresh())).cards, {});
});

test('리턴 매치: 지난 개최 요청이 현재 상태를 덮지 않음 · 다시 4승해도 앨범 취득 시각과 이웃은 한 번만', () => {
  const S = fresh();
  const first = runEvent(S, EV, dayT, [2, 2, 2, 2]);
  const got = S.cards.rival_friend;
  assert.equal(got, dayT(7));
  updateRival(S, day2(0), EV2);
  const current = structuredClone(S);
  assert.notEqual(updateRival(S, dayT(3), EV).phase, 'active');
  assert.ok(rivalShopBuy(S, RIVAL_SHOP[0].id, EV));
  assert.equal(canBuyBundle(S, EV, { ...RIVAL_BUNDLE, registered: true }), false);
  assert.equal(grantBundle(S, EV), false);
  assert.deepEqual(S, current);
  const second = runEvent(S, EV2, day2, [2, 2, 2, 2]);
  assert.equal(second.stamps, first.stamps * 2, '이번 개최 엔딩 도장은 따로 받음');
  assert.deepEqual(second.newly, []);
  assert.equal(S.cards.rival_friend, got);
  assert.deepEqual(S.events.neighbors, ['marong']);
});

test('리턴 매치 데이터: 1회차를 이어 오는 2회차 · 개최일은 사람이 정한다 · 날마다 마롱 한마디(새 대사) · 규칙은 1회차와 같다', () => {
  assert.deepEqual(RIVAL_EVENTS.map((e) => e.id), [RIVAL_EVENT.id, RIVAL_REMATCH.id]);
  assert.equal(RIVAL_REMATCH.carryFrom, RIVAL_EVENT.id);
  assert.equal(RIVAL_REMATCH.start, null, '개최일(needs:human)');
  assert.notEqual(RIVAL_REMATCH.id, RIVAL_EVENT.id);
  for (const k of ['days', 'winsForEnding']) assert.equal(RIVAL_REMATCH[k], RIVAL_EVENT[k], k);
  assert.equal(RIVAL_REMATCH.rival.lines.length, RIVAL_REMATCH.days);
  assert.ok(RIVAL_REMATCH.rival.lines.every((l) => !RIVAL_EVENT.rival.lines.includes(l)), '2회차 대사는 새것');
  assert.ok(RIVAL_REMATCH.tag && RIVAL_REMATCH.title && RIVAL_EVENT.tag && RIVAL_EVENT.title);
  // 압박 없음: 겁주기 · 놓치면 끝 · 남은 시간 경고 문구가 없다
  const words = [...RIVAL_REMATCH.rival.lines, RIVAL_FRIEND_END.line, RIVAL_FRIEND_END.none, RIVAL_FRIEND_END.carry(3, 1), RIVAL_REMATCH.title, RIVAL_REMATCH.tag].join(' ');
  for (const bad of ['놓치', '마지막 기회', '서둘러', '곧 끝', '사라', '한정', '구매']) assert.ok(!words.includes(bad), `압박 문구 '${bad}'`);
  // 2회차 날짜 씨앗은 1회차와 다르다(이벤트 id 가 씨앗에 들어간다)
  assert.notDeepEqual([0, 1, 2, 3, 4, 5, 6].map((d) => dayPicks(d, EV2).join()), [0, 1, 2, 3, 4, 5, 6].map((d) => dayPicks(d, EV).join()));
});

test('리턴 매치: 지금 개최 고르기 — 시작한 것 중 가장 늦게 시작한 것 · 둘 다 시작 전이면 1회차(닫힘)', () => {
  const list = [EV, EV2];
  assert.equal(currentRivalEvent(Date.now()), RIVAL_EVENT, '개최일이 없으면 1회차(닫힘)');
  assert.equal(eventPhase(Date.now()), 'closed');
  assert.equal(currentRivalEvent(dayT(-3), list), EV, '1회차 시작 전 → 1회차(before)');
  assert.equal(currentRivalEvent(dayT(3), list), EV);
  assert.equal(currentRivalEvent(day2(-1), list), EV, '2회차 전날까지는 1회차 여운');
  assert.equal(currentRivalEvent(day2(0), list), EV2, '2회차 0일째부터 2회차');
  assert.equal(currentRivalEvent(day2(30), list), EV2);
  assert.equal(currentRivalEvent(day2(0), [EV2, EV]), EV2, '목록 순서와 상관없이 늦게 시작한 것');
});

test('리턴 매치: 1회차 3승 4무(짧은 우정 엔딩) → 2회차는 3승을 이어 와 1승이면 엔딩 · 받은 장식은 두 번 못 받고 남은 도장은 그대로', () => {
  const S = fresh();
  const v1 = runEvent(S, EV, dayT, [2, 2, 2, 1, 1, 1, 1]);
  assert.deepEqual(v1.record, { win: 3, draw: 4, lose: 0 }); assert.equal(v1.ending, false); assert.equal(rivalNeighbor(S), false, '짧은 우정 엔딩: 이웃 아님');
  assert.equal(v1.stamps, 3 * (2 + 3) + 4 * (1 + 1), '1회차 도장 23');
  assert.equal(rivalShopBuy(S, RIVAL_SHOP[0].id, EV), null);
  const left1 = v1.stamps - RIVAL_SHOP[0].cost;
  // 2회차 시작
  const v = updateRival(S, day2(0), EV2), R = rivalState(S, EV2);
  assert.equal(R.id, EV2.id); assert.equal(v.carry, 3, '3승 이어 옴'); assert.equal(rivalWins(R), 3);
  assert.equal(v.stamps, left1, '쓰지 않은 도장 이어 옴');
  assert.equal(rivalShopBuy(S, RIVAL_SHOP[0].id, EV2), '이미 받았어요', '1회차에 받은 장식은 두 번 받지 않는다');
  assert.equal(S.events.rival.owned[RIVAL_SHOP[0].id], true);
  // 1승만 하고 나머지는 쉰다 → 4승 엔딩
  const v2 = runEvent(S, EV2, day2, [2]);
  assert.deepEqual(v2.record, { win: 1, draw: 0, lose: 6 });
  assert.equal(v2.ending, true, '이어 온 3승 + 1승 = 엔딩'); assert.equal(rivalNeighbor(S), true);
  assert.deepEqual(S.events.neighbors, ['marong']);
  assert.equal(updateRival(S, day2(9), EV2).stamps, v2.stamps, '엔딩 도장은 한 번');
});

test('리턴 매치: 이어 오는 승리는 최대 3(2회차에서 1승은 해야) · 0승이면 0 · 1회차 엔딩(이웃)이면 0부터 · 이웃은 그대로', () => {
  const Z = fresh(); runEvent(Z, EV, dayT, [1, 1, 1, 1, 1, 1, 1]);
  assert.equal(updateRival(Z, day2(0), EV2).carry, 0, '1회차 0승');
  const Zend = runEvent(Z, EV2, day2, []);
  assert.equal(Zend.ending, false); assert.equal(rivalNeighbor(Z), false, '2회차 0승 → 이웃 아님');

  const N = fresh(); const e1 = runEvent(N, EV, dayT, [2, 2, 2, 2, 2, 2, 2]);
  assert.equal(e1.ending, true); assert.equal(rivalNeighbor(N), true);
  const v = updateRival(N, day2(0), EV2);
  assert.equal(v.carry, 0, '이미 엔딩 → 승리는 0부터'); assert.equal(v.ending, false, '2회차 엔딩은 새로');
  assert.equal(rivalNeighbor(N), true, '이웃 · 가판은 그대로');
  assert.equal(v.stamps, e1.stamps, '남은 도장 이어 옴');
  const n3 = runEvent(N, EV2, day2, [2, 2, 2]);
  assert.equal(n3.ending, false, '이어 온 승리가 없으니 3승은 엔딩 아님');
  assert.deepEqual(N.events.neighbors, ['marong'], '이웃은 한 번');
});

test('리턴 매치: 1회차 마지막 날 뒤로 안 들어온 사람도 — 판정 안 된 날을 판정해 4승이면 1회차 엔딩(이웃 · 도장)부터 준다', () => {
  const S = fresh();
  for (let d = 0; d < 7; d++) { updateRival(S, dayT(d), EV); play(S, d, d < 3 ? 1 : 2); updateRival(S, dayT(d, 23), EV); } // 3무 + 마지막 4일 승 — 4번째 승은 마지막 날이라 판정 전
  assert.equal(rivalState(S, EV).days[6].result, null, '마지막 날은 아직 판정 전');
  assert.equal(rivalNeighbor(S), false);
  const v = updateRival(S, day2(0), EV2);
  assert.equal(rivalNeighbor(S), true, '1회차 4승 → 이웃');
  assert.equal(S.cards.rival_friend, day2(0), '1회차 결과를 보지 못한 채 2회차로 넘어가도 카드 획득');
  assert.equal(v.carry, 0, '엔딩을 봤으니 이어 오기 0');
  assert.equal(v.stamps, 3 * (1 + 1) + 4 * (2 + 3) + STAMPS.ending, '1회차 판정 · 엔딩 도장까지 이어 옴');
});

test('리턴 매치: 두 개최가 모두 지난 뒤 접속하면 진행했던 1회차만 한 번 정산', () => {
  const S = fresh();
  for (const d of [0, 1, 2, 6]) {
    updateRival(S, dayT(d), EV);
    play(S, d, 2);
    updateRival(S, dayT(d, 23), EV);
  }
  const end = day2(7, 0);
  assert.equal(updateRival(S, end, EV2).phase, 'after');
  assert.equal(S.events.rival.id, EV.id);
  assert.equal(S.events.rival.day, 7);
  assert.equal(S.events.rival.stamps, 25);
  assert.equal(S.cards.rival_friend, end);
  const saved = structuredClone(S);
  updateRival(S, day2(365), EV2);
  assert.deepEqual(S, saved);
});

test('리턴 매치: 이어 오기는 carryFrom 개최에서만 — 다른 개최 상태 · 이벤트 없는 세이브는 이어 오지 않는다', () => {
  const S = fresh(); runEvent(S, EV, dayT, [2, 2, 2]);
  const OTHER = { ...EV2, id: 'rival_other', carryFrom: 'nope' };
  assert.equal(rivalState(S, OTHER).carry, 0); assert.deepEqual(S.events.rival.owned, {}); assert.equal(S.events.rival.stamps, 0);
  const T = fresh(); assert.equal(updateRival(T, day2(0), EV2).carry, 0, '1회차를 안 한 사람');
  assert.equal(updateRival(T, day2(0), EV2).stamps, 0);
});
