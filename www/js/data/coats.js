// 내 고양이 털색 (교감 탭 3D 모델).
//
// 털색마다 3D 모델 슬롯이 따로 있다: assets/models/props.json 의 props[slot] (docs/3D_PROPS.md).
// 슬롯에 GLB 가 등록돼 있으면 그 모델을 쓰고, 없으면 폴백한다:
//   치즈 → 지금까지처럼 2.5D 손그림 퍼펫
//   크림냥이 · 삼색이 · 턱시도냥이 · 회색 태비 → 코드로 만든 3D 아기 고양이(ui/cat3d.js)를 그 털색으로 칠해서
// 메인 화면(2.5D 베이커리)의 내 고양이 그림은 아직 치즈 한 종이다: 털색별 2D 그림이 들어오면 함께 바꾼다.
//
// 파일명 규칙(AGENTS.md 7장): www/assets/models/pet_cat_<id>.glb, 한 파일 10 MB 이하.
// 받은 파일명은 슬롯 이름으로 바꿔서 넣는다 (예: Tripo grey_tabby_rigged.glb → pet_cat_grey.glb). 5종 현황 · 검수: docs/3D_PROPS.md
// 12-17 QA '애착과 연속성': 털색 그림(coats/coat_*.webp) · 교감 2.5D 그림 · 나만의 고양이 몸통(mycat/body)은 크림 · 턱시도인데
// 이름만 흰냥이 · 검은냥이, 마을 3D 는 새하양 · 거의 검정이라 같은 고양이가 화면마다 달라 보였다. 저장 키(milk · choco)는 그대로 두고
// 이름 · 견본 · 3D 색을 그림에 맞췄다(tools/coat_match.test.mjs).
export const COATS = [
  { id: 'cheese', name: '치즈냥이', short: '치즈', slot: 'pet_cat', file: 'pet_cat.glb', swatch: ['#ffc57e', '#f2a25a'] },
  { id: 'milk', name: '크림냥이', short: '크림', slot: 'pet_cat_milk', file: 'pet_cat_milk.glb', swatch: ['#fbf0dc', '#ecdcc2'] },
  { id: 'calico', name: '삼색이', short: '삼색', slot: 'pet_cat_calico', file: 'pet_cat_calico.glb', swatch: ['#fffaf2', '#f6b26b', '#5c4238'] },
  { id: 'choco', name: '턱시도냥이', short: '턱시도', slot: 'pet_cat_choco', file: 'pet_cat_choco.glb', swatch: ['#5a5250', '#fff6ea'] },
  { id: 'grey', name: '회색 태비', short: '회색', slot: 'pet_cat_grey', file: 'pet_cat_grey.glb', swatch: ['#b8bcc2', '#727780'] },
];
export const COAT_BY_ID = Object.fromEntries(COATS.map((c) => [c.id, c]));
export const coatOf = (S) => COAT_BY_ID[S.cat.coat] || COATS[0];

// 코드로 만든 3D 고양이의 털색 (0xRRGGBB).
//  stripes: 이마 · 꼬리 줄무늬, patches: 얼룩(삼색), iris: 눈동자 둘레 색(검은 고양이도 눈이 보이게), face: 입 · 감은 눈 선
// 매끈한 무광 톤: 금속성 · 번들거림 없이 툰 3단 셰이딩만 쓴다.
export const COAT_COLORS = {
  cheese: { fur: 0xffc57e, furDark: 0xf2a25a, cream: 0xfff4e2, ear: 0xffa6b3, eye: 0x4a2c22, iris: null, face: 0x4a2c22, stripes: true, patches: [] },
  milk: { fur: 0xfbf0dc, furDark: 0xecdcc2, cream: 0xfffaf2, ear: 0xffb3be, eye: 0x3e2a22, iris: null, face: 0x6b4a3e, stripes: false, patches: [] },
  calico: {
    fur: 0xfffaf2, furDark: 0xf6b26b, cream: 0xffffff, ear: 0xffb3be, eye: 0x3e2a22, iris: null, face: 0x6b4a3e, stripes: false,
    // [부위, 색, 위치, 크기]: head 기준 좌표 (머리 반지름 ≈ 1)
    patches: [
      ['head', 0xf6b26b, [-0.5, 0.42, 0.55], [0.55, 0.48, 0.5]],
      ['head', 0x5c4238, [0.56, 0.5, 0.42], [0.48, 0.44, 0.5]],
      ['body', 0xf6b26b, [0.38, 0.95, -0.2], [0.42, 0.36, 0.5]],
      ['body', 0x5c4238, [-0.42, 0.7, -0.25], [0.36, 0.3, 0.45]],
    ],
  },
  // 턱시도: 짙은 회갈색 등 · 머리 + 흰 가슴 · 주둥이(cream) — 교감 2.5D 그림 · 몸통 원화와 같은 배색
  choco: { fur: 0x5a5250, furDark: 0x463f3d, cream: 0xfff6ea, ear: 0xe89aa8, eye: 0x1e1412, iris: 0xf2c76a, face: 0x6b4a3e, stripes: false, patches: [] },
  // 회색 태비: 은회색 털 + 짙은 회색 이마 · 꼬리 줄무늬 (치즈와 같은 줄무늬 자리)
  grey: { fur: 0xb8bcc2, furDark: 0x727780, cream: 0xf4f2ef, ear: 0xffb3be, eye: 0x2f2624, iris: null, face: 0x4a3f3c, stripes: true, patches: [] },
};
