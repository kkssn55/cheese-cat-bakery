// tools/check_guest_parts.mjs 회귀 테스트 + 손님 시트 슬롯(코드 · 매니페스트 · 문서)이 서로 맞는지.
//   node --test tools/check_guest_parts.test.mjs
// 파츠 PNG 는 테스트 안에서 임시 폴더에 만들고 지운다 (저장소에 가짜 에셋을 넣지 않는다).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePNG, blob } from './fixtures/make_png.mjs';
import { inspectPNG, findWatermark, checkGuest, checkAll, GUEST_ROOT, GUEST_VISUAL_CHECKS } from './check_guest_parts.mjs';
import { CUSTOMERS } from '../www/js/data/customers.js';
import { UNLOCK_AT } from '../www/js/data/goals.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { GUEST_SHEETS, GUEST_SHEET_HOLDS } = await import('../www/js/data/guest_sheets.js');
const { checkRig } = await import('../www/js/game/guest_art.js');

const RIG = { size: [280, 320], parts: [{ part: 'tail', at: [0.8, 0.6], pivot: [0.2, 0.9] }, { part: 'body', at: [0.5, 0.72] }, { part: 'head', at: [0.5, 0.34] }] };

/** 임시 저장소 흉내: guests/<id>/ + art/sheets/ */
function sandbox({ ready = ['squirrel'], rig = RIG, files = {}, parts = true, sheet = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-'));
  const root = path.join(dir, 'guests'), sheets = path.join(dir, 'sheets');
  fs.mkdirSync(path.join(root, 'squirrel'), { recursive: true });
  fs.mkdirSync(sheets, { recursive: true });
  fs.writeFileSync(path.join(root, 'guests.json'), JSON.stringify({ ready }));
  const g = path.join(root, 'squirrel');
  if (rig !== null) fs.writeFileSync(path.join(g, 'rig.json'), typeof rig === 'string' ? rig : JSON.stringify(rig));
  const all = { 'tail.png': blob(90, 140), 'body.png': blob(200, 170), 'head.png': blob(190, 170), ...files };
  for (const [f, b] of Object.entries(all)) if (b) fs.writeFileSync(path.join(g, f), b);
  if (parts) fs.writeFileSync(path.join(g, 'parts.json'), JSON.stringify(parts === true
    ? { sheet: 'sheet27_squirrel.png', sheet_size: [1024, 1024], scale: 1, parts: { tail: { x: 700, y: 80, w: 90, h: 140 }, body: { x: 80, y: 500, w: 200, h: 170 }, head: { x: 80, y: 80, w: 190, h: 170 } } }
    : parts));
  if (sheet) { fs.writeFileSync(path.join(sheets, 'sheet27_squirrel.png'), blob(64, 64)); fs.writeFileSync(path.join(sheets, 'sheet27_squirrel.json'), JSON.stringify({ cat: 'squirrel', parts: ['head', 'tail', 'body'], skip: [3] })); }
  return { root, sheets, g, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('슬롯 표: 27 다람쥐 · 28 아기 고슴도치 · 29 부엉이 · 30 토끼(기존 bunny 교체) · 31 여우 · 33 펭귄 · 34 수달 · 35 사슴 · 36 알파카 · 37 양 · 38 코알라 · 39 판다 · 40 너구리 · 41 햄스터 · 42 기린 · 43 코끼리 · 44 아기 늑대 · 45~47 아기 수달 · 사슴 · 펭귄 · 48 나무늘보 · 49 아기 알파카 · 50 레서판다 · 51 엄마 고슴도치 · 52 미어캣 · 53 카피바라 · 54 쿼카 · 55 친칠라 · 57 페럿 · 60 캥거루 · 61 아르마딜로 · 62 주머니쥐 · 63 텐렉 · 64 피카 · 65 하이랙스 · 66 아구티 · 67 비스카차 · 68 아기 마라 · 69 아기 오카피 · 70 아기 판다 (32 미정 · 56 보류 · 58 · 59 · 71 미확인 · 72 · 73 중복 보류 · 74~79 · 81 확장 유지 기록만 · 80 · 82 중복 보류 · 83 데구 슬롯 후보 · 84 생성 중 · 91 · 93~95 · 99~101 · 103 · 105 비중복 슬롯 · 97 · 98 보류 · 102 · 104 중복 보류)', () => {
  assert.deepEqual(GUEST_SHEETS.map((g) => [g.sheet, g.id, g.name]), [[27, 'squirrel', '다람쥐'], [28, 'hedgehog', '아기 고슴도치'], [29, 'owl', '부엉이'], [30, 'rabbit', '토끼'], [31, 'fox', '여우'],
    [33, 'penguin', '펭귄'], [34, 'otter', '수달'], [35, 'deer', '사슴'], [36, 'alpaca', '알파카'], [37, 'sheep', '양'],
    [38, 'koala', '코알라'], [39, 'panda', '판다'], [40, 'raccoon', '너구리'], [41, 'hamster', '햄스터'], [42, 'giraffe', '기린'], [43, 'elephant', '코끼리'], [44, 'wolf', '아기 늑대'], [45, 'baby_otter', '아기 수달'], [46, 'baby_deer', '아기 사슴'], [47, 'baby_penguin', '아기 펭귄'],
    [48, 'sloth', '나무늘보'], [49, 'baby_alpaca', '아기 알파카'], [50, 'red_panda', '레서판다'], [51, 'hedgehog_mom', '엄마 고슴도치'], [52, 'meerkat', '미어캣'], [53, 'capybara', '카피바라'], [54, 'quokka', '쿼카'],
    [55, 'chinchilla', '친칠라'], [57, 'ferret', '페럿'], [60, 'kangaroo', '캥거루'], [61, 'armadillo', '아르마딜로'], [62, 'opossum', '주머니쥐'], [63, 'tenrec', '텐렉'], [64, 'pika', '피카'],
    [65, 'hyrax', '하이랙스'], [66, 'agouti', '아구티'], [67, 'viscacha', '비스카차'], [68, 'baby_mara', '아기 마라'], [69, 'baby_okapi', '아기 오카피'], [70, 'baby_panda', '아기 판다'],
    [91, 'echidna', '가시두더지'], [93, 'pangolin', '천산갑'], [94, 'platypus', '오리너구리'], [95, 'kakapo', '카카포'],
    [99, 'pudu', '푸두사슴'], [100, 'numbat', '넘뱃'], [101, 'bilby', '빌비'], [103, 'binturong', '빈투롱'], [105, 'civet', '사향고양이']]);
  assert.ok(!GUEST_SHEETS.some((g) => g.sheet === 32), '32번은 동물이 정해지기 전까지 슬롯 없음');
  // 번호만 있는 시트: 32 미정 · 56 미어캣(52 의 중복 변형, 제외 · 보류) · 58 비버 · 59 웜뱃(생성 · 다운로드 미확인) · 71 아기 코알라(생성 중, 작은 점눈 검수 전) — 슬롯 · 손님 없음
  assert.deepEqual(GUEST_SHEET_HOLDS.map((h) => [h.sheet, h.name, h.status]), [[32, '(확인 필요)', '보류'], [56, '미어캣', '제외 · 보류'], [58, '비버', '미확인'], [59, '웜뱃', '미확인'], [71, '아기 코알라', '미확인'],
    [72, '쿼카', '중복 · 보류'], [73, '아르마딜로', '중복 · 보류'], [74, '사막여우', '합격 · 파일 없음'],
    [75, '스컹크', '합격 · 파일 없음'], [76, '오셀롯', '합격 · 파일 없음'], [77, '마모셋', '합격 · 파일 없음'], [78, '아홀로틀', '합격 · 파일 없음'], [79, '프레리도그', '합격 · 파일 없음'], [80, '미어캣', '중복 · 슬롯 반영 보류'],
    [81, '(종 확인 필요)', '확장 유지 · 파일 없음'], [82, '비버', '중복 · 보류'], [83, '데구', '슬롯 후보 · 파일 없음'], [84, '슈가글라이더', '재시도 대기'],
    [85, '(전달 없음)', '번호만'], [86, '(전달 없음)', '번호만'], [87, '프레리도그', '중복 · 보류'], [88, '친칠라', '중복 · 보류'], [89, '미어캣', '중복 · 보류'], [90, '페럿', '중복 · 보류'],
    [92, '오카피', '중복 · 보류'], [96, '(종 전달 없음)', '생성 지시'], [97, '(종 전달 없음)', '보류'], [98, '(종 전달 없음)', '보류'],
    [102, '쿼카', '중복 · 보류'], [104, '레서판다', '중복 · 보류']]);
  assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === 84).why, /Gemini 웹 한도.*생성 실패.*8:08.*다시 생성/, '84 슈가글라이더: Gemini 한도로 생성 실패 → 재설정 뒤 재시도');
  // 72 · 73 은 이미 있는 손님(54 쿼카 · 61 아르마딜로)과 같은 종 → 새 손님 없음 · 이름당 손님 하나, 74 사막여우는 파일이 오기 전까지 슬롯 없음
  assert.equal(GUEST_SHEETS.filter((g) => g.id === 'quokka').length, 1); assert.equal(GUEST_SHEETS.filter((g) => g.id === 'armadillo').length, 1);
  assert.ok(!GUEST_SHEETS.some((g) => /fennec|사막여우/.test(g.id + g.name)), '74 사막여우는 확정 슬롯에 없다(파일 없음)');
  for (const n of [72, 73, 80, 82]) assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === n).why, /같은 종/);
  // 83 데구 · 84 슈가글라이더: 기존 종과 겹치지 않는다(이름 · id), 83 은 슬롯 후보지만 파일이 없어 아직 슬롯 없음
  assert.ok(!GUEST_SHEETS.some((g) => /degu|glider|데구|슈가글라이더|비버|beaver/.test(g.id + g.name)), '82~84 는 확정 슬롯에 없다');
  assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === 83).why, /작은 점눈 합격 · 다운로드 완료.*중복 없음.*슬롯 후보/);
  assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === 81).why, /확장 유지/);
  // 75~79 는 새 종이지만 파일이 Drive · 저장소에 없다 → 슬롯 · 손님 없음(가짜 그림 없음), 80 미어캣은 52 와 같은 종 → 슬롯 반영 보류
  assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === 80).why, /슬롯 반영 보류/, '80 미어캣: 52 와 종 중복이라 슬롯 반영 보류');
  assert.ok(!GUEST_SHEETS.some((g) => /skunk|ocelot|marmoset|axolotl|prairie|스컹크|오셀롯|마모셋|아홀로틀|프레리도그/.test(g.id + g.name)), '75~79 는 확정 슬롯에 없다(파일 없음)');
  for (const n of [75, 76, 77, 78, 79]) assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === n).why, /Drive · 저장소에 파일이 없어/);
  assert.ok(!GUEST_SHEETS.some((g) => g.id === 'baby_koala' || g.name === '아기 코알라'), '71 아기 코알라는 확정 슬롯에 없다(생성 중)');
  for (const h of GUEST_SHEET_HOLDS) assert.ok(!GUEST_SHEETS.some((g) => g.sheet === h.sheet), `${h.sheet} 은 슬롯 없음`);
  assert.equal(GUEST_SHEETS.filter((g) => g.id === 'meerkat').length, 1, '미어캣은 52 하나뿐');
  assert.deepEqual([...GUEST_SHEETS.map((g) => g.sheet), ...GUEST_SHEET_HOLDS.map((h) => h.sheet)].sort((a, b) => a - b), [...Array(79)].map((_, i) => 27 + i), '27~105 번호가 빠짐없이 슬롯 아니면 보류(71 미확인 · 72 · 73 · 80 · 82 · 87~90 · 92 · 102 · 104 중복 · 74~79 · 81 기록만 · 83 후보 · 84 생성 중 · 85 · 86 전달 없음 · 96 생성 지시 · 97 · 98 보류 지시)');
  // 12-14 정정: 87~90 · 92 는 이미 있는 손님(79 · 55 · 52 · 57 · 69)과 같은 종 → 슬롯 없음, 종마다 손님 하나. 91 · 93~95 는 비중복 → 슬롯(그림은 아직 없음)
  for (const [n, same] of [[87, 79], [88, 55], [89, 52], [90, 57], [92, 69], [102, 54], [104, 50]]) assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === n).why, new RegExp(`^${same} .*같은 종`), `${n} 은 ${same} 과 같은 종이라 보류`);
  for (const id of ['chinchilla', 'ferret', 'baby_okapi', 'quokka', 'red_panda']) assert.equal(GUEST_SHEETS.filter((g) => g.id === id).length, 1, `${id} 는 하나뿐`);
  // 12-14 정기 체크: 102 쿼카는 54 · 72, 104 레서판다는 50 과 같은 종 → 슬롯 없음. 97 · 98 은 보류 지시(종 전달 없음)
  assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === 102).why, /72 도 같은 이유/, '102 쿼카: 72 와 같은 이유로 보류');
  assert.ok(!GUEST_SHEETS.some((g) => /quokka|쿼카/.test(g.id + g.name) && g.sheet !== 54), '쿼카는 54 하나뿐(72 · 102 보류)');
  assert.ok(!GUEST_SHEETS.some((g) => /red_panda|레서판다/.test(g.id + g.name) && g.sheet !== 50), '레서판다는 50 하나뿐(104 보류)');
  for (const n of [97, 98]) assert.match(GUEST_SHEET_HOLDS.find((h) => h.sheet === n).why, /보류.*지어내지 않음/, `${n}: 보류 지시 · 종을 지어내지 않음`);
  assert.ok(!GUEST_SHEETS.some((g) => /okapi|오카피/.test(g.id + g.name) && g.sheet !== 69), '오카피는 69 아기 오카피 하나뿐(92 반영 금지)');
  assert.ok(!GUEST_SHEETS.some((g) => /prairie|프레리도그/.test(g.id + g.name)), '프레리도그(79 · 87)는 확정 슬롯에 없다');
  for (const n of [85, 86, 96, 97, 98]) assert.ok(!/[가-힣]{2,}/.test(GUEST_SHEET_HOLDS.find((h) => h.sheet === n).name.replace(/전달 없음|종/g, '')), `${n} 은 종을 지어내지 않는다`);
  // 비중복 넷: 이름 · id 가 기존 손님(GUEST_SHEETS · 보류 기록)과 겹치지 않는다
  const NEW4 = { echidna: '가시두더지', pangolin: '천산갑', platypus: '오리너구리', kakapo: '카카포' };
  const others = [...GUEST_SHEETS.filter((g) => !NEW4[g.id]).map((g) => g.name), ...GUEST_SHEET_HOLDS.map((h) => h.name)];
  // 종 이름은 '아기 · 엄마' 를 떼고 통째로 비교한다(오리너구리 ≠ 40 너구리 — 글자가 겹쳐도 다른 동물)
  const base = (o) => o.replace(/^(아기|엄마) /, '').replace(/ \(.*\)$/, '');
  for (const [id, name] of Object.entries(NEW4)) assert.ok(!others.some((o) => base(o) === name), `${name}(${id}) 은 기존 종과 겹치지 않는다`);
  // 12-14 정기 체크 비중복 다섯: 이름 · id 가 다른 손님 · 보류 기록과 겹치지 않는다(푸두사슴 ≠ 35 사슴 · 46 아기 사슴, 빈투롱 ≠ 사향고양이)
  const NEW5 = { pudu: '푸두사슴', numbat: '넘뱃', bilby: '빌비', binturong: '빈투롱', civet: '사향고양이' };
  const others5 = [...GUEST_SHEETS.filter((g) => !NEW5[g.id]).map((g) => g.name), ...GUEST_SHEET_HOLDS.map((h) => h.name)];
  for (const [id, name] of Object.entries(NEW5)) {
    assert.ok(!others5.some((o) => base(o) === name), `${name}(${id}) 은 기존 종과 겹치지 않는다`);
    assert.equal(GUEST_SHEETS.filter((g) => g.id === id).length, 1, `${id} 는 하나뿐`);
  }
  assert.ok(GUEST_SHEETS.some((g) => g.id === 'deer') && GUEST_SHEETS.some((g) => g.id === 'baby_deer') && GUEST_SHEETS.some((g) => g.id === 'pudu'), '35 사슴 · 46 아기 사슴 · 99 푸두사슴은 다른 손님');
  assert.ok(GUEST_SHEETS.some((g) => g.id === 'raccoon') && GUEST_SHEETS.some((g) => g.id === 'platypus'), '40 너구리와 94 오리너구리는 다른 손님');
  assert.equal(new Set(GUEST_SHEETS.map((g) => g.id)).size, GUEST_SHEETS.length, 'id 가 겹치지 않는다');
  assert.equal(GUEST_SHEETS.find((g) => g.id === 'rabbit').replaces, 'bunny');
  for (const g of GUEST_SHEETS) if (!g.replaces) assert.ok(g.hint && typeof g.cond === 'function', `${g.id} 는 도감 귀띔 · 조건이 있다`);
  // 조건은 차분한 경영 지표에서만 (방문 수 · 청결 · 밤 · 꾸미기). 결제 · 광고 · 뽑기와 무관
  const S = (o = {}) => ({ stats: { visits: 0 }, care: { clean: 100 }, decor: {}, ...o });
  const by = Object.fromEntries(GUEST_SHEETS.map((g) => [g.id, g]));
  assert.equal(by.squirrel.cond(S({ stats: { visits: 49 } }), {}), false); assert.equal(by.squirrel.cond(S({ stats: { visits: 50 } }), {}), true);
  assert.equal(by.hedgehog.cond(S({ care: { clean: 89 } }), {}), false); assert.equal(by.hedgehog.cond(S({ care: { clean: 90 } }), {}), true);
  assert.equal(by.owl.cond(S(), { night: false }), false); assert.equal(by.owl.cond(S(), { night: true }), true);
  assert.equal(by.fox.cond(S({ decor: { rug1: true, plant1: true } }), {}), false); assert.equal(by.fox.cond(S({ decor: { rug1: true, plant1: true, lamp1: true } }), {}), true);
  const T = (o = {}) => S({ stats: { visits: 0, rush: 0, pets: 0 }, staff: { milk: false, calico: false, choco: false }, shopLv: 1, tower: false, ...o });
  assert.equal(by.penguin.cond(T(), {}), false); assert.equal(by.penguin.cond(T({ stats: { rush: 1 } }), {}), true);
  assert.equal(by.otter.cond(T(), {}), false); assert.equal(by.otter.cond(T({ staff: { milk: true } }), {}), true);
  assert.equal(by.deer.cond(T(), {}), false); assert.equal(by.deer.cond(T({ shopLv: 2 }), {}), true);
  assert.equal(by.alpaca.cond(T({ stats: { pets: 29 } }), {}), false); assert.equal(by.alpaca.cond(T({ stats: { pets: 30 } }), {}), true);
  assert.equal(by.sheep.cond(T(), {}), false); assert.equal(by.sheep.cond(T({ tower: true }), {}), true);
  const U = (o = {}) => T({ daily: { streak: 0 }, breads: { a: { unlocked: true }, b: { unlocked: true }, c: { unlocked: true }, d: { unlocked: false } }, stats: { visits: 0, cleans: 0, earned: 0 }, ...o });
  assert.equal(by.koala.cond(U({ daily: { streak: 2 } }), {}), false); assert.equal(by.koala.cond(U({ daily: { streak: 3 } }), {}), true);
  assert.equal(by.koala.cond(U({ daily: undefined }), {}), false, '예전 세이브(daily 없음)도 안전');
  assert.equal(by.panda.cond(U(), {}), false); assert.equal(by.panda.cond(U({ breads: { a: { unlocked: true }, b: { unlocked: true }, c: { unlocked: true }, d: { unlocked: true } } }), {}), true);
  assert.equal(by.raccoon.cond(U({ stats: { cleans: 19 } }), {}), false); assert.equal(by.raccoon.cond(U({ stats: { cleans: 20 } }), {}), true);
  assert.equal(by.hamster.cond(U({ stats: { earned: 9999 } }), {}), false); assert.equal(by.hamster.cond(U({ stats: { earned: 10000 } }), {}), true);
  assert.equal(by.giraffe.cond(U({ shopLv: 2 }), {}), false); assert.equal(by.giraffe.cond(U({ shopLv: 3 }), {}), true);
  assert.equal(by.elephant.cond(U({ stats: { sold: 999 } }), {}), false); assert.equal(by.elephant.cond(U({ stats: { sold: 1000 } }), {}), true);
  assert.equal(by.wolf.cond(U({ stats: { rush: 9 } }), {}), false); assert.equal(by.wolf.cond(U({ stats: { rush: 10 } }), {}), true);
  assert.equal(by.baby_otter.cond(U({ helpers: { a: true } }), {}), false); assert.equal(by.baby_otter.cond(U({ helpers: { a: true, b: true } }), {}), true);
  assert.equal(by.baby_otter.cond(U({ helpers: undefined }), {}), false, '예전 세이브(helpers 없음)도 안전');
  assert.equal(by.baby_deer.cond(U({ cards: { a: 1, b: 1, c: 1, d: 1 } }), {}), false); assert.equal(by.baby_deer.cond(U({ cards: { a: 1, b: 1, c: 1, d: 1, e: 1 } }), {}), true);
  assert.equal(by.baby_penguin.cond(U({ cat: { level: 3 } }), {}), false); assert.equal(by.baby_penguin.cond(U({ cat: { level: 4 } }), {}), true);
  assert.equal(by.sloth.cond(U({ stats: { ticks: 1349 } }), {}), false); assert.equal(by.sloth.cond(U({ stats: { ticks: 1350 } }), {}), true);
  assert.equal(by.baby_alpaca.cond(U({ mini: { plays: 4 } }), {}), false); assert.equal(by.baby_alpaca.cond(U({ mini: { plays: 5 } }), {}), true);
  assert.equal(by.baby_alpaca.cond(U({ mini: undefined }), {}), false, '예전 세이브(mini 없음)도 안전');
  assert.equal(by.red_panda.cond(U({ cat: { level: 1, accessory: 'none' } }), {}), false); assert.equal(by.red_panda.cond(U({ cat: { level: 1, accessory: 'ribbon' } }), {}), true);
  assert.equal(by.hedgehog_mom.cond(U({ photos: [{}, {}] }), {}), false); assert.equal(by.hedgehog_mom.cond(U({ photos: [{}, {}, {}] }), {}), true);
  assert.equal(by.meerkat.cond(U({ dex: Object.fromEntries([...Array(9)].map((_, i) => ['c' + i, 1])) }), {}), false);
  assert.equal(by.meerkat.cond(U({ dex: Object.fromEntries([...Array(10)].map((_, i) => ['c' + i, 1])) }), {}), true);
  // 53 카피바라: 마을 구역 세 곳이 2단계 이상 (가게 3단계 = 베이커리 2 · 별관 2, 꾸민 가구 6 = 문 앞 마당 2). 잠긴 구역은 세지 않는다
  // 12-15 땅 넓히기: 구역은 그 땅이 내 땅일 때 열린다(data/town_land.js). 이 표의 손님 조건은 '구역 단계'를 보므로,
  // 땅을 따로 주지 않으면 예전 열림 규칙(목표 진행)대로 넓힌 땅으로 둔다 — 농장은 처음부터, 나머지는 그 해금 목표를 넘으면
  const OLD_UNLOCK = { lot: 'expand', plaza: 'events', shops: 'shop', station: 'helpers', park: 'mini', homes: 'social' };
  const landByGoal = (g = 0) => ['bakery', 'front', 'farm', ...Object.entries(OLD_UNLOCK).filter(([, k]) => g >= UNLOCK_AT[k]).map(([z]) => z)];
  const V = (o = {}) => U({ shopLv: 1, decor: {}, goal: { i: 0 }, stations: { pantry: 1 }, ...o, land: o.land || { owned: landByGoal(o.goal === undefined ? 0 : o.goal?.i) } });
  const decor6 = Object.fromEntries([...Array(6)].map((_, i) => ['d' + i, true]));
  assert.equal(by.capybara.cond(V({ shopLv: 3 }), {}), false, '베이커리만 2단계 (별관은 잠김)');
  assert.equal(by.capybara.cond(V({ shopLv: 3, decor: decor6 }), {}), false, '두 곳');
  assert.equal(by.capybara.cond(V({ shopLv: 3, decor: decor6, goal: { i: 8 }, land: { owned: ['bakery', 'front', 'lot'] } }), {}), true, '베이커리 · 문 앞 마당 · 별관(12-15 땅 넓히기: 별관 땅을 넓혀야 열림)');
  assert.equal(by.capybara.cond(V({ shopLv: 3, decor: decor6, stations: { pantry: 6 }, land: { owned: ['bakery', 'front', 'farm'] } }), {}), true, '베이커리 · 문 앞 마당 · 농장(농장 땅을 넓힌 뒤)');
  assert.equal(by.capybara.cond(V({ goal: undefined, stations: undefined }), {}), false, '예전 세이브(goal · stations 없음)도 안전');
  // 54 쿼카: 마을 구역 하나가 끝까지(마지막 단계). 가게 5단계(베이커리 4 = 치즈냥 본점, 4단계 테라스 베이커리는 아직) · 꾸민 가구 9(문 앞 마당 3) · 별관 3단계는 별관이 열려 있어야
  const decor9 = Object.fromEntries([...Array(9)].map((_, i) => ['d' + i, true]));
  assert.equal(by.quokka.cond(V({ shopLv: 3, decor: decor6, goal: { i: 8 } }), {}), false, '카피바라 조건(2단계 세 곳)만으로는 아직');
  assert.equal(by.quokka.cond(V({ shopLv: 4 }), {}), false, '가게 4단계: 베이커리 3단계(테라스 베이커리, 끝은 4단계) · 별관은 잠김');
  assert.equal(by.quokka.cond(V({ shopLv: 4, goal: { i: 8 }, land: { owned: ['bakery', 'front', 'lot'] } }), {}), true, '별관(가게 4단계 = 3층)이 열려 있으면(별관 땅을 넓힌 뒤) 다 자람');
  assert.equal(by.quokka.cond(V({ shopLv: 5 }), {}), true, '치즈냥 본점(베이커리 마지막 4단계)');
  assert.equal(by.quokka.cond(V({ decor: decor9 }), {}), true, '꽃 아치 마당(문 앞 마당 3단계)');
  assert.equal(by.quokka.cond(V({ goal: undefined, stations: undefined, decor: undefined }), {}), false, '예전 세이브도 안전');
  // 55~64: 캐릭터(골드 · 젤리로 데려오는 직원 · 알바생) · 재화(누적 골드) · 해금(빵) · 수집(도감 · 포토카드). 앞 손님의 문턱과 겹치지 않는다
  const W = (o = {}) => U({ staff: { milk: false, calico: false, choco: false }, staffLv: { milk: 1, calico: 1, choco: 1 }, helpers: {}, dex: {}, cards: {}, ...o });
  const n = (k, p = 'x') => Object.fromEntries([...Array(k)].map((_, i) => [p + i, true]));
  assert.equal(by.chinchilla.cond(W({ staff: { milk: true, calico: true, choco: false } }), {}), false); assert.equal(by.chinchilla.cond(W({ staff: { milk: true, calico: true, choco: true } }), {}), true);
  assert.equal(by.otter.cond(W({ staff: { milk: true } }), {}) && !by.chinchilla.cond(W({ staff: { milk: true } }), {}), true, '직원 하나 = 수달만 (친칠라는 셋)');
  assert.equal(by.ferret.cond(W({ helpers: n(3) }), {}), false); assert.equal(by.ferret.cond(W({ helpers: { latte: true, mocha: true, berry: true, mint: true } }), {}), true, '젤리 전용 별이 없이도 넷');
  assert.equal(by.baby_otter.cond(W({ helpers: n(2) }), {}) && !by.ferret.cond(W({ helpers: n(2) }), {}), true, '알바생 둘 = 아기 수달만');
  assert.equal(by.kangaroo.cond(W({ stats: { earned: 99999 } }), {}), false); assert.equal(by.kangaroo.cond(W({ stats: { earned: 100000 } }), {}), true);
  assert.equal(by.hamster.cond(W({ stats: { earned: 10000 } }), {}) && !by.kangaroo.cond(W({ stats: { earned: 10000 } }), {}), true, '1만 = 햄스터만');
  assert.equal(by.armadillo.cond(W({ dex: n(19, 'c') }), {}), false); assert.equal(by.armadillo.cond(W({ dex: n(20, 'c') }), {}), true);
  assert.equal(by.meerkat.cond(W({ dex: n(10, 'c') }), {}) && !by.armadillo.cond(W({ dex: n(10, 'c') }), {}), true, '도감 10종 = 미어캣만');
  assert.equal(by.opossum.cond(W({ cards: n(9, 'k') }), {}), false); assert.equal(by.opossum.cond(W({ cards: n(10, 'k') }), {}), true);
  assert.equal(by.baby_deer.cond(W({ cards: n(5, 'k') }), {}) && !by.opossum.cond(W({ cards: n(5, 'k') }), {}), true, '포토카드 5장 = 아기 사슴만');
  const breads = (k) => Object.fromEntries([...Array(6)].map((_, i) => ['b' + i, { unlocked: i < k }]));
  assert.equal(by.tenrec.cond(W({ breads: breads(5) }), {}), false); assert.equal(by.tenrec.cond(W({ breads: breads(6) }), {}), true);
  assert.equal(by.panda.cond(W({ breads: breads(4) }), {}) && !by.tenrec.cond(W({ breads: breads(4) }), {}), true, '빵 4종 = 판다만');
  assert.equal(by.pika.cond(W({ staff: { milk: true }, staffLv: { milk: 4, calico: 9, choco: 9 } }), {}), false, '안 데려온 직원의 레벨은 세지 않는다');
  assert.equal(by.pika.cond(W({ staff: { milk: true }, staffLv: { milk: 5 } }), {}), true);
  assert.equal(by.pika.cond(W({ staff: { milk: true, calico: true }, staffLv: undefined }), {}), false, 'staffLv 없는 세이브는 Lv.1');
  // 65~70: 꾸준히 돌본 기록. 같은 진행 값을 쓰는 앞 손님보다 문턱이 높고, 앞 손님의 문턱에서는 열리지 않는다
  assert.equal(by.hyrax.cond(W({ daily: { streak: 6 } }), {}), false); assert.equal(by.hyrax.cond(W({ daily: { streak: 7 } }), {}), true);
  assert.equal(by.koala.cond(W({ daily: { streak: 3 } }), {}) && !by.hyrax.cond(W({ daily: { streak: 3 } }), {}), true, '출석 3일 = 코알라만');
  assert.equal(by.agouti.cond(W({ stats: { sold: 4999 } }), {}), false); assert.equal(by.agouti.cond(W({ stats: { sold: 5000 } }), {}), true);
  assert.equal(by.elephant.cond(W({ stats: { sold: 1000 } }), {}) && !by.agouti.cond(W({ stats: { sold: 1000 } }), {}), true, '빵 1,000개 = 코끼리만');
  assert.equal(by.viscacha.cond(W({ shopLv: 3 }), {}), false); assert.equal(by.viscacha.cond(W({ shopLv: 4 }), {}), true);
  assert.equal(by.giraffe.cond(W({ shopLv: 3 }), {}) && !by.viscacha.cond(W({ shopLv: 3 }), {}), true, '가게 3단계 = 기린만');
  assert.equal(by.baby_mara.cond(W({ mini: { plays: 19 } }), {}), false); assert.equal(by.baby_mara.cond(W({ mini: { plays: 20 } }), {}), true);
  assert.equal(by.baby_alpaca.cond(W({ mini: { plays: 5 } }), {}) && !by.baby_mara.cond(W({ mini: { plays: 5 } }), {}), true, '놀이 5번 = 아기 알파카만');
  // 69 아기 오카피: 끝까지 자란 구역 셋 — 치즈냥 본점(베이커리 4) · 꽃 아치 마당(문 앞 마당 3, 가구 9) · 별관 3단계(가게 4 + 목표 8)
  assert.equal(by.baby_okapi.cond(V({ shopLv: 5 }), {}), false, '쿼카 조건(한 곳)만으로는 아직');
  assert.equal(by.baby_okapi.cond(V({ shopLv: 5, decor: decor9 }), {}), false, '두 곳');
  assert.equal(by.baby_okapi.cond(V({ shopLv: 5, decor: decor9, goal: { i: 8 } }), {}), true, '세 곳');
  assert.equal(by.baby_okapi.cond(V({ goal: undefined, stations: undefined, decor: undefined }), {}), false, '예전 세이브도 안전');
  assert.equal(by.baby_panda.cond(W({ stats: { pets: 99 } }), {}), false); assert.equal(by.baby_panda.cond(W({ stats: { pets: 100 } }), {}), true);
  assert.equal(by.alpaca.cond(W({ stats: { pets: 30 } }), {}) && !by.baby_panda.cond(W({ stats: { pets: 30 } }), {}), true, '쓰다듬기 30번 = 알파카만');
  assert.ok(by.panda && by.baby_panda && by.panda.name !== by.baby_panda.name && by.panda.hint !== by.baby_panda.hint, '70 아기 판다는 39 판다와 다른 손님');
  assert.equal(by.panda.cond(W({ breads: breads(4) }), {}) && !by.baby_panda.cond(W({ breads: breads(4) }), {}), true, '빵 4종 = 판다만 (아기 판다는 쓰다듬기)');
  // 91 · 93~95: 같은 진행 값을 쓰는 앞 손님보다 문턱이 높고, 앞 손님 문턱에서는 열리지 않는다
  assert.equal(by.echidna.cond(W({ stats: { cleans: 99 } }), {}), false); assert.equal(by.echidna.cond(W({ stats: { cleans: 100 } }), {}), true);
  assert.equal(by.raccoon.cond(W({ stats: { cleans: 20 } }), {}) && !by.echidna.cond(W({ stats: { cleans: 20 } }), {}), true, '먼지 20번 = 너구리만');
  assert.equal(by.pangolin.cond(W({ dex: n(29, 'c') }), {}), false); assert.equal(by.pangolin.cond(W({ dex: n(30, 'c') }), {}), true);
  assert.equal(by.armadillo.cond(W({ dex: n(20, 'c') }), {}) && !by.pangolin.cond(W({ dex: n(20, 'c') }), {}), true, '도감 20종 = 아르마딜로만');
  assert.equal(by.kakapo.cond(W({ stats: { ticks: 4499 } }), {}), false); assert.equal(by.kakapo.cond(W({ stats: { ticks: 4500 } }), {}), true);
  assert.equal(by.sloth.cond(W({ stats: { ticks: 1350 } }), {}) && !by.kakapo.cond(W({ stats: { ticks: 1350 } }), {}), true, '세 시간 = 나무늘보만');
  // 99~101 · 103 · 105 (12-14 정기 체크): 같은 진행 값을 쓰는 앞 손님보다 문턱이 높고, 앞 손님 문턱에서는 열리지 않는다
  const grown4 = { shopLv: 3, decor: decor6, goal: { i: 8 }, stations: { pantry: 6 } }; // 베이커리 · 문 앞 마당 · 별관 · 농장 2단계
  assert.equal(by.pudu.cond(V(grown4), {}), false, '2단계 네 곳');
  assert.equal(by.pudu.cond(V({ ...grown4, stats: { visits: 600 } }), {}), true, '+ 상점가 2단계(손님 600) = 다섯 곳');
  assert.equal(by.capybara.cond(V({ shopLv: 3, decor: decor6, goal: { i: 8 } }), {}) && !by.pudu.cond(V({ shopLv: 3, decor: decor6, goal: { i: 8 } }), {}), true, '2단계 세 곳 = 카피바라만');
  assert.equal(by.numbat.cond(W({ stats: { sold: 9999 } }), {}), false); assert.equal(by.numbat.cond(W({ stats: { sold: 10000 } }), {}), true);
  assert.equal(by.agouti.cond(W({ stats: { sold: 5000 } }), {}) && !by.numbat.cond(W({ stats: { sold: 5000 } }), {}), true, '빵 5,000개 = 아구티만');
  assert.equal(by.bilby.cond(W({ daily: { streak: 13 } }), {}), false); assert.equal(by.bilby.cond(W({ daily: { streak: 14 } }), {}), true);
  assert.equal(by.hyrax.cond(W({ daily: { streak: 7 } }), {}) && !by.bilby.cond(W({ daily: { streak: 7 } }), {}), true, '출석 7일 = 하이랙스만');
  const full4 = { shopLv: 5, decor: decor9, goal: { i: 8 }, stations: { pantry: 10 } }; // 치즈냥 본점 · 꽃 아치 마당 · 별관 3층 · 온실 농장
  assert.equal(by.binturong.cond(V(full4), {}), false, '끝까지 네 곳');
  assert.equal(by.binturong.cond(V({ ...full4, stats: { visits: 1500 } }), {}), true, '+ 불빛 거리(손님 1,500) = 다섯 곳');
  assert.equal(by.baby_okapi.cond(V({ shopLv: 5, decor: decor9, goal: { i: 8 } }), {}) && !by.binturong.cond(V({ shopLv: 5, decor: decor9, goal: { i: 8 } }), {}), true, '끝까지 세 곳 = 아기 오카피만');
  assert.equal(by.civet.cond(W({ stats: { pets: 299 } }), {}), false); assert.equal(by.civet.cond(W({ stats: { pets: 300 } }), {}), true);
  assert.equal(by.baby_panda.cond(W({ stats: { pets: 100 } }), {}) && !by.civet.cond(W({ stats: { pets: 100 } }), {}), true, '쓰다듬기 100번 = 아기 판다만');
  // 94 오리너구리: 냥냥 공원 마지막 단계(놀이 15번). 공원이 잠겨 있으면(목표 진행 전) 놀이를 많이 해도 세지 않는다
  const parkOpen = { i: UNLOCK_AT.mini };
  assert.equal(by.platypus.cond(V({ goal: parkOpen, mini: { plays: 14 } }), {}), false, '시소 공원 전(놀이 14번)');
  assert.equal(by.platypus.cond(V({ goal: parkOpen, mini: { plays: 15 } }), {}), true, '시소 공원(놀이 15번)');
  assert.equal(by.platypus.cond(V({ goal: { i: UNLOCK_AT.mini - 1 }, mini: { plays: 99 } }), {}), false, '공원이 잠겨 있으면 세지 않는다');
  assert.equal(by.baby_mara.cond(V({ goal: parkOpen, mini: { plays: 15 } }), {}), false, '놀이 15번에 아기 마라(20번)는 아직 — 문턱이 다르다');
  for (const id of ['chinchilla', 'ferret', 'kangaroo', 'armadillo', 'opossum', 'tenrec', 'pika', 'hyrax', 'agouti', 'viscacha', 'baby_mara', 'baby_okapi', 'baby_panda', 'echidna', 'pangolin', 'platypus', 'kakapo', 'pudu', 'numbat', 'bilby', 'binturong', 'civet']) {
    assert.equal(by[id].cond({}, {}), false, `${id}: 필드가 하나도 없는 예전 세이브도 안전`);
    assert.doesNotMatch(String(by[id].cond), /\b(gems|iap|ads?|pass|premium)\b/, `${id}: 젤리 · 결제 · 광고 · 패스와 묶지 않는다`);
  }
  // 49 · 51 은 36 알파카 · 28 아기 고슴도치와 다른 손님: id · 이름이 다르다
  assert.ok(by.alpaca && by.baby_alpaca && by.alpaca.name !== by.baby_alpaca.name && by.hedgehog.name !== by.hedgehog_mom.name);
  // 38~70 은 진행해야 열린다: 새 게임 세이브에서는 하나도 안 열림 (28 고슴도치는 청결 100 으로 시작해 처음부터 올 수 있다 — 기존 설계)
  const fresh = JSON.parse(JSON.stringify({ stats: { visits: 0, rush: 0, pets: 0, cleans: 0, earned: 0, sold: 0 }, care: { clean: 100 }, decor: {}, staff: { milk: false }, shopLv: 1, tower: false, daily: { streak: 0 }, breads: { cheese_bread: { unlocked: true }, croissant: { unlocked: false } } }));
  assert.deepEqual(GUEST_SHEETS.filter((g) => g.sheet >= 38 && g.cond(fresh, { night: false })).map((g) => g.id), [], '38~105 는 새 게임에서 바로 열리지 않는다');
  // 해금 조건이 손님끼리 겹치지 않는다: 안내 문구가 모두 다르고, 같은 진행 값이면 문턱이 다르다
  const hints = [...GUEST_SHEETS.filter((g) => g.hint).map((g) => g.hint), ...CUSTOMERS.filter((c) => c.hint && c.cond).map((c) => c.hint)];
  assert.equal(new Set(hints).size, hints.length, '해금 안내가 겹친다: ' + hints.filter((h, i) => hints.indexOf(h) !== i));
});

