// 나만의 고양이: 카탈로그 · 열림 규칙 · 냥젤리 값 · 고양이 코드 · 자랑 카드 글. DOM 을 쓰지 않는다(node 테스트가 그대로 읽는다).
//
// 두 가지 모드
//  - 임시(temp): 파츠 그림이 아직 없을 때. 지금 게임의 원화 치즈 그림 그대로 털색(COATS) · 꾸미기(ACCESSORIES)만 고른다.
//    고른 값은 S.cat.coat · S.cat.accessory 에 바로 들어간다(교감 화면 · 3D 고양이와 같은 값).
//  - 파츠(parts): assets/img/mycat/mycat.json 의 ready 파츠가 하나라도 있으면(몸 파츠 필수) 그 파츠들로 고른다.
//    고른 모습은 S.mycat.look. 파츠가 들어오는 대로 setPartsCatalog 가 목록을 바꾼다.
// 그림은 코드로 그리지 않는다: 이 모듈은 고를 것의 목록과 규칙만 가진다(조립은 game/mycat_compose.js).
import { SHARE_TAGS } from './share_tags.js';
import { COATS } from './coats.js';
import { ACCESSORIES } from './cat.js';
import { cleanCatName } from './card_print.js';
import { SHOP_LEVELS } from './meta.js';
import { MC_SLOTS, MC_NAME_RE } from './mycat_slots.js';

export const TEMP_FIELDS = ['body', 'acc'];
export const PART_FIELDS = ['body', 'ears', 'tail', 'face', 'head', 'glasses', 'neck', 'held'];
export const FIELD_NAME = { body: '털색', acc: '꾸미기', ears: '귀', tail: '꼬리', face: '표정', head: '머리', glasses: '얼굴', neck: '목', held: '손', theme: '카드' };

// ───────── 파츠 모드: 값 · 열림 조건 (id = tools/mycat_parts_import.py 가 GPT 시트에서 잘라 낸 파츠 이름) ─────────
// 여기 없는 파츠는 무료. 무료만으로도 털색 6 · 귀 5 · 꼬리 4 · 표정 8 · 머리 · 목을 다 고를 수 있게, 값은 '덤'(털뭉치 · 복슬 · 하트 · 별)에만 붙인다.
// coat: 이 몸을 골랐을 때 교감 화면 3D 고양이에 쓸 가장 닮은 털색(data/coats.js)
// 고양이 코드 번호표가 이 순서라(CODE_IDS) 부위마다 뒤에만 붙인다. 바꾸거나 지우면 예전 코드가 다른 모습으로 열린다.
export const PLAN = {
  body: [
    { id: 'cheese', name: '치즈', coat: 'cheese' }, { id: 'cream', name: '크림', coat: 'milk' }, { id: 'grey', name: '회색 태비', coat: 'grey' },
    { id: 'tuxedo', name: '턱시도', coat: 'choco' }, { id: 'calico', name: '삼색이', coat: 'calico' }, { id: 'milktea', name: '밀크티', coat: 'cheese' },
  ],
  ears: [
    { id: 'point', name: '쫑긋 귀' }, { id: 'fold', name: '접힌 귀' }, { id: 'round', name: '동글 귀' },
    { id: 'tuft', name: '털뭉치 귀', price: 15, set: 'fluffy' }, { id: 'half_fold', name: '반 접힌 귀' }, { id: 'small', name: '아기 귀' },
  ],
  tail: [
    { id: 'ring', name: '줄무늬 꼬리' }, { id: 'fluffy', name: '복슬 꼬리', price: 15, set: 'fluffy' }, { id: 'short', name: '짧은 꼬리' },
    { id: 'long', name: '긴 꼬리' }, { id: 'tip', name: '흰 끝 꼬리' }, { id: 'curl', name: '돌돌 꼬리' },
  ],
  face: [
    { id: 'open', name: '방긋' }, { id: 'smile', name: '웃는 눈' }, { id: 'wink', name: '윙크' }, { id: 'surprised', name: '깜짝' },
    { id: 'sleepy', name: '졸린 눈' }, { id: 'worried', name: '시무룩' }, { id: 'heart', name: '하트 입', price: 15 }, { id: 'tongue', name: '메롱' },
    { id: 'calm', name: '새침' },
  ],
  head: [
    { id: 'chef', name: '셰프 모자' }, { id: 'red_ribbon', name: '빨간 리본', lv: 3 }, { id: 'ribbon', name: '분홍 리본', lv: 6 },
    { id: 'beret', name: '베레모', iap: 'costumeBerry', from: '의상' },
  ],
  glasses: [{ id: 'round', name: '동글 안경', lv: 4 }, { id: 'star', name: '별 안경', price: 20, set: 'starry' }],
  neck: [{ id: 'scarf', name: '줄무늬 목도리' }, { id: 'bell', name: '방울 목걸이' }],
  held: [{ id: 'cheese_bread', name: '치즈빵' }, { id: 'croissant', name: '크루아상' }],
};
const NONE = { id: 'none', name: '없음' };

