// 손님 파츠 시트(Gemini 27~54) 반입 슬롯. 파일 규칙 · 검수 기준은 docs/3D_PROPS.md "손님 파츠 시트 (27~54)".
// 그림은 assets/img/guests/guests.json 의 ready 목록에 적힌 손님만 읽는다(game/guest_art.js). 목록에 없거나 못 읽으면
// 새 손님(토끼 말고 전부)은 가게에 오지 않고, 토끼는 지금 그림(art.js makeCritter) 그대로다.
// 32번은 어떤 동물인지 확인되지 않아 비워 둔다(docs/3D_PROPS.md). 37 양 · 42 기린 · 54 쿼카는 생성 중이라 슬롯만 먼저 둔다.
// 손님은 분위기 연출만 한다: 주문 · 말풍선 압박 없이 둘러보다 빵 하나 들고 나간다(world.js). 도감 첫 등록 젤리는 기존 손님과 같다.
import { TOWN_ZONE_IDS, zoneStage } from './town_content.js';

const decorCount = (S) => Object.values(S.decor || {}).filter(Boolean).length;
const breadCount = (S) => Object.values(S.breads || {}).filter((b) => b && b.unlocked).length;
/** 마을(문 밖 탑뷰)에서 n 단계 이상 자란 구역 수 — 단계는 줄지 않는 진행 값에서 계산(data/town_content.js) */
const grownZones = (S, n) => TOWN_ZONE_IDS.filter((id) => zoneStage(S, id) >= n).length;

/** sheet: 시트 번호 · id: 시트/폴더 이름(소문자 snake_case) · replaces: 이미 있는 손님의 그림만 바꿀 때 그 손님 id */
export const GUEST_SHEETS = [
  { sheet: 27, id: 'squirrel', name: '다람쥐',       hint: '손님 50마리를 맞이하면',  cond: (S) => S.stats.visits >= 50 },
  { sheet: 28, id: 'hedgehog', name: '아기 고슴도치', hint: '가게가 반짝반짝 깨끗하면', cond: (S) => S.care.clean >= 90 },
  { sheet: 29, id: 'owl',      name: '부엉이',       hint: '밤이 되면',              cond: (S, env) => !!env.night },
  { sheet: 30, id: 'rabbit',   name: '토끼',         replaces: 'bunny' },
  { sheet: 31, id: 'fox',      name: '여우',         hint: '가구를 세 개 꾸미면',     cond: (S) => decorCount(S) >= 3 },
  { sheet: 33, id: 'penguin',  name: '펭귄',         hint: '오븐 러시를 한 번 해 보면', cond: (S) => (S.stats.rush || 0) >= 1 },
  { sheet: 34, id: 'otter',    name: '수달',         hint: '직원 고양이를 맞이하면',   cond: (S) => Object.values(S.staff || {}).some(Boolean) },
  { sheet: 35, id: 'deer',     name: '사슴',         hint: '가게를 넓히면',           cond: (S) => (S.shopLv || 1) >= 2 },
  { sheet: 36, id: 'alpaca',   name: '알파카',       hint: '우리 고양이를 30번 쓰다듬으면', cond: (S) => (S.stats.pets || 0) >= 30 },
  { sheet: 37, id: 'sheep',    name: '양',           hint: '캣타워를 놓으면',          cond: (S) => !!S.tower },
  { sheet: 38, id: 'koala',    name: '코알라',       hint: '사흘 연달아 출석하면',      cond: (S) => (S.daily?.streak || 0) >= 3 },
  { sheet: 39, id: 'panda',    name: '판다',         hint: '빵을 네 가지 구울 수 있게 되면', cond: (S) => breadCount(S) >= 4 },
  { sheet: 40, id: 'raccoon',  name: '너구리',       hint: '먼지를 스무 번 치우면',     cond: (S) => (S.stats.cleans || 0) >= 20 },
  { sheet: 41, id: 'hamster',  name: '햄스터',       hint: '골드를 모두 1만 벌면',      cond: (S) => (S.stats.earned || 0) >= 10000 },
  { sheet: 42, id: 'giraffe',  name: '기린',         hint: '가게를 3단계로 넓히면',     cond: (S) => (S.shopLv || 1) >= 3 },
  { sheet: 43, id: 'elephant', name: '코끼리',       hint: '빵을 1,000개 팔면',        cond: (S) => (S.stats.sold || 0) >= 1000 },
  { sheet: 44, id: 'wolf',     name: '아기 늑대',    hint: '오븐 러시를 열 판 하면',   cond: (S) => (S.stats.rush || 0) >= 10 },
  // 45~47: 33 펭귄 · 34 수달 · 35 사슴의 아기 손님. 어른 손님과 다른 조건으로 따로 찾아온다
  { sheet: 45, id: 'baby_otter',   name: '아기 수달', hint: '알바생을 두 명 들이면',         cond: (S) => Object.values(S.helpers || {}).filter(Boolean).length >= 2 },
  { sheet: 46, id: 'baby_deer',    name: '아기 사슴', hint: '포토카드를 다섯 장 모으면',     cond: (S) => Object.keys(S.cards || {}).length >= 5 },
  { sheet: 47, id: 'baby_penguin', name: '아기 펭귄', hint: '우리 고양이 호감도가 Lv.4 가 되면', cond: (S) => (S.cat?.level || 1) >= 4 },
  // 48~52: 새 동물. 49 알파카 · 51 고슴도치는 36 알파카 · 28 아기 고슴도치와 다른 손님(아기 알파카 · 엄마 고슴도치)으로 따로 찾아온다
  { sheet: 48, id: 'sloth',        name: '나무늘보',   hint: '가게를 세 시간 열어 두면',       cond: (S) => (S.stats?.ticks || 0) >= 1350 }, // 수익 틱 8초 × 1,350 = 3시간 (켜 둔 시간만)
  { sheet: 49, id: 'baby_alpaca',  name: '아기 알파카', hint: '놀이를 다섯 번 하면',           cond: (S) => (S.mini?.plays || 0) >= 5 },
  { sheet: 50, id: 'red_panda',    name: '레서판다',   hint: '우리 고양이에게 옷을 입혀 주면', cond: (S) => !!S.cat?.accessory && S.cat.accessory !== 'none' },
  { sheet: 51, id: 'hedgehog_mom', name: '엄마 고슴도치', hint: '사진을 세 장 찍으면',         cond: (S) => (S.photos?.length || 0) >= 3 },
  { sheet: 52, id: 'meerkat',      name: '미어캣',     hint: '손님을 열 종류 맞이하면',        cond: (S) => Object.keys(S.dex || {}).length >= 10 },
  // 53: 마을 구역 성장과 묶은 첫 손님. 느긋한 카피바라는 마을이 자라 쉴 곳이 생기면 놀러 온다
  { sheet: 53, id: 'capybara',     name: '카피바라',   hint: '마을 구역 세 곳을 2단계까지 키우면', cond: (S) => grownZones(S, 2) >= 3 },
  // 54: 마을 손님 둘째. 잘 웃는 쿼카는 마을 구역 하나가 끝까지(3단계) 자라면 구경 온다 — 카피바라(2단계 세 곳)와 다른 문턱
  { sheet: 54, id: 'quokka',       name: '쿼카',       hint: '마을 구역 한 곳을 끝까지 키우면',  cond: (S) => grownZones(S, 3) >= 1 },
];
export const GUEST_SHEET_BY_ID = Object.fromEntries(GUEST_SHEETS.map((g) => [g.id, g]));