test('저장소 상태: 반입된 손님 없음 → 검사 통과, 매니페스트 · 문서가 슬롯 표와 같다', () => {
  const r = checkAll();
  assert.deepEqual(r.ready, []); assert.deepEqual(r.errors, []); assert.deepEqual(r.warnings, []);
  const m = JSON.parse(fs.readFileSync(path.join(GUEST_ROOT, 'guests.json'), 'utf8'));
  assert.deepEqual(Object.keys(m._slots), GUEST_SHEETS.map((g) => g.id));
  assert.deepEqual(Object.keys(m._holds).map(Number), GUEST_SHEET_HOLDS.map((h) => h.sheet), 'guests.json _holds = 보류 · 미확인 번호');
  const doc = fs.readFileSync(path.join(ROOT, 'docs/3D_PROPS.md'), 'utf8');
  for (const g of GUEST_SHEETS) {
    assert.ok(doc.includes(`sheet${g.sheet}_${g.id}.png`), `문서에 원본 파일명 sheet${g.sheet}_${g.id}.png`);
    assert.ok(doc.includes(`guests/${g.id}/`) || doc.includes(`\`${g.id}\``), `문서에 ${g.id} 폴더`);
  }
  for (const c of GUEST_VISUAL_CHECKS) assert.ok(doc.includes(c.split(':')[0]), `문서에 검수 항목 "${c.split(':')[0]}"`);
  for (const k of ['작은 점눈', '얼룩', 'AI티', '워터마크', '파츠 분리 전제', 'rig.json', 'check_guest_parts']) assert.ok(doc.includes(k), k);
  assert.match(doc, /\| 32 \| \(확인 필요\)/, '문서에 32번 보류 행');
  assert.ok(doc.includes('작은 점눈 · 얼굴 얼룩 금지 · 워터마크 크롭 · 한 파일 10 MB 이하'), '문서에 반입 전제 네 가지');
  assert.match(doc, /\| 42 \| 기린 \| `giraffe` \|.*\| 생성 중 \|/, '42 기린은 생성 중');
  for (const n of [48, 49, 50, 51, 52]) assert.match(doc, new RegExp(`\\| ${n} \\| [^|]+ \\| \`[a-z_]+\` \\|.*\\| 슬롯만 \\(시트 전달 전\\) \\|`), `${n} 은 슬롯만(실제 시트 없음)`);
  assert.match(doc, /\| 53 \| 카피바라 \| `capybara` \|.*\| 작은 점눈 합격 · 다운로드 시작/, '53 카피바라: Gemini 작은 점눈 합격 · 다운로드 시작(반입 전)');
  assert.match(doc, /\| 54 \| 쿼카 \| `quokka` \|.*\| 생성 중/, '54 쿼카는 생성 중');
  for (const n of [55, 57, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70]) assert.match(doc, new RegExp(`\\| ${n} \\| [^|]+ \\| \`[a-z_]+\` \\|.*\\| 파츠시트 작은 점눈 합격분 · 저장소 반입 전 \\|`), `${n} 은 작은 점눈 합격분 · 반입 전`);
  assert.match(doc, /\| 56 \| 미어캣 \(52 와 중복 변형\) \| — \|.*\| 제외 · 보류 \|/, '56 미어캣은 제외 · 보류');
  for (const [n, a] of [[58, '비버'], [59, '웜뱃'], [71, '아기 코알라']]) assert.match(doc, new RegExp(`\\| ${n} \\| ${a} \\| — \\|.*\\| 미확인 \\(번호만 예약\\) \\|`), `${n} ${a} 는 미확인`);
  assert.match(doc, /\| 71 \| 아기 코알라 \| — \|.*생성 중/, '71 아기 코알라: 생성 중이라 미확인 기록');
  for (const [n, a, same] of [[72, '쿼카', '54 와'], [73, '아르마딜로', '61 과']]) assert.match(doc, new RegExp(`\\| ${n} \\| ${a} \\(${same} 같은 종\\) \\| — \\|.*\\| 중복 · 보류 \\|`), `${n} ${a} 는 중복 보류`);
  assert.match(doc, /\| 74 \| 사막여우 \| — \|.*Drive · 저장소에 파일이 없어.*\| 합격 · 파일 없음 \(기록만\) \|/, '74 사막여우: 합격 · 파일 없음 기록');
  for (const [n, a] of [[75, '스컹크'], [76, '오셀롯'], [77, '마모셋'], [78, '아홀로틀'], [79, '프레리도그']]) assert.match(doc, new RegExp(`\\| ${n} \\| ${a} \\| — \\|.*Drive · 저장소에 파일이 없어.*\\| 합격 · 파일 없음 \\(기록만\\) \\|`), `${n} ${a}: 합격 · 파일 없음 기록`);
  assert.match(doc, /\| 80 \| 미어캣 \(52 와 같은 종\) \| — \|.*\*\*슬롯 반영 보류\*\*.*\| 중복 · 슬롯 반영 보류 \|/, '80 미어캣: 52 와 같은 종이라 슬롯 반영 보류');
  assert.match(doc, /\| 81 \| \(종 확인 필요\) \| — \|.*확장 유지.*\| 확장 유지 · 파일 없음 \(기록만\) \|/, '81: 확장 유지 · 번호만');
  assert.match(doc, /\| 82 \| 비버 \(58 과 같은 종\) \| — \|.*\| 중복 · 보류 \|/, '82 비버: 58 과 같은 종이라 보류');
  assert.match(doc, /\| 83 \| 데구 \| — \|.*작은 점눈 합격 · 다운로드 완료.*\*\*슬롯 후보\*\*.*\| 슬롯 후보 · 파일 없음 \|/, '83 데구: 슬롯 후보');
  assert.match(doc, /\| 84 \| 슈가글라이더 \| — \|.*Gemini 웹 한도.*\| 재시도 대기 \|/, '84 슈가글라이더: Gemini 한도로 생성 실패 · 재시도 대기');
  for (const n of [85, 86]) assert.match(doc, new RegExp(`\\| ${n} \\| \\(전달 없음\\) \\| — \\|.*지어내지 않음.*\\| 번호만 \\|`), `${n}: 전달 없음 · 번호만`);
  for (const [n, a, same] of [[87, '프레리도그', '79 와'], [88, '친칠라', '55 와'], [89, '미어캣', '52 와'], [90, '페럿', '57 과'], [92, '오카피', '69 와']]) assert.match(doc, new RegExp(`\\| ${n} \\| ${a} \\(${same} 같은 종\\) \\| — \\|.*\\| 중복 · 보류 \\|`), `${n} ${a}: 중복 보류`);
  for (const n of [91, 93, 94, 95]) assert.match(doc, new RegExp(`\\| ${n} \\| [^|]+ \\| \`[a-z_]+\` \\|.*작은 점눈 합격.*중복 없음.*Drive · 저장소에 없어.*가짜 그림 금지.*\\| 작은 점눈 합격 · 그림 없음 \\(슬롯만\\) \\|`), `${n}: 합격 · 비중복 · 그림 없음(슬롯만)`);
  assert.match(doc, /\| 96 \| \(종 전달 없음\) \| — \|.*생성 지시.*\| 생성 지시 \(번호만\) \|/, '96: 생성 지시만 · 번호만');
  for (const n of [97, 98]) assert.match(doc, new RegExp(`\\| ${n} \\| \\(종 전달 없음\\) \\| — \\|.*보류 지시.*지어내지 않음.*\\| 보류 \\(번호만\\) \\|`), `${n}: 보류 지시 · 번호만`);
  for (const [n, a, same] of [[102, '쿼카', '54 와'], [104, '레서판다', '50 과']]) assert.match(doc, new RegExp(`\\| ${n} \\| ${a} \\(${same} 같은 종\\) \\| — \\|.*\\| 중복 · 보류 \\|`), `${n} ${a}: 중복 보류`);
  for (const n of [99, 100, 101, 103, 105]) assert.match(doc, new RegExp(`\\| ${n} \\| [^|]+ \\| \`[a-z_]+\` \\|.*비중복 확장 지시.*중복 없음.*Drive · 저장소에 없어.*가짜 그림 금지.*\\| 확장 지시 · 그림 없음 \\(슬롯만\\) \\|`), `${n}: 확장 지시 · 비중복 · 그림 없음(슬롯만)`);
  for (const c of ['둥글고 통통', '검은 동물 눈동자', '매끈한 텍스처', '파스텔 톤은 도감 아이콘에만']) assert.ok(doc.includes(c), `문서에 그림 규칙 "${c}"`);
  for (const n of [38, 39, 40, 41, 43, 44, 45, 46, 47]) assert.match(doc, new RegExp(`\\| ${n} \\| [^|]+ \\| \`[a-z_]+\` \\|.*작은 점눈 합격`), `${n} 은 작은 점눈 합격으로 기록`);
});