// ───────── 자랑 카드 테마: 액자 그림(assets/img/mycat/ui/frame_<id>.webp) + 바탕색 · 무늬 + 스티커 ─────────
// 액자: 무료 = 리본 액자 · 빵집 차양 판(색만 바꿈), 젤리 = 체크 띠 · 셰프 모자 · 빵 장식이 붙은 레시피 카드(더 화려하다). tools/mycat_ui_import.py 가 만든다.
// 무늬(pat: dot · bigdot · check · stripe · confetti)는 액자 바깥 바탕의 기하 무늬. 스티커는 얻거나 산 테마에만 붙는다(액자 모서리).
// c: [바탕, 무늬, 글자]. deco: [스티커 이름, x, y(0.5 보다 작으면 왼쪽 · 위 모서리), 폭(카드 짧은 변 대비), 기울기(도)]
export const THEMES = [
  { id: 'cream', name: '치즈', c: ['#fff6e8', '#ffe6c8', '#8c5a3e'], pat: 'dot', deco: [] },
  { id: 'strawberry', name: '딸기', c: ['#fff1f2', '#ffd5da', '#a8506a'], pat: 'check', deco: [] },
  { id: 'mint', name: '민트', c: ['#effaf4', '#cfeee0', '#3f7a62'], pat: 'stripe', deco: [] },
  { id: 'sky', name: '하늘', c: ['#edf6ff', '#d3e8fb', '#4a6a9c'], pat: 'bigdot', deco: [] },
  { id: 'stamp', name: '자랑 도장', c: ['#fff8dc', '#ffe39a', '#8f6224'], pat: 'confetti', share: true, from: '첫 자랑', deco: [['star_smile_glow', 0.9, 0.15, 0.16, 10], ['balloon_arch', 0.1, 0.84, 0.22, -4]] },
  { id: 'friend', name: '우정', c: ['#f7f0ff', '#e6d8fb', '#6d4f9c'], pat: 'dot', friend: true, from: '친구 코드', deco: [['flower_bouquet', 0.1, 0.85, 0.18, -8], ['twin_trees', 0.9, 0.16, 0.16, 6]] },
  { id: 'sakura', name: '벚꽃', c: ['#fff0f5', '#ffcfdf', '#a24c70'], pat: 'confetti', price: 20, set: 'sakura',
    deco: [['cherry_blossom_tree', 0.11, 0.8, 0.26, -4], ['flower_bouquet', 0.9, 0.86, 0.16, 8], ['cherry', 0.88, 0.15, 0.11, 14]] },
  { id: 'starry', name: '별밤', c: ['#5d5890', '#7d78b0', '#fff6dc'], pat: 'confetti', price: 20, set: 'starry', dark: true,
    deco: [['cat_moon', 0.88, 0.15, 0.18, 8], ['star_smile_glow', 0.1, 0.18, 0.13, -12], ['twin_stars', 0.1, 0.84, 0.14, -6]] },
  { id: 'bakery', name: '빵 가득', c: ['#fff2de', '#f6d3a0', '#8a5634'], pat: 'check', price: 30, set: 'bakery',
    deco: [['bread_basket', 0.12, 0.82, 0.20, -3], ['flour_sifter', 0.9, 0.15, 0.14, 10]] },
];
export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));
/** 세트: 따로 사는 것보다 싸다. 이미 가진 것은 빼고 남은 것 비율만큼 */
export const SETS = [
  { id: 'fluffy', name: '복슬 세트', price: 25 },   // 털뭉치 귀 + 복슬 꼬리(따로 30)
  { id: 'starry', name: '별밤 세트', price: 35 },   // 별 안경 + 별밤 카드(따로 40)
  { id: 'sakura', name: '벚꽃 세트', price: 50 },   // 벚꽃 파츠가 들어오면(지금은 카드뿐이라 안 보인다)
  { id: 'bakery', name: '빵집 세트', price: 60 },
];
export const SET_BY_ID = Object.fromEntries(SETS.map((s) => [s.id, s]));

