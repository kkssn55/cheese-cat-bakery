// Capacitor 브리지 감지. 웹 브라우저에서는 전부 no-op.
export const isNative = () => !!window.Capacitor?.isNativePlatform?.();
export const plugin = (name) => window.Capacitor?.Plugins?.[name] || null;

export async function lockLandscape() {
  try { await screen.orientation?.lock?.('landscape'); } catch { /* 브라우저는 대부분 거부함. 네이티브는 매니페스트/Info.plist 로 고정 */ }
}
