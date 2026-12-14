# 치즈냥 베이커리 (`cheese-cat-bakery`) 모바일 패키징 · 스토어 출시 문서

이 폴더는 `AGENTS.md` 협업 규칙에 따라 메인 코딩 브랜치(`claude/**`) 및 게임 본체 코드(`www/**`, `android/**`, `ios/**`, `firebase/**`)를 건드리지 않고, **Capacitor iOS/Android 래핑·빌드 검증, 앱 식별자 감사, 아이콘(파스텔)/스플래시 스펙, iOS TestFlight 연동 준비, Play/App Store 페이지 준비 및 체크리스트**를 관리하는 문서 모음입니다.

> **확정 앱 식별자 및 최신 방향 (`2026-12-13 20:19~20:23` 확정 · `main @ 429d1ee` 기준)**
> - **Android Package / iOS Bundle ID**: `com.studioashbell.cheesecatbakery` *(코드·네이티브·TestFlight 전 구간 통일 완료, 이슈 #3 종료)*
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
| 7 | [빌드 검증 & 앱 식별자 · 코드 감사 보고서](./build-and-id-audit.md) | `main @ 429d1ee` (v0.5.0) 및 PR #11 (v0.6.0) Node 24 `cap sync`/`cap doctor`, Playwright 테스트, CI APK/AAB 바이너리(`aapt2`·`.so=0`·미서명) 실측 및 잔여 선결 항목 |
| 8 | [열린 PR 병합 시뮬레이션 실측 · PR #12 선별 재사용표](./pr-merge-coordination.md) | `PR #11 → #8 → #10` 격리 병합 시뮬레이션(충돌 0건) + 11종 자동 검증 실측 + PR #12 파일/함수 단위 선별 재사용(3분 미니게임/겹침 0)/폐기 표 |
| 9 | [출시 전 잔여 5건 선행 스펙](./release-remediation-specs.md) | `PrivacyInfo.xcprivacy` 초안 스펙(생성=Claude), 인앱 계정 삭제 플로우(Apple 5.1.1(v)/Play), 냥패스 가격 단일 출처, `TARGETED_DEVICE_FAMILY` iPad 결정 자료, Adaptive 아이콘 안전원 수정 스펙 |
| 10 | [수익화 · Firebase 로그인 · 관측성 통합 스펙](./monetization-auth-integration-spec.md) | 이슈 #4(확정형 IAP 8종 · 발견 버그 3건) · #5(선택형 보상광고 6곳 · 강제 광고 금지) · #6(Firebase REST/SocialLogin · 계정 삭제 · 이상 감지) v0.6.0 대조 완료 |
| 11 | [GitHub 이슈 코멘트 초안 (#4~#6)](./issue-comment-drafts.md) | 열린 이슈 #4 · #5 · #6에 검토 후 바로 붙여넣을 수 있는 코드 근거 코멘트 초안 |
| 12 | [모바일 가로형 QA 체크리스트](./mobile-landscape-qa-checklist.md) | iOS/Android 대표 6개 가로 해상도 세이프에어리어 · 풀스크린 · HUD 최소(3.35~4.46%) · 겹침 · 터치 타깃 · 가독성 실측표 및 자동 검증(`tools/mobile_qa_test.mjs`) |

## 검증 완료 템플릿 · 스크립트 · 스토어 임시본

- [`docs/templates/`](./templates/) — `capacitor.config.ts.example`(`webDir: 'www'`), `AndroidManifest.snippet.xml`, `Info.plist.snippet.xml`, `PrivacyInfo.xcprivacy`, `ExportOptions.plist`, `keystore.properties.example`
- [`docs/scripts/verify-mobile-setup.py`](./scripts/verify-mobile-setup.py) — 문서·템플릿 + 실제 앱 코드 strict 검증 스크립트 (식별자, 가로 고정, 세이프에어리어, 풀스크린 양옆 잘림, 파스텔 아이콘 정책, 반려 Tripo GLB 미등록, 메타데이터 글자 수)
- [`tools/mobile_qa_test.mjs`](../tools/mobile_qa_test.mjs) — Playwright 기반 모바일 가로형 6개 기기 프로파일(노치/다이나믹아일랜드/펀치홀/홈바) 자동 QA 검증 스크립트
- [`docs/scripts/build-store-graphics.py`](./scripts/build-store-graphics.py) & [`docs/store-assets/provisional/`](./store-assets/provisional/README.md) — Google Play Feature Graphic(`1024×500`) 및 가로형 스크린샷(`1920×1080`, `2868×1320`) **임시본(최종 아트 교체 전)** 자동 생성·규격 검증 파이프라인