/** 카드 크기 3가지: 쓰레드 · 인스타 피드(세로 4:5) · 프로필 · 어디든(1:1) · X 타임라인에서 안 잘리는 가로(16:9) */
export const CARD_FORMATS = [
  { id: 'feed', name: '세로 4:5', w: 1080, h: 1350 },
  { id: 'square', name: '정사각 1:1', w: 1080, h: 1080 },
  { id: 'wide', name: '가로 16:9', w: 1200, h: 675 },
];
export const FORMAT_BY_ID = Object.fromEntries(CARD_FORMATS.map((f) => [f.id, f]));
export const HASHTAGS = SHARE_TAGS.map(tag => '#' + tag);

// ───────── 카탈로그(모드에 따라 바뀐다) ─────────
const cat = { mode: 'temp', parts: {} }; // parts: { slot: [{ id, name }] } — 반입된 파츠
const tempItems = {
  body: COATS.map((c) => ({ id: c.id, name: c.short, swatch: c.swatch })),
  acc: ACCESSORIES.map((a) => ({ id: a.id, name: a.name, lv: a.needLv > 1 ? a.needLv : 0, iap: a.iap, from: a.from })),
};
/**
 * 반입된 파츠 목록으로 파츠 모드를 켠다. list = [{ slot, id, name? }] (game/mycat_compose.js 가 mycat.json 을 읽고 부른다)
 * 몸 파츠가 하나도 없으면 임시 모드 그대로. 돌려주는 값: 지금 모드
 */
export function setPartsCatalog(list = []) {
  const parts = {};
  for (const p of list) {
    if (!MC_SLOTS[p.slot] || !MC_NAME_RE.test(p.id || '') || p.id === 'none') continue;
    (parts[p.slot] ||= []).push(p);
  }
  cat.parts = {};
  for (const f of PART_FIELDS) {
    const have = parts[f] || [];
    const plan = PLAN[f].filter((q) => have.some((p) => p.id === q.id)).map((q) => ({ ...q, name: have.find((p) => p.id === q.id).name || q.name }));
    const extra = have.filter((p) => !PLAN[f].some((q) => q.id === p.id)).sort((a, b) => (a.id < b.id ? -1 : 1)).map((p) => ({ id: p.id, name: p.name || p.id }));
    const xs = [...plan, ...extra].slice(0, MC_SLOTS[f].none ? 31 : 32); // 코드 한 칸 = 5비트(32종)
    if (xs.length) cat.parts[f] = MC_SLOTS[f].none ? [NONE, ...xs] : xs;
  }
  cat.mode = cat.parts.body?.length ? 'parts' : 'temp';
  if (cat.mode === 'temp') cat.parts = {};
  return cat.mode;
}
export const mode = () => cat.mode;
/** 지금 고를 수 있는 부위(파츠가 있는 부위만) */
export const fields = () => (cat.mode === 'parts' ? PART_FIELDS.filter((f) => cat.parts[f]) : TEMP_FIELDS);
export const items = (field) => (field === 'theme' ? THEMES : cat.mode === 'parts' ? cat.parts[field] || [] : tempItems[field] || []);
export const item = (field, id) => items(field).find((p) => p.id === id) || null;
const key = (field, id) => `${field}:${id}`;
/** 냥젤리로 사는 것 [field, item] (지금 있는 것만) */
export const paid = () => [...fields().flatMap((f) => items(f).filter((p) => p.price).map((p) => [f, p])), ...THEMES.filter((t) => t.price).map((t) => ['theme', t])];
export const setItems = (id) => paid().filter(([, p]) => p.set === id);

