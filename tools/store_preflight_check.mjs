// 스토어 출시 사전 프리플라이트 자동 점검 (오프라인 · 가짜 키 없음)
// 번들 ID 일치, Android targetSdk>=36 & sensorLandscape, iOS 가로형 고정,
// 디버그 플래그 미활성, 가짜 시크릿 미혼입, 필수 라이선스/폰트 파일 존재를 검증한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EXPECTED_ID = 'com.studioashbell.cheesecatbakery';

test('앱 식별자(Bundle ID / Package Name)가 Capacitor · Android · iOS 설정에서 일치한다', () => {
  const cap = read('capacitor.config.json');
  const gradle = read('android/app/build.gradle');
  const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.ok(cap.includes(EXPECTED_ID), 'capacitor.config.json 앱 ID 불일치');
  assert.ok(gradle.includes(EXPECTED_ID), 'android/app/build.gradle 앱 ID 불일치');
  assert.ok(pbx.includes(EXPECTED_ID), 'project.pbxproj 앱 ID 불일치');
});

test('Android targetSdkVersion >= 36 및 sensorLandscape 가로형 고정이 유지된다', () => {
  const vars = read('android/variables.gradle');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const m = vars.match(/targetSdkVersion\s*=\s*(\d+)/);
  assert.ok(m && Number(m[1]) >= 36, `targetSdkVersion >= 36 필요 (현재: ${m?.[1]})`);
  assert.ok(manifest.includes('android:screenOrientation="sensorLandscape"'), 'Android sensorLandscape 누락');
});

test('iOS 가로형 전용(LandscapeLeft/Right) 및 UIRequiresFullScreen=true 가 유지된다', () => {
  const plist = read('ios/App/App/Info.plist');
  assert.ok(plist.includes('UIInterfaceOrientationLandscapeLeft'), 'LandscapeLeft 누락');
  assert.ok(plist.includes('UIInterfaceOrientationLandscapeRight'), 'LandscapeRight 누락');
  assert.ok(!plist.includes('<string>UIInterfaceOrientationPortrait</string>'), '세로 모드(Portrait) 허용 금지');
  assert.ok(plist.includes('<key>UIRequiresFullScreen</key>') && plist.includes('<true/>'), 'UIRequiresFullScreen=true 누락');
});

test('프로덕션 디버그 플래그 및 가짜 API 키/시크릿이 코드에 혼입되지 않았다', () => {
  const cap = read('capacitor.config.json');
  assert.ok(!/webContentsDebuggingEnabled\s*[:=]\s*true/i.test(cap), 'webContentsDebuggingEnabled=true 금지');

  const fbPath = path.join(ROOT, 'www/firebase-config.json');
  if (fs.existsSync(fbPath)) {
    const fb = JSON.parse(fs.readFileSync(fbPath, 'utf8'));
    assert.ok(!/^AIza[0-9A-Za-z_-]{20,}$/.test(fb.apiKey || ''), '실제/가짜 Firebase API 키 커밋 금지');
  }

  for (const rel of ['www/js/platform/ads.js', 'www/js/platform/billing.js', 'www/js/platform/cloud.js']) {
    const src = read(rel);
    assert.ok(!/ca-app-pub-\d{16}\/\d{10}/.test(src), `${rel} 에 하드코딩 AdMob ID 금지`);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(src), `${rel} 에 하드코딩 Firebase 키 금지`);
  }
});

test('필수 폰트 및 오픈소스 의존성이 정상 구성되어 있다', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'www/assets/fonts/Jua-Regular.ttf')), 'Jua-Regular.ttf 폰트 파일 누락');
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies['@capacitor/core'], '@capacitor/core 의존성 누락');
  assert.ok(pkg.dependencies['@capacitor/android'], '@capacitor/android 의존성 누락');
  assert.ok(pkg.dependencies['@capacitor/ios'], '@capacitor/ios 의존성 누락');
  assert.ok(pkg.engines?.node, 'package.json engines.node 선언 누락');
});
