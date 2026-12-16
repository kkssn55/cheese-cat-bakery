// 진입점. 화면 흐름: 로딩 → 타이틀 → (첫 실행) 이름 짓기 → 베이커리 씬 (+오프라인 보상)
import { S, loadState, saveState } from './core/state.js';
import { W, H, VIEW, HUD_GOLD } from './game/layout.js';
import { loadArt, composeMyCat } from './game/art.js';
import * as G from './game/world.js';
import { render } from './game/render.js';
import { handleTap } from './game/input.js';
import * as UI from './ui/ui.js';
import { $ } from './ui/dom.js';
import { OFFLINE_MIN_SEC } from './core/rules.js';
import { OFFLINE_POPUP_SEC } from './core/idle.js';
import { fmt } from './game/render.js';
import { sfx } from './core/sfx.js';
import { initNative, hideSplash, onLifecycle, safeInsets } from './platform/native.js';
import { initProps3D, updateProps3D } from './game/props3d.js';
import { inPhotoMode, exitPhoto } from './ui/photo.js';
import * as Meta from './game/meta.js';
const { tickMeta } = Meta;
import * as Online from './game/online.js';
import { mountIntro } from './ui/intro.js';
import { openTown, closeTown, townBack, townOpen, townState, townSizes, townLook, townBare, texList } from './ui/town.js';
import { tickRival, initInbound } from './ui/rival_ui.js';

const stage = $('#stage'), canvas = $('#scene'), ctx = canvas.getContext('2d');
let scale = 1, ratio = 1, running = false;

// 풀스크린: 스테이지는 화면 전체(노치 · 홈 인디케이터 아래까지)를 덮고 배경이 끝까지 그려진다.
// 16:9 게임 영역은 잘리지 않게 가운데에 맞추고, HUD · 버튼만 세이프 에어리어 안쪽에 둔다(style.css 의 --sl 등).
function fit() {
  const s = safeInsets();
  scale = Math.min(innerWidth / W, innerHeight / H);
  VIEW.w = innerWidth / scale; VIEW.h = innerHeight / scale;
  VIEW.ox = (VIEW.w - W) / 2; VIEW.oy = (VIEW.h - H) / 2; VIEW.sb = s.b / scale; VIEW.sl = s.l / scale; VIEW.sr = s.r / scale;
  const st = stage.style;
  st.width = VIEW.w + 'px'; st.height = VIEW.h + 'px';
  st.transform = `scale(${scale})`;
  const set = (k, v) => st.setProperty(k, v + 'px');
  set('--ox', VIEW.ox); set('--oy', VIEW.oy);
  set('--sl', s.l / scale); set('--sr', s.r / scale); set('--st', s.t / scale); set('--sb', s.b / scale);
  HUD_GOLD.x = -VIEW.ox + s.l / scale + 60; HUD_GOLD.y = -VIEW.oy + s.t / scale + 38;
  ratio = Math.max(1, Math.min(2, Math.round(scale * (devicePixelRatio || 1) * 4) / 4));
  canvas.width = Math.round(VIEW.w * ratio);
  canvas.height = Math.round(VIEW.h * ratio);
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 200));

canvas.addEventListener('pointerdown', (e) => {
  if (!running || inPhotoMode()) return; // 사진 모드에서는 photo.js 가 제스처를 처리
  if (UI.closeLive()) return; // 열려 있는 말풍선은 바깥 탭으로 닫기만
  const r = canvas.getBoundingClientRect();
  handleTap(((e.clientX - r.left) / r.width) * VIEW.w - VIEW.ox, ((e.clientY - r.top) / r.height) * VIEW.h - VIEW.oy, {
    upgrade: UI.openUpgrade, rush: UI.openOvenRush, decor: UI.openDecor, unlock: UI.openUnlock, hire: UI.openHire, catRoom: UI.openCatRoom,
    staff: UI.openStaff, tower: UI.openTower, town: () => openTown('door'), play: UI.playBubble, flyer: UI.openFlyer,
  });
});

