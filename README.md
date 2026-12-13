# 치즈냥 베이커리 🐱🥐

고양이 베이커리 타이쿤 + 내 고양이 육성 게임. 가로 16:9, 손그림 파스텔 스타일.
웹 게임(HTML/JS, 빌드 도구 없음)으로 만들고 Capacitor로 안드로이드/iOS를 감싸는 구조입니다.

## 실행

```bash
npm run dev
```

브라우저에서 http://localhost:8080 을 엽니다. (ES 모듈이라 `file://` 로는 열리지 않아요.)
콘솔에서 `__game.S.gold += 10000` 처럼 상태를 바로 만져볼 수 있습니다.

## 폴더 구조

```
www/                    ← Capacitor webDir (이 폴더가 그대로 앱이 됨)
  index.html            1280x720 스테이지 + 타이틀
  css/style.css         HUD/팝오버/패널 스타일
  assets/img/           cats/ breads/ icon.png keyart.jpg (레퍼런스에서 잘라낸 스프라이트)
  assets/fonts/         Jua (OFL)
  assets/models/        3D 소품 GLB + props.json 매니페스트
  vendor/three/         three.js 0.187 (3D 소품이 있을 때만 로드)
  js/
    main.js             진입점: 화면 흐름, 스케일링, 게임 루프
    data/               빵·직원·손님·고양이(간식/꾸미기/포토카드)·인앱 상품 테이블
    core/               state(세이브) · rules(밸런스 공식) · bus · sfx
    game/               layout(좌표) · world(시뮬레이션) · render(캔버스) · input(탭) · art(스프라이트)
                        daynight(낮밤) · props3d(GLB → 2.5D 스프라이트)
    ui/                 HUD · 말풍선 팝오버 · 패널 · photo(사진 모드)
    platform/           billing(인앱결제) · ads(광고) · native(Capacitor 브리지) — 구조만
art/reference/          원본 레퍼런스 이미지 (앱에 포함되지 않음)
tools/slice_assets.py   스티커 시트 → 투명 스프라이트 변환
tools/make_placeholder_glb.mjs  파이프라인 확인용 임시 GLB 생성
docs/DESIGN.md          화면 흐름 · 데이터 설계 · 밸런스 · 다음 단계
docs/3D_PROPS.md        트리포 GLB 를 씬에 얹는 방법
```

## 모바일 빌드 (Capacitor)

```bash
npm install
```
```bash
npm run cap:add
```
```bash
npm run android
```

`android/`, `ios/` 는 생성물이라 git 에 넣지 않았습니다. 생성 후 가로 고정을 해 주세요.

- Android: `android/app/src/main/AndroidManifest.xml` 의 `<activity>` 에 `android:screenOrientation="sensorLandscape"`
- iOS: Xcode › Target › Deployment Info 에서 Landscape Left/Right 만 체크

인앱결제·광고는 `www/js/platform/billing.js`, `ads.js` 의 `TODO` 부분만 플러그인 호출로 채우면 됩니다.