// ───────── 세이브 (S.mycat) ─────────
// look: 파츠 모드에서 고른 모습 · on: 파츠 모습으로 그린다 · owned: 산 것 { 'head:sakura': 산 시각 }
// shares: 자랑 횟수 · friend: 처음 입력한 친구 코드 · bakery: 카드에 적을 가게 이름(비우면 '치즈네 동네 빵집')
// theme · fmt: 카드 테마 · 크기 · line: 카드 한마디 · seen: 만들기 화면을 열어 봤다(교감 화면 NEW 표시)
export const mycatDefault = () => ({ on: false, look: null, owned: {}, shares: 0, friend: '', bakery: '', theme: 'cream', fmt: 'feed', line: '', seen: false });
export function mycatState(S) {
  const m = (S.mycat ||= mycatDefault()), d = mycatDefault();
  for (const k of Object.keys(d)) if (m[k] === undefined || (d[k] !== null && (m[k] === null || typeof m[k] !== typeof d[k] || Array.isArray(m[k])))) m[k] = d[k];
  if (m.look !== null && (typeof m.look !== 'object' || Array.isArray(m.look))) m.look = null;
  if (!THEME_BY_ID[m.theme]) m.theme = 'cream';
  if (!FORMAT_BY_ID[m.fmt]) m.fmt = 'feed';
  return m;
}

// ───────── 모습 ─────────
/** 임시 모드 모습 = 지금 게임의 털색 · 꾸미기 */
const tempLook = (c = {}) => ({ body: tempItems.body.some((p) => p.id === c.coat) ? c.coat : 'cheese', acc: tempItems.acc.some((p) => p.id === c.accessory) ? c.accessory : 'none' });
/** 예전 털색 · 꾸미기에서 가장 닮은 파츠 모습(파츠 모드로 처음 들어올 때). 메인 캐릭터는 치즈 */
const FROM_COAT = { cheese: 'cheese', milk: 'cream', calico: 'calico', choco: 'tuxedo', grey: 'grey' };
const FROM_ACC = { ribbon: ['head', 'ribbon'], ribbon_red: ['head', 'red_ribbon'], beret: ['head', 'beret'], glasses: ['glasses', 'round'], star_glasses: ['glasses', 'star'] };
export function lookFromTemp(c = {}) {
  const look = { body: FROM_COAT[c.coat] || 'cheese', ears: 'point', tail: 'ring', face: 'open', head: 'chef', glasses: 'none', neck: 'scarf', held: 'none' };
  const a = FROM_ACC[c.accessory];
  if (a) look[a[0]] = a[1];
  return cleanLook(look);
}
/** 모르는 아이템(아직 없는 파츠 · 깨진 세이브)은 그 부위 첫 아이템으로. 지금 없는 부위는 뺀다 */
export function cleanLook(look = {}) {
  const out = {};
  for (const f of fields()) out[f] = item(f, look?.[f]) ? look[f] : items(f)[0].id;
  return out;
}
/** 지금 모습: 임시 모드는 게임의 털색 · 꾸미기, 파츠 모드는 저장한 모습(없으면 예전 털색에서 만든 모습) */
export function currentLook(S) {
  if (cat.mode === 'temp') return tempLook(S.cat);
  const m = mycatState(S);
  return m.look ? cleanLook(m.look) : lookFromTemp(S.cat);
}
/** 게임 안 고양이를 파츠 모습으로 그리나(파츠 모드에서 한 번이라도 저장했으면) */
export const usesParts = (S) => cat.mode === 'parts' && !!mycatState(S).on;
export const sameLook = (a, b) => fields().every((f) => a?.[f] === b?.[f]);

