// 손님 파츠 시트(Gemini 27~31) 반입 슬롯. 파일 규칙 · 검수 기준은 docs/3D_PROPS.md "손님 파츠 시트 (27~31)".
// 그림은 assets/img/guests/guests.json 의 ready 목록에 적힌 손님만 읽는다(game/guest_art.js). 목록에 없거나 못 읽으면
// 새 손님(다람쥐 · 고슴도치 · 부엉이 · 여우)은 가게에 오지 않고, 토끼는 지금 그림(art.js makeCritter) 그대로다.
// 손님은 분위기 연출만 한다: 주문 · 말풍선 압박 없이 둘러보다 빵 하나 들고 나간다(world.js). 도감 첫 등록 젤리는 기존 손님과 같다.
const decorCount = (S) => Object.values(S.decor || {}).filter(Boolean).length;

/** sheet: 시트 번호 · id: 시트/폴더 이름(소문자 snake_case) · replaces: 이미 있는 손님의 그림만 바꿀 때 그 손님 id */
export const GUEST_SHEETS = [
  { sheet: 27, id: 'squirrel', name: '다람쥐',       hint: '손님 50마리를 맞이하면',  cond: (S) => S.stats.visits >= 50 },
  { sheet: 28, id: 'hedgehog', name: '아기 고슴도치', hint: '가게가 반짝반짝 깨끗하면', cond: (S) => S.care.clean >= 90 },
  { sheet: 29, id: 'owl',      name: '부엉이',       hint: '밤이 되면',              cond: (S, env) => !!env.night },
  { sheet: 30, id: 'rabbit',   name: '토끼',         replaces: 'bunny' },
  { sheet: 31, id: 'fox',      name: '여우',         hint: '가구를 세 개 꾸미면',     cond: (S) => decorCount(S) >= 3 },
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
