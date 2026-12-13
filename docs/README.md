# 치즈냥 베이커리 (`cheese-cat-bakery`) 모바일 패키징 · 스토어 출시 문서

이 폴더는 웹 게임 본체 코드(메인 개발 담당)를 수정하지 않고, **Capacitor 기반 Android/iOS 앱 래핑, 아이콘/스플래시 에셋 제작, iOS TestFlight 연동 준비, Google Play / App Store 페이지 준비 및 출시 체크리스트**를 정리한 문서 모음입니다.

> **확정 앱 식별자**
> - **Android Package / iOS Bundle ID**: `com.studioashbell.cheesecatbakery`
> - **앱 이름**: `치즈냥 베이커리` (`Cheese Cat Bakery`)
> - **개발사 / 스튜디오**: `Studio Ashbell`
> - **주의**: 본 문서들은 **출시 사전 준비 및 설정 가이드**이며, 실제 스토어 제출/업로드는 메인 게임 빌드 및 QA 완료 후 수동으로 진행합니다.

## 문서 목록

| 순서 | 문서 | 주요 내용 |
| :---: | :--- | :--- |
| 1 | [Capacitor Android / iOS 래핑 설정 가이드](./capacitor-setup.md) | Capacitor 8/9 환경 요구사항, 설치/초기화, `capacitor.config.ts`, Android(`targetSdk 36`, AAB 서명, 16 KB 페이지) & iOS(`Info.plist`, `PrivacyInfo.xcprivacy`, Xcode 26+) 설정, 메인 게임 연동 핸드오프 메모 |
| 2 | [아이콘 · 스플래시 · 스토어 그래픽 규격](./icon-splash-spec.md) | `@capacitor/assets` 원본 규격, Android Adaptive Icon 안전 영역, Android 12+ SplashScreen API, iOS `1024×1024` 무알파 아이콘 & Launch Screen, Play/App Store 스크린샷 규격 및 검증 스크립트 |
| 3 | [iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md) | Developer Portal App ID 등록, App Store Connect 앱 생성, 서명/API Key 발급, Xcode/CLI Archive & Export 절차, 내부/외부 테스트 그룹 구성, Beta App Review 및 실기기 QA 시트 |
| 4 | [스토어 등록 및 출시 체크리스트](./store-release-checklist.md) | 양대 스토어 공통 준비, Google Play Store(개인 계정 12명/14일 비공개 테스트 포함), TestFlight, Apple App Store(Guideline 4.2 리젝 방지), 스토어 페이지 카피 초안 & 개인정보처리방침 개요 |

## 설정 템플릿 (`docs/templates/`)

메인 게임 리포지토리 통합 시 바로 복사해 사용할 수 있는 템플릿입니다.

- [`docs/templates/capacitor.config.ts.example`](./templates/capacitor.config.ts.example) → 프로젝트 루트 `capacitor.config.ts`
- [`docs/templates/PrivacyInfo.xcprivacy`](./templates/PrivacyInfo.xcprivacy) → `ios/App/App/PrivacyInfo.xcprivacy`
- [`docs/templates/ExportOptions.plist`](./templates/ExportOptions.plist) → TestFlight / App Store Archive 내보내기 설정
- [`docs/templates/keystore.properties.example`](./templates/keystore.properties.example) → `android/keystore.properties` (실제 파일은 `.gitignore` 제외 필수)

## 권장 진행 순서

1. **메인 웹 게임 프로덕션 빌드 확인** (`npm run build` → `dist/` 확인)
2. **[아이콘/스플래시 규격](./icon-splash-spec.md)** 에 맞춰 `assets/` 원본 이미지 준비 및 검증
3. **[Capacitor 래핑 설정](./capacitor-setup.md)** 절차에 따라 `capacitor.config.ts` 적용, `android/`·`ios/` 생성 및 `npx capacitor-assets generate` 실행
4. **[iOS TestFlight 연동 준비 가이드](./ios-testflight-guide.md)** 및 **[스토어 등록 체크리스트](./store-release-checklist.md)** 순서대로 내부 테스트 → Android 비공개 테스트(12명/14일) & iOS TestFlight → 스토어 최종 점검 진행
