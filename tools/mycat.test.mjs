// 나만의 고양이 규칙 테스트(node --test): 카탈로그 두 모드 · 열림 · 젤리 값 · 세트 · 저장 · 고양이 코드 · 공유 글 · 파츠 반입 목록 검사
//   node --test tools/mycat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as M from '../www/js/data/mycat.js';
import { checkManifest, checkPart, anchorOf, layerOrder, fileFor } from '../www/js/data/mycat_manifest.js';
import { MC_SLOTS, MC_LAYERS, MC_SHEETS } from '../www/js/data/mycat_slots.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const newS = (o = {}) => ({ cat: { name: '치즈', level: 1, coat: 'cheese', accessory: 'none', ...(o.cat || {}) }, iap: { ...(o.iap || {}) }, shopLv: o.shopLv || 1, gems: 0, ...(o.mycat ? { mycat: o.mycat } : {}) });
const allParts = () => M.PART_FIELDS.flatMap((f) => M.PLAN[f].map((p) => ({ slot: f, id: p.id })));
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('반입 목록(mycat.json): 검사 통과 · 그림 파일이 몸마다 다 있고 · 파츠 모드(메인 캐릭터는 치즈)', () => {
  const dir = path.join(root, 'www/assets/img/mycat');
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'mycat.json'), 'utf8'));
  const r = checkManifest(man);
  assert.deepEqual(r.errors, []);
  const bodies = r.parts.filter((p) => p.slot === 'body').map((p) => p.id);
  assert.deepEqual(bodies, ['cheese', 'cream', 'grey', 'tuxedo', 'calico', 'milktea'], 'GPT 몸통 시트 6색');
  for (const p of r.parts) for (const q of p.pieces) for (const b of p.perBody ? bodies : [null]) {
    const f = b ? fileFor(q.file, b) : q.file;
    assert.ok(fs.existsSync(path.join(dir, f)), `${p.key}: ${f} 없음`);
  }
  for (const b of r.parts.filter((p) => p.slot === 'body')) {
    for (const s of ['face', 'glasses', 'ears', 'tail', 'neck', 'head']) assert.ok(b.anchors?.[s]?.at, `${b.key}: anchors.${s} 없음(반입 도구가 몸 그림에서 잰다)`);
  }
  for (const s of ['body', 'ears', 'tail', 'face', 'head', 'glasses', 'neck']) assert.ok(r.parts.some((p) => p.slot === s), `${s} 파츠가 없음`);
  const total = fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => fs.statSync(f).isFile()).reduce((a, f) => a + fs.statSync(f).size, 0);
  assert.ok(total < 3 * 1024 * 1024, `파츠 그림 합계 ${(total / 1024).toFixed(0)} KB`);
  assert.equal(M.setPartsCatalog(r.parts.map((p) => ({ slot: p.slot, id: p.id, name: p.name }))), 'parts');
  assert.equal(M.currentLook(newS()).body, 'cheese', '처음 모습은 치즈');
  // 고양이 코드는 PLAN 번호표로 만든다 → 반입한 파츠 id 는 PLAN 에 있어야 코드에 담긴다
  const off = r.parts.filter((p) => !M.CODE_IDS[p.slot].includes(p.id)).map((p) => p.key);
  assert.deepEqual(off, [], `PLAN(www/js/data/mycat.js)에 없는 파츠: ${off.join(', ')} → 그 부위 목록 끝에 { id, name } 을 붙여 주세요(순서 바꾸기 · 지우기 금지)`);
  M.setPartsCatalog([]);
});

