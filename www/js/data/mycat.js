// 나만의 고양이(12-17): 털색 · 무늬 · 눈 · 귀 · 입 · 액세서리(머리 · 목 · 얼굴 · 손)를 골라 내 고양이를 만들고,
// 트위터 · 쓰레드에 올릴 자랑 카드(game/mycat_card.js)를 만든다. 순수 데이터 · 규칙(그림 · DOM 없음).
//
// 지갑 구조(사용자 12-17: '무료로도 충분히 예쁘게, 지갑 여는 구조는 자연스럽게'):
//  - 부위마다 무료가 3개 이상이고, 무료만으로 고른 '랜덤' 고양이도 예쁘다(tools/mycat.test.mjs 가 잰다).
//  - 냥젤리 아이템도 언제든 공짜로 입혀 본다(미리 입혀 보기). 저장할 때만 '사서 저장' / '무료로 바꿔 저장'을 고른다.
//  - 값은 꾸미기 상점과 같은 티어: 냥젤리 15 ~ 30. 세트는 따로 사는 것보다 싸다(이미 가진 것은 빼고 계산).
//  - 호감도 레벨 · 패키지로 열리는 기존 액세서리(data/cat.js ACCESSORIES)는 같은 조건으로 연다.
//  - 공유 · 친구 코드로 여는 것은 꾸밈 아이템뿐(재화 보상 없음 — 공유를 돈으로 사지 않는다).
// 그림체: 파스텔 크레용 손그림, 동글동글 통통한 몸, 작은 점눈(큰 눈알 없음), 무광(쇠 · 3D 렌더 느낌 없음).
// 값 조정은 여기서만(AGENTS.md 3.3: 가격표는 코드가 기준).

/** 고른 모습의 부위 순서(고양이 코드도 이 순서로 담는다 — 새 부위 · 새 아이템은 끝에만 더한다) */
export const FIELDS = ['coat', 'pattern', 'eyes', 'ears', 'mouth', 'head', 'neck', 'face', 'held'];
export const FIELD_NAMES = { coat: '털색', pattern: '무늬', eyes: '눈', ears: '귀', mouth: '입', head: '머리', neck: '목', face: '얼굴', held: '손', bg: '카드 배경' };
/** 만들기 화면 탭: [탭 id, 이름, 부위들] */
export const TABS = [
  ['body', '털 · 무늬', ['coat', 'pattern']],
  ['face', '얼굴', ['eyes', 'ears', 'mouth']],
  ['wear', '꾸미기', ['head', 'neck', 'face', 'held']],
];

