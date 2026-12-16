// 진입점. 화면 흐름: 로딩 → 타이틀 → (첫 실행) 이름 짓기 → 베이커리 씬 (+오프라인 보상)
import { S, loadState, saveState } from './core/state.js';
import { VIEW } from './game/layout.js';
import { loadArt, composeMyCat } from './game/art.js';
import * as G from './game/world.js';
import { render, fmt } from './game/render.js';
import { handleTap } from './game/input.js';
import * as UI from './ui/ui.js';
import { $ } from './ui/dom.js';
import { OFFLINE_MIN_SEC, OFFLINE_POPUP_SEC } from './core/idle.js';
import { routeAway } from './core/offline_reward.js';
import { onLifecycle } from './platform/native.js';
import { initProps3D, updateProps3D } from './game/props3d.js';
import { inPhotoMode, exitPhoto } from './ui/photo.js';
import * as Meta from './game/meta.js';
const { tickMeta } = Meta;
import * as Online from './game/online.js';
import { fitStage, idle, clientPoint } from './platform/viewport.js';
import { openTown, closeTown, townBack, townOpen, townState, townSizes, townLook, townBare, texList } from './ui/town.js';
import { tickRival, initInbound } from './ui/rival_ui.js';

const stage = $('#stage'), canvas = $('#scene'), ctx = canvas.getContext('2d');
let scale = 1, ratio = 1, running = false;

function fit() {
  scale = fitStage(stage);
  ratio = Math.max(1, Math.min(2, Math.round(scale * (devicePixelRatio || 1) * 4) / 4));
  canvas.width = Math.round(VIEW.w * ratio);
  canvas.height = Math.round(VIEW.h * ratio);
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 200));

canvas.addEventListener('pointerdown', (e) => {
  if (!running || inPhotoMode()) return; // 사진 모드에서는 photo.js 가 제스처를 처리
  if (UI.closeLive()) return; // 열려 있는 말풍선은 바깥 탭으로 닫기만
  const p = clientPoint(canvas, e.clientX, e.clientY);
  handleTap(p.x * VIEW.w - VIEW.ox, p.y * VIEW.h - VIEW.oy, {
    upgrade: UI.openUpgrade, rush: UI.openOvenRush, decor: UI.openDecor, unlock: UI.openUnlock, hire: UI.openHire, catRoom: UI.openCatRoom,
    staff: UI.openStaff, tower: UI.openTower, town: () => openTown('door'), play: UI.playBubble, flyer: UI.openFlyer,
  });
});

let last = 0, saveT = 0;
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); // rAF 시각이 시작 시각보다 살짝 이를 수 있다
  last = now;
  if (!G.world.paused) { G.update(dt); updateProps3D(dt); }
  G.world.hintHidden = UI.isOpen();
  if (!townOpen()) { render(ctx, ratio); UI.updateHud(); } // 마을이 화면을 덮는 동안 베이커리는 그리지 않는다
  if ((saveT += dt) > 5) { saveT = 0; tickRival(); saveState(); Online.syncNow(); }
  requestAnimationFrame(frame);
}

function settleAway() {
  const reward = G.applyOffline();
  const notice = routeAway(S, reward, Date.now(), !!$('#offline-claim'));
  saveState();
  if (notice) UI.showOffline(notice);
  // 짧은 복귀는 소리와 창 없이 지급한다. 적립액만 기존 알림 줄에 남긴다.
  else if (reward.gold > 0 && reward.sec < OFFLINE_POPUP_SEC)
    UI.toast(`잠깐 비운 사이에도 손님이 왔어요 · ${fmt(reward.gold)} 골드`);
}

function startGame() {
  G.initWorld();
  tickMeta();
  composeMyCat(S.cat.accessory, S.cat.coat);
  settleAway();
  running = true;
  $('#hud').hidden = false;
  last = performance.now();
  requestAnimationFrame(frame);
}

// 앱이 백그라운드로 가면 저장, 돌아오면 오프라인 보상 계산. 안드로이드 뒤로 가기는 열린 창부터 닫는다.
onLifecycle({
  onPause: () => { if (running) { saveState(); Online.syncNow(true); } },
  onResume: () => {
    if (!running) return;
    if (Date.now() - S.lastSeen >= OFFLINE_MIN_SEC * 1000) {
      settleAway();
    }
    last = performance.now();
    saveState();
  },
  onBack: () => goBack(),
});
/** 뒤로(안드로이드 뒤로 · 웹 Esc): 사진 모드 → 열린 창 → 마을 안에서 한 단계씩(ui/town.js townBack) */
function goBack() {
  if (inPhotoMode()) { exitPhoto(); return true; }
  if (UI.closeLive()) return true;
  return townBack();
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.repeat) goBack(); });

// 타이틀이 실제 표시된 뒤 첫 유휴 시간 또는 조작 시점에만 호출된다.
export async function prepareGame(openedAt = Date.now()) {
  fit();
  loadState(openedAt);
  initInbound(location.href, openedAt);
  idle(() => Online.initOnline());
  // 타이틀 표시 뒤 가게 소품만 준비한다. 이름 입력은 기다리지 않고 시작한다.
  const props = initProps3D();
  await Promise.all([loadArt(), document.fonts.load('20px Jua').catch(() => {})]);
  composeMyCat(S.cat.accessory || 'none', S.cat.coat);
  UI.initHud();
  await props;
  performance.mark('bakery-ready');
}

export async function enterBakery(title, ready) {
  title.inert = true;
  if (!S.cat.name) {
    title.dataset.busy = '1';
    title.querySelector('.title-start').hidden = true;
    S.cat.name = await UI.askName('', ready);
    S.lastSeen = Date.now(); // 이름을 정하기 전 대기 시간은 부재 수입이 아니다.
  }
  await ready;
  title.remove();
  startGame();
}

// 디버그/자동 테스트용 핸들 (Safari/Chrome 원격 인스펙터에서 __game.S.gold += 1000 등)
window.__game = { get S() { return S; }, G, UI, Meta, Online, Town: { openTown, closeTown, townBack, townState, townSizes, townLook, townBare, texList } };
