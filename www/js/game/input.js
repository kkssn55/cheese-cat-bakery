// 씬 탭 처리: 논리 좌표(1280x720)로 들어온 탭을 오브젝트/캐릭터에 연결한다.
import { S } from '../core/state.js';
import { BREADS } from '../data/breads.js';
import { ST, BADGE, FLYER, BIN_ROWS, CUST_H, slotPos, ovenSlotPos } from './layout.js';
import { INGREDIENTS } from '../data/breads.js';
import * as R from '../core/rules.js';
import * as G from './world.js';
import { sfx } from '../core/sfx.js';

const inRect = (px, py, st, pad = 0) =>
  px > st.x - st.w / 2 - pad && px < st.x + st.w / 2 + pad && py > st.y - st.h - pad && py < st.y + pad;
const onActor = (px, py, a, hgt, half) => Math.abs(px - a.x) < half && py > a.y - hgt && py < a.y + 8;

/** ui: { upgrade(st), bakeMenu(), unlock(bread), hire(), catRoom(), staff(id), tower() } */
export function handleTap(px, py, ui) {
  const { world } = G;

  // 1) 업그레이드 배지
  for (const st of Object.keys(BADGE)) {
    if (S.gold >= R.upgradeCost(S, st) && S.stations[st] < R.stationCap(S) && Math.hypot(px - BADGE[st].x, py - BADGE[st].y) < 32) { sfx.tap(); return ui.upgrade(st); }
  }

  // 희귀 손님 초대 전단지
  if (world.flyer > 0 && Math.abs(px - FLYER.x) < 60 && py > FLYER.y - 66 && py < FLYER.y + 14) { sfx.tap(); return ui.flyer(); }

  // 2) 계산 대기 중인 맨 앞 손님
  const front = world.queue[0];
  if (front?.ready && onActor(px, py, front, CUST_H + 60, 60)) return void G.checkoutFront();

  // 3) 내 고양이 → 육성 화면
  if (onActor(px, py, world.cat, world.cat.state === 'nap' ? 128 : world.cat.gift > 0 || world.cat.play > 0 ? 250 : 190, 70)) {
    if (G.collectGift()) return;
    if (G.takePlay()) return ui.play();
    G.tapActor(world.cat); sfx.meow();
    return ui.catRoom();
  }

  // 4) 오븐 위 말풍선
  const n = S.ovenSlots.length;
  for (let i = 0; i < n; i++) {
    const p = ovenSlotPos(i, n);
    if (Math.hypot(px - p.x, py - p.y) < 38) return tapOven(ui);
  }

  // 5) 직원 / 손님 (가벼운 리액션)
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
    if (onActor(px, py, c, CUST_H, 50)) return void G.greetCustomer(c); // 인사
  }

  // 6) 설비
  if (inRect(px, py, ST.tower) && G.towerSpot()) return S.tower ? G.tapTower() : (sfx.tap(), ui.tower());
  if (inRect(px, py, ST.counter, 10)) { if (!G.checkoutFront()) { world.pulse.counter = 0.25; sfx.tap(); } return; }
  if (inRect(px, py, ST.pantry)) { // 가장 가까운 재료 칸
    const i = BIN_ROWS.reduce((best, ry, k) => (Math.abs(py - (ry - 30)) < Math.abs(py - (BIN_ROWS[best] - 30)) ? k : best), 0);
    if (!R.usedIngredients(S).includes(INGREDIENTS[i].id)) return;
    return G.tapPantry(INGREDIENTS[i].id);
  }
  if (inRect(px, py, ST.oven)) return tapOven(ui);
  if (inRect(px, py, ST.shelf)) {
    const row = py < 345 ? 0 : 1;
    const col = Math.max(0, Math.min(2, Math.round((px - ST.shelf.x) / 122) + 1));
    const bread = BREADS[row * 3 + col];
    sfx.tap();
    if (!S.breads[bread.id].unlocked) return ui.unlock(bread);
    return void G.quickBake(bread.id); // 진열대의 빵을 톡: 그 빵을 바로 굽는다
  }
  if (inRect(px, py, ST.door)) { sfx.tap(); return ui.expand(); }
  const b = ST.board;
  if (Math.abs(px - b.x) < b.w / 2 + 8 && Math.abs(py - b.y) < b.h / 2 + 8) { world.pulse.board = 0.25; sfx.tap(); return ui.hire(); }
}

function tapOven(ui) {
  if (G.collectOven()) return;
  sfx.tap();
  G.world.pulse.oven = 0.2;
  ui.bakeMenu();
}