// ───────── 열림 · 값 ─────────
export function unlocked(S, field, id) {
  const p = item(field, id);
  if (!p) return false;
  const m = mycatState(S);
  if (p.price) return !!m.owned[key(field, id)];
  if (p.lv) return (S.cat?.level || 1) >= p.lv;
  if (p.iap) return !!S.iap?.[p.iap];
  if (p.share) return m.shares > 0;
  if (p.friend) return !!m.friend;
  return true;
}
/** 잠금 이유 한 줄(열렸으면 null) */
export function lockLabel(S, field, id) {
  if (unlocked(S, field, id)) return null;
  const p = item(field, id);
  if (!p) return '없음';
  if (p.price) return `젤리 ${p.price}`;
  if (p.lv) return `호감도 Lv.${p.lv}`;
  return p.from || '잠김';
}
/** 이 모습(+ 카드 테마)에서 아직 못 쓰는 것: [{ field, id, item }] */
export function missing(S, look, theme = null) {
  const out = [];
  for (const f of fields()) if (!unlocked(S, f, look[f])) out.push({ field: f, id: look[f], item: item(f, look[f]) });
  if (theme && !unlocked(S, 'theme', theme)) out.push({ field: 'theme', id: theme, item: item('theme', theme) });
  return out;
}
/** 못 쓰는 것 중 냥젤리로 살 수 있는 것 · 합계 · 다른 방법으로 여는 것 */
export function quote(S, look, theme = null) {
  const miss = missing(S, look, theme), buy = miss.filter((x) => x.item?.price), other = miss.filter((x) => !x.item?.price);
  return { buy, other, gems: buy.reduce((a, x) => a + x.item.price, 0) };
}
/** 못 쓰는 부위만 무료(그 부위에서 쓸 수 있는 첫 아이템)로 바꾼 모습 */
export function freeLook(S, look) {
  const out = { ...cleanLook(look) };
  for (const f of fields()) if (!unlocked(S, f, out[f])) out[f] = items(f).find((p) => unlocked(S, f, p.id)).id;
  return out;
}
export const freeTheme = (S, theme) => (unlocked(S, 'theme', theme) ? theme : 'cream');
/** 세트 값: 이미 가진 것은 빼고, 남은 것의 정가 비율만큼 */
export function setPrice(S, id) {
  const s = SET_BY_ID[id], xs = setItems(id);
  if (!s || !xs.length) return 0;
  const full = xs.reduce((a, [, p]) => a + p.price, 0);
  const left = xs.filter(([f, p]) => !unlocked(S, f, p.id)).reduce((a, [, p]) => a + p.price, 0);
  return left ? Math.max(1, Math.round((Math.min(s.price, full) * left) / full)) : 0;
}
/** 지금 보여 줄 세트: 이 버전에 들어 있는 아이템이 2개 이상이고, 세트가 따로 사는 것보다 싼 것 */
export const shownSets = () => SETS.filter((s) => { const xs = setItems(s.id); return xs.length >= 2 && s.price < xs.reduce((a, [, p]) => a + p.price, 0); });
/** 사기: list = [[field, id], …]. spend(n, what) 이 true 면 산 것(game/meta.js spendGems) */
export function buyItems(S, list, spend) {
  const want = list.filter(([f, id]) => item(f, id)?.price && !unlocked(S, f, id));
  const n = want.reduce((a, [f, id]) => a + item(f, id).price, 0);
  if (!n || !spend(n, 'mycat:' + want.map(([f, id]) => key(f, id)).join(','))) return false;
  const m = mycatState(S), t = Date.now();
  for (const [f, id] of want) m.owned[key(f, id)] = t;
  return true;
}
export function buySet(S, id, spend) {
  const n = setPrice(S, id);
  if (!n || !spend(n, 'mycat:set:' + id)) return false;
  const m = mycatState(S), t = Date.now();
  for (const [f, p] of setItems(id)) m.owned[key(f, p.id)] ||= t;
  return true;
}

/** 저장: 다 쓸 수 있는 모습만. 임시 모드는 털색 · 꾸미기 그대로, 파츠 모드는 교감 화면용 털색 · 꾸미기도 가장 닮은 것으로 */
export function saveLook(S, look) {
  const lk = cleanLook(look);
  if (missing(S, lk).length) return false;
  if (cat.mode === 'temp') { S.cat.coat = lk.body; S.cat.accessory = lk.acc; return true; }
  const m = mycatState(S);
  m.look = lk; m.on = true;
  S.cat.coat = item('body', lk.body)?.coat || 'cheese';
  const acc = Object.entries(FROM_ACC).find(([a, [f, id]]) => lk[f] === id && ACCESSORIES.some((x) => x.id === a)); // 이 버전 게임에 있는 꾸미기만
  S.cat.accessory = acc ? acc[0] : 'none';
  return true;
}
/** 원화 치즈로 돌아가기(만든 모습은 남겨 둔다) */
export const useClassic = (S) => { mycatState(S).on = false; };

