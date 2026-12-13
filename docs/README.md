# 치즈냥 베이커리 (`cheese-cat-bakery`) 모바일 패키징 · 스토어 출시 문서

이 폴더는 `AGENTS.md` 협업 규칙에 따라 메인 코딩 브랜치(`claude/**`) 및 게임 본체 코드(`www/**`, `android/**`, `ios/**`, `firebase/**`)를 건드리지 않고, **Capacitor iOS/Android 래핑·빌드 검증, 앱 식별자 감사, 아이콘(파스텔)/스플래시 스펙, iOS TestFlight 연동 준비, Play/App Store 페이지 준비 및 체크리스트**를 관리하는 문서 모음입니다.

> **확정 앱 식별자 및 최신 방향 (`2026-12-13 20:19~20:23` 확정 · `main @ 429d1ee` 기준)**
> - **Android Package / iOS Bundle ID**: `com.studioashbell.cheesecatbakery` *(코드·네이티브·TestFlight 전 구간 통일 완료, 이슈 #3 종료)*
> - **앱 이름 / 개발사**: `치즈냥 베이커리` (`Cheese Cat Bakery`) / **Studio Ashbell**
> - **코어 방향 (주문 쳐내기 타이쿤 코어 폐기)**:
>   - **기본 코어**: **반자동 오토 돈벌이(초기 8초당 1코인 · 레벨 배율, 오프라인 정산 8시간 상한) + 매장 꾸미기/관리(배율 연동) 경영 시뮬레이션**
>   - **손님**: 분위기 연출 전용(**겹침 0 · 메인 주문 압박 없음**)
>   - **주문 처리**: **선택형 3분 미니게임**(오븐 클릭해 빵·재료 모아 수익, 스테이지식)으로 완전 분리
> - **앱 형태 · 렌더링**: 웹게임이 아닌 **iOS/Android 가로형 네이티브 앱** (Capacitor 9, `www/`) — 메인 **2.5D Live2D식** + 교감/호감도 탭 **3D 리깅 쓰다듬기**(반려된 기존 Tripo GLB 제외) + **인트로 3D**
> - **타깃 · 비주얼/스타일**: 20대 여성·캣맘 타깃, 아기 비율 귀여움, 내 고양이 키우는 감성, 차분한 최소 HUD. **전체 파스텔 고정 금지(아이콘만 파스텔)** · **점눈/작은 동공(검은 고양이도 눈동자 가시성 확보, 큰 눈알 금지)** · **매끈한 텍스처** · **쇠맛/AI티 금지**
> - **BM · 인증 · 서버**: 방치/알바생/확장/행동력 + 초기 BM, **자연스러운 선택형 보상광고만**(강제 광고·뽑기 금지), 캐릭터 인게임/유료 재화 해금 수집, 이벤트·미니게임, 소셜 방문/자랑, Firebase Google/Apple 로그인 유도 + 계정 삭제, 서버 최소 데이터 + 운영자 가시성 + 버그/비정상 플레이 감지
> - **안전 원칙**: 실제 스토어 제출 · 결제 · 새 구독 · 가짜 키 입력 · Kling/ElevenLabs 신규 생성 금지.

## 문서 목록

| 순서 | 문서 | 주요 내용 |
| :---: | :--- | :--- |
| 1 | [빌드 검증 & 앱 식별자 · 코드 감사 보고서](./build-and-id-audit.md) | `main @ 429d1ee` (v0.5.0) 및 PR #11 (v0.6.0) Node 24 `cap sync`/`cap doctor`, Playwright 테스트, CI APK/AAB 바이너리(`aapt2`·`.so=0`·미서명) 실측 및 잔여 선결 항목 |
| 2 | [열린 PR 병합 시뮬레이션 실측 · PR #12 선별 재사용표](./pr-merge-coordination.md) | `PR #11 → #8 → #10` 격리 병합 시뮬레이션(충돌 0건) + 11종 자동 검증 실측 + PR #12 파일/함수 단위 선별 재사용(3분 미니게임/겹침 0)/폐기 표 |
| 3 | [출시 전 잔여 5건 선행 스펙](./release-remediation-specs.md) | `PrivacyInfo.xcprivacy` 초안 스펙(생성=Claude), 인앱 계정 삭제 플로우(Apple 5.1.1(v)/Play), 냥패스 가격 단일 출처, `TARGETED_DEVICE_FAMILY` iPad 결정 자료, Adaptive 아이콘 안전원 수정 스펙 |
| 4 | [수익화 · Firebase 로그인 · 관측성 통합 스펙](./monetization-auth-integration-spec.md) | 이슈 #4(확정형 IAP 8종 · 발견 버그 3건) · #5(선택형 보상광고 6곳 · 강제 광고 금지) · #6(Firebase REST/SocialLogin · 계정 삭제 · 이상 감지) v0.6.0 대조 완료 |
| 5 | [GitHub 이슈 코멘트 초안 (#4~#6)](./issue-comment-drafts.md) | 열린 이슈 #4 · #5 · #6에 검토 후 바로 붙여넣을 수 있는 코드 근거 코멘트 초안 |
| 6 | [Capacitor Android / iOS 래핑 설정 가이드](./capacitor-setup.md) | Capacitor 8/9 환경, 가로형 고정(`sensorLandscape`/`LandscapeLeft·Right`), 가로형 Safe Area, 2.5D+3D WebGL, 플러그인 스택, 메인 코딩 연동 핸드오프 |
| 7 | [아이콘 · 스플래시 · 스토어 그래픽 규격](./icon-splash-spec.md) | **아이콘만 파스텔톤** 스타일 정정, `@capacitor/assets` 규격, Android Adaptive Icon & Android 12+ Splash, iOS `1024×1024` 무알파, 가로형 스크린샷 규격 및 임시본 파이프라인 |
| 8 | [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) | TestFlight v0.5.0/v0.6.0(Xcode 27.2) 실업로드 현황, 남은 준비 항목(`PrivacyInfo.xcprivacy`, iPad 결정, Capabilities), Archive/Export, 내부/외부 테스트 및 10개 항목 실기기 QA 시트 |
| 9 | [스토어 메타데이터 · 개인정보 초안](./store-metadata-privacy.md) | 한국어/영어 Play·App Store 메타데이터 초안(글자 수 검증 10/10), 권한·Capabilities 매트릭스(사진 모드 포함), Data Safety & App Privacy 매핑, 개인정보처리방침 전체 초안 |
| 10 | [스토어 등록 및 출시 체크리스트](./store-release-checklist.md) | 양대 스토어 공통 준비, Google Play(API 36+, 16 KB, 12명·14일 비공개 테스트), TestFlight, App Store(Guideline 4.2/4.8/5.1.1(v)/3.1.1/ATT), 4주 타임라인 |
| 11 | [모바일 가로형 QA 체크리스트](./mobile-landscape-qa-checklist.md) | iOS/Android 대표 6개 가로 해상도 세이프에어리어 · 풀스크린 · HUD 최소(3.35~4.46%) · 겹침 · 터치 타깃 · 가독성 실측표 및 자동 검증(`tools/mobile_qa_test.mjs`) |

## 검증 완료 템플릿 · 스크립트 · 스토어 임시본

- [`docs/templates/`](./templates/) — `capacitor.config.ts.example`(`webDir: 'www'`), `AndroidManifest.snippet.xml`, `Info.plist.snippet.xml`, `PrivacyInfo.xcprivacy`, `ExportOptions.plist`, `keystore.properties.example`
- [`docs/scripts/verify-mobile-setup.py`](./scripts/verify-mobile-setup.py) — 문서·템플릿 + 실제 앱 코드 strict 검증 스크립트 (식별자, 가로 고정, 세이프에어리어, 풀스크린 양옆 잘림, 파스텔 아이콘 정책, 반려 Tripo GLB 미등록, 메타데이터 글자 수)
- [`tools/mobile_qa_test.mjs`](../tools/mobile_qa_test.mjs) — Playwright 기반 모바일 가로형 6개 기기 프로파일(노치/다이나믹아일랜드/펀치홀/홈바) 자동 QA 검증 스크립트
- [`docs/scripts/build-store-graphics.py`](./scripts/build-store-graphics.py) & [`docs/store-assets/provisional/`](./store-assets/provisional/README.md) — Google Play Feature Graphic(`1024×500`) 및 가로형 스크린샷(`1920×1080`, `2868×1320`) **임시본(최종 아트 교체 전)** 자동 생성·규격 검증 파이프라인
