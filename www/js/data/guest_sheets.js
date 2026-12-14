// 손님 파츠 시트(Gemini 27~70 · 91 · 93~95 · 99~101 · 103 · 105) 반입 슬롯. 파일 규칙 · 검수 기준은 docs/3D_PROPS.md "손님 파츠 시트 (27~70)".
// 그림은 assets/img/guests/guests.json 의 ready 목록에 적힌 손님만 읽는다(game/guest_art.js). 목록에 없거나 못 읽으면
// 새 손님(토끼 말고 전부)은 가게에 오지 않고, 토끼는 지금 그림(art.js makeCritter) 그대로다.
// 32번은 어떤 동물인지 확인되지 않아 비워 둔다(docs/3D_PROPS.md). 37 양 · 42 기린 · 54 쿼카는 생성 중이라 슬롯만 먼저 둔다.
// 56 · 58 · 59 · 71~84 도 비워 둔다(GUEST_SHEET_HOLDS): 56 미어캣은 52 미어캣의 중복 변형이라 보류, 58 비버 · 59 웜뱃은 생성 · 다운로드 미확인,
// 71 아기 코알라는 생성 중이라 작은 점눈 검수 전, 72 쿼카 · 73 아르마딜로는 54 · 61 과 같은 종이라 중복 보류,
// 74 사막여우 · 75 스컹크 · 76 오셀롯 · 77 마모셋 · 78 아홀로틀 · 79 프레리도그는 파츠시트 합격 · 다운로드됐지만 Drive · 저장소에 파일이 없어 기록만,
// 80 미어캣은 52 미어캣과 같은 종이라 슬롯 반영 보류(12-14 지시), 81 은 확장 유지로 전달받았지만 종 · 파일 전달 전, 82 비버는 58 비버와 같은 종이라 보류,
// 83 데구는 작은 점눈 합격 · 다운로드 완료로 전달받은 슬롯 후보(기존 종 중복 없음, Drive · 저장소에 파일 없음), 84 슈가글라이더는 Gemini 웹 한도 도달로 생성 실패 · 한도 재설정(오전 8:08) 뒤 재시도 대기 — 모두 확정 슬롯에 넣지 않는다.
// 85 · 86 은 전달받은 내용이 없어 번호만, 87 프레리도그 · 88 친칠라 · 89 미어캣 · 90 페럿 · 92 오카피는 79 · 55 · 52 · 57 · 69 와 같은 종이라 중복 보류(12-14 지시),
// 96 은 생성 지시만 전달(종 · 그림 전 번호만). 91 가시두더지 · 93 천산갑 · 94 오리너구리 · 95 카카포는 작은 점눈 합격 · 다운로드 · 기존 종 중복 없음 → 슬롯(해금 조건)만 둔다:
// 그림이 Drive · 저장소에 아직 없어 guests.json ready 에 못 넣으니 가게에는 오지 않는다(가짜 그림 없음). 파츠가 오면 반입 검사 뒤 ready 에 넣는다.
// 12-14 정기 체크: 99 푸두사슴 · 100 넘뱃 · 101 빌비 · 103 빈투롱 · 105 사향고양이는 비중복 확장 지시 → 슬롯(해금 조건)만(그림은 Drive · 저장소에 없음).
// 97 · 98 은 보류 지시(어떤 동물인지 전달 없음 — 지어내지 않음), 102 쿼카는 54 · 72, 104 레서판다는 50 과 같은 종이라 중복 보류.
// 손님은 분위기 연출만 한다: 주문 · 말풍선 압박 없이 둘러보다 빵 하나 들고 나간다(world.js). 도감 첫 등록 젤리는 기존 손님과 같다.
import { TOWN_ZONE_IDS, ZONE_STAGES, zoneStage } from './town_content.js';