test('inspectPNG: 크기 · 알파 · 깨진 파일', () => {
  assert.deepEqual(inspectPNG(blob(30, 20)), { w: 30, h: 20, colorType: 6, alpha: true });
  assert.equal(inspectPNG(encodePNG(8, 8, () => [255, 0, 0], { alpha: false })).alpha, false);
  assert.equal(inspectPNG(Buffer.from('not a png at all, sorry......................')), null);
});

test('checkRig: 필수 파츠 · 좌표 범위 · 이름 규칙 (게임 로더와 같은 함수)', () => {
  assert.deepEqual(checkRig(RIG), ['tail', 'body', 'head']);
  assert.throws(() => checkRig({ ...RIG, parts: RIG.parts.filter((p) => p.part !== 'head') }), /필수 파츠 없음: head/);
  assert.throws(() => checkRig({ ...RIG, size: [2000, 320] }), /size/);
  assert.throws(() => checkRig({ ...RIG, parts: [...RIG.parts, { part: 'EarL', at: [0.3, 0.1] }] }), /snake_case/);
  assert.throws(() => checkRig({ ...RIG, parts: [...RIG.parts, { part: 'ear_l', at: [1.3, 0.1] }] }), /ear_l\.at/);
  assert.throws(() => checkRig({ ...RIG, parts: [...RIG.parts, { part: 'ear_l', at: [0.3, 0.1], flip: 'yes' }] }), /flip/);
  assert.throws(() => checkRig([]), /객체/);
});