// 털색: fur 털 · dark 무늬(줄무늬 · 얼룩 · 포인트) · belly 배 · 주둥이 · ear 귀 안쪽 · base 3D · 예전 그림에 쓸 기본 털색(data/coats.js)
// 아이템 조건: (없음) 무료 · price 냥젤리 · lv 호감도 레벨 · iap 상품 보유(from 상품 이름) · share 자랑 카드를 한 번 공유 · friend 친구 고양이 코드를 한 번 입력
export const PARTS = {
  coat: [
    { id: 'cheese', name: '치즈', fur: '#ffc27a', dark: '#f0a050', belly: '#fff1dc', ear: '#ffaeb5', base: 'cheese' },
    { id: 'cream', name: '크림', fur: '#ffe2bd', dark: '#f2bd84', belly: '#fff8ee', ear: '#ffb3bb', base: 'cheese' },
    { id: 'white', name: '흰색', fur: '#fffaf2', dark: '#dcc8b6', belly: '#ffffff', ear: '#ffb3be', base: 'milk' },
    { id: 'grey', name: '회색', fur: '#c6cad0', dark: '#8d929b', belly: '#f4f2ef', ear: '#ffb3be', base: 'grey' },
    { id: 'black', name: '까망', fur: '#55473f', dark: '#3d322d', belly: '#75645a', ear: '#e89aa8', base: 'choco' },
    { id: 'milktea', name: '밀크티', fur: '#ddb999', dark: '#b88a66', belly: '#f8eadc', ear: '#ffb0b5', base: 'cheese' },
    { id: 'peach', name: '복숭아', fur: '#ffd3bd', dark: '#f4a688', belly: '#fff3ec', ear: '#ffa9b1', base: 'cheese', lv: 5 },
    { id: 'pink', name: '딸기우유', fur: '#ffd8e0', dark: '#f3a6b8', belly: '#fff4f6', ear: '#ff9fb2', base: 'milk', price: 20, set: 'sakura' },
    { id: 'lavender', name: '라벤더', fur: '#e6ddff', dark: '#b9a8ec', belly: '#f8f5ff', ear: '#ffb1c8', base: 'milk', price: 20, set: 'starry' },
    { id: 'mint', name: '민트', fur: '#d3f0e3', dark: '#98d2b8', belly: '#f3fbf7', ear: '#ffb3be', base: 'milk', price: 20 },
    { id: 'sky', name: '하늘', fur: '#d7eafc', dark: '#a3c6ec', belly: '#f4f9ff', ear: '#ffb3c2', base: 'milk', price: 20 },
  ],
  pattern: [
    { id: 'solid', name: '단색' },
    { id: 'tabby', name: '줄무늬' },
    { id: 'calico', name: '삼색 얼룩' },
    { id: 'tuxedo', name: '턱시도' },
    { id: 'socks', name: '흰 양말' },
    { id: 'point', name: '포인트' },
    { id: 'spots', name: '점박이', lv: 3 },
    { id: 'heart', name: '하트 얼룩', price: 15 },
    { id: 'cloud', name: '구름 얼룩', price: 15 },
  ],
  // 눈은 모두 작다: 점눈 반지름은 머리 폭의 4% 안팎(큰 눈알 · 흰자 큰 눈 없음)
  eyes: [
    { id: 'dot', name: '점눈' },
    { id: 'smile', name: '웃는 눈' },
    { id: 'sleepy', name: '졸린 눈' },
    { id: 'wink', name: '윙크' },
    { id: 'sparkle', name: '반짝 점눈', price: 15 },
    { id: 'heart', name: '하트 점눈', price: 15 },
  ],
  ears: [
    { id: 'point', name: '쫑긋 귀' },
    { id: 'round', name: '동글 귀' },
    { id: 'fold', name: '접힌 귀' },
    { id: 'tuft', name: '털뭉치 귀', price: 15 },
  ],
  mouth: [
    { id: 'open', name: '방긋' },
    { id: 'omega', name: 'ω 입' },
    { id: 'smile', name: '미소' },
    { id: 'tongue', name: '메롱' },
    { id: 'o', name: '동그란 입' },
  ],
  head: [
    { id: 'none', name: '없음' },
    { id: 'chef', name: '셰프 모자' },
    { id: 'sprout', name: '새싹' },
    { id: 'flower', name: '꽃핀', lv: 2 },
    { id: 'ribbon', name: '분홍 리본', lv: 6 },
    { id: 'star', name: '별 브로치', lv: 8 },
    { id: 'beret', name: '딸기 베레모', iap: 'costumeBerry', from: '의상' },
    { id: 'crown', name: '왕관', iap: 'starterPack', from: '스타터 팩' },
    { id: 'cherry', name: '체리 핀', price: 15 },
    { id: 'sakura', name: '벚꽃 화관', price: 30, set: 'sakura' },
    { id: 'bread_hat', name: '식빵 모자', price: 30, set: 'bakery' },
  ],
  neck: [
    { id: 'none', name: '없음' },
    { id: 'scarf', name: '빨간 스카프' },
    { id: 'bowtie', name: '나비넥타이' },
    { id: 'bell', name: '방울 목걸이' },
    { id: 'apron', name: '앞치마' },
    { id: 'lace', name: '레이스 깃', price: 20 },
    { id: 'friend', name: '우정 손수건', friend: true, from: '친구 코드' },
  ],
  face: [
    { id: 'none', name: '없음' },
    { id: 'band', name: '반창고' },
    { id: 'freckle', name: '주근깨' },
    { id: 'glasses', name: '동글 안경', lv: 4 },
    { id: 'heart_blush', name: '하트 볼', price: 15 },
    { id: 'star_glasses', name: '별 안경', price: 20, set: 'starry' },
  ],
  // 손에 든 빵: 게임 빵 그림(assets/img/breads)을 그대로 — 같은 손그림
  held: [
    { id: 'none', name: '없음' },
    { id: 'croissant', name: '크루아상' },
    { id: 'cheese_bread', name: '치즈빵' },
    { id: 'melon_pan', name: '메론빵' },
    { id: 'baguette', name: '바게트', lv: 3 },
    { id: 'choco_donut', name: '초코 도넛', price: 15 },
    { id: 'strawberry_cake', name: '딸기 케이크', price: 20, set: 'bakery' },
  ],
};
/** 자랑 카드 배경(고양이 모습과 따로 고른다): c = [바탕, 무늬] */
export const CARD_BG = [
  { id: 'cream', name: '크림 도트', c: ['#fff4e2', '#ffe2c2'] },
  { id: 'strawberry', name: '딸기 체크', c: ['#fff0f0', '#ffd3d6'] },
  { id: 'mint', name: '민트 줄무늬', c: ['#eefaf3', '#cdeedd'] },
  { id: 'sky', name: '하늘 구름', c: ['#eaf5ff', '#ffffff'] },
  { id: 'stamp', name: '자랑 도장', c: ['#fff6d8', '#ffd88a'], share: true, from: '첫 공유' },
  { id: 'sakura', name: '벚꽃', c: ['#fff0f4', '#ffc4d4'], price: 20, set: 'sakura' },
  { id: 'starry', name: '별밤', c: ['#5f5a8f', '#fff3b0'], price: 20, set: 'starry' },
  { id: 'bakery', name: '빵 가득', c: ['#fff1dc', '#f5c890'], price: 30, set: 'bakery' },
];
/** 세트: 따로 사는 것보다 싸다 */
export const SETS = [
  { id: 'sakura', name: '벚꽃 세트', price: 50 },
  { id: 'starry', name: '별밤 세트', price: 45 },
  { id: 'bakery', name: '빵집 세트', price: 60 },
];
export const SET_BY_ID = Object.fromEntries(SETS.map((s) => [s.id, s]));