const decorCount = (S) => Object.values(S.decor || {}).filter(Boolean).length;
const breadCount = (S) => Object.values(S.breads || {}).filter((b) => b && b.unlocked).length;
/** 마을(문 밖 탑뷰)에서 n 단계 이상 자란 구역 수 — 단계는 줄지 않는 진행 값에서 계산(data/town_content.js) */
const grownZones = (S, n) => TOWN_ZONE_IDS.filter((id) => zoneStage(S, id) >= n).length;
/** 끝까지(마지막 단계) 자란 구역 수 — 베이커리는 가게 단계에 맞춰 4단계까지라 '3단계' 가 아니라 구역마다 마지막 단계로 본다 */
const fullZones = (S) => TOWN_ZONE_IDS.filter((id) => zoneStage(S, id) >= ZONE_STAGES[id].stages.length - 1).length;
/** 캐릭터(골드 · 젤리로 데려오는 정직원 · 알바생)와 수집(도감 · 포토카드) 진행. 예전 세이브에 필드가 없어도 0 */
const staffCount = (S) => Object.values(S.staff || {}).filter(Boolean).length;
const helperCount = (S) => Object.values(S.helpers || {}).filter(Boolean).length;
const topStaffLv = (S) => Math.max(0, ...Object.keys(S.staff || {}).filter((id) => S.staff[id]).map((id) => S.staffLv?.[id] || 1));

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
  // 54: 마을 손님 둘째. 잘 웃는 쿼카는 마을 구역 하나가 끝까지(마지막 단계) 자라면 구경 온다 — 카피바라(2단계 세 곳)와 다른 문턱
  { sheet: 54, id: 'quokka',       name: '쿼카',       hint: '마을 구역 한 곳을 끝까지 키우면',  cond: (S) => fullZones(S) >= 1 },
  // 55~64: 캐릭터 · 재화 · 해금 · 수집 손님. 골드(또는 젤리)로 데려온 고양이 직원 · 알바생, 모은 골드, 해금한 빵, 도감 · 포토카드 수집이 문턱.
  // 젤리를 쓰라는 조건은 없다(젤리 전용 별이 없이 알바생 넷 가능 · 유료 포토카드 없이 열 장 가능). 첫 등록 젤리는 다른 손님과 같다(DEX_GEMS).
  { sheet: 55, id: 'chinchilla',   name: '친칠라',     hint: '정직원 고양이 셋을 모두 맞이하면',   cond: (S) => staffCount(S) >= 3 },
  { sheet: 57, id: 'ferret',       name: '페럿',       hint: '알바생을 네 명 들이면',             cond: (S) => helperCount(S) >= 4 },
  { sheet: 60, id: 'kangaroo',     name: '캥거루',     hint: '골드를 모두 10만 벌면',             cond: (S) => (S.stats?.earned || 0) >= 100000 },
  { sheet: 61, id: 'armadillo',    name: '아르마딜로', hint: '손님을 스무 종류 맞이하면',          cond: (S) => Object.keys(S.dex || {}).length >= 20 },
  { sheet: 62, id: 'opossum',      name: '주머니쥐',   hint: '포토카드를 열 장 모으면',            cond: (S) => Object.keys(S.cards || {}).length >= 10 },
  { sheet: 63, id: 'tenrec',       name: '텐렉',       hint: '빵을 여섯 가지 모두 구울 수 있게 되면', cond: (S) => breadCount(S) >= 6 },
  { sheet: 64, id: 'pika',         name: '피카',       hint: '직원 고양이 한 마리를 Lv.5 로 키우면', cond: (S) => topStaffLv(S) >= 5 },
  // 65~70: 꾸준히 가게를 돌본 기록(출석 · 판매 · 가게 성장 · 놀이 · 마을 · 교감)이 문턱. 모두 작은 점눈 합격분(시트 반입 전).
  // 앞 손님과 같은 진행 값이면 문턱을 더 높게(코알라 출석 3 → 하이랙스 7, 코끼리 1,000개 → 아구티 5,000개, 기린 가게 3 → 비스카차 4,
  // 아기 알파카 놀이 5 → 아기 마라 20, 쿼카 구역 1곳 → 아기 오카피 3곳, 알파카 쓰다듬기 30 → 아기 판다 100). 젤리 · 결제 · 광고와 묶지 않는다.
  // 70 아기 판다는 39 판다(빵 4종)와 다른 손님으로 따로 찾아온다.
  { sheet: 65, id: 'hyrax',        name: '하이랙스',   hint: '일주일 연달아 출석하면',             cond: (S) => (S.daily?.streak || 0) >= 7 },
  { sheet: 66, id: 'agouti',       name: '아구티',     hint: '빵을 5,000개 팔면',                  cond: (S) => (S.stats?.sold || 0) >= 5000 },
  { sheet: 67, id: 'viscacha',     name: '비스카차',   hint: '가게를 4단계로 넓히면',               cond: (S) => (S.shopLv || 1) >= 4 },
  { sheet: 68, id: 'baby_mara',    name: '아기 마라',  hint: '놀이를 스무 번 하면',                 cond: (S) => (S.mini?.plays || 0) >= 20 },
  { sheet: 69, id: 'baby_okapi',   name: '아기 오카피', hint: '마을 구역 세 곳을 끝까지 키우면',     cond: (S) => fullZones(S) >= 3 },
  { sheet: 70, id: 'baby_panda',   name: '아기 판다',  hint: '우리 고양이를 100번 쓰다듬으면',      cond: (S) => (S.stats?.pets || 0) >= 100 },
  // 91 · 93~95: 12-14 정기 체크에서 작은 점눈 합격 · 다운로드로 전달받은 비중복 손님(87~90 · 92 는 같은 종이라 GUEST_SHEET_HOLDS 에 보류).
  // 그림 파일은 아직 Drive · 저장소에 없다 — 슬롯(도감 귀띔 · 해금 조건)만 두고, 파츠가 반입돼 guests.json ready 에 들어오기 전에는 가게에 오지 않는다.
  // 같은 진행 값을 쓰는 앞 손님보다 문턱을 높게: 너구리 먼지 20 → 가시두더지 100, 미어캣 도감 10 · 아르마딜로 20 → 천산갑 30, 나무늘보 3시간 → 카카포 10시간.
  // 오리너구리는 물가 손님이라 냥냥 공원(연못 · 오리배 · 푸딩 연못 스푼 다리)이 끝까지(시소 공원) 자라면 온다 — 놀이 수로 크지만 공원이 열려 있어야 센다.
  { sheet: 91, id: 'echidna',      name: '가시두더지', hint: '먼지를 백 번 치우면',                  cond: (S) => (S.stats?.cleans || 0) >= 100 },
  { sheet: 93, id: 'pangolin',     name: '천산갑',     hint: '손님을 서른 종류 맞이하면',            cond: (S) => Object.keys(S.dex || {}).length >= 30 },
  { sheet: 94, id: 'platypus',     name: '오리너구리', hint: '냥냥 공원을 끝까지 키우면',            cond: (S) => zoneStage(S, 'park') >= ZONE_STAGES.park.stages.length - 1 },
  { sheet: 95, id: 'kakapo',       name: '카카포',     hint: '가게를 열 시간 열어 두면',             cond: (S) => (S.stats?.ticks || 0) >= 4500 }, // 수익 틱 8초 × 4,500 = 10시간 (켜 둔 시간만)
  // 99~101 · 103 · 105: 12-14 정기 체크 비중복 확장 지시(97 · 98 · 102 · 104 는 GUEST_SHEET_HOLDS 에 보류). 그림 파일은 Drive · 저장소에 없다 — 슬롯만.
  // 같은 진행 값을 쓰는 앞 손님보다 문턱을 높게: 카피바라 2단계 세 곳 → 푸두사슴 다섯 곳, 아구티 5,000개 → 넘뱃 10,000개,
  // 하이랙스 출석 7 → 빌비 14, 아기 오카피 끝까지 세 곳 → 빈투롱 다섯 곳, 아기 판다 쓰다듬기 100 → 사향고양이 300.
  // 99 푸두사슴은 35 사슴 · 46 아기 사슴과 다른 종(가장 작은 사슴), 103 빈투롱 · 105 사향고양이는 서로 다른 종(사향고양잇과) — 우리 고양이와도 다른 동물.
  { sheet: 99,  id: 'pudu',        name: '푸두사슴',   hint: '마을 구역 다섯 곳을 2단계까지 키우면', cond: (S) => grownZones(S, 2) >= 5 },
  { sheet: 100, id: 'numbat',      name: '넘뱃',       hint: '빵을 10,000개 팔면',                  cond: (S) => (S.stats?.sold || 0) >= 10000 },
  { sheet: 101, id: 'bilby',       name: '빌비',       hint: '두 주 연달아 출석하면',                cond: (S) => (S.daily?.streak || 0) >= 14 },
  { sheet: 103, id: 'binturong',   name: '빈투롱',     hint: '마을 구역 다섯 곳을 끝까지 키우면',     cond: (S) => fullZones(S) >= 5 },
  { sheet: 105, id: 'civet',       name: '사향고양이', hint: '우리 고양이를 300번 쓰다듬으면',       cond: (S) => (S.stats?.pets || 0) >= 300 },
];
/** 번호만 있고 슬롯을 만들지 않은 시트: 동물이 정해지거나 생성 · 다운로드가 확인되면 GUEST_SHEETS · guests.json _slots · 문서 표에 같이 넣는다 */
export const GUEST_SHEET_HOLDS = [
  { sheet: 32, name: '(확인 필요)', status: '보류', why: '어떤 동물인지 전달받지 못함' },
  { sheet: 56, name: '미어캣', status: '제외 · 보류', why: '52 미어캣과 같은 동물의 중복 변형 — 새 손님으로 두지 않는다' },
  { sheet: 58, name: '비버', status: '미확인', why: '생성 · 다운로드 확인 안 됨 — 번호만 예약' },
  { sheet: 59, name: '웜뱃', status: '미확인', why: '생성 · 다운로드 확인 안 됨 — 번호만 예약' },
  { sheet: 71, name: '아기 코알라', status: '미확인', why: '생성 중 — 작은 점눈 검수 전이라 번호만 기록(38 코알라와 다른 손님 예정)' },
  { sheet: 72, name: '쿼카', status: '중복 · 보류', why: '54 쿼카와 같은 종 — 새 손님으로 두지 않는다(54 의 그림을 바꾸는 것으로 정해지면 54 에 넣는다)' },
  { sheet: 73, name: '아르마딜로', status: '중복 · 보류', why: '61 아르마딜로와 같은 종 — 새 손님으로 두지 않는다(61 의 그림을 바꾸는 것으로 정해지면 61 에 넣는다)' },
  { sheet: 74, name: '사막여우', status: '합격 · 파일 없음', why: '파츠시트 작은 점눈 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호만 기록(31 여우와 다른 손님 예정)' },
  { sheet: 75, name: '스컹크', status: '합격 · 파일 없음', why: '파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록' },
  { sheet: 76, name: '오셀롯', status: '합격 · 파일 없음', why: '파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록' },
  { sheet: 77, name: '마모셋', status: '합격 · 파일 없음', why: '파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록' },
  { sheet: 78, name: '아홀로틀', status: '합격 · 파일 없음', why: '파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록' },
  { sheet: 79, name: '프레리도그', status: '합격 · 파일 없음', why: '파츠시트 합격 · 다운로드됐다고 전달받았지만 Drive · 저장소에 파일이 없어 번호 · 종만 기록' },
  { sheet: 80, name: '미어캣', status: '중복 · 슬롯 반영 보류', why: '52 미어캣과 같은 종(56 도 같은 이유로 보류)이라 슬롯 반영 보류 — 새 손님으로 두지 않고 번호 · 종만 기록(05:15 생성 중으로 전달)' },
  { sheet: 81, name: '(종 확인 필요)', status: '확장 유지 · 파일 없음', why: '12-14 정기 체크에서 74~79 와 함께 확장 유지로 전달받았지만 어떤 동물인지 · 파일이 Drive · 저장소에 없어 번호만 기록' },
  { sheet: 82, name: '비버', status: '중복 · 보류', why: '58 비버와 같은 종(58 도 생성 · 다운로드 미확인이라 번호만 예약) — 새 손님으로 두지 않는다(비버를 들이게 되면 58 한 자리로)' },
  { sheet: 83, name: '데구', status: '슬롯 후보 · 파일 없음', why: '파츠시트 작은 점눈 합격 · 다운로드 완료로 전달받음. 기존 종 중복 없음 확인(55 친칠라 · 66 아구티 · 67 비스카차 · 41 햄스터와 다른 종) → 슬롯 후보. Drive · 저장소에 파일이 없어 슬롯 · 해금 조건은 파일이 오면' },
  { sheet: 84, name: '슈가글라이더', status: '재시도 대기', why: 'Gemini 웹 한도 도달로 생성 실패(12-14) — 한도 재설정(오전 8:08) 뒤 다시 생성. 그림이 없어 작은 점눈 검수 전 · 번호 · 종만 기록(기존 종 중복 없음: 27 다람쥐와 다른 종)' },
  { sheet: 85, name: '(전달 없음)', status: '번호만', why: '12-14 지시들에 85번 손님 내용이 없음 — 어떤 동물인지 · 그림 모두 전달 전이라 번호만 비워 둔다' },
  { sheet: 86, name: '(전달 없음)', status: '번호만', why: '12-14 지시들에 86번 손님 내용이 없음 — 어떤 동물인지 · 그림 모두 전달 전이라 번호만 비워 둔다' },
  { sheet: 87, name: '프레리도그', status: '중복 · 보류', why: '79 프레리도그와 같은 종(12-14 지시: 중복 종 87~90 보류) — 새 손님으로 두지 않는다' },
  { sheet: 88, name: '친칠라', status: '중복 · 보류', why: '55 친칠라와 같은 종(12-14 지시: 중복 종 87~90 보류) — 새 손님으로 두지 않는다' },
  { sheet: 89, name: '미어캣', status: '중복 · 보류', why: '52 미어캣과 같은 종(56 · 80 도 같은 이유로 보류, 12-14 지시: 중복 종 87~90 보류) — 새 손님으로 두지 않는다' },
  { sheet: 90, name: '페럿', status: '중복 · 보류', why: '57 페럿과 같은 종(12-14 지시: 중복 종 87~90 보류) — 새 손님으로 두지 않는다' },
  { sheet: 92, name: '오카피', status: '중복 · 보류', why: '69 아기 오카피와 같은 종(12-14 정정 지시: 반영 금지) — 새 손님으로 두지 않는다' },
  { sheet: 96, name: '(종 전달 없음)', status: '생성 지시', why: '12-14 09:04 정기 체크에서 생성 지시로 전달 — 어떤 동물인지 · 그림 모두 전달 전이라 번호만 기록(합격 · 중복 확인은 그림이 오면)' },
  { sheet: 97, name: '(종 전달 없음)', status: '보류', why: '12-14 정기 체크 지시: 97 보류 — 어떤 동물인지 전달되지 않아 번호만 비워 둔다(종을 지어내지 않음)' },
  { sheet: 98, name: '(종 전달 없음)', status: '보류', why: '12-14 정기 체크 지시: 98 보류 — 어떤 동물인지 전달되지 않아 번호만 비워 둔다(종을 지어내지 않음)' },
  { sheet: 102, name: '쿼카', status: '중복 · 보류', why: '54 쿼카와 같은 종(72 도 같은 이유로 보류, 12-14 지시: 102 쿼카는 54 · 72 중복) — 새 손님으로 두지 않는다' },
  { sheet: 104, name: '레서판다', status: '중복 · 보류', why: '50 레서판다와 같은 종(12-14 지시: 104 레서판다는 50번 중복) — 새 손님으로 두지 않는다' },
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
  '둥글고 통통: 머리 · 몸이 둥글고 통통한 비율, 길쭉한 동물(페럿 · 캥거루)도 짧고 둥글게 줄인다',
  '검은 동물 눈동자: 털이 검거나 짙은 손님도 작은 점눈이 보인다(눈 둘레만 살짝 밝게). 눈이 털에 묻히면 불합격, 그렇다고 큰 눈알로 키우지 않는다',
  '매끈한 텍스처: 면이 매끈하고 털 결 · 비늘(아르마딜로) · 가시(텐렉)도 단순한 무늬로. 몸 색은 동물 본래 색 — 파스텔 톤은 도감 아이콘에만',
];