/** 시트를 나눌 때 모든 손님이 지켜야 하는 파츠(분리 전제). 나머지(귀 · 꼬리 · 팔 · 날개 …)는 손님마다 자유 */
export const GUEST_REQUIRED_PARTS = ['body', 'head'];
export const GUEST_MAX_SIDE = 1024;          // 파츠 한 장 · 조립 캔버스의 긴 변 상한(px)
export const GUEST_NAME = /^[a-z][a-z0-9_]*$/; // 파일 · 파츠 이름: 소문자 snake_case

/** 사람이 눈으로 보는 검수 항목. tools/check_guest_parts.mjs 가 그대로 출력하고 문서가 같은 문장을 쓴다 */
export const GUEST_VISUAL_CHECKS = [
  '작은 점눈: 눈은 작은 점(동공 하나). 큰 눈알 · 반사광 여러 개 · 속눈썹 그림이면 불합격',
  '얼굴 얼룩 금지: 볼 · 이마 · 주둥이에 번진 자국 · 얼룩 · 지저분한 음영이 없다',
  'AI티 금지: 쇠맛 광택 · 과한 털 디테일 · 손가락/발가락 개수 이상 · 녹은 윤곽 · 글자 같은 무늬가 없다',
  '워터마크 제거: 우하단 작은 반짝이 워터마크가 어느 파츠에도 남아 있지 않다',
  '가게와 어울림: 크레용 외곽선 · 둥근 몸, 기존 손님(곰 · 강아지 · 병아리)과 나란히 놓아도 튀지 않는다',
];
