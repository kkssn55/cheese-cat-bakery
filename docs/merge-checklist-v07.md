# v0.7 통합 체크리스트 (사람 머지용)

> **대상 프로젝트**: 치즈냥 베이커리 (`cheese-cat-bakery`, `com.studioashbell.cheesecatbakery`)
> 기준: PR #16 통합 가이드(Antigravity, `docs/pr-merge-coordination.md` §5)의 순서 **#11 → #8 → #10 → #16** 위에 PR #14(반자동 코어) · #15 · #17 을 얹는다.
> 확인 시점: 2026-12-13 22:06 KST (13:06 UTC), `main` = `429d1ee`.
> **이 문서는 계획이다. 에이전트는 병합 · 승인하지 않는다** (AGENTS.md 1 · 5장). 아래 머지 버튼은 모두 @kkssn55 가 누른다.
> 시뮬레이션은 임시 워크트리(분리된 HEAD)에서만 했고 원격에는 아무것도 밀지 않았다.

## 1. 대상 PR

| PR | 브랜치 @ head | 내용 | `.github` 변경 | 사람 확인 |
| --- | --- | --- | --- | --- |
| #11 | `claude/zealous-brown-6gvs0c` @ `88c6edb` | 협업 규칙 · CI · 퍼펫 정리 (v0.6.0) | **있음** (CI · 템플릿 · CODEOWNERS · 빌드 워크플로) | **필수**: 워크플로 · 시크릿 사용처 검토 |
| #8 | `antigravity/mobile-qa-store-prep` @ `867cc8d` | 모바일 · 스토어 문서 | 없음 | 문서 검토 |
| #10 | `codex/polish-layer-rig` @ `f786adb` | `polish/` 연출 모듈 · Sheet 13~16 규격 | 없음 | — |
| #16 | `antigravity/integration-semi-auto` @ `14a71b0` | #11+#8+#10 통합 · #12 선별 이식 · 모바일 세이프 영역 | **있음** (#11 커밋을 포함해서) | **필수**: #11 머지 후 `Files changed` 에 `.github` 가 사라졌는지 |
| #14 | `claude/semi-auto-core` | 반자동 경영 코어 · 꾸미기 · 오븐 러시 · QA 수정 · 털색 슬롯 (v0.7.0) | **있음** (#11 커밋을 포함해서) | **필수**: #11 머지 후 `.github` 가 사라졌는지 |
| #15 | `codex/fix-unavailable-rewarded-ads` @ `a8f017a` | 광고 미연동 시 보상 · 횟수 차감 방지 | 없음 | — |
| #17 | `antigravity/firebase-minimal-server-spec` @ `71ce26d` | Firebase 최소 서버 스펙 문서 · 스키마 테스트 | 없음 | 서버 데이터 범위 검토 |
| #12 | `claude/upbeat-carson-ef1pln` @ `290b17c` | 폐기된 주문 쳐내기 코어 | 있음 | **머지하지 않고 닫기** (재사용분은 #16 이 선별 이식, 메인 코어는 #14 가 대체) |
| (PR 없음) | `claude/fervent-pascal-5302mc` @ `e8c4f24` | 마을 탑뷰 3D(문 밖 9개 구역) · 퍼펫 귀 수정 · ~~오븐 러시 1분~~(#14 로 이식됨) | 있음 (#14 → #11 커밋을 포함해서) | #14 머지 뒤 PR 로 올린다 → 6장 |

`.github` 를 바꾸는 PR(#11, 그리고 #11 을 품은 #16 · #14)은 사람이 워크플로를 직접 읽고 머지한다. 에이전트가 대신 머지하거나 승인하지 않는다.

## 2. 권장 순서와 실측 (시뮬레이션)

| 단계 | 머지 | 결과 | 충돌 | 누가 푸는가 |
| :---: | --- | --- | --- | --- |
| 1 | **#11** | 자동 병합 (33파일) | 0 | — |
| 2 | **#8** | 자동 병합 (25파일) | 0 | — |
| 3 | **#10** | 자동 병합 (28파일, `polish/` 만) | 0 | — |
| 4 | **#16** | 자동 병합 (#16 고유분 14파일) | 0 | — |
| 5 | **#14** | **충돌 4파일** | `www/js/game/world.js`(6) · `render.js`(3) · `layout.js`(1) · `www/js/data/meta.js`(1) | **Claude** (#14 에 `main` 을 머지해서) |
| 6 | **#15** | 자동 병합 (2파일) | 0 | — |
| 7 | **#17** | 자동 병합 (3파일, 문서 · 테스트) | 0 | — |
| — | #12 | 닫기 | — | 사람 |

- #16 이 #11 · #8 · #10 을 이미 품고 있어서 1~3 단계를 건너뛰고 #16 만 머지해도 결과는 같다. 그때 #8 · #10 · #11 은 GitHub 에서 자동으로 "merged" 가 된다. 각각 따로 보고 싶으면 1→2→3→4 순서대로.
- **5 단계 충돌 해소 방침**: 네 파일 모두 **#14 쪽**을 쓴다. #16 이 그 파일들에 넣은 것은 #12 의 손님 줄서기 · 분리(`separate` · `walkTo` · `BROWSE_SPOTS` · `queuePos`) · 주문 말풍선(`drawCustomerBubbles`)인데, #14 는 같은 문제를 다른 구조(고정 자리 3곳 + 한 마리 통로, 말풍선 없음)로 풀었다. 알바생 `star` 좌표도 #14 에서는 쓰지 않는다(알바생은 두 자리 교대).
- **순서를 바꿔도 결과는 같다**: #11 → #14 → #16 으로 해도 같은 네 파일이 충돌하고, #14 쪽으로 풀면 최종 트리가 **바이트 단위로 같다** (git tree `e98ac23…` 일치 확인). 차이는 누가 푸느냐뿐이다. 위 순서(#16 먼저)는 충돌 파일의 담당(Claude, AGENTS.md 3.1)이 직접 푼다.

### 5 단계 절차 (Claude 가 할 일)

```bash
git fetch origin
git switch claude/semi-auto-core
git merge origin/main              # 리베이스 금지 (AGENTS.md 2장)
git checkout --ours www/js/game/world.js www/js/game/render.js www/js/game/layout.js www/js/data/meta.js
git add -A && git commit --no-edit
npm test                           # + 아래 3장 검증
git push origin claude/semi-auto-core
```

그 뒤 CI 초록 → 사람이 #14 머지.

## 3. 최종 상태 검증 (7 단계까지 합친 트리에서 실측)

| 검증 | 결과 |
| --- | --- |
| `npm test` (idle_sim · 스모크 36단계 · 온라인 6 · 이상 감지 2) | PASS |
| `bash .github/scripts/repo-guard.sh` | PASS |
| `python3 docs/scripts/verify-mobile-setup.py` | PASS |
| `python3 docs/scripts/build-store-graphics.py --verify-only` | PASS |
| `node --test polish/*.test.mjs` | PASS (40/40) |
| `PYTHONPATH=polish python3 -m unittest polish/test_sheets.py` | PASS |
| `node --test tools/order_rush_core.test.mjs` | PASS |
| `node tools/mobile_qa_test.mjs` (#16, 기기 6종) | PASS |
| `node tools/firebase_schema_test.mjs` (#17) | PASS |
| `node tools/customer_test.mjs` (#16 이 #12 에서 가져온 것) | **FAIL — 예상됨**: #12 의 줄서기(`world.queue`)를 검사하는 테스트라 #14 구조에 없다. CI(`npm test`)에는 들어 있지 않다. #14 의 스모크 테스트가 같은 목적(겹침 0, 실제 스프라이트 폭, 게임 4분 매 프레임)을 맡는다 → 5 단계에서 Claude 가 지우거나 #14 구조로 다시 쓴다 |

남는 것: `www/js/minigame/order_rush_core.js`(#12 의 오븐 예약 · 콤보 규칙을 떼어 낸 순수 모듈)는 #14 의 오븐 러시가 아직 쓰지 않는다. 지워도 되고, 오븐 러시 확장 때 가져다 써도 된다.

## 4. 머지 전 사람이 볼 것

- [ ] #11: `.github/workflows/*.yml` 트리거(경로 · `[testflight]` 태그) · 시크릿 이름 · `CODEOWNERS` 확인 후 머지
- [ ] #8 · #10 · #16: #11 머지 직후 각 PR 의 `Files changed` 에서 `.github` 가 사라졌는지 (남아 있으면 그 PR 은 멈추고 이슈로)
- [ ] #16 머지 후: Claude 에게 "#14 에 main 머지"를 맡기고, CI 초록을 본 뒤 #14 머지
- [ ] #15 · #17 머지 (순서 무관)
- [ ] #12 닫기 (머지 금지)
- [ ] #14 머지 후: 마을 탑뷰 브랜치(`claude/fervent-pascal-5302mc`)를 PR 로 올리게 하고(6장), 드래그 추종 버그 수정과 CI 초록을 본 뒤 머지
- [ ] 각 단계마다 `main` CI 초록 확인. 빨간 단계에서 멈추고 다음으로 넘어가지 않는다
- [ ] 스토어 제출 · 결제 · 외부 계정 변경은 이 체크리스트에 없다 (`needs:human` 이슈 #4 · #5 · #6 별도)

## 5. 되돌리기

각 머지는 GitHub 의 "Revert" 버튼으로 되돌린다(새 PR 이 생긴다). `main` 강제 푸시 · 리셋은 하지 않는다.

## 6. 마을 탑뷰 브랜치 — 8 단계 (2026-12-13 23:18 KST 확인, 병합하지 않음)

`claude/fervent-pascal-5302mc` 는 다른 세션의 브랜치이고 PR 이 없다. **이 문서는 순서만 적는다. 그 브랜치에 푸시하거나 #14 에 합치지 않았다.**

| 커밋 | 내용 | 통합 상태 |
| --- | --- | --- |
| `581f290` | 퍼펫 귀가 머리에서 떨어지거나 과하게 꺾이던 문제 수정 (타이틀 · 메인) | 그 브랜치에만 있음 |
| `b3b3ae6` | `claude/semi-auto-core` 를 따라간 머지 | — |
| `ed984ae` | 오븐 러시 3분 → **1분(60초)** · 보상 재조정 · 결과 그림 비율 | **#14 에 이식됨** (`git cherry-pick -x`, 스모크 테스트 충돌을 풀어서 패치가 조금 다르다). #14 는 그 위에 1분 보상 곡선 표 · 검증(`tools/idle_sim.mjs` 7.5)을 더했다 |
| `e8c4f24` | 마을 탑뷰(3D) · 문 바깥 9개 구역 · 드래그 패닝 | 그 브랜치에만 있음 |

**순서**: 5 단계(#14 머지) 뒤 → 그 브랜치가 `main` 을 머지(리베이스 금지)하고 PR 을 연다 → 아래 버그 1 수정 → CI 초록 → 사람이 머지. #14 를 머지하기 전에 그 브랜치를 #14 에 합치지 않는다(한 PR = 한 주제).

**충돌 실측** (`git merge-tree`, #14 head `808fcc3` ← `e8c4f24`): 3파일.

| 파일 | 충돌 | 푸는 법 |
| --- | --- | --- |
| `tools/idle_sim.mjs` | 3곳 — #14 가 더한 import(`MINI_COST` · `ENERGY_REGEN_SEC` · `fs`) · `rushStat`/`growthRate` 변수 · `rushStat = stat` | 둘 다 (#14 쪽 줄을 남김) |
| `tools/smoke_test.mjs` | 2곳 — 러시 타이머 검사 · 털색 슬롯 단계 뒤에 마을 단계 끼우기 | 러시 검사는 **#14 쪽**(1:00 표시도 허용, 앞쪽 루프에서 `live` 를 이미 만든다), 나머지는 둘 다 |
| `www/css/style.css` | 1곳 — 러시 CSS 뒤 `.town-card` 두 줄 | 둘 다 |

이대로 푼 트리를 임시 워크트리에서 `npm test` 전체로 돌려 **PASS** (스모크에 "마을 탑뷰 (webgl): 구역 9곳 … 122 draw calls" 단계 포함, node --test 15/15).

### 6.1 실플레이 QA (기기 6종 가로 · 노치 세이프 영역 흉내, Playwright 실제 드래그 · 탭)

`e8c4f24` 를 그대로 서빙하고 확인용 변수 하나(`window.__townT`)만 응답 사본에 넣었다. 스크립트는 저장소에 넣지 않았다(그 브랜치 코드를 대상으로 하므로 그 PR 에서 테스트로 옮길 것).

| 기기 | 화면 | 진입(문 탭) | 상단 바 면적 · 세이프 영역 | 이름표 겹침 | 경계 4모서리 | 9개 구역 탭 → 카메라 · 카드 | 손가락 추종 | 걷는 캐릭터 14 | draw calls · 프레임 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| iPhone SE | 667×375 | webgl ✓ | 2.9% · 안쪽 | 0 | ✓ | **7/9** (가게 · 문 앞 마당 실패 → 버그 1) | **1.66배** | 길 밖 0 · 가게 안 0 | 114 · 0.68ms |
| iPhone 15 | 852×393 | ✓ | 2.3% · 안쪽 | 0 | ✓ | 9/9 | 1.35배 | 0 · 0 | 149 · 0.72ms |
| 15 Pro Max | 932×430 | ✓ | 2.4% · 안쪽 | 0 | ✓ | 9/9 | 1.48배 | 0 · 0 | 122 · 0.73ms |
| Galaxy | 915×412 | ✓ | 2.3% · 안쪽 | 0 | ✓ | 9/9 | 1.36배 | 0 · 0 | 138 · 0.69ms |
| iPad | 1180×820 | ✓ | 2.3% · 안쪽 | 0 | ✓ | 9/9 | 1.75배 | 0 · 0 | 85 · 0.71ms |
| 데스크톱 | 1280×720 | ✓ | 2.9% · 안쪽 | 0 | ✓ | 9/9 | 1.75배 | 0 · 0 | 91 · 0.72ms |

- 공통: 콘솔 오류 0, 가게로 복귀 후 마을 DOM · 3D 자원 정리, 관성은 멈춘다, 구역 카드는 세이프 영역 안 · 상단 바와 안 겹침, 마을에서는 베이커리 HUD 가 안 보인다(마을 층이 덮음), 걷는 캐릭터는 길 중심선에서 최대 0.95 이내.
- 스크린샷: `docs/screenshots/town_qa_se_enter.png`(SE 진입 — 토스트가 가게 이름표를 덮음, 버그 2), `docs/screenshots/town_qa_promax_plaza.png`(분수 광장 탭 → 카메라 이동 · 카드).

### 6.2 그 브랜치에 넘길 수정 제안 (그 PR 에서 고친다)

1. **[버그] 지도가 손가락보다 1.35~1.75배 더 움직인다.** `www/js/ui/town.js` `loop()` 가 손가락을 누르고 있는 동안에도 관성 속도(`t.vel`)를 매 프레임 더한다(`pointermove` 가 속도를 계속 갱신하고, 손을 멈춘 채 누르고 있으면 그만큼 더 미끄러진다). SE 의 구역 2곳 실패도 이 때문(끌어온 이름표가 화면 밖으로 넘어감). 한 줄 수정 — 드래그 중에는 관성을 건너뛴다:
   ```js
   } else if (!t.root.classList.contains('dragging') && (t.vel.x || t.vel.z)) {
   ```
   응답 사본에만 이 한 줄을 넣고 다시 돌린 결과: **6종 모두 추종 1.00배 · 9/9 구역 통과**(나머지 항목 변화 없음). 스모크 테스트에 "200px 끌면 카메라도 200px 분량만" 검사를 추가할 것.
2. **[겹침] 탭 가능한 토스트가 마을 위에 뜬다.** `#toasts`(z-index 30) · `.toast.tap`(pointer-events auto)라서 진입 직후 "포토카드 '오픈 기념' 획득!" 이 2.6초 동안 가게 이름표를 덮고 탭을 가로챈다. 마을이 열려 있는 동안 토스트를 미루거나 마을 상단 바 아래로 내린다.
3. **[터치 영역] 폰에서 "◀ 가게로" 버튼이 작다.** 실제 크기 70×27(SE) · 74×28 · 81×31px — 44pt 권장보다 낮다. 화면 축소 비율을 감안해 폰에서 높이를 키운다(iPad · 데스크톱은 48~52px 로 충분).
4. (작음) 가게 구역에 "치즈냥 베이커리" 이름표와 3D 간판 글자가 함께 보여 같은 글이 두 번 나온다.
5. (연결 대기) 마을 고양이는 코드 3D 고양이다. Tripo 털색 GLB(`pet_cat_<coat>`)는 반입되면 교감 화면과 같은 슬롯을 마을에서도 읽게 한다 — 통합 뒤 작업.


### 6.3 구역 콘텐츠 연결 (8 단계에서 그 PR 이 할 일)

#14 에 들어간 `www/js/game/town_layer.js`(`createTownLayer`: 구역 단계 소품 27종 + 바닥 교체 3곳 + `town.json` GLB 읽기를 한 번에) ·
`www/js/data/town_content.js` · `www/js/game/town_props.js` · `www/assets/models/town.json` 을 마을 화면(`www/js/ui/town.js`)이 읽게 하는 곳은 아래 아홉 군데다.
임시 워크트리에서 `e8c4f24` 에 그대로 붙여 실측했다(원격에는 아무것도 밀지 않음). meshopt 디코더(`www/vendor/three/addons/libs/meshopt_decoder.module.js`)는 #14 에 있으므로 #14 가 먼저 머지돼야 GLB 를 읽는다.

```js
// 1) import
import { createTownLayer } from '../game/town_layer.js';
import { zoneOpen } from '../data/town_content.js';
// 2) 잠금 판정을 한곳으로 (data/town.js ZONES 의 unlock 필드는 지운다)
export const zoneUnlocked = (z) => zoneOpen(S, z.id);
// 3) initGL: buildTown(t) 바로 앞
t.layer = await createTownLayer(THREE, S, { mat: kit.mat });
// 4) 베이커리: 몸 · 받침 · 지붕 · 굴뚝 · 차양 · 문 · 손잡이 · 창 블록을 감싼다 (간판 sign(...) 은 밖에 둔다 — 글자는 마을이 그림)
if (t.layer.useCode('bakery_building')) { /* 지금 코드 그대로 (t.chimney 포함) */ } else { scene.add(t.layer.base.bakery_building); t.chimney = null; }
// 5) 분수: 수반 · 물 · 기둥 · 접시 · 물줄기(t.spout)를 감싼다 (광장 바닥판 · 가로등 · 벤치 · 안내판 · 나무는 밖에)
if (t.layer.useCode('plaza_fountain')) { /* 지금 코드 그대로 */ } else { scene.add(t.layer.base.plaza_fountain); t.spout = null; }
// 6) 재료 농장 밀밭 6줄
if (t.layer.useCode('farm_wheat')) for (let r = 0; r < 6; r++) block(-27.5, -12.4 + r * 1.35, 6.2, 0.9, 0.55, r % 2 ? '#f2d36b' : '#e9c45a');
else scene.add(t.layer.base.farm_wheat);
// 7) buildTown 끝, mergeStatic(t) 바로 앞: 소품 27종 · 움직이는 것 표시 (없는 것은 건너뛰고, 물 높이는 각자 기억)
scene.add(t.layer.props);
for (const m of t.water) m.userData.y0 = m.position.y;
for (const o of [mill, t.spout, ...t.water, ...t.puffs]) if (o) o.userData.dyn = true;
//    루프: 분수 · 굴뚝이 GLB 면 물줄기 · 연기를 건너뛴다. 물 높이를 인덱스(i ? 0.06 : 0.62)로 정하지 않는다 (분수가 빠지면 연못이 뜬다)
if (t.spout) t.spout.scale.y = 0.6 + Math.sin(t.time * 6) * 0.08;
t.water.forEach((m, i) => { m.position.y = m.userData.y0 + Math.sin(t.time * 2 + i) * 0.015; });
t.puffs.forEach((p, i) => { p.visible = !!t.chimney; if (!t.chimney) return; /* 지금 코드 그대로 */ });
// 8) 구역 카드(select)에 단계 줄
((i) => h('p', { class: 'move stage' }, h('b', {}, '단계 '), !i.open ? '잠겨 있어요' : `${i.name} ${i.stage}/${i.max}단계 · ${i.next ? `다음: ${i.next.hint} (${i.next.label} ${i.next.have}/${i.next.need})` : '다 자랐어요'}`))(t.layer.info(z.id))
// 9) disposeGL: t.kit.dispose() 다음
t.layer?.dispose();
```

바닥 교체 실측 (2026-12-14, 후반 상태, 같은 워크트리 + 위 아홉 군데, 테스트 meshopt GLB 를 `page.route` 로 끼움):

| 경우 | 바닥 교체 | 물줄기 · 연기 | 연못 물 높이 | 오류 · 경고 | 마을 닫기 |
| --- | --- | --- | --- | --- | --- |
| `ready` 비어 있음 (지금) | 3곳 모두 코드 도형 | 그대로 | 0.06 | 0 · 0 | 자원 해제 |
| 밀밭 · 베이커리 · 분수 GLB | 3곳 모두 GLB (코드 도형 안 그림) | 꺼짐 | 0.06 (인덱스 버그 없음) | 0 · 0 | 자원 해제 |
| 분수만 깨진 파일 | 분수는 코드 분수 | 그대로 | 0.06 | 0 · 경고 1줄 | 자원 해제 |

실측 (데스크톱 1280×720, 후반 상태 = 모든 구역 3단계, 소품 27종):

| 항목 | 결과 |
| --- | --- |
| 콘솔 오류 · 경고 | 0 · 0 |
| 기본 건물과 겹침 | 0 (벽 · 지붕 소품 — 등불 · 빵 간판 — 과 밭 속 허수아비는 일부러 붙임) |
| 걷는 캐릭터가 소품 바닥 안 | 0 / 669 표본 (8초) |
| draw calls (입구 화면) | 144 → 165 (재질을 마을과 같이 써서 소품 수만큼 늘지 않음. 따로 쓰면 232) |
| 프레임 | 1.25 → 1.44 ms |
| 구역 카드 | 초반 "테라스 자리 0/3단계 · 다음: 가구를 3개 꾸미면 마당에 화단이 생겨요 (꾸민 가구 0/3)", 후반 "꽃 아치 마당 3/3단계 · 다 자랐어요" (9곳 모두 확인) |

- 그림: `docs/screenshots/town_zones_preview_front.png` (후반 상태 문 앞 마당 — 등불 · 창가 꽃 상자 · 지붕 빵 간판 · 화단 · 꽃 아치 · 벤치 · 별관 소품, 카드에 단계 줄).
- 통합 뒤 `town_content.js` 의 `ZONE_RECT` 사본을 `data/town.js` 에서 import 하도록 바꾸고, 스모크 테스트에 "후반 상태로 마을을 열면 소품 27개 · 구역 카드 단계 줄" 단계를 더한다.