test('정상 반입: 오류 · 경고 없음', () => {
  const s = sandbox();
  try {
    const r = checkAll({ root: s.root, sheets: s.sheets });
    assert.deepEqual(r.errors, []); assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.guests[0].errors, []); assert.deepEqual(r.guests[0].warnings, []);
    assert.deepEqual(Object.keys(r.guests[0].parts), ['tail', 'body', 'head']);
  } finally { s.done(); }
});

test('우하단 반짝이 워터마크가 파츠로 들어오면 반입 불가', () => {
  const wm = { sheet: 'sheet27_squirrel.png', sheet_size: [1024, 1024], parts: { head: { x: 80, y: 80, w: 190, h: 170 }, sparkle: { x: 960, y: 970, w: 40, h: 36 } } };
  assert.deepEqual(findWatermark(wm), ['sparkle']);
  assert.deepEqual(findWatermark({ ...wm, parts: { body: { x: 700, y: 700, w: 300, h: 300 } } }), [], '우하단의 큰 파츠(몸통)는 워터마크가 아니다');
  const s = sandbox({ parts: wm });
  try { assert.match(checkGuest('squirrel', { root: s.root, sheets: s.sheets }).errors.join('\n'), /워터마크 조각.*sparkle/); } finally { s.done(); }
});

