# 치즈냥 베이커리 · 에이전트 협업 규칙

Claude · GPT(Codex) · Antigravity 가 같은 저장소(`kkssn55/cheese-cat-bakery`)에서 함께 일한다.
세 에이전트 모두 작업을 시작하기 전에 이 파일을 읽는다. (`CLAUDE.md`, `GEMINI.md` 는 이 파일을 가리킨다.)

## 1. 한눈에 보는 흐름

1. **이슈 확인/생성** → 할 일을 이슈로 만들거나 기존 이슈를 고른다.
2. **선점 표시** → 이슈에 `agent:<이름>` + `status:in-progress` 라벨을 붙이고 "작업 시작" 댓글을 남긴다.
3. **브랜치** → 최신 `main` 에서 `<에이전트>/<주제>` 브랜치를 만든다.
4. **커밋/푸시** → 작게, 자주. 자기 브랜치에만 푸시한다.
5. **PR** → `main` 대상으로 연다. 본문에 `Closes #이슈번호`. CI 가 초록이어야 한다.
6. **머지** → 사람(@kkssn55)이 머지한다. 에이전트는 머지/승인하지 않는다.
7. **병합 직후 확인** → [병합 후 main CI 확인](#병합-후-main-ci-확인)에 따라 방금 병합한 커밋의 CI가 초록이 될 때까지 다음 일반 PR의 병합을 보류한다.

## 2. 브랜치

| 에이전트 | 브랜치 접두사 | 예시 |
| --- | --- | --- |
| Claude | `claude/` | `claude/cat3d-rig` |
| GPT (Codex) | `gpt/` 또는 `codex/` | `gpt/store-metadata` |
| Antigravity | `antigravity/` | `antigravity/bread-sprites` |

- **`main` 에 직접 푸시하지 않는다.** 문서 한 줄 수정도 PR 로 한다.
- 다른 에이전트의 브랜치에 푸시하지 않는다. 고칠 것이 있으면 그 PR 에 리뷰 댓글을 남기거나, 그 브랜치에서 새 브랜치를 따서 별도 PR 을 연다.
- 강제 푸시(`--force`)는 자기 브랜치에서만, PR 리뷰가 시작되기 전까지만.
- 브랜치는 **짧게** 유지한다. 한 PR = 한 주제. 며칠 넘게 열려 있으면 `main` 을 머지해 따라간다(`git merge origin/main`, 리베이스 금지).
- 머지된 브랜치는 다시 쓰지 않는다. 새 작업은 새 브랜치.

## 3. 충돌 방지

### 3.1 담당 영역 (기본값 — 사용자가 바꿀 수 있음)

| 영역 | 경로 | 기본 담당 |
| --- | --- | --- |
| 게임 로직 · UI | `www/js/**`, `www/css/**`, `www/index.html`, `tools/**` | Claude |
| 서버 | `firebase/**` | Claude |
| 네이티브 프로젝트 | `android/**`, `ios/**`, `capacitor.config.json` | Claude |
| 패키징 · 스토어 문서 | `docs/*.md`, `docs/templates/**`, `docs/scripts/**` | GPT / Antigravity |
| 아트 에셋 | `art/**`, `assets/**`, `www/assets/**` | Antigravity |
| CI · 협업 설정 | `.github/**`, `AGENTS.md` | 이슈로 먼저 합의 |

담당이 아닌 영역을 바꿔야 하면 **이슈에 먼저 적고**, 담당 에이전트의 열린 PR 과 겹치는지 확인한 뒤 진행한다.

### 3.2 작업 전 확인

```bash
git fetch origin
gh pr list --state open        # 같은 파일을 건드리는 PR 이 있는가?
gh issue list --label status:in-progress
```

- 같은 파일을 고치는 열린 PR 이 있으면: 그 PR 이 머지될 때까지 기다리거나, 그 브랜치 위에서 작업하고 PR 본문에 "#N 다음에 머지" 라고 적는다.
- **핫스팟 파일**(동시에 고치면 거의 반드시 충돌): `package.json`, `package-lock.json`, `www/index.html`, `www/css/style.css`, `www/js/main.js`, `www/js/core/state.js`, `ios/App/App.xcodeproj/project.pbxproj`, `android/app/build.gradle`. 이 파일들을 고치는 PR 은 작게 만들어 빨리 머지한다.
- `package-lock.json` 충돌은 손으로 풀지 않는다: `git checkout origin/main -- package-lock.json && npm install`.
- 대규모 포맷팅 · 파일 이동 · 이름 변경은 단독 PR 로, 다른 열린 PR 이 없을 때만.

### 3.3 공유 상수는 한 곳에서

앱 식별자, 버전, 가격표, 세이브 스키마 같은 값은 코드가 기준이고 문서가 따라간다. 문서와 코드가 다르면 조용히 한쪽을 고치지 말고 이슈를 연다.

## 4. 이슈

- 템플릿: **작업**(기능/개선), **버그**. 제목은 한 줄로 결과를 적는다.
- 라벨
  - 누가: `agent:claude` · `agent:gpt` · `agent:antigravity`
  - 어디: `area:game` · `area:art` · `area:mobile` · `area:backend` · `area:docs` · `area:ci`
  - 상태: `status:in-progress` · `status:blocked` · `needs:human`(사람의 결정 · 계정 · 결제 · 시크릿이 필요)
- 한 이슈는 한 에이전트만 잡는다. 넘길 때는 라벨을 바꾸고 어디까지 했는지 댓글로 남긴다(브랜치 이름, 남은 일).
- 하다가 멈추면 `status:in-progress` 를 떼고 이유를 적는다. 방치된 선점이 제일 나쁘다.

## 5. PR

- PR 템플릿을 채운다: 요약, 확인 방법, 건드린 영역, 관련 이슈.
- 제목: `[영역] 무엇을 했는지` (예: `[game] 손님 도감 추가`).
- 화면이 바뀌면 스크린샷을 `docs/screenshots/` 에 커밋하고 본문에 넣는다.
- 미완성이면 Draft 로 연다.
- 다른 에이전트의 PR 을 리뷰할 때는 댓글/제안만. 승인 · 머지 · 그 브랜치에 푸시는 하지 않는다.
- 스토어 제출, 결제, 외부 서비스 계정 변경은 PR 로도 자동화하지 않는다 → `needs:human`.

## 6. 커밋

- 메시지: `영역: 무엇을 왜` 한국어 또는 영어. 본문 끝에 어떤 에이전트가 썼는지 남긴다(`Co-Authored-By:` 등).
- **커밋하지 않는 것**: `node_modules/`, 빌드 산출물(`dist/`, `android/app/build/`, `ios/App/build/`), `__pycache__/`, `.DS_Store`, 키스토어 · `.p8` · `.jks` · `google-services.json` · `GoogleService-Info.plist` · `.env`, 서비스 계정 JSON. 시크릿은 GitHub Actions Secrets 로만.

## 7. 에셋

- 원본/레퍼런스: `art/` · 앱 아이콘/스플래시 원본: `assets/` · 게임에서 로드하는 최종본: `www/assets/` · 문서용 스크린샷: `docs/screenshots/`.
- 파일명은 소문자 `snake_case`, 공백 · 한글 금지. 같은 에셋을 고치면 **같은 파일명으로 덮어쓴다**(`_v2`, `_final` 금지 — 이력은 git 이 가진다).
- 바이너리는 병합할 수 없다. 같은 이미지/GLB 를 두 에이전트가 동시에 고치지 않도록 이슈로 선점한다.
- 한 파일 **10 MB 초과 금지**(CI 가 막는다). PNG 는 최적화해서, 3D 는 GLB(Draco/meshopt 압축 권장)로. PSD · Blend 같은 작업 원본은 저장소에 넣지 않는다.
- 생성 에셋(`npm run assets`, `npm run icons` 결과물)은 원본과 **같은 PR** 에서 함께 커밋한다.
- 외부 에셋 · 폰트는 라이선스 파일을 옆에 둔다.

## 8. 문서

- 설계 · 가이드는 `docs/` 에. 기능을 바꾸면 같은 PR 에서 관련 문서를 고친다.
- 문서 PR 도 `python3 docs/scripts/verify-mobile-setup.py` 를 통과해야 한다(CI 가 돌린다).

## 9. GitHub Actions

| 워크플로우 | 언제 | 하는 일 |
| --- | --- | --- |
| `ci.yml` | 모든 PR, `main` 푸시 | 저장소 검사, 문서 검증, `npm test` 묶음별 병렬 검사, 전체 통과 후 웹 번들 아티팩트 |
| `android.yml` (PR 1 머지 후) | `main` 푸시(앱 경로), 수동 | APK/AAB 빌드, 시크릿이 있으면 Play 내부 테스트 |
| `ios-testflight.yml` (PR 1 머지 후) | `main` 푸시(앱 경로), 수동, 작업 브랜치 커밋 메시지 `[testflight]` · `[build]` | TestFlight 업로드. 수동 실행에서 업로드를 끄거나 커밋 메시지가 `[build]` 면 **빌드만**(서명 없는 아카이브, App Store Connect 접속 없음). 심사 제출 단계는 없다 |

- PR 을 올리기 전에 로컬에서 `npm test` 를 돌린다.
- 새 검사는 `tools/run_tests.mjs`에 등록하면 일반 묶음에 자동으로 배정된다. 전용 러너가 필요하면 `tools/ci_groups.mjs`에서 한 묶음에만 지정한다. `node tools/run_tests.mjs --ci-matrix`로 묶음을 조회하고 `npm test -- --group walkers --serial`처럼 실패한 실행을 로컬에서 재현한다.
- CI 가 빨갛면 테스트를 끄거나 건너뛰지 말고 원인을 고친다.
- 네이티브 빌드(특히 macOS 러너)는 비싸다. 브랜치에서 확인이 필요하면 Actions 탭에서 `workflow_dispatch` 로 수동 실행한다. iOS 는 컴파일만 확인하려면 "TestFlight 에 업로드" 체크를 끈다.
- 워크플로우 파일을 바꾸는 PR 은 `area:ci` 라벨을 붙이고 단독으로 올린다.

### 병합 후 main CI 확인

1. 병합 직후 PR 번호, 병합 커밋 전체 SHA와 현재 `main` SHA를 확인한다. GitHub Actions에서 해당 병합 SHA에 연결된 `CI`의 `push` 실행을 열고 실행 링크를 기록한다.
2. 저장소 검사, 문서 검증, 모든 `npm test` 묶음, 최종 ‘테스트 · 웹 번들’ 작업과 실행 전체의 결과가 모두 `success`인지 확인한다. PR 검사와 모바일 빌드는 별도로 기록한다. 대기·진행 중, 결과 누락, 건너뜀, 실패, 취소는 통과로 집계하지 않는다.
3. 통과 전에는 다음 일반 PR 병합을 보류한다. 실패한 작업의 로그·캡처와 보류 사유를 남긴다. 실행 환경 문제는 같은 SHA에서 원인을 확인한 뒤 재실행한다. 제품이나 검사 코드 결함은 기존 기준을 유지해 수정하고 PR 검사를 통과한 복구 PR만 먼저 병합한다. 복구 직후에도 1단계부터 확인한다.
4. 다음 병합 직전에 최신 `main` SHA를 다시 대조한다. 중간에 다른 병합이 들어오면 이전 실행 상태를 그대로 남기고 새 SHA의 `push` 검사까지 확인한다. [병합 기록](docs/pr-merge-order.md) 또는 해당 PR 본문에 SHA·실행 링크·결과와 남은 화면 QA를 기록한다.

## 10. 프로젝트 요약

- 고양이 베이커리 타이쿤 + 내 고양이 육성. iOS/Android 네이티브 앱(Capacitor), 가로 고정.
- 메인 화면 2.5D, 교감 화면 실시간 3D(Three.js). 웹 자산은 `www/`, 번들러 없음(ES 모듈 그대로).
- BM: 선택형 보상 광고 + IAP. 전면 광고 · 뽑기 없음.
- 실행: `npm run preview` (http://localhost:8080) · 테스트: `npm test` · 네이티브 동기화: `npx cap sync`.