// ───────── 랜덤(무료 · 가진 것만) ─────────
export function randomLook(S, rnd = Math.random) {
  const pick = (f, ok = () => true) => { const xs = items(f).filter((p) => unlocked(S, f, p.id) && ok(p)); return xs.length ? xs[Math.floor(rnd() * xs.length)].id : items(f)[0].id; };
  if (cat.mode === 'temp') return { body: pick('body'), acc: pick('acc') };
  const look = {};
  for (const f of ['body', 'ears', 'tail', 'face']) if (cat.parts[f]) look[f] = pick(f, (p) => p.id !== 'none');
  // 꾸밈은 머리 · 얼굴 · 목 · 손 중 2 ~ 3곳(다 끼면 얼굴이 묻힌다)
  const wear = ['head', 'glasses', 'neck', 'held'].filter((f) => cat.parts[f]).sort(() => rnd() - 0.5), n = 2 + Math.floor(rnd() * 2);
  for (const [i, f] of wear.entries()) look[f] = i < n ? pick(f, (p) => p.id !== 'none') : 'none';
  return cleanLook(look);
}

// ───────── 고양이 코드: 모습을 글자 10개로 (카드에 찍고, 친구가 입력하면 같은 모습을 입혀 본다) ─────────
// 판 2비트(0 = 임시 · 1 = 파츠) + 부위 8칸 × 5비트 + 검사 8비트 = 50비트 → Crockford base32 10자 'XXXXX-XXXXX'
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const M50 = 1n << 50n, MIX = 0x2545F4914F6CDn | 1n; // 기본 모습끼리 코드가 비슷해 보이지 않게 홀수 곱으로 섞는다(mod 2^50 에서 되돌릴 수 있다)
const inv = (a) => { let x = 1n; for (let i = 0; i < 6; i++) x = (x * (2n - a * x)) % M50; return (x + M50) % M50; };
const UNMIX = inv(MIX);
const SLOTS8 = { 0: TEMP_FIELDS, 1: PART_FIELDS };
const check = (v, idx) => (idx.reduce((a, x, i) => a + x * (2 * i + 3) * (i + 1), 0) + v * 101 + 77) % 256;
// 번호표: 임시 판은 털색 · 꾸미기 목록 순서(data/coats.js · data/cat.js, 뒤에만 붙인다).
// 파츠 판은 부위마다 0 = 없음, 1~ = PLAN 순서 — 지금 들어와 있는 파츠와 상관없이 고정이다.
// 그래서 파츠가 나중에 더 들어와도 예전에 올린 코드가 같은 모습으로 열린다(PLAN 은 뒤에만 붙이고, 부위마다 31개까지)
export const CODE_IDS = Object.fromEntries(PART_FIELDS.map((f) => [f, ['none', ...PLAN[f].map((q) => q.id)]]));
const codeList = (v, f) => (v === 0 ? (tempItems[f] || []).map((p) => p.id) : CODE_IDS[f]);
export function encodeLook(look) {
  const v = cat.mode === 'parts' ? 1 : 0, lk = cleanLook(look);
  const idx = Array.from({ length: 8 }, (_, i) => {
    const f = SLOTS8[v][i];
    if (!f) return 0;
    const n = codeList(v, f).indexOf(lk[f]);
    return n >= 0 ? n : v === 1 && !MC_SLOTS[f].none ? 1 : 0; // PLAN 에 없는 파츠는 코드에 못 담는다 → 기본 모습(테스트가 PLAN 에 넣으라고 알린다)
  });
  let n = BigInt(v);
  for (const x of idx) n = n * 32n + BigInt(x);
  n = n * 256n + BigInt(check(v, idx));
  n = (n * MIX) % M50;
  let s = '';
  for (let i = 0; i < 10; i++) { s = B32[Number(n % 32n)] + s; n /= 32n; }
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}
/**
 * 친구 코드 → { look, v } 또는 { error }. 소문자 · 띄어쓰기 · 하이픈 · O/I/L 혼동은 받아 준다.
 * 임시 판 코드는 파츠 모드에서도 가장 닮은 모습으로 읽는다. 파츠 판 코드는 파츠가 있는 버전에서만 읽힌다
 */
