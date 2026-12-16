// 시작 버튼, 한글 로고, 이달 배경이 준비되면 바로 입력을 받는다.
// 이름/세이브와 게임 모듈은 첫 화면을 그린 뒤에만 불러온다.
import { initNative, hideSplash } from './platform/native.js';
import { fitStage, idle } from './platform/viewport.js';
import { prepareTitle } from './ui/title.js';

const stage = document.getElementById('stage'), title = document.getElementById('title');
const start = title.querySelector('.title-start');
const openedAt = Date.now();
let game, ready, intro, entering = false, errorShown = false;
const loader = new AbortController(), greeting = new AbortController();
function animate(host, season, signal) {
  if (host && season && !signal.aborted) {
    import('./ui/greeting.js').then(m => m.mountGreeting(host, season, signal))
      .catch(() => {}); // 네트워크가 끊겨도 원래의 정지 그림과 시작 단추가 남는다.
  }
}
const fit = () => fitStage(stage);
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

function prepare() {
  return game ??= import('./main.js').then(mod => {
    removeEventListener('resize', fit);
    ready = mod.prepareGame(openedAt);
    ready.catch(failed);
    return mod;
  });
}

function failed(error) {
  if (errorShown) return;
  errorShown = entering = true;
  loader.abort(); greeting.abort();
  console.error(error);
  const loading = document.getElementById('loading');
  loading?.remove();
  hideSplash();
  title.hidden = false;
  title.inert = false;
  delete title.dataset.busy;
  start.hidden = false;
  start.textContent = '다시 열기';
  start.onclick = () => location.reload();
}

async function enter() {
  if (entering) return;
  entering = true;
  greeting.abort();
  start.textContent = '문 여는 중…';
  start.setAttribute('aria-busy', 'true');
  try {
    const { enterBakery } = await prepare();
    intro?.stop();
    await enterBakery(title, ready);
  } catch (err) { failed(err); }
}

async function reveal() {
  initNative();
  fit();
  animate(document.querySelector('#loading .ld-runner'), 'loading', loader.signal);
  addEventListener('resize', fit);
  const host = title.querySelector('.title-art');
  // 선택형 컷씬을 사용하는 별도 빌드에서만 무대와 모델 로더를 요청한다.
  if (host) {
    await prepare();
    await ready;
    const { mountIntro } = await import('./ui/intro.js');
    intro = await mountIntro(host, 'assets/img/keyart.jpg');
  } else prepareTitle(title);
  const art = title.querySelector('.title-bg');
  const bg = new Image(), button = new Image();
  const source = el => getComputedStyle(el).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
  bg.src = source(art);
  button.src = source(start);
  await Promise.all([
    bg.decode().catch(async () => {
      bg.src = 'assets/img/ui/title_kv.webp';
      await bg.decode();
      art.style.backgroundImage = 'url("' + bg.src + '")';
    }),
    button.decode(), title.querySelector('.title-logo').decode(),
    document.fonts.load('20px JuaTitle').catch(() => {}),
  ]);
  fit();
  title.addEventListener('pointerdown', enter);
  start.addEventListener('click', enter);
  title.hidden = false;
  loader.abort();
  document.getElementById('loading').remove();
  hideSplash();
  // 화면에 그리기 전 미리 가져온 게임 리소스가 첫 프레임과 경쟁하지 않게 한다.
  await nextFrame();
  await nextFrame();
  performance.mark('bakery-title');
  if (!host) animate(art, bg.src.match(/\/title_(\w+)\.webp/)?.[1], greeting.signal);
  idle(() => prepare().catch(failed));
}
reveal().catch(failed);