test('자리 표: 시트 4종이 모든 슬롯을 한 번씩 덮고, 겹치는 순서에 모든 슬롯이 있다', () => {
  const covered = Object.values(MC_SHEETS).flatMap((s) => s.slots);
  assert.deepEqual([...covered].sort(), Object.keys(MC_SLOTS).sort());
  assert.deepEqual([...MC_LAYERS].sort(), Object.keys(MC_SLOTS).sort());
  assert.equal(MC_LAYERS.indexOf('tail') < MC_LAYERS.indexOf('body'), true, '꼬리는 몸 뒤');
  assert.equal(MC_LAYERS.at(-1), 'head', '모자는 맨 앞');
  assert.deepEqual(layerOrder(['head', 'tail', 'body'], (s) => (s === 'tail' ? 'body+' : null)), ['body', 'tail', 'head'], 'z: body+ 는 몸 바로 앞');
});

test('임시 모드: 원화 치즈의 털색 · 꾸미기 그대로, 게임 값(S.cat)에 바로 저장', () => {
  M.setPartsCatalog([]);
  assert.equal(M.mode(), 'temp');
  assert.deepEqual(M.fields(), ['body', 'acc']);
  const S = newS({ cat: { level: 3 } });
  assert.deepEqual(M.currentLook(S), { body: 'cheese', acc: 'none' }, '메인 캐릭터는 치즈');
  assert.equal(M.unlocked(S, 'acc', 'flower'), true);
  assert.equal(M.unlocked(S, 'acc', 'glasses'), false);
  assert.equal(M.lockLabel(S, 'acc', 'glasses'), '호감도 Lv.4');
  assert.equal(M.lockLabel(S, 'acc', 'crown'), '스타터 팩');
  assert.equal(M.saveLook(S, { body: 'milk', acc: 'glasses' }), false, '잠긴 꾸미기는 저장 안 됨');
  assert.equal(M.saveLook(S, { body: 'milk', acc: 'flower' }), true);
  assert.deepEqual([S.cat.coat, S.cat.accessory], ['milk', 'flower']);
  assert.deepEqual(M.freeLook(S, { body: 'grey', acc: 'crown' }), { body: 'grey', acc: 'none' });
  assert.equal(M.lookLine({ body: 'cheese', acc: 'flower' }), '치즈냥 · 꽃핀');
});

test('무료로도 충분히: 모든 부위에 무료가 여러 개, 젤리 아이템은 일부만', () => {
  M.setPartsCatalog(allParts());
  const S = newS();
  // 처음(호감도 Lv.1 · 젤리 0)부터 고를 수 있는 것: 몸 · 귀 · 꼬리 · 표정은 넉넉히, 꾸밈도 부위마다 하나 이상
  const need = { body: 6, ears: 5, tail: 4, face: 8, head: 1, neck: 2, held: 1, glasses: 0 };
  for (const f of M.fields()) {
    const free = M.items(f).filter((p) => p.id !== 'none' && M.unlocked(S, f, p.id));
    assert.ok(free.length >= need[f], `${f}: 무료 ${free.length}개 (${need[f]}개 이상)`);
  }
  // 얼굴(안경)은 젤리 없이 호감도로도 열린다
  assert.ok(M.items('glasses').some((p) => p.lv && !p.price), '안경 하나는 호감도로 열림');
  const paidN = M.paid().length, total = M.fields().reduce((a, f) => a + M.items(f).length, 0) + M.THEMES.length;
  assert.ok(paidN / total < 0.35, `젤리 아이템 비율 ${paidN}/${total}`);
  assert.ok(M.THEMES.filter((t) => !t.price && !t.share && !t.friend).length >= 4, '카드 테마 무료 4개 이상');
  for (const [f, p] of M.paid()) assert.ok(p.price >= 15 && p.price <= 30, `${f}:${p.id} 값 ${p.price}`);
  M.setPartsCatalog([]);
});