let last = 0, saveT = 0, nudgeT = 0;
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); // rAF 시각이 시작 시각보다 살짝 이를 수 있다
  last = now;
  if (!G.world.paused) { G.update(dt); updateProps3D(dt); }
  G.world.hintHidden = UI.isOpen();
  if (!townOpen()) { render(ctx, ratio); UI.updateHud(); } // 마을이 화면을 덮는 동안 베이커리는 그리지 않는다
  if ((saveT += dt) > 5) { saveT = 0; tickRival(); saveState(); Online.syncNow(); if (++nudgeT % 12 === 0) UI.maybeNudgeLogin(UI.isOpen); }
  requestAnimationFrame(frame);
}

function startGame() {
  G.initWorld();
  tickMeta();
  composeMyCat(S.cat.accessory, S.cat.coat);
  const off = G.applyOffline();
  running = true;
  $('#hud').hidden = false;
  last = performance.now();
  requestAnimationFrame(frame);
  offlineReward(off);
  saveState();
}

/** 오프라인 보상: 30분(OFFLINE_POPUP_SEC) 이상이면 '다녀오셨어요!' 창(받기 · 광고 2배), 그보다 짧으면 창 없이 바로 넣고 알림 한 줄 */
function offlineReward(off) {
  if (!(off.gold > 0)) return;
  if (off.sec >= OFFLINE_POPUP_SEC) return UI.showOffline(off);
  S.gold += off.gold; S.stats.earned += off.gold;
  sfx.coin();
  UI.toast(`잠깐 비운 사이에도 손님이 왔어요 · ${fmt(off.gold)} 골드`);
}

// 앱이 백그라운드로 가면 저장, 돌아오면 오프라인 보상 계산. 안드로이드 뒤로 가기는 열린 창부터 닫는다.
onLifecycle({
  onPause: () => { if (running) { saveState(); Online.syncNow(true); } },
  onResume: () => {
    if (!running) return;
    if (Date.now() - S.lastSeen >= OFFLINE_MIN_SEC * 1000) {
      offlineReward(G.applyOffline());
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

async function boot() {
  initNative();
  fit();
  loadState();
  initInbound(); // 공유 카드 링크 · 딥링크로 들어온 첫 경로(기기 안에만) · 새로 시작한 사람 환영 장식
  await Promise.all([loadArt(), document.fonts.load('20px Jua').catch(() => {})]);
  // 3D 소품(GLB, 실패해도 2D 로 진행): 타이틀을 막지 않고 뒤에서 읽는다(12-16 QA 콜드 스타트). 가게에 들어가기 직전에 기다린다
  const props3d = initProps3D();
  Online.initOnline(); // Firebase(게스트 계정 · 원격 설정). 기다리지 않는다: 오프라인이어도 게임은 시작
  UI.initHud();
  $('#loading').remove();
  const title = $('#title');
  composeMyCat(S.cat.accessory || 'none', S.cat.coat);
  const intro = mountIntro(title.querySelector('.title-art'), 'assets/img/keyart.jpg'); // 인트로 무대(2.5D, 모델이 있으면 3D)
  title.hidden = false;
  hideSplash();
  title.addEventListener('pointerdown', async () => {
    if (title.dataset.busy) return;
    title.dataset.busy = '1';
    if (!S.cat.name) S.cat.name = await UI.askName();
    await props3d; // 가게 첫 화면은 3D 소품이 다 구워진 뒤에 그린다(보통 이름을 적는 동안 끝난다)
    intro.then((s) => s.stop());
    title.remove();
    startGame();
  });
}
boot().catch((e) => { console.error(e); $('#loading').textContent = '불러오기에 실패했어요 :( 새로고침 해주세요'; });

// 디버그/자동 테스트용 핸들 (Safari/Chrome 원격 인스펙터에서 __game.S.gold += 1000 등)
window.__game = { get S() { return S; }, G, UI, Meta, Online, Town: { openTown, closeTown, townBack, townState, townSizes, townLook, townBare, texList } };