test('반입 불가 사례: 알파 없음 · 너무 큼 · 없는 파츠 · 깨진 PNG · 파일명 규칙 · 깨진 rig', () => {
  const cases = [
    [{ files: { 'head.png': encodePNG(40, 40, () => [255, 255, 255], { alpha: false }) } }, /head\.png 에 알파/],
    [{ files: { 'body.png': blob(1100, 300) } }, /body\.png 긴 변 1100px/],
    [{ files: { 'tail.png': null } }, /tail\.png 없음/],
    [{ files: { 'head.png': Buffer.from('garbage') } }, /head\.png 가 PNG 가 아니거나 깨짐/],
    [{ files: { 'Head Copy.png': blob(10, 10) } }, /파일명 규칙 위반: Head Copy\.png/],
    [{ files: { 'head_final.png': blob(10, 10) } }, /_final/],
    [{ rig: '{ broken' }, /rig\.json JSON 이 깨짐/],
    [{ rig: null }, /rig\.json 없음/],
  ];
  for (const [opt, re] of cases) {
    const s = sandbox(opt);
    try { assert.match(checkGuest('squirrel', { root: s.root, sheets: s.sheets }).errors.join('\n'), re); } finally { s.done(); }
  }
});

test('경고: 안 쓰는 PNG · parts.json 없음 · 원본 시트 없음 · ready 에 없는 폴더, 오류: 슬롯에 없는 이름 · ready 형식', () => {
  let s = sandbox({ files: { 'spare.png': blob(10, 10) }, parts: false, sheet: false });
  try {
    const w = checkGuest('squirrel', { root: s.root, sheets: s.sheets }).warnings.join('\n');
    assert.match(w, /spare\.png 는 rig\.json 이 쓰지 않는다/); assert.match(w, /parts\.json 없음/); assert.match(w, /원본 시트 없음: art\/sheets\/sheet27_squirrel\.png/);
  } finally { s.done(); }
  s = sandbox({ ready: [] });
  try { assert.match(checkAll({ root: s.root, sheets: s.sheets }).warnings.join('\n'), /squirrel\/ 폴더가 있지만 ready 목록에 없어/); } finally { s.done(); }
  s = sandbox({ ready: ['squirrel', 'dragon'] });
  try { assert.match(checkAll({ root: s.root, sheets: s.sheets }).guests[1].errors.join('\n'), /"dragon" 는 손님 시트 슬롯이 아니다/); } finally { s.done(); }
  s = sandbox({ ready: 'squirrel' });
  try { assert.match(checkAll({ root: s.root, sheets: s.sheets }).errors.join('\n'), /ready 가 배열이 아님/); } finally { s.done(); }
});
