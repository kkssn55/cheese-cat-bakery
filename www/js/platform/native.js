// 네이티브(Capacitor) 브리지. 앱은 iOS/Android 로 배포되며, 브라우저 실행은 개발용 미리보기다.
// 빌드 도구 없이 쓰기 위해 플러그인은 window.Capacitor.Plugins 로 접근한다.
export const isNative = () => !!window.Capacitor?.isNativePlatform?.();
export const platform = () => window.Capacitor?.getPlatform?.() || 'web';
export const plugin = (name) => (isNative() ? window.Capacitor.Plugins?.[name] : null) || null;

const quiet = (p) => Promise.resolve(p).catch(() => {});

// 분할 로딩 중에는 카드 주소를 잠깐만 메모리에 두고, 저장을 읽은 뒤 도착 순서와 수신 시각으로 처리한다.
// 디스크나 서버로 URL을 넘기지 않는다. 검증·중복 방지는 receiveCard 한 곳에서 처리한다.
const earlyLinks = [];
let linkHandler, linkApp;
function listenLinks() {
  const app = plugin('App');
  if (!app || linkApp) return;
  linkApp = app;
  const receive = event => {
    const url = event?.url;
    if (typeof url !== 'string' || !url || url.length > 2048) return;
    const at = Date.now();
    if (linkHandler) linkHandler(url, at);
    else if (earlyLinks.length < 8) earlyLinks.push([url, at]);
  };
  quiet(app.addListener?.('appUrlOpen', receive));
  if (app.getLaunchUrl) quiet(Promise.resolve().then(() => app.getLaunchUrl()).then(receive));
}
export function onLaunchLink(handler) {
  linkHandler = handler;
  listenLinks();
  for (const [url, at] of earlyLinks.splice(0)) handler(url, at);
}

/** 부팅 직후: 상태바 숨김 */
export function initNative() {
  listenLinks();
  quiet(plugin('StatusBar')?.hide());
}

/** 첫 화면이 준비되면 스플래시를 내린다 */
export function hideSplash() {
  quiet(plugin('SplashScreen')?.hide({ fadeOutDuration: 250 }));
}

/**
 * 앱 생명주기. 네이티브는 App 플러그인, 개발용 브라우저는 visibilitychange 로 같은 콜백을 부른다.
 * onBack: 안드로이드 뒤로 가기. true 를 반환하면 처리된 것으로 보고, 아니면 앱을 백그라운드로 보낸다.
 */
export function onLifecycle({ onPause, onResume, onBack }) {
  const App = plugin('App');
  if (App) {
    App.addListener('pause', onPause);
    App.addListener('resume', onResume);
    App.addListener('backButton', () => { if (!onBack()) quiet(App.minimizeApp()); });
  } else {
    document.addEventListener('visibilitychange', () => (document.hidden ? onPause() : onResume()));
  }
  addEventListener('pagehide', onPause);
}

export function haptic(style = 'LIGHT') {
  quiet(plugin('Haptics')?.impact({ style }));
}

/** 그림 dataURL 을 기기 공유 시트로 내보낸다 (사진 보관함 저장 포함). text 를 주면 글도 함께(X · 쓰레드 글쓰기 창에 들어간다). 개발용 브라우저에서는 다운로드. */
export async function shareImage(dataUrl, fileName, text = '') {
  const Filesystem = plugin('Filesystem'), Share = plugin('Share');
  if (Filesystem && Share) {
    const { uri } = await Filesystem.writeFile({ path: fileName, data: dataUrl.split(',')[1], directory: 'CACHE' });
    await quiet(Share.share({ title: '치즈냥 베이커리', ...(text ? { text } : {}), files: [uri] }));
    return;
  }
  const a = document.createElement('a');
  a.href = dataUrl; a.download = fileName; a.click();
}

/** 세이프 에어리어(노치/홈 인디케이터) 여백(px) */
export function safeInsets() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => parseFloat(cs.getPropertyValue(n)) || 0;
  return { l: v('--sal'), r: v('--sar'), t: v('--sat'), b: v('--sab') };
}
