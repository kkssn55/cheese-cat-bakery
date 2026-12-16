// 나만의 고양이 파츠 자리 표 — 파츠 그림(GPT 이미지 시트 4종에서 잘라 낸 것)을 어디에 · 어떤 크기 · 어떤 순서로 겹칠지의 기준.
// 그림은 코드로 그리지 않는다. 이 표와 assets/img/mycat/mycat.json(반입 목록)만 보고 game/mycat_compose.js 가 겹친다.
// 좌표는 1024 x 1024 조립판 기준(px). 실제 자리는 몸 파츠마다 mycat.json 의 anchors 가 준다(tools/mycat_parts_import.py 가 몸 그림에서 잰다).
// 문서: docs/MY_CAT_PARTS.md

export const MC_SIZE = 1024;
export const MC_GROUND = 980;                   // 발바닥 선

/** 시트 4종 → 슬롯. 원본: art/gpt/sheet_*.webp → python3 tools/mycat_parts_import.py → assets/img/mycat/<슬롯 폴더>/ */
export const MC_SHEETS = {
  body: { name: '몸통 색상 변형', slots: ['body'] },
  ears_tail: { name: '귀 · 꼬리 패턴', slots: ['ears', 'tail'] },
  face: { name: '표정', slots: ['face'] },
  acc: { name: '액세서리', slots: ['head', 'glasses', 'neck', 'held'] },
};

/** 겹치는 순서(뒤 → 앞). 파츠마다 z 로 바꿀 수 있다(예: 앞으로 늘어진 꼬리) */
export const MC_LAYERS = ['tail', 'ears', 'body', 'face', 'glasses', 'neck', 'held', 'head'];

/**
 * 슬롯 기본 자리(몸 파츠의 anchors 가 없을 때만 쓴다). 파츠 그림은 시트에서 잘라 낸 조각이라 위치 정보가 없다 → 기준점(at)에
 * 조각의 pivot(조각 안 비율 좌표)을 맞추고 폭 w(조립판 px)로 줄인다.
 * none: '없음'을 고를 수 있는 슬롯. 귀는 고를 수 없다: 몸 그림에서 원래 귀를 걷어 냈기 때문에 귀 파츠가 머리 위 윤곽까지 채운다.
 */
export const MC_SLOTS = {
  body: { name: '털색', at: [560, 980], pivot: [0.5, 1], w: 627, none: false },
  ears: { name: '귀', at: [539, 560], pivot: [0.5, 0.8917], w: 816, none: false },
  tail: { name: '꼬리', at: [319, 802], pivot: [0.7895, 0.8235], w: 570, none: true },
  face: { name: '표정', at: [560, 561], pivot: [0.5, 0.6408], w: 739, none: false },
  glasses: { name: '얼굴', at: [560, 561], pivot: [0.5, 0.5], w: 354, none: true },
  neck: { name: '목', at: [560, 705], pivot: [0.5, 0.2], w: 405, none: true },
  held: { name: '손', at: [560, 775], pivot: [0.5, 0.5], w: 300, none: true },
  head: { name: '머리', at: [560, 370], pivot: [0.5, 0.95], w: 321, none: true },
};
export const MC_SLOT_IDS = Object.keys(MC_SLOTS);

/** 게임 안 퍼펫: 눈 깜빡임 자리(표정 파츠가 eyes 를 안 주면 이 값, 표정 자리 기준 [dx, dy, 반지름]) · 목 높이(목 자리가 없을 때). 조립판 px */
export const MC_RIG = { eyes: [[-89, 0, 13], [89, 0, 13]], neck: 705 };

/** 흰 스티커 테두리 두께(조립판 px) · 게임 안 그림 크기(조립판을 이만큼 줄인다) */
export const MC_BORDER = 14;
export const MC_SPRITE_SCALE = 0.32;

/** 파츠 id · 파일 이름: 소문자 snake_case */
export const MC_NAME_RE = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
