// 진입점. 화면 흐름: 로딩 → 타이틀 → (첫 실행) 이름 짓기 → 베이커리 씬 (+오프라인 보상)
import { S, loadState, saveState } from './core/state.js';
import { W, H } from './game/layout.js';
import { loadArt, composeMyCat } from './game/art.js';
import * as G from './game/world.js';
import { render } from './game/render.js';
import { handleTap } from './game/input.js';
import * as UI from './ui/ui.js';
import { $ } from './ui/dom.js';
import { OFFLINE_MIN_SEC } from './core/rules.js';
import { initNative, hideSplash, onLifecycle, safeInsets } from './platform/native.js';
import { initProps3D, updateProps3D } from './game/props3d.js';
import { inPhotoMode, exitPhoto } from './ui/photo.js';
import * as Meta from './game/meta.js';
const { tickMeta } = Meta;
import * as Online from './game/online.js';

const stage = $('#stage'), canvas = $('#scene'), ctx = canvas.getContext('2d');
let scale = 1, ratio = 1, running = false;

// 16:9 스테이지를 세이프 에어리어(노치·홈 인디케이터 제외) 안에 맞춘다. 남는 여백은 #backdrop 이 채운다.
function fit() {
  const s = safeInsets(), aw = innerWidth - s.l - s.r, ah = innerHeight - s.t - s.b;
  scale = Math.min(aw / W, ah / H);
  stage.style.transform = `translate(${s.l + (aw - W * scale) / 2}px, ${s.t + (ah - H * scale) / 2}px) scale(${scale})`;
  ratio = Math.max(1, Math.min(2, Math.round(scale * (devicePixelRatio || 1) * 4) / 4));
  canvas.width = Math.round(W * ratio);
  canvas.height = Math.round(H * ratio);
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 200));

canvas.addEventListener('pointerdown', (e) => {
  if (!running || inPhotoMode()) return; // 사진 모드에서는 photo.js 가 제스처를 처리
  if (UI.closeLive()) return; // 열려 있는 말풍선은 바깥 탭으로 닫기만
  const r = canvas.getBoundingClientRect();
  handleTap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H, {
    upgrade: UI.openUpgrade, bakeMenu: UI.openBakeMenu, unlock: UI.openUnlock, hire: UI.openHire, catRoom: UI.openCatRoom,
    staff: UI.openStaff, tower: UI.openTower, expand: UI.openExpand,
  });
});

let last = 0, saveT = 0, nudgeT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!G.world.paused) { G.update(dt); updateProps3D(dt); }
  G.world.hintHidden = UI.isOpen();
  render(ctx, canvas.width / W);
  UI.updateHud();
  if ((saveT += dt) > 5) { saveT = 0; saveState(); Online.syncNow(); if (++nudgeT % 12 === 0) UI.maybeNudgeLogin(UI.isOpen); }
  requestAnimationFrame(frame);
}

function startGame() {
  G.initWorld();
  tickMeta();
  composeMyCat(S.cat.accessory);
  const off = G.applyOffline();
  running = true;
  $('#hud').hidden = false;
  last = performance.now();
  requestAnimationFrame(frame);
  if (off.gold > 0) UI.showOffline(off);
  saveState();
}

// 앱이 백그라운드로 가면 저장, 돌아오면 오프라인 보상 계산. 안드로이드 뒤로 가기는 열린 창부터 닫는다.
onLifecycle({
  onPause: () => { if (running) { saveState(); Online.syncNow(true); } },
  onResume: () => {
    if (!running) return;
    if (Date.now() - S.lastSeen >= OFFLINE_MIN_SEC * 1000) {
      const off = G.applyOffline();
      if (off.gold > 0) UI.showOffline(off);
    }
    last = performance.now();
    saveState();
  },
  onBack: () => {
    if (inPhotoMode()) { exitPhoto(); return true; }
    return UI.closeLive();
  },
});

async function boot() {
  initNative();
  fit();
  loadState();
  await Promise.all([loadArt(), document.fonts.load('20px Jua').catch(() => {})]);
  await initProps3D(); // 3D 소품(GLB). 실패해도 2D 로 진행
  Online.initOnline(); // Firebase(게스트 계정 · 원격 설정). 기다리지 않는다: 오프라인이어도 게임은 시작
  UI.initHud();
  $('#loading').remove();
  const title = $('#title');
  title.hidden = false;
  hideSplash();
  title.addEventListener('pointerdown', async () => {
    if (title.dataset.busy) return;
    title.dataset.busy = '1';
    if (!S.cat.name) S.cat.name = await UI.askName();
    title.remove();
    startGame();
  });
}
boot().catch((e) => { console.error(e); $('#loading').textContent = '불러오기에 실패했어요 :( 새로고침 해주세요'; });

// 디버그/자동 테스트용 핸들 (Safari/Chrome 원격 인스펙터에서 __game.S.gold += 1000 등)
window.__game = { get S() { return S; }, G, UI, Meta, Online };
