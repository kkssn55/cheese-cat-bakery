// 손님 도감. 조건(cond)을 채우면 그 손님이 가게에 찾아오기 시작하고, 처음 다녀가면 도감에 등록된다.
// 손님 그림은 스티커 원화(sticker), 비밀 고양이는 고양이 그림에 색을 입힌다. 캔버스 동물 그림(game/art.js makeCritter)은 원화를 못 읽을 때만 쓴다.
// secret: 도감에 '???' 로 보이고 귀띔(hint)만 준다. 다녀갈 때 지금 수익의 pay×15틱어치를 선물하고, 처음 만나면 젤리를 더 준다.
import { rivalNeighbor } from '../core/rival_event.js';
const has = (S, id) => !!S.breads[id]?.unlocked;
const menuCount = (S) => Object.values(S.breads).filter((b) => b.unlocked).length;

export const CUSTOMERS = [
  { id: 'bunny', name: '토끼',     body: '#fffaf3', accent: '#f9b8b8', hint: '처음부터 찾아와요', sticker: 'bunny' },
  { id: 'puppy', name: '강아지',   body: '#f8e3bd', accent: '#b9835c', hint: '크루아상을 팔기 시작하면', cond: (S) => has(S, 'croissant'), sticker: 'puppy' },
  { id: 'chick', name: '병아리',   body: '#ffe88f', accent: '#f6a44c', hint: '손님 30마리를 맞이하면',   cond: (S) => S.stats.visits >= 30, sticker: 'chick' },
  { id: 'pig',   name: '아기돼지', body: '#ffd0d4', accent: '#f59aa6', hint: '멜론빵을 팔기 시작하면',   cond: (S) => has(S, 'melon_pan'), sticker: 'piglet' },
  // ── 12-15 Tripo 이미지 합격본(파스텔 스티커) 손님: sticker = assets/img/stickers/<이름>.webp (tools/slice_stickers.py). 위 네 마리는 그림만 바꾸고,
  //    아래는 새 손님. 그림을 못 읽으면 body · accent 로 코드 동물 그림. 조건은 손님 수 · 메뉴 · 고양이 · 가게 단계로 하나씩 열린다
  { id: 'croissant_hamster', name: '크루아상 햄스터', body: '#e9e4e0', accent: '#f4c7a8', hint: '손님 45마리를 맞이하면',  cond: (S) => S.stats.visits >= 45,  sticker: 'hamster' },
  { id: 'acorn_squirrel', name: '도토리 다람쥐',       body: '#c9773e', accent: '#f6d9a8', hint: '손님 60마리를 맞이하면',  cond: (S) => S.stats.visits >= 60,  sticker: 'squirrel' },
  { id: 'chipmunk',  name: '꼬마 다람쥐',     body: '#b8683a', accent: '#f6d9a8', hint: '손님 75마리를 맞이하면',  cond: (S) => S.stats.visits >= 75,  sticker: 'chipmunk' },
  { id: 'beanie_penguin', name: '털모자 펭귄',     body: '#5c79a8', accent: '#fff4d8', hint: '손님 90마리를 맞이하면',  cond: (S) => S.stats.visits >= 90,  sticker: 'penguin' },
  { id: 'duckling',  name: '아기 오리',       body: '#ffe27a', accent: '#f6a44c', hint: '손님 105마리를 맞이하면', cond: (S) => S.stats.visits >= 105, sticker: 'duckling' },
  { id: 'cat_grey_tabby',  name: '회색 줄무늬 고양이', body: '#bfc1c4', accent: '#f4c7a8', hint: '손님 15마리를 맞이하면', cond: (S) => S.stats.visits >= 15, sticker: 'tabby_cat_grey' },
  { id: 'cat_cream',       name: '크림 고양이',       body: '#fbeedd', accent: '#ffe08a', hint: '손님 25마리를 맞이하면', cond: (S) => S.stats.visits >= 25, sticker: 'cream_cat_apron' },
  { id: 'cat_brown',       name: '초코 고양이',       body: '#8a6650', accent: '#bcd4f0', hint: '손님 35마리를 맞이하면', cond: (S) => S.stats.visits >= 35, sticker: 'brown_cat_gingham' },
  { id: 'cat_white_bow',   name: '리본 흰 고양이',    body: '#fffaf6', accent: '#f9b8c8', hint: '손님 55마리를 맞이하면', cond: (S) => S.stats.visits >= 55, sticker: 'white_cat_bow' },
  { id: 'chef_orange',     name: '셰프 치즈냥',       body: '#f6b36a', accent: '#fff4e0', hint: '메뉴가 두 가지가 되면',   cond: (S) => menuCount(S) >= 2, sticker: 'chef_cat_orange' },
  { id: 'chef_white',      name: '셰프 흰냥',         body: '#fffaf6', accent: '#f9c4c8', hint: '메뉴가 세 가지가 되면',   cond: (S) => menuCount(S) >= 3, sticker: 'chef_cat_white' },
  { id: 'chef_black',      name: '셰프 까만냥',       body: '#3c3438', accent: '#a9c6ec', hint: '메뉴가 네 가지가 되면',   cond: (S) => menuCount(S) >= 4, sticker: 'chef_cat_black' },
  { id: 'chef_calico',     name: '셰프 삼색냥',       body: '#fff4e8', accent: '#bfe0c0', hint: '메뉴가 다섯 가지가 되면', cond: (S) => menuCount(S) >= 5, sticker: 'chef_cat_calico' },
  { id: 'cat_tuxedo',      name: '턱시도 고양이',     body: '#2f2a2c', accent: '#ffffff', hint: '우리 고양이 기분이 좋을 때', cond: (S) => S.cat.mood >= 70, sticker: 'tuxedo_cat' },
  { id: 'cat_siamese',     name: '샴 고양이',         body: '#f4e8d8', accent: '#6b5040', hint: '우리 고양이 호감도 Lv.2', cond: (S) => S.cat.level >= 2, sticker: 'siamese_cat' },
  { id: 'cat_odd_eye',     name: '오드아이 고양이',   body: '#fffaf6', accent: '#9cc8f0', hint: '우리 고양이 호감도 Lv.3', cond: (S) => S.cat.level >= 3, sticker: 'odd_eye_white_cat' },
  { id: 'cat_fluffy',      name: '복슬 크림 고양이',  body: '#f6e4cc', accent: '#c98a5a', hint: '우리 고양이 호감도 Lv.4', cond: (S) => S.cat.level >= 4, sticker: 'fluffy_cream_cat' },
  { id: 'cat_fold',        name: '접힌귀 고양이',     body: '#fbf3e8', accent: '#e8a868', hint: '손님 130마리를 맞이하면', cond: (S) => S.stats.visits >= 130, sticker: 'fold_cat_pretzel' },
  { id: 'cat_ginger_whisk', name: '거품기 치즈냥',    body: '#f4b878', accent: '#fff4e0', hint: '손님 160마리를 맞이하면', cond: (S) => S.stats.visits >= 160, sticker: 'ginger_cat_whisk' },
  { id: 'cat_grey_bow',    name: '나비넥타이 회색냥', body: '#8c8f99', accent: '#e8b060', hint: '손님 200마리를 맞이하면', cond: (S) => S.stats.visits >= 200, sticker: 'grey_cat_bowtie' },
  { id: 'cat_bengal',      name: '벵갈 고양이',       body: '#e8b880', accent: '#8a5a30', hint: '손님 250마리를 맞이하면', cond: (S) => S.stats.visits >= 250, sticker: 'bengal_cat_croissant' },
  { id: 'cat_silver_tabby', name: '은빛 줄무늬 고양이', body: '#d8d8dc', accent: '#6a6a72', hint: '손님 300마리를 맞이하면', cond: (S) => S.stats.visits >= 300, sticker: 'silver_tabby_cookie' },
  { id: 'cat_persian',     name: '페르시안 고양이',   body: '#fffaf6', accent: '#f0c8b8', hint: '가게 2단계가 되면', cond: (S) => S.shopLv >= 2, sticker: 'persian_white' },
  { id: 'cat_ragdoll',     name: '랙돌 고양이',       body: '#c8c8d4', accent: '#fff4f0', hint: '가게 3단계가 되면', cond: (S) => S.shopLv >= 3, sticker: 'ragdoll_grey' },
  { id: 'cat_bicolor',     name: '파랑 바이컬러 고양이', body: '#7c8aa4', accent: '#ffffff', hint: '가게 4단계가 되면', cond: (S) => S.shopLv >= 4, sticker: 'blue_bicolor_cat' },
  { id: 'cat_longhair',    name: '긴털 줄무늬 고양이', body: '#d8c0a0', accent: '#8a6a48', hint: '가게 5단계가 되면', cond: (S) => S.shopLv >= 5, sticker: 'longhair_tabby' },
  // ── 12-16 GPT 3차 손님 고양이(손그림): 그림은 assets/img/guest_cats/, 모두 정면이라 face 1(stickers.json 밖이라 여기서 정한다)
  { id: 'cat_baby',      name: '아기 고양이',   body: '#fff4e8', accent: '#9cc8f0', hint: '손님 350마리를 맞이하면', cond: (S) => S.stats.visits >= 350, sticker: 'guest_cats/baby_cat' },
  { id: 'cat_student',   name: '학생 고양이',   body: '#f4ece4', accent: '#ffd25a', hint: '손님 400마리를 맞이하면', cond: (S) => S.stats.visits >= 400, sticker: 'guest_cats/student_cat' },
  { id: 'cat_granny',    name: '할머니 고양이', body: '#f8f0e8', accent: '#f0a8b8', hint: '손님 500마리를 맞이하면', cond: (S) => S.stats.visits >= 500, sticker: 'guest_cats/granny_cat' },
  { id: 'cat_gentleman', name: '신사 고양이',   body: '#fff4e8', accent: '#8a5a40', hint: '손님 600마리를 맞이하면', cond: (S) => S.stats.visits >= 600, sticker: 'guest_cats/gentleman_cat' },
  { id: 'cat_lady',      name: '숙녀 고양이',   body: '#5a4440', accent: '#f9b8c8', hint: '손님 700마리를 맞이하면', cond: (S) => S.stats.visits >= 700, sticker: 'guest_cats/lady_cat' },
  { id: 'cat_sporty',    name: '운동 고양이',   body: '#e8e4e0', accent: '#7c8ad4', hint: '손님 800마리를 맞이하면', cond: (S) => S.stats.visits >= 800, sticker: 'guest_cats/sporty_cat' },
  // 라이벌 이벤트 엔딩 뒤 이웃이 된 마롱(GPT 4차 그림). 한 번에 한 마리(solo) — 하루 첫 방문엔 알림(game/world.js)
  { id: 'marong',        name: '마롱',         body: '#f6ecfa', accent: '#c8a0e0', hint: '라이벌 마롱이 이웃이 되면', cond: (S) => rivalNeighbor(S), sticker: 'cats/marong_4', solo: true },
  // ── 비밀 고양이 ──
  { id: 'moon',    name: '달냥',   secret: true, base: 'milk',   tint: { h: 215, s: 0.5, l: -0.04 }, pay: 3, hint: '달이 뜨는 시간에…',
    cond: (S, env) => env.night && S.stats.visits >= 10 },
  { id: 'purr',    name: '골골냥', secret: true, base: 'calico', tint: { h: 285, s: -0.35, l: 0.05 },  pay: 3, hint: '우리 고양이가 아주 행복할 때…',
    cond: (S) => S.cat.mood >= 85 && S.cat.level >= 2 },
  { id: 'gourmet', name: '미식냥', secret: true, base: 'choco',  tint: { h: 195, s: -0.7, l: 0.14 },  pay: 4, hint: '메뉴가 세 가지 넘게 늘면…',
    cond: (S) => menuCount(S) >= 3 },
];
/** 도감 · 방문에서 뺀 손님. 곰은 스티커 원화가 없어 코드 그림으로만 나와 12-17 에 뺐다(QA 임시 그림 P0).
 *  id 와 저장 기록(S.dex.bear)은 그대로 둔다: CUSTOMER_BY_ID 로는 찾히고, 예전 호출(spawnCustomer('bear'))은 to 손님으로 온다 */
export const RETIRED_CUSTOMERS = [
  { id: 'bear', name: '곰', body: '#cfa074', accent: '#f3dcc0', hint: '처음부터 찾아와요', retired: true, to: 'bunny' },
];
export const CUSTOMER_BY_ID = Object.fromEntries([...CUSTOMERS, ...RETIRED_CUSTOMERS].map((c) => [c.id, c]));
export const DEX_GEMS = { normal: 2, secret: 10 }; // 도감 첫 등록 보상(젤리)
export const SECRET_CHANCE = 0.1;                  // 조건 만족 시 비밀 손님 등장 비율