export function decodeLook(str) {
  const s = String(str || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
  if (s.length !== 10 || [...s].some((c) => !B32.includes(c))) return { error: '코드는 글자 10개예요' };
  let n = 0n;
  for (const c of s) n = n * 32n + BigInt(B32.indexOf(c));
  n = (n * UNMIX) % M50;
  const sum = Number(n % 256n); n /= 256n;
  const idx = [];
  for (let i = 0; i < 8; i++) { idx.unshift(Number(n % 32n)); n /= 32n; }
  const v = Number(n);
  if (!(v in SLOTS8) || check(v, idx) !== sum) return { error: '없는 코드예요' };
  if (v === 1 && cat.mode !== 'parts') return { error: '새 버전의 고양이 코드예요. 업데이트 후 입력해 주세요' };
  const f8 = SLOTS8[v], look = {};
  for (let i = 0; i < 8; i++) {
    const f = f8[i];
    if (!f) { if (idx[i]) return { error: '없는 코드예요' }; continue; }
    // 이 버전에 아직 없는 파츠(새 버전 코드 · 아직 안 들어온 그림)는 그 부위만 기본 모습으로
    const id = codeList(v, f)[idx[i]];
    if (id && (v === 0 || item(f, id))) look[f] = id;
  }
  if (v === 0 && cat.mode === 'parts') return { look: lookFromTemp({ coat: look.body, accessory: look.acc }), v };
  return { look: cleanLook(look), v };
}
/** 친구 코드 입력: 내 코드가 아니고 처음이면 우정 카드 테마가 열린다 */
export function useFriendCode(S, str) {
  const r = decodeLook(str);
  if (r.error) return r;
  const m = mycatState(S), code = encodeLook(r.look), own = code === encodeLook(currentLook(S));
  const fresh = !own && !m.friend;
  if (fresh) m.friend = code;
  return { look: r.look, fresh, own };
}

// ───────── 자랑 카드 글 ─────────
export const shopTitle = (S) => SHOP_LEVELS[Math.max(0, Math.min(SHOP_LEVELS.length - 1, (S.shopLv || 1) - 1))].name;
export const bakeryName = (S) => mycatState(S).bakery.trim() || `${S.cat?.name || '치즈'}네 ${shopTitle(S)}`;
/** 카드에 쓰는 모습 설명 한 줄: '치즈냥 · 꽃핀' / '치즈 · 쫑긋 귀 · 셰프 모자' */
export function lookLine(look) {
  const lk = cleanLook(look), bits = [];
  const order = ['body', 'acc', 'head', 'glasses', 'neck', 'held', 'face', 'ears', 'tail'].filter((f) => fields().includes(f)); // 눈에 띄는 꾸밈부터
  for (const f of order) if (lk[f] !== 'none') bits.push(f === 'body' && cat.mode === 'temp' ? `${item(f, lk[f]).name}냥` : item(f, lk[f]).name);
  return bits.slice(0, 4).join(' · ');
}
/** X 는 한글을 2자로 센다(280 = 한글 140자). 공유 글이 넘지 않게 테스트가 이 값을 본다 */
export const tweetWeight = (s) => [...s].reduce((a, ch) => a + (ch.codePointAt(0) > 0x10ff ? 2 : 1), 0);
// 이름 공개 선택은 이 창에서만 유효하다. 기본 가게명도 애칭을 포함하므로 함께 가린다.
export function printNames(S, showName = false) {
  const name = showName === true && cleanCatName(S.cat?.name);
  const bakery = showName === true && printLine(mycatState(S).bakery);
  return { name: name || '우리 고양이', bakery: bakery || (name ? name + '네 ' : '') + shopTitle(S) };
}

export function printLine(s) {
  const line = String(s ?? '').normalize('NFC').trim();
  return /^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z !?]{1,16}$/.test(line) && !/https?|www|kakao|insta|telegram/i.test(line) ? line : '';
}

export function shareText(S, look, showName = false) {
  const { name, bakery } = printNames(S, showName);
  return `${name}의 빵집에 놀러 오세요\n${bakery} · 호감도 Lv.${S.cat?.level || 1}\n고양이 코드 ${encodeLook(look)}\n치즈냥 베이커리에서 똑같이 만들어 보세요\n${HASHTAGS.join(' ')}`;
}
/** 웹에서 글쓰기 창 열기(그림은 따로 저장해 붙인다). 앱에서는 기기 공유 시트가 X · 쓰레드 앱을 띄운다 */
export const INTENT = {
  x: (text) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`,
  threads: (text) => `https://www.threads.net/intent/post?text=${encodeURIComponent(text)}`,
};
/** 자랑했다(자랑 도장 테마가 열린다). 첫 자랑이면 true. 재화는 주지 않는다(공유 강요 금지) */
export function markShared(S) { const m = mycatState(S); m.shares++; return m.shares === 1; }