test('파츠 모드: 목록에 있는 파츠만 · 모르는 파츠는 무료로 뒤에 · 없는 부위는 탭도 없음', () => {
  M.setPartsCatalog([{ slot: 'body', id: 'cheese' }, { slot: 'body', id: 'mystery', name: '수수께끼' }, { slot: 'face', id: 'open' }, { slot: 'head', id: 'sakura' }, { slot: 'ears', id: 'none' }]);
  assert.equal(M.mode(), 'parts');
  assert.deepEqual(M.fields(), ['body', 'face', 'head']);
  assert.deepEqual(M.items('body').map((p) => p.id), ['cheese', 'mystery']);
  assert.equal(M.items('body')[1].name, '수수께끼');
  assert.deepEqual(M.items('head').map((p) => p.id), ['none', 'sakura'], "머리는 '없음'부터");
  assert.equal(M.unlocked(newS(), 'body', 'mystery'), true);
  M.setPartsCatalog([{ slot: 'face', id: 'open' }]);
  assert.equal(M.mode(), 'temp', '몸 파츠가 없으면 임시 모드');
});

test('파츠 모드 첫 모습 = 예전 털색 · 꾸미기에서 가장 닮은 것, 저장하면 교감 화면 털색도 맞춘다', () => {
  M.setPartsCatalog(allParts());
  const S = newS({ cat: { coat: 'milk', accessory: 'glasses', level: 4 } });
  const lk = M.currentLook(S);
  assert.equal(lk.body, 'cream'); assert.equal(lk.glasses, 'round');
  assert.equal(M.usesParts(S), false, '저장 전에는 원화 그대로');
  assert.equal(M.saveLook(S, { ...lk, body: 'tuxedo', head: 'ribbon' }), false, '분홍 리본은 Lv.6');
  assert.equal(M.saveLook(S, { ...lk, body: 'tuxedo' }), true);
  assert.equal(M.usesParts(S), true);
  assert.deepEqual([S.cat.coat, S.cat.accessory], ['choco', 'glasses']);
  M.useClassic(S);
  assert.equal(M.usesParts(S), false);
  M.setPartsCatalog([]);
});

test('젤리: 입어 본 것만 견적 · 사면 저장 가능 · 모자라면 안 산다 · 세트는 더 싸고 가진 건 뺀다', () => {
  M.setPartsCatalog(allParts());
  const S = newS();
  const look = { ...M.currentLook(S), ears: 'tuft', tail: 'fluffy', glasses: 'round' };
  const q = M.quote(S, look, 'starry');
  assert.equal(q.gems, 15 + 15 + 20, '털뭉치 귀 · 복슬 꼬리 · 별밤 카드');
  assert.deepEqual(q.other.map((x) => x.id), ['round'], '안경은 Lv.4 (젤리로 못 삼)');
  let spent = 0;
  const wallet = (n) => (gems) => { if (gems > n) return false; spent += gems; n -= gems; return true; };
  assert.equal(M.buyItems(S, q.buy.map((x) => [x.field, x.id]), wallet(10)), false, '모자라면 아무것도 안 삼');
  assert.equal(spent, 0);
  for (const s of M.shownSets()) {
    const full = M.setItems(s.id).reduce((a, [, p]) => a + p.price, 0);
    assert.ok(M.setPrice(S, s.id) < full, `${s.id}: 세트 ${M.setPrice(S, s.id)} < 낱개 ${full}`);
  }
  assert.deepEqual(M.shownSets().map((s) => s.id), ['fluffy', 'starry'], '이 버전에 든 아이템이 2개 이상인 세트만');
  assert.equal(M.setPrice(S, 'fluffy'), 25);
  assert.equal(M.buyItems(S, [['ears', 'tuft']], wallet(100)), true);
  assert.ok(M.setPrice(S, 'fluffy') < 15, '가진 것은 세트 값에서 빠진다');
  assert.equal(M.buySet(S, 'fluffy', wallet(100)), true);
  assert.equal(M.setPrice(S, 'fluffy'), 0);
  assert.equal(M.buySet(S, 'starry', wallet(100)), true);
  assert.deepEqual(M.quote(S, look, 'starry').buy, []);
  assert.equal(M.saveLook(S, M.freeLook(S, look)), true);
  assert.deepEqual([S.mycat.look.ears, S.mycat.look.tail], ['tuft', 'fluffy'], '산 것은 그대로');
  assert.equal(S.mycat.look.glasses, 'none', '잠긴 것은 무료로');
  M.setPartsCatalog([]);
});