/** 카드 크기: 피드(쓰레드 · 인스타 · X 세로) · 정사각(프로필) · 가로(X 타임라인) */
export const CARD_FORMATS = [
  { id: 'feed', name: '세로 4:5', w: 1080, h: 1350 },
  { id: 'square', name: '정사각 1:1', w: 1080, h: 1080 },
  { id: 'wide', name: '가로 16:9', w: 1200, h: 675 },
];
export const HASHTAGS = ['#치즈냥베이커리', '#내고양이자랑'];

export const part = (field, id) => (field === 'bg' ? CARD_BG : PARTS[field] || []).find((p) => p.id === id) || null;
const key = (field, id) => `${field}:${id}`;
/** 냥젤리로 사는 아이템 목록 [field, item] */
export const PAID = [...FIELDS.flatMap((f) => PARTS[f].filter((p) => p.price).map((p) => [f, p])), ...CARD_BG.filter((p) => p.price).map((p) => ['bg', p])];
export const setItems = (id) => PAID.filter(([, p]) => p.set === id);

// ───────── 세이브 (S.mycat) ─────────
// on: 내가 만든 모습으로 그린다(아니면 예전 손그림 치즈 · 털색) · look: 고른 모습 · owned: 산 아이템 { 'coat:pink': 산 시각 }
// shares: 자랑 카드 공유 횟수 · friend: 처음 입력한 친구 코드 · bakery: 카드에 적을 베이커리 이름(비우면 'OO네 베이커리') · bg · fmt: 카드 배경 · 크기
// seen: 만들기 화면을 한 번이라도 열었다(교감 화면 NEW 표시)
export const mycatDefault = () => ({ on: false, look: null, owned: {}, shares: 0, friend: '', bakery: '', bg: 'cream', fmt: 'feed', seen: false });
export function mycatState(S) {
  const m = (S.mycat ||= mycatDefault());
  m.owned ||= {}; m.shares ||= 0; m.friend ||= ''; m.bakery ||= ''; m.bg ||= 'cream'; m.fmt ||= 'feed';
  if (m.look) m.look = cleanLook(m.look);
  return m;
}

/** 예전 털색 · 액세서리(S.cat.coat · S.cat.accessory)에서 처음 모습을 만든다: 지금 그림과 가장 닮게 */
const FROM_COAT = {
  cheese: { coat: 'cheese', pattern: 'tabby', head: 'chef', neck: 'scarf', held: 'cheese_bread' },
  milk: { coat: 'white', pattern: 'solid', head: 'none', neck: 'bowtie', held: 'none' },
  calico: { coat: 'white', pattern: 'calico', head: 'none', neck: 'bowtie', held: 'none' },
  choco: { coat: 'black', pattern: 'solid', head: 'ribbon', neck: 'none', held: 'none' },
  grey: { coat: 'grey', pattern: 'tabby', head: 'none', neck: 'scarf', held: 'none' },
};
export function lookFromLegacy(cat = {}) {
  const b = FROM_COAT[cat.coat] || FROM_COAT.cheese;
  const look = { coat: b.coat, pattern: b.pattern, eyes: 'dot', ears: 'point', mouth: 'open', head: b.head, neck: b.neck, face: 'none', held: b.held };
  const acc = cat.accessory;
  if (acc === 'glasses') look.face = 'glasses';
  else if (acc && acc !== 'none' && part('head', acc)) look.head = acc;
  return look;
}
/** 모르는 아이템(지운 것 · 깨진 세이브)은 그 부위의 첫 아이템으로 */
export function cleanLook(look = {}) {
  const out = {};
  for (const f of FIELDS) out[f] = part(f, look[f]) ? look[f] : PARTS[f][0].id;
  return out;
}
/** 지금 그릴 모습(만든 적 없으면 null → 예전 손그림) */
export const myLook = (S) => { const m = mycatState(S); return m.on && m.look ? m.look : null; };

