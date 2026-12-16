# 세이브 / 오프라인 보상 QA 스펙

- 앱 ID: `com.studioashbell.cheesecatbakery` (Studio Ashbell)
- 대상: main v0.5.0 코드 + PR #14(반자동 코어 v0.7.0) 문서 기준 값. 기존 코드·수치는 바꾸지 않는다.
- 방향: 가로형 힐링 고양이 타이쿤. 메인은 차분한 꾸미기·경영(반자동 **8초당 1코인**, 오프라인 **8시간** 상한), 주문 러시는 분리된 선택형 1분 미니게임, HUD 최소, **선택형 보상광고만**(강제 광고 없음), 파스텔은 아이콘에만.
- 상태 표기: 구현 / 부분 / **미구현** / **확인 필요**

## 1. 검증 매트릭스

| # | 관점 | 기대 동작 | 코드 근거 | 상태 | 테스트 |
|---|---|---|---|---|---|
| 1 | 오프라인 8시간 상한 | 20시간 자리비움도 8시간분만 지급 | main `rules.js` `OFFLINE_MAX_SEC=8*3600`, `world.js applyOffline()`의 min(…) / PR #14 `idle.js offlineIncome` | 구현 | 모델 + 정적 검사 |
| 2 | 8초/1코인 + 중복 지급 방지 | ticks=floor(sec/8), 수령 후 `lastSeen` 갱신으로 재수령 0 | PR #14 `idle.js`(TICK_SEC=8, TICK_BASE=1), `saveState()`가 `lastSeen` 갱신 | 구현(main은 구 수식, PR #14 병합 후 적용) / UI 이중 탭 방지 **확인 필요** | 모델 |
| 3 | 시간 역행 / 기기 시계 변경 | 역행 시 지급 0, 정방향 조작은 8시간 상한으로 제한 | `Math.max(0, …)` 클램프, `online.js checkClock()`의 `clock_back` 로그 | 역행 구현. 정방향 클라이언트 차단 **미구현**(서버 감지는 PR #17 스펙 단계) | 모델 |
| 4 | 저장 손상 폴백 | 손상 JSON이면 새 게임 상태로 시작 | `state.js loadState()` try/catch + `defaultState()` | 구현. 단 백업 슬롯·체크섬 **미구현**, `importSave()`의 `JSON.parse`는 try/catch 없음 → **확인 필요** | 정적 검사 |
| 5 | 재실행 / 백그라운드 복귀 | pause 시 저장, 복귀 시 8초 단위로 정산. 30분 미만은 자동 지급하고 30분 이상일 때만 정산 모달 | `main.js onPause`/`onResume`, `OFFLINE_MIN_SEC=60` | 구현 | 정적 검사 |
| 6 | 선택형 보상광고 vs 오프라인 보상 | 기본 수령(×1)은 무료·광고 없음, 광고는 별도 선택 버튼(×2) | `ui.js showOffline()`의 `#offline-claim` / `#offline-double` (`showRewarded('offline_double')`) | 구현 | 정적 검사 |
| 7 | 가로형 최소 HUD 겹침 금지 | 오프라인 모달이 HUD 위에 독립적으로 표시 | `docs/mobile-landscape-qa-checklist.md`, `tools/mobile_qa_test.mjs`(PR #16) 참고 | 브라우저 실측은 해당 도구 소관, 여기서는 중복하지 않음 | — |

## 2. 정직한 공백 목록

1. 정방향 기기 시계 조작을 클라이언트에서 막지 않는다 (**미구현**). 상한 8시간이 피해 한도.
2. 저장 체크섬/백업 슬롯 **미구현**. 손상 시 조용히 새 게임.
3. `importSave()` 잘못된 JSON 예외 처리 **확인 필요**.
4. 오프라인 모달 이중 표시 시 중복 수령 UI 가드 **확인 필요**(`lastSeen` 갱신으로 실질 방지될 것으로 보임).
5. PR #14 스모크 테스트의 `#offline-double` 라이브 틱 경합은 이슈 #13에 기록됨.

## 3. 혼동 금지 규칙

오프라인 보상은 광고를 보지 않아도 받을 수 있어야 하며, 광고는 선택형 2배 버튼으로만 제공한다. 다른 보상광고 위치(boost, energy 등)와 문구·버튼을 공유하지 않는다.
