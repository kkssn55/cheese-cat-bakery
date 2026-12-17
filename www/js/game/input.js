// 씬 탭 처리: 논리 좌표(1280x720)로 들어온 탭을 오브젝트/캐릭터에 연결한다.
// 메인 화면에는 '빨리 눌러야 하는 것'이 없다: 먼지 치우기 · 꾸미기 · 관리(업그레이드) · 교감 · 오븐 러시(선택)만 있다.
import { S } from '../core/state.js';
import { BREADS } from '../data/breads.js';
import { ST, BADGE, FLYER, DECOR_POS, townSignX, towerSignX, COUNTER_SIGN, TOWER_SIGN_Y, townSignY } from './layout.js';
import * as R from '../core/rules.js';
import * as G from './world.js';
import { sfx } from '../core/sfx.js';
import { decorHintCenter, decorHintSlot } from './render.js';

const inRect = (px, py, st, pad = 0) =>
  px > st.x - st.w / 2 - pad && px < st.x + st.w / 2 + pad && py > st.y - st.h - pad && py < st.y + pad;
const onActor = (px, py, a, hgt, half) => Math.abs(px - a.x) < half && py > a.y - hgt && py < a.y + 8;
// 꾸미기 자리의 탭 영역 (가구 크기에 맞춘 대략적인 상자)
const DECOR_HIT = { plant: [40, 120, 10], rug: [250, 50, 50], frame: [58, 40, 40], menu: [74, 62, 58], cushion: [58, 68, 6], vase: [20, 60, 6], garland: [140, 0, 26], lamp: [105, 0, 34],
  register: [32, 66, 6], jar: [30, 60, 6], donut: [28, 72, 6], dome: [24, 40, 6], cake: [30, 46, 6], pin: [26, 50, 6], chalk: [40, 112, 8], jam: [52, 104, 8], tray: [32, 24, 6], bowl: [28, 50, 6], stand: [28, 60, 6], eggs: [30, 50, 6] }; // 3D 꾸미기(decor glb): 반폭 · 위 · 아래 px

