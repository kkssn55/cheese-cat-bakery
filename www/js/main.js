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
import { lockLandscape } from './platform/native.js';
import { initProps3D, updateProps3D } from './game/props3d.js';
import { inPhotoMode } from './ui/photo.js';

const stage = $('#stage'), canvas = $('#scene'), ctx = canvas.getContext('2d');
let scale = 1, ratio = 1, running = false;

// 16:9 스테이지를 화면에 맞춰 레터박스로 축소/확대
function fit() {
  scale = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${(innerHeight - H * scale) / 2}px) scale(${scale})`;
  ratio = Math.max(1, Math.min(2, Math.round(scale * (devicePixelRatio || 1) * 4) / 4));
  canvas.width = Math.round(W * ratio);
  canvas.height = Math.round(H * ratio);
  document.body.classList.toggle('portrait', innerHeight > innerWidth * 1.1);
}
addEventListener('resize', fit);

canvas.addEventListener('pointerdown', (e) => {
  if (!running || inPhotoMode()) return; // 사진 모드에서는 photo.js 가 제스처를 처리
  if (UI.closeLive()) return; // 열려 있는 말풍선은 바깥 탭으로 닫기만
  const r = canvas.getBoundingClientRect();
  handleTap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H, {
    upgrade: UI.openUpgrade, bakeMenu: UI.openBakeMenu, unlock: UI.openUnlock, hire: UI.openHire, catRoom: UI.openCatRoom,
    staff: UI.openStaff, tower: UI.openTower,
  });
});

let last = 0, saveT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!G.world.paused) { G.update(dt); updateProps3D(dt); }
  G.world.hintHidden = UI.isOpen();
  render(ctx, canvas.width / W);
  UI.updateHud();
  if ((saveT += dt) > 5) { saveT = 0; saveState(); }
  requestAnimationFrame(frame);
}

function startGame() {
  G.initWorld();
  composeMyCat(S.cat.accessory);
  const off = G.applyOffline();
  running = true;
  $('#hud').hidden = false;
  last = performance.now();
  requestAnimationFrame(frame);
  if (off.gold > 0) UI.showOffline(off);
  saveState();
}

// 백그라운드로 가면 저장, 돌아오면 오프라인 보상 계산
document.addEventListener('visibilitychange', () => {
  if (!running) return;
  if (document.hidden) return saveState();
  if (Date.now() - S.lastSeen >= OFFLINE_MIN_SEC * 1000) {
    const off = G.applyOffline();
    if (off.gold > 0) UI.showOffline(off);
  }
  saveState();
});
addEventListener('pagehide', () => running && saveState());

async function boot() {
  fit();
  loadState();
  await Promise.all([loadArt(), document.fonts.load('20px Jua').catch(() => {})]);
  await initProps3D(); // 3D 소품(GLB). 실패해도 2D 로 진행
  UI.initHud();
  $('#loading').remove();
  const title = $('#title');
  title.hidden = false;
  title.addEventListener('pointerdown', async () => {
    if (title.dataset.busy) return;
    title.dataset.busy = '1';
    lockLandscape();
    if (!S.cat.name) S.cat.name = await UI.askName();
    title.remove();
    startGame();
  });
}
boot().catch((e) => { console.error(e); $('#loading').textContent = '불러오기에 실패했어요 :( 새로고침 해주세요'; });

// 디버그/테스트용 (콘솔에서 __game.S.gold += 1000 등)
window.__game = { get S() { return S; }, G, UI };
