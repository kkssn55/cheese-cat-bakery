# 치즈냥 베이커리 (`cheese-cat-bakery`) 모바일 패키징 · 스토어 출시 문서

이 폴더는 메인 코딩 브랜치(`claude/zealous-brown-6gvs0c`) 및 게임 본체 코드를 수정하지 않고, **Capacitor 기반 iOS/Android 가로형 네이티브 앱 래핑·검증, 아이콘(파스텔)/스플래시 스펙, iOS TestFlight 연동 준비, Play/App Store 페이지 준비 및 체크리스트**를 관리하는 문서 모음입니다.

> **확정 앱 식별자 및 핵심 방향**
> - **Android Package / iOS Bundle ID**: `com.studioashbell.cheesecatbakery`
> - **앱 이름 / 개발사**: `치즈냥 베이커리` (`Cheese Cat Bakery`) / **Studio Ashbell**
> - **앱 형태 · 화면 방향**: 웹게임이 아닌 **iOS/Android 네이티브 앱**, **가로형 고정 (Landscape)**
> - **코어 · 공간**: 차분한 매장 꾸미기·경영 반자동 수입 메인(8초 틱 · 오프라인 8시간 상한) + **선택형 1분(60초) 오븐 러시 미니게임**(구 3분 표기 폐기), 탑뷰 마을 드래그(동선 겹침 0), 말풍선 겹침 0, 최소 HUD
> - **타깃 · 비주얼**: 20대 여성·캣맘 타깃, 아기 비율 귀여움, 메인 2.5D + 교감 탭 3D 리깅 쓰다듬기. *(스타일 정정 2026-12-13: **앱 아이콘만 파스텔톤**, 캐릭터·인게임 에셋은 파스텔 고정 없이 게임 에셋다운 색감/질감 유지)*
> - **BM · 인증 · 서버**: 선택형 보상광고만(강제 광고 금지), 캐릭터/유료 재화 IAP, Firebase Google/Apple 로그인 유도 + 계정 삭제, 최소 서버 데이터 + 운영자 가시성 + 버그/비정상 플레이 감지
> - **안전 원칙**: 본 문서는 **출시 사전 준비 및 통합/검증 가이드**이며, 실제 스토어 제출·외부 제출·병합·결제는 수행하지 않습니다.

## 문서 목록

| 순서 | 문서 | 주요 내용 |
| :---: | :--- | :--- |
| 1 | [Capacitor Android / iOS 래핑 설정 가이드](./capacitor-setup.md) | Capacitor 8/9 환경, 가로형 고정(`sensorLandscape`/`LandscapeLeft·Right`), 가로형 Safe Area, 2.5D+3D WebGL 설정, Firebase 인증·AdMob 선택형 보상광고·IAP 플러그인 스택, 메인 코딩 연동 핸드오프 |
| 2 | [아이콘 · 스플래시 · 스토어 그래픽 규격](./icon-splash-spec.md) | **아이콘만 파스텔톤** 스타일 정정 반영, `@capacitor/assets` v4 규격, Android Adaptive Icon & Android 12+ Splash, iOS `1024×1024` 무알파, 가로형 스크린샷 규격 및 6컷 스토리보드(1분 오븐 러시·탑뷰 마을 반영) |
| 3 | [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) | Developer Portal App ID & Capabilities(`Sign in with Apple`, `In-App Purchase`), App Store Connect 앱 생성, 서명/API Key, `xcodebuild` 아카이브, 내부/외부 테스트 및 10개 항목 실기기 QA 시트 |
| 4 | [스토어 메타데이터 · 개인정보 초안](./store-metadata-privacy.md) | 한국어/영어 Play·App Store 메타데이터 초안(1분 오븐 러시 반영·글자 수 검증), 권한·Capabilities 매트릭스, Data Safety & App Privacy 선언 매핑, 호스팅용 개인정보처리방침 전체 초안 |
| 5 | [스토어 등록 및 출시 체크리스트](./store-release-checklist.md) | 양대 스토어 공통 준비, Google Play(API 36, 16 KB, 광고/데이터 보안, 개인 계정 12명·14일 비공개 테스트), TestFlight, App Store 리젝 방지, 1분 오븐 러시·탑뷰 마을·말풍선 겹침 0 통합 QA |
| 6 | [PR #14 통합·검증 준비서 (러시 1분 정정 · PR #27·#29·#31 대조표)](./pr14-integration-prep/README.md) | 오븐 러시 `3분 → 1분(60초)` 전수 정정표, PR #14 vs PR #27·#29·#31 5대 충돌 대조표, Phase 0~5 통합 순서, 4대 회귀 테스트 불변식 및 JSON/자동 검산기([`reconciliation.json`](./pr14-integration-prep/reconciliation.json) · [`verify.mjs`](./pr14-integration-prep/verify.mjs)) |

## 검증 완료 템플릿 (`docs/templates/`) & 검증 스크립트 (`docs/scripts/`)

- [`docs/templates/capacitor.config.ts.example`](./templates/capacitor.config.ts.example) → 프로젝트 루트 `capacitor.config.ts`
- [`docs/templates/AndroidManifest.snippet.xml`](./templates/AndroidManifest.snippet.xml) → Android 가로형(`sensorLandscape`)·하드웨어 가속·AdMob·최소 권한 스니펫
- [`docs/templates/Info.plist.snippet.xml`](./templates/Info.plist.snippet.xml) → iOS 가로형(`LandscapeLeft`/`Right`)·ATT·AdMob·SKAdNetwork 스니펫
- [`docs/templates/PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy) → `ios/App/App/PrivacyInfo.xcprivacy` (Firebase Auth/IAP/Crash/UserDefaults `CA92.1`)
- [`docs/templates/ExportOptions.plist`](./templates/ExportOptions.plist) → TestFlight / App Store Archive 내보내기 설정
- [`docs/templates/keystore.properties.example`](./templates/keystore.properties.example) → `android/keystore.properties` 예시
- [`docs/scripts/verify-mobile-setup.py`](./scripts/verify-mobile-setup.py) → 설정 파일 구문(XML/TS/plist), 번들 ID 일관성, 가로형 고정, Safe Area, 스타일 정정, 링크 정합성 자동 검증 스크립트