test('고양이 코드: 두 모드 모두 왕복 · 아무 글자는 거의 다 거절 · 헷갈리는 글자 받아 줌 · 임시 코드는 파츠 버전에서도 읽힘', () => {
  M.setPartsCatalog([]);
  const tempCodes = [];
  for (const b of M.items('body')) for (const a of M.items('acc')) {
    const c = M.encodeLook({ body: b.id, acc: a.id });
    assert.match(c, /^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
    const d = M.decodeLook(c);
    assert.deepEqual(d.look, { body: b.id, acc: a.id });
    tempCodes.push([c, b.id, a.id]);
  }
  assert.equal(new Set(tempCodes.map((t) => t[0])).size, tempCodes.length, '코드가 겹치지 않음');
  assert.deepEqual(M.decodeLook(tempCodes[3][0].toLowerCase().replace('-', ' ')).look, M.decodeLook(tempCodes[3][0]).look);
  const withO = tempCodes.find((t) => t[0].includes('0'));
  if (withO) assert.ok(!M.decodeLook(withO[0].replace(/0/g, 'O')).error, 'O → 0');
  let accepted = 0;
  for (let i = 0; i < 20000; i++) { let s = ''; for (let j = 0; j < 10; j++) s += B32[Math.floor(rnd() * 32)]; if (!M.decodeLook(s).error) accepted++; }
  assert.ok(accepted < 20000 * 0.01, `아무 글자 ${accepted}/20000 이 통과`);
  // 파츠 판
  M.setPartsCatalog(allParts());
  const rich = newS({ cat: { level: 9 }, iap: { starterPack: true, costumeBerry: true }, mycat: { ...M.mycatDefault(), owned: Object.fromEntries(M.paid().map(([f, p]) => [`${f}:${p.id}`, 1])), friend: 'X', shares: 1 } });
  for (let i = 0; i < 3000; i++) { const lk = M.randomLook(rich, rnd); const d = M.decodeLook(M.encodeLook(lk)); assert.ok(M.sameLook(d.look, lk), JSON.stringify(lk)); }
  const [code, coat, acc] = tempCodes.find((t) => t[1] === 'milk' && t[2] === 'glasses');
  assert.deepEqual(M.decodeLook(code).look, M.lookFromTemp({ coat, accessory: acc }), '임시 코드 → 가장 닮은 파츠 모습');
  const v1 = M.encodeLook(M.currentLook(newS()));
  M.setPartsCatalog([]);
  assert.match(M.decodeLook(v1).error, /새 버전/, '파츠 코드는 파츠가 없는 버전에서 안내');
});

test('고양이 코드: 파츠가 나중에 더 들어와도 예전 코드는 같은 모습 · 아직 없는 파츠는 그 부위만 기본', () => {
  for (const f of M.PART_FIELDS) assert.ok(M.CODE_IDS[f].length <= 32, `${f}: PLAN 은 31개까지(코드 한 칸 5비트)`);
  // 1차: 몇 개만 들어온 상태에서 코드를 만들고
  const few = [['body', 'cheese'], ['body', 'calico'], ['ears', 'point'], ['ears', 'fold'], ['face', 'wink'], ['head', 'red_ribbon'], ['neck', 'scarf']].map(([slot, id]) => ({ slot, id }));
  M.setPartsCatalog(few);
  const look = { body: 'calico', ears: 'fold', face: 'wink', head: 'red_ribbon', neck: 'scarf' };
  const code = M.encodeLook(look);
  // 2차: 앞쪽 PLAN 파츠 · PLAN 에 없는 파츠까지 잔뜩 들어온 뒤에도 같은 모습
  M.setPartsCatalog([...allParts(), { slot: 'head', id: 'aaa_first' }, { slot: 'body', id: 'aaa_orange' }]);
  const d = M.decodeLook(code);
  assert.ok(!d.error);
  for (const [f, id] of Object.entries(look)) assert.equal(d.look[f], id, f);
  assert.equal(d.look.tail, 'none', '그때 없던 부위는 없음');
  // 거꾸로: 새 코드에 이 버전에 아직 없는 파츠가 있으면 그 부위만 기본 모습
  const later = M.encodeLook({ ...M.cleanLook({}), body: 'milktea', head: 'beret', ears: 'small' });
  M.setPartsCatalog(few);
  const e = M.decodeLook(later);
  assert.ok(!e.error);
  assert.deepEqual([e.look.body, e.look.head, e.look.ears], ['cheese', 'none', 'point'], "없는 몸 → 첫 몸 · 없는 모자 → 없음 · 귀는 '없음'이 없어 첫 귀");
  M.setPartsCatalog([]);
});

test('친구 코드: 처음 한 번 우정 테마가 열리고, 내 코드는 안 친다', () => {
  M.setPartsCatalog([]);
  const S = newS();
  assert.equal(M.unlocked(S, 'theme', 'friend'), false);
  const own = M.useFriendCode(S, M.encodeLook(M.currentLook(S)));
  assert.equal(own.own, true); assert.equal(own.fresh, false);
  const r = M.useFriendCode(S, M.encodeLook({ body: 'calico', acc: 'flower' }));
  assert.equal(r.fresh, true);
  assert.equal(M.unlocked(S, 'theme', 'friend'), true);
  assert.equal(M.useFriendCode(S, M.encodeLook({ body: 'grey', acc: 'none' })).fresh, false, '두 번째는 새로 안 열림');
  assert.ok(M.useFriendCode(S, 'HELLO').error);
});

test('자랑: 첫 공유에 자랑 도장 테마(재화 보상 없음) · 공유 글은 X 280 안 · 글쓰기 주소', () => {
  M.setPartsCatalog([]);
  const S = newS({ cat: { name: '모찌모찌모찌모찌', level: 10 }, shopLv: 5 });
  S.gems = 7;
  assert.equal(M.unlocked(S, 'theme', 'stamp'), false);
  assert.equal(M.markShared(S), true);
  assert.equal(M.markShared(S), false);
  assert.equal(M.unlocked(S, 'theme', 'stamp'), true);
  assert.equal(S.gems, 7, '공유로 젤리를 주지 않는다');
  M.mycatState(S).bakery = '아주아주긴가게이름이에요';
  const t = M.shareText(S, M.currentLook(S));
  assert.ok(M.tweetWeight(t) <= 280, `X 글자 수 ${M.tweetWeight(t)}`);
  for (const tag of M.HASHTAGS) assert.ok(t.includes(tag));
  assert.ok(t.includes(M.encodeLook(M.currentLook(S))));
  assert.equal(M.bakeryName(newS({ shopLv: 2 })), '치즈네 골목 맛집');
  assert.match(M.INTENT.x(t), /^https:\/\/x\.com\/intent\/post\?text=/);
  assert.match(M.INTENT.threads(t), /^https:\/\/www\.threads\.net\/intent\/post\?text=/);
  assert.equal(decodeURIComponent(M.INTENT.x(t).split('text=')[1]), t);
});

test('카드 크기 3가지 · 테마 스티커는 게임에 있는 그림만', () => {
  assert.deepEqual(M.CARD_FORMATS.map((f) => `${f.w}x${f.h}`), ['1080x1350', '1080x1080', '1200x675']);
  for (const t of M.THEMES) for (const [name] of t.deco) assert.ok(fs.existsSync(path.join(root, 'www/assets/img/stickers', name + '.webp')), `${t.id}: ${name}.webp 없음`);
  assert.equal(M.THEMES.length, 9);
});

test('세이브: 깨진 값은 기본값으로, 없는 아이템은 첫 아이템으로', () => {
  M.setPartsCatalog(allParts());
  const S = newS({ mycat: { owned: null, shares: 'x', theme: 'nope', fmt: 'huge', look: { body: 'gone', head: 'beret', ears: 'gone' } } });
  const m = M.mycatState(S);
  assert.deepEqual([m.owned, m.shares, m.theme, m.fmt], [{}, 0, 'cream', 'feed']);
  const lk = M.cleanLook(m.look);
  assert.equal(lk.body, 'cheese'); assert.equal(lk.head, 'beret'); assert.equal(lk.ears, 'point');
  M.setPartsCatalog([]);
});

test('반입 목록 검사: 틀린 항목은 이유와 함께 빠지고, 몸이 없으면 통째로 임시 모드', () => {
  const ok = { file: 'body/cheese.png', anchors: { head: { at: [450, 300] } } };
  assert.equal(checkPart('body/cheese', ok).pieces[0].file, 'body/cheese.png');
  assert.throws(() => checkPart('hat/x', { file: 'a.png' }), /슬롯/);
  assert.throws(() => checkPart('head/Big', { file: 'a.png' }), /snake_case/);
  assert.throws(() => checkPart('head/a', { file: '../a.png' }), /file/);
  assert.throws(() => checkPart('head/a', { file: 'a.png', pivot: [2, 0] }), /pivot/);
  assert.throws(() => checkPart('head/a', { file: 'a.png', anchors: {} }), /몸 파츠에만/);
  assert.throws(() => checkPart('ears/a', { pieces: [] }), /pieces/);
  assert.throws(() => checkPart('tail/a', { file: 'a.png', z: 'front' }), /z/);
  // 몸마다 색을 맞춘 그림: {body} 자리표 · off · 표정 자리 기준 눈
  const ear = checkPart('ears/point', { file: 'ears/point_{body}.webp', pivot: [0.5, 0.9], w: 800 });
  assert.equal(ear.perBody, true);
  assert.equal(fileFor(ear.pieces[0].file, 'tuxedo'), 'ears/point_tuxedo.webp');
  assert.throws(() => checkPart('ears/a', { file: 'ears/a_{body}_{body}.webp' }), /file/);
  assert.throws(() => checkPart('body/a', { file: 'body/{body}.webp' }), /\{body\}/);
  assert.throws(() => checkPart('head/a', { file: 'a.png', off: [1] }), /off/);
  assert.equal(checkPart('face/a', { file: 'a.png', eyes: [[-90, 2, 13], [90, 0, 13]] }).eyes[0][0], -90);
  assert.throws(() => checkPart('face/a', { file: 'a.png', eyes: [[-90, 2, 99]] }), /eyes/);
  const r = checkManifest({ ready: ['body/cheese', 'head/a', 'head/a', 'neck/b'], parts: { 'body/cheese': ok, 'head/a': { file: 'a.png', rot: 999 } } });
  assert.equal(r.parts.length, 1);
  assert.equal(r.errors.length, 3);
  assert.deepEqual(checkManifest({ ready: ['head/a'], parts: { 'head/a': { file: 'a.png' } } }).parts, []);
  assert.deepEqual(anchorOf('head', { anchors: { head: { w: 300 } } }, { anchors: { head: { at: [1, 2] } } }), { ...MC_SLOTS.head, w: 300, at: [1, 2] });
});

test('냥젤리 = 더 화려한 쪽: 젤리 아이템은 복슬 · 하트 · 별 + 레시피 카드 액자뿐, 흰 끝 꼬리 같은 기본 꾸밈은 무료', () => {
  M.setPartsCatalog(allParts());
  assert.deepEqual(M.paid().map(([f, p]) => `${f}:${p.id}`), ['ears:tuft', 'tail:fluffy', 'face:heart', 'glasses:star', 'theme:sakura', 'theme:starry', 'theme:bakery']);
  assert.equal(M.item('tail', 'tip').price, undefined, '흰 끝 꼬리는 무료');
  // 기본 테마(cream)는 메인 캐릭터 치즈의 이름 · 스티커는 얻거나 산 테마에만
  assert.equal(M.THEME_BY_ID.cream.name, '치즈');
  for (const t of M.THEMES) assert.equal((t.deco || []).length > 0, !!(t.price || t.share || t.friend), `${t.id}: 스티커는 얻거나 산 테마만`);
  M.setPartsCatalog([]);
});

test('전용 UI 그림(ui.json): 화면 · 카드 · CSS 가 부르는 그림이 다 있고, 젤리 액자만 레시피 카드(더 화려한 판)', () => {
  const dir = path.join(root, 'www/assets/img/mycat/ui');
  const ui = JSON.parse(fs.readFileSync(path.join(dir, 'ui.json'), 'utf8')).parts;
  let total = 0;
  for (const [name, p] of Object.entries(ui)) {
    assert.match(name, /^[a-z0-9]+(?:_[a-z0-9]+)*$/, `${name}: 소문자 snake_case`);
    const st = fs.statSync(path.join(dir, `${name}.webp`));
    assert.equal(p.file, `ui/${name}.webp`);
    assert.ok(st.size < 200 * 1024, `${name}: ${st.size} B`);
    total += st.size;
  }
  assert.ok(total < 1.5 * 1024 * 1024, `합계 ${total} B`);
  for (const t of M.THEMES) {
    const f = ui[`frame_${t.id}`];
    assert.ok(f, `액자 frame_${t.id}`);
    assert.equal(f.w, f.h, `frame_${t.id}: 정사각`);
    assert.equal(f.inner.length, 4);
    assert.equal(f.jelly, !!t.price, `frame_${t.id}: 젤리 테마만 레시피 카드 액자`);
  }
  // 코드가 부르는 그림 이름: ui('…') · pill_<색> · icon_<이름> · 발도장 · CSS url()
  const js = fs.readFileSync(path.join(root, 'www/js/ui/mycat_ui.js'), 'utf8'), card = fs.readFileSync(path.join(root, 'www/js/game/mycat_card.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'www/css/mycat.css'), 'utf8');
  const names = new Set([
    ...[...js.matchAll(/ui\('([a-z_]+)'/g)].map((m) => m[1]),
    ...[...js.matchAll(/pill\('([a-z]+)'/g)].map((m) => `pill_${m[1]}`),
    ...[...js.matchAll(/iconBtn\('([a-z]+)'/g)].map((m) => `icon_${m[1]}`),
    ...[...js.matchAll(/'(paw_[a-z]+)'/g)].map((m) => m[1]),
    ...[...card.matchAll(/'((?:tag|pill|bubble)[a-z_]*)'/g)].map((m) => m[1]),
    ...[...css.matchAll(/mycat\/ui\/([a-z_]+)\.webp/g)].map((m) => m[1]),
  ]);
  assert.ok(names.size >= 20, [...names].join(' '));
  for (const n of names) assert.ok(ui[n], `그림 ${n} 이 ui.json 에 없다`);
  // 화면 CSS 에 코드로 그린 판(테두리 · 둥근 상자)이 없다 — 진입 버튼 NEW 표시(교감 화면 쪽)만 빼고
  // (냥젤리 기호 .gem 은 게임 전체 공용이라 크기만 맞춘다)
  const screen = css.split('/* 교감 화면 · 메뉴 진입 버튼 */')[0].replace(/\.gem\s*\{[^}]*\}/g, '');
  assert.doesNotMatch(screen, /border(?:-[a-z]+)?\s*:\s*\d*[1-9]/, '테두리 없음');
  assert.doesNotMatch(screen, /border-radius/, '둥근 상자 없음');
});