// ───────── 열림 · 값 ─────────
/** 이 아이템을 쓸 수 있나 */
export function unlocked(S, field, id) {
  const p = part(field, id);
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
  const p = part(field, id);
  if (p.price) return `젤리 ${p.price}`;
  if (p.lv) return `호감도 Lv.${p.lv}`;
  return p.from || '잠김';
}
/** 이 모습(+ 카드 배경)에서 아직 못 쓰는 것: [{ field, id, item }] — 냥젤리로 살 수 있는 것은 item.price */
export function missing(S, look, bg = null) {
  const out = [];
  for (const f of FIELDS) if (!unlocked(S, f, look[f])) out.push({ field: f, id: look[f], item: part(f, look[f]) });
  if (bg && !unlocked(S, 'bg', bg)) out.push({ field: 'bg', id: bg, item: part('bg', bg) });
  return out;
}
/** 못 쓰는 것 중 냥젤리로 살 수 있는 것만 · 합계 */
export function quote(S, look, bg = null) {
  const miss = missing(S, look, bg), buy = miss.filter((m) => m.item?.price), other = miss.filter((m) => !m.item?.price);
  return { buy, other, gems: buy.reduce((a, m) => a + m.item.price, 0) };
}
/** 무료(또는 이미 가진 것)로 바꾼 모습: 못 쓰는 부위만 그 부위 첫 아이템으로 */
export function freeLook(S, look) {
  const out = { ...look };
  for (const f of FIELDS) if (!unlocked(S, f, out[f])) out[f] = PARTS[f][0].id;
  return out;
}
/** 세트 값: 이미 가진 것은 빼고, 남은 것의 정가 비율만큼(반올림) */
export function setPrice(S, id) {
  const s = SET_BY_ID[id], items = setItems(id);
  if (!s || !items.length) return 0;
  const full = items.reduce((a, [, p]) => a + p.price, 0);
  const left = items.filter(([f, p]) => !unlocked(S, f, p.id)).reduce((a, [, p]) => a + p.price, 0);
  return left ? Math.max(1, Math.round((s.price * left) / full)) : 0;
}
/** 사기: list = [[field, id], …]. spend(n, what) → true 면 산 것(game/meta.js spendGems) */
export function buyItems(S, list, spend) {
  const want = list.filter(([f, id]) => part(f, id)?.price && !unlocked(S, f, id));
  const n = want.reduce((a, [f, id]) => a + part(f, id).price, 0);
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

/** 저장: 다 쓸 수 있는 모습만. 3D 고양이 · 예전 화면이 쓰는 털색 · 액세서리도 가장 닮은 것으로 맞춘다 */
export function saveLook(S, look) {
  const lk = cleanLook(look);
  if (missing(S, lk).length) return false;
  const m = mycatState(S);
  m.look = lk; m.on = true;
  const coat = part('coat', lk.coat);
  S.cat.coat = lk.pattern === 'calico' && ['white', 'cream'].includes(lk.coat) ? 'calico' : coat.base;
  S.cat.accessory = lk.face === 'glasses' ? 'glasses' : ['flower', 'ribbon', 'star', 'beret', 'crown'].includes(lk.head) ? lk.head : 'none';
  return true;
}
/** 예전 손그림 치즈로 돌아가기(만든 모습은 남겨 둔다) */
export const useClassic = (S) => { mycatState(S).on = false; };

// ───────── 랜덤(무료 · 가진 것만) ─────────
// 어울림 규칙: 흰 털에 턱시도 · 양말(안 보임) 금지, 까만 털에 포인트(안 보임) 금지, 꾸밈은 머리 · 목 · 얼굴 · 손 중 2 ~ 3곳
const CLASH = { white: ['tuxedo', 'socks'], black: ['point'], cream: ['socks'] };
export function randomLook(S, rnd = Math.random) {
  const pick = (f, ok = () => true) => { const xs = PARTS[f].filter((p) => unlocked(S, f, p.id) && ok(p)); return xs[Math.floor(rnd() * xs.length)].id; };
  const coat = pick('coat');
  const look = { coat, pattern: pick('pattern', (p) => !(CLASH[coat] || []).includes(p.id)), eyes: pick('eyes'), ears: pick('ears'), mouth: pick('mouth') };
  const wear = ['head', 'neck', 'face', 'held'].sort(() => rnd() - 0.5), n = 2 + Math.floor(rnd() * 2);
  for (const [i, f] of wear.entries()) look[f] = i < n ? pick(f, (p) => p.id !== 'none') : 'none';
  return cleanLook(look);
}

// ───────── 고양이 코드: 모습을 글자 10개로 (카드에 찍고, 친구가 입력하면 같은 모습을 입혀 본다) ─────────
// 부위마다 5비트(32종까지) × 9 + 검사 5비트 = 50비트 → Crockford base32 10자 'XXXXX-XXXXX'. 이름 · 세이브는 담지 않는다
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
// 기본 모습끼리 코드가 '01000-…'처럼 비슷해 보이지 않게 50비트를 홀수 곱으로 섞는다(mod 2^50 에서 되돌릴 수 있다)
const M50 = 1n << 50n, MIX = 0x2545F4914F6CDn | 1n;
const inv = (a) => { let x = 1n; for (let i = 0; i < 6; i++) x = (x * (2n - a * x)) % M50; return (x + M50) % M50; }; // 뉴턴법: 2^64 까지 맞는 역원
const UNMIX = inv(MIX);
const check = (idx) => (idx.reduce((a, v, i) => a + v * (2 * i + 3), 0) + 7) % 32;
export function encodeLook(look) {
  const lk = cleanLook(look), idx = FIELDS.map((f) => PARTS[f].findIndex((p) => p.id === lk[f]));
  let n = 0n;
  for (const v of [...idx, check(idx)]) n = n * 32n + BigInt(v);
  n = (n * MIX) % M50;
  let s = '';
  for (let i = 0; i < 10; i++) { s = B32[Number(n % 32n)] + s; n /= 32n; }
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}
/** 친구 코드 → 모습(틀리면 null). 소문자 · 띄어쓰기 · 하이픈 · O/I/L 혼동은 받아 준다 */
export function decodeLook(str) {
  const s = String(str || '').toUpperCase().replace(/[O]/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
  if (s.length !== 10 || [...s].some((c) => !B32.includes(c))) return null;
  let n = 0n;
  for (const c of s) n = n * 32n + BigInt(B32.indexOf(c));
  n = (n * UNMIX) % M50;
  const vals = [];
  for (let i = 0; i < 10; i++) { vals.unshift(Number(n % 32n)); n /= 32n; }
  const idx = vals.slice(0, 9), sum = vals[9];
  if (check(idx) !== sum || idx.some((v, i) => v >= PARTS[FIELDS[i]].length)) return null;
  return Object.fromEntries(FIELDS.map((f, i) => [f, PARTS[f][idx[i]].id]));
}
/** 친구 코드 입력: 내 코드가 아니고 처음이면 우정 손수건이 열린다. { look, fresh } 또는 null */
export function useFriendCode(S, str) {
  const look = decodeLook(str);
  if (!look) return null;
  const m = mycatState(S), mine = m.look ? encodeLook(m.look) : '', code = encodeLook(look);
  const fresh = !m.friend && code !== mine;
  if (fresh) m.friend = code;
  return { look, fresh, own: code === mine };
}

// ───────── 자랑 카드 글 ─────────
export const bakeryName = (S) => mycatState(S).bakery.trim() || `${S.cat?.name || '치즈'}네 베이커리`;
/** 카드에 쓰는 모습 설명 한 줄: '치즈 줄무늬 · 쫑긋 귀 · 셰프 모자' */
export function lookLine(look) {
  const lk = cleanLook(look), bits = [`${part('coat', lk.coat).name} ${lk.pattern === 'solid' ? '' : part('pattern', lk.pattern).name}`.trim(), part('ears', lk.ears).name];
  for (const f of ['head', 'neck', 'face', 'held']) if (lk[f] !== 'none') bits.push(part(f, lk[f]).name);
  return bits.slice(0, 4).join(' · ');
}
/** 공유 글: 이름 · 베이커리 · 레벨 · 코드 · 해시태그 (트위터 280자 안) */
export function shareText(S, look) {
  return `우리 ${S.cat?.name || '치즈'} 좀 보세요 🐾\n${bakeryName(S)} · 호감도 Lv.${S.cat?.level || 1}\n고양이 코드 ${encodeLook(look)} — 치즈냥 베이커리에서 똑같이 만들어 보기\n${HASHTAGS.join(' ')}`;
}
/** 공유했다(자랑 도장 배경이 열린다). 첫 공유면 true */
export function markShared(S) { const m = mycatState(S); m.shares++; return m.shares === 1; }