/** ui: { upgrade(st), rush(), unlock(bread), hire(), catRoom(), staff(id), tower(), decor(slot), town(), flyer(), play() } */
export function handleTap(px, py, ui) {
  const { world } = G;

  // 1) 업그레이드 배지
  const up = G.upgradeBadge();
  if (up && Math.hypot(px - BADGE[up].x, py - BADGE[up].y) < 32) { sfx.tap(); return ui.upgrade(up); }

  // 희귀 손님 초대 전단지
  if (world.flyer > 0 && Math.abs(px - FLYER.x) < 60 && py > FLYER.y - 66 && py < FLYER.y + 14) { sfx.tap(); return ui.flyer(); }

  // 안전 여백에 맞춰 위치가 바뀌는 팻말은 그리는 곳에서 탭한다.
  if (Math.abs(px - townSignX()) <= 55 && Math.abs(py - townSignY(S.tower)) <= 32) { sfx.tap(); return ui.town(); }
  if (!S.tower && G.towerSpot() && Math.abs(px - towerSignX()) <= 72 && Math.abs(py - TOWER_SIGN_Y) <= 60) {
    sfx.tap(); return ui.tower();
  }
  if (Math.abs(px - COUNTER_SIGN.x) <= 63 && Math.abs(py - COUNTER_SIGN.y) <= 30) {
    world.pulse.counter = .25; sfx.tap(); return ui.upgrade('counter');
  }
  // 2) 먼지 (치우기)
  const dust = world.dust.find((d) => Math.hypot(px - d.x, py - (d.y - 6)) < 36);
  if (dust) return void G.cleanDust(dust);

  // 3) 내 고양이 → 육성 화면
  if (onActor(px, py, world.cat, world.cat.state === 'nap' ? 128 : world.cat.gift > 0 || world.cat.play > 0 ? 250 : 190, 70)) {
    if (G.collectGift()) return;
    if (G.takePlay()) return ui.play();
    G.tapActor(world.cat); sfx.meow();
    return ui.catRoom();
  }

  // 4) 직원 / 손님 (가벼운 리액션)
  for (const a of Object.values(world.staff)) {
    if (onActor(px, py, a, 150, 58)) {
      G.tapActor(a);
      G.say(a, { milk: '재료는 맡겨줘!', calico: '어서 오세요~', choco: '갓 구운 빵이야!' }[a.id]);
      return ui.staff(a.id);
    }
  }
  for (const a of Object.values(world.helpers)) {
    if (onActor(px, py, a, 138, 54)) { G.tapActor(a); G.say(a, '오늘도 화이팅!'); G.fxHearts(a.x, a.y - 120, 1); return; }
  }
  for (const c of [...world.customers].sort((a, b) => b.y - a.y)) {
    if (onActor(px, py, c, 138, 54)) return void G.greetCustomer(c);
  }

  // 5) 꾸미기 자리 (가구가 있거나, 지금 놓을 수 있는 빈자리)
  const hint = decorHintSlot();
  // 640 가로에서 그림 중심을 기준으로 44×44px를 보장한다. 가구 자체의 탭 영역도 보존한다.
  if (hint) {
    const point = decorHintCenter(hint);
    if (Math.abs(px - point.x) <= 44 && Math.abs(py - point.y) <= 44) {
      sfx.tap();
      return ui.decor(hint);
    }
  }
  for (const [slot, p] of Object.entries(DECOR_POS)) {
    const [hw, up, down] = DECOR_HIT[slot] || [p.h * 0.6, p.h, 6]; // 파스텔 스티커 꾸미기: 그림 키(h)로
    const owned = Object.keys(S.decor).some((id) => id.startsWith(slot));
    if (!owned && slot !== hint) continue;
    if (Math.abs(px - p.x) < Math.max(hw, 30) && py > p.y - Math.max(up, 30) && py < p.y + Math.max(down, 10)) { sfx.tap(); return ui.decor(slot); }
  }

  // 6) 설비
  if (inRect(px, py, ST.tower) && G.towerSpot()) return S.tower ? G.tapTower() : (sfx.tap(), ui.tower());
  // 실내 그림의 벽돌 오븐은 팻말 위까지 이어진다. 진열대·직원 모집 버튼은 침범하지 않는다.
  if (inRect(px, py, ST.oven) || (Math.abs(px - ST.oven.x) < 100 && py > 198 && py <= ST.oven.y - ST.oven.h)) { world.pulse.oven = 0.2; sfx.tap(); return ui.rush(); }
  if (inRect(px, py, ST.shelf)) {
    const row = py < 345 ? 0 : 1;
    const col = Math.max(0, Math.min(2, Math.round((px - ST.shelf.x) / 122) + 1));
    const bread = BREADS[row * 3 + col];
    sfx.tap();
    if (!S.breads[bread.id].unlocked) return ui.unlock(bread);
    world.pulse.shelf = 0.2;
    return ui.upgrade('shelf');
  }
  if (inRect(px, py, ST.counter, 10) || (Math.abs(px - ST.counter.x) < 95 && py > 335 && py <= ST.counter.y - ST.counter.h)) { world.pulse.counter = 0.25; sfx.tap(); return ui.upgrade('counter'); }
  if (inRect(px, py, ST.pantry)) { world.pulse.pantry = 0.25; sfx.tap(); return ui.upgrade('pantry'); }
  if (inRect(px, py, ST.door)) { sfx.tap(); return ui.town(); } // 문(OPEN)을 열고 마을로 — 가게 확장은 오른쪽 위 '확장' 버튼 · 메뉴 · 마을 '확장 예정지' 에서
  const b = ST.board;
  if (Math.abs(px - b.x) < b.w / 2 + 8 && Math.abs(py - b.y) < b.h / 2 + 8) { world.pulse.board = 0.25; sfx.tap(); return ui.hire(); }
}
