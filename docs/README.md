# 치즈냥 베이커리 (`cheese-cat-bakery`) 모바일 패키징 · 스토어 출시 문서

이 폴더는 `AGENTS.md` 협업 규칙에 따라 메인 코딩 브랜치(`claude/**`) 및 게임 본체 코드(`www/**`, `android/**`, `ios/**`, `firebase/**`)를 건드리지 않고, **Capacitor iOS/Android 래핑·빌드 검증, 앱 식별자 감사, 아이콘(파스텔)/스플래시 스펙, iOS TestFlight 연동 준비, Play/App Store 페이지 준비 및 체크리스트**를 관리하는 문서 모음입니다.

> **확정 앱 식별자 및 핵심 방향**
> - **Android Package / iOS Bundle ID**: `com.studioashbell.cheesecatbakery` *(iOS TestFlight #11 실업로드 로그로 확인 완료)*
> - **앱 이름 / 개발사**: `치즈냥 베이커리` (`Cheese Cat Bakery`) / **Studio Ashbell**
> - **앱 형태 · 구조**: iOS/Android 가로형 네이티브 앱 (Capacitor 9, `www/` 번들러 없는 ES 모듈, 메인 2.5D + 교감 탭 3D 리깅)
> - **타깃 · 비주얼**: 20대 여성·캣맘 타깃, 아기 비율 귀여움, 최소 HUD. *(스타일 정정 2026-12-13: **앱 아이콘만 파스텔톤**, 캐릭터·인게임 에셋은 파스텔 고정 없이 게임 에셋다운 색감/질감 유지)*
> - **BM · 인증 · 서버**: 선택형 보상광고 6곳만(강제 광고·뽑기 없음), 확정형 IAP 8종, Firebase REST + `@capgo/capacitor-social-login`(Google/Apple 로그인 유도 + 계정 삭제), 최소 서버 데이터 + 운영자 가시성 + 버그/비정상 플레이 감지
> - **안전 원칙**: 실제 스토어 제출 · 외부 제출 · 결제 · 구독 변경은 수행하지 않습니다.

## 문서 목록

| 순서 | 문서 | 주요 내용 |
| :---: | :--- | :--- |
| 1 | [빌드 검증 & 앱 식별자 전수 감사 보고서](./build-and-id-audit.md) | `claude/lucid-hopper-mv01od @ e466dde` 격리 워크트리 빌드·정적 검증 결과, 이슈 #3 식별자 전수 grep 표, 가로형/세이프에어리어/풀스크린 감사, 기존 아이콘·스플래시 실측 및 부족 원본 목록 |
| 2 | [수익화 · Firebase 로그인 · 관측성 통합 스펙](./monetization-auth-integration-spec.md) | 이슈 #4(확정형 IAP 8종 · 발견 버그 3건) · #5(선택형 보상광고 6곳 · 강제 광고 금지) · #6(Firebase REST/SocialLogin · 계정 삭제 · 이상 감지) 코드 기준 인터페이스·폴백·사람 제공 시크릿 목록 |
| 3 | [GitHub 이슈 코멘트 초안 (#3~#6)](./issue-comment-drafts.md) | 이슈 #3 · #4 · #5 · #6에 검토 후 바로 붙여넣을 수 있는 코드·CI 근거 코멘트 초안 |
| 4 | [Capacitor Android / iOS 래핑 설정 가이드](./capacitor-setup.md) | Capacitor 8/9 환경, 가로형 고정(`sensorLandscape`/`LandscapeLeft·Right`), 가로형 Safe Area, 2.5D+3D WebGL, 플러그인 스택, 메인 코딩 연동 핸드오프 |
| 5 | [아이콘 · 스플래시 · 스토어 그래픽 규격](./icon-splash-spec.md) | **아이콘만 파스텔톤** 스타일 정정, `@capacitor/assets` 규격, Android Adaptive Icon & Android 12+ Splash, iOS `1024×1024` 무알파, 가로형 스크린샷 규격 및 6컷 스토리보드 |
| 6 | [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) | TestFlight #11 실업로드 현황, 남은 준비 항목(`PrivacyInfo.xcprivacy`, iPad 대상 여부, Capabilities), Archive/Export, 내부/외부 테스트 및 10개 항목 실기기 QA 시트 |
| 7 | [스토어 메타데이터 · 개인정보 초안](./store-metadata-privacy.md) | 한국어/영어 Play·App Store 메타데이터 초안(글자 수 검증 10/10), 권한·Capabilities 매트릭스(사진 모드 포함), Data Safety & App Privacy 매핑, 개인정보처리방침 전체 초안 |
| 8 | [스토어 등록 및 출시 체크리스트](./store-release-checklist.md) | 양대 스토어 공통 준비, Google Play(API 36+, 16 KB, 12명·14일 비공개 테스트), TestFlight, App Store(Guideline 4.2/4.8/5.1.1(v)/3.1.1/ATT), 4주 타임라인 |

## 검증 완료 템플릿 (`docs/templates/`) & 검증 스크립트 (`docs/scripts/`)

- [`docs/templates/capacitor.config.ts.example`](./templates/capacitor.config.ts.example) → Capacitor 설정 참조 템플릿 (`webDir: 'www'`)
- [`docs/templates/AndroidManifest.snippet.xml`](./templates/AndroidManifest.snippet.xml) → Android 가로형(`sensorLandscape`)·하드웨어 가속·AdMob·최소 권한 스니펫
- [`docs/templates/Info.plist.snippet.xml`](./templates/Info.plist.snippet.xml) → iOS 가로형(`LandscapeLeft`/`Right`)·사진 모드·ATT·AdMob·SKAdNetwork 스니펫
- [`docs/templates/PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy) → `ios/App/App/PrivacyInfo.xcprivacy` (Auth/IAP/Crash/UserDefaults `CA92.1`)
- [`docs/templates/ExportOptions.plist`](./templates/ExportOptions.plist) → TestFlight / App Store Archive 내보내기 설정 (`destination=export`)
- [`docs/templates/keystore.properties.example`](./templates/keystore.properties.example) → `android/keystore.properties` 예시
- [`docs/scripts/verify-mobile-setup.py`](./scripts/verify-mobile-setup.py) → 문서·템플릿 + 실제 앱 코드(`--repo-dir`) 통합 검증 스크립트 (식별자 불일치, 가로 고정, 세이프에어리어, 풀스크린 양옆 잘림, 파스텔 아이콘 정책, 메타데이터 글자 수)
