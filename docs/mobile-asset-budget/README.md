# 모바일 에셋 반입 기준과 성능 예산

#14 `cbc4a99b4843062c5b4130f8c097f327cfbca1de` 기준. **대형 원본 두 건은 반입 보류, 캣타워는 베이크 비용 확인, 마을은 근거리 슬롯부터 순차 적용**한다. 아래 파일 측정은 Git 스냅샷 기준이다. 메모리·시간·프레임 상한은 저사양 실기기에서 검증할 설계 목표다.

## 실제 반입 상태

|출처|크기|삼각형 / 프리미티브|텍스처|판정|
|---|---:|---:|---|---|
|#14 앱 cattower.glb|74,740 B|1,764 / 10|없음|메인 베이크 4회 권고 초과. 캐시 재사용과 재질 병합 확인|
|main e0b3a52 치즈 태비|5,724,056 B|18,091 / 1|2048² ×3|미등록. 교감 후보로 가정해도 5 MiB 초과, 눈·리깅·메모리 재검수|
|main 회색 태비|951,308 B|10,080 / 1|2048² ×1|미등록. 작은 파일도 비압축 밉 포함 약 21.3 MiB|
|main 베이커리 건물|2,749,160 B|19,384 / 1|1024² ×3|미등록. 건물 슬롯 수치 안에 있음. 외형·접지 별도 검수|
|제보 가로수 / 빵 가로등|일부 원본 145~154 MB|4,993,102 / 4,875,088면(각 모델)|미확인|두 원본 모두 로컬 미확보. 삼각형 기준이라면 8천까지 각각 624배·609배 감축 필요|

- #14의 www 원본 합은 6,774,698 B, GLB는 캣타워 한 개다. tools/fixtures/meshopt_test.glb는 앱에서 제외했다. main은 16,029,791 B, GLB 4개 9,499,264 B다. 양쪽을 합산하지 않는다. [results.json](results.json)에 #14 슬롯 53개와 반입 메모 14건을 기록했다. 마을 ready는 0건이다. 다운로드 완료와 실제 런타임 등록을 구분한다. 사용자 제보의 빵 가로등을 합격 메모가 있는 front_streetlamp와 동일 버전으로 간주하지 않는다.
- 근거는 #14 AGENTS.md §7, .github/scripts/repo-guard.sh의 10×1024² 바이트, tools/check_glb.mjs의 5 MiB 권장·30만 삼각형 차단·2048px 권장 상한이다. 스토어 규정으로 해석하지 않는다. 10 MiB는 10 Mbps에서 전송만 약 8.39초, 5 MiB도 4.19초다. 2048² RGBA8 밉 전체는 16×4/3≈21.3 MiB이므로 치즈 태비 세 장은 64 MiB에 이른다. 500만 삼각형은 32비트 인덱스만 약 57 MiB다.
- **10,485,760 B 초과는 저장소 예외 없음**. 원본은 외부 제작 보관소에만 둔다. 파일을 나눠 가드만 피하지 않는다. 5~10 MiB 예외는 교감/인트로 대표 모델 한 개에 한해 검토한다. 슬롯·해시·기한·담당자·양 플랫폼 실측·저해상도 폴백을 PR에 남기고 검수자가 승인해야 한다. 용량 예외가 프레임·메모리·아트 탈락을 면제하지 않는다.

## 저사양 가로 화면 목표

1280×720 내부 렌더 기준. 파일당 호출은 한 번 그릴 때의 프리미티브 권장 수다. 프레임 합계는 반복 배치·양면·그림자·후처리 포함 실제 제출량이다.

|장면|개별 MiB / 삼각형|텍스처 긴 변|개별 호출|화면 삼각형 / 호출|GPU 에셋 상주|준비 p95|
|---|---|---:|---:|---:|---:|---|
|메인 2.5D|2 / 12,000|1024|4|40,000 / 60|64 MiB|콜드 조작 ≤3초|
|탑뷰 마을|2 / 8,000|1024|3|120,000 / 80|96 MiB|캐시 진입 ≤1.5초|
|교감 3D|5 / 50,000|2048|8|80,000 / 45|80 MiB|캐시 진입 ≤1.2초|
|인트로 3D|5 / 50,000|2048|8|100,000 / 55|64 MiB|첫 시각 반응 ≤0.8초|

메인은 GLB를 한 번 구워 스프라이트로 재사용한다. 베이크 작업은 한 번에 한 개로 제한한다. Canvas 2D의 drawImage 수와 GPU 호출 수는 따로 측정한다. 교감은 활성 묘종 하나만 상주한다. 인트로는 로딩을 가리지 않게 정지 컷을 먼저 보이고 건너뛰기 시 로딩을 취소한다.

마을 35개 × 8천 = 28만 삼각형이고 3호출씩이면 105회다. 예산 예시는 근거리 5×8천, 중거리 10×2천, 원거리 20×400, 바닥 3개 42천으로 합계 110천이다. 호출 5×3 + 10×1 + 20×1 + 12 = 57회다. 배경·고양이·효과에 남은 10천/23회가 부족하면 원거리 컬링과 공유 배치를 먼저 적용한다. 이 계산은 모든 슬롯이 동시에 보이는 스트레스 조건이다.

## 다운로드·메모리·시간

- 단위는 MiB다. 초기 기기별 압축 다운로드 100 이내(네이티브·런타임 20, 콘텐츠 80), 별도 CI 대리 지표 www 원본 80 이내. 압축 설치분은 iOS App Thinning 보고서와 Android 기기별 번들 산출물로 확인한다. 초기에는 메인·기본 교감 폴백·마을 코드 도형·인트로 정지 컷만 필수다.
- 추가 다운로드는 마을 3팩 96, 교감 2팩 64, 인트로·시즌 1팩 32로 총 192, 팩당 32, 초기 포함 292 이내다. 캐시는 설치분 제외 256 이내(완료 파일 192, 교체 임시 32, 베이크 32). 32 MiB 전송은 10 Mbps에서 약 27초다. 진입을 기다리게 하지 말고 선택 후 백그라운드로 받는다. 해시 검증 후 교체하고 현재 장면은 고정, 나머지는 최근 사용 순으로 퇴거한다. 중단·저장 공간 부족·오프라인이면 기존판 또는 폴백을 쓴다. #14 loadTownGLBs의 ready 전체 읽기는 향후 구역별 목록으로 제한한다.
- iOS 3 GB급, Android 4 GB급 각각 최소 1대에서 20회 콜드·캐시 진입, 10분 탑뷰 왕복 드래그와 교감 20회 교체를 측정한다. 앱과 WebView 관련 프로세스 합계 정상 300 MiB, 전환 피크 400 MiB, 언로드 30초 뒤 최초 대비 잔류 +15 MiB 이내를 목표로 한다. iOS Instruments footprint와 Android PSS를 각각 기록하고 GPU 수치는 중복 합산하지 않는다. 새 장면 전에 이전 텍스처·지오메트리·렌더 타깃을 해제한다.
- 30fps 모드 p95 프레임 ≤33.3ms, 일반 60fps ≤16.7ms. 저사양은 그림자·후처리부터 끄고 전환 중 100ms 이상 멈춤 0회를 목표로 한다. 캐시 미스 시 300ms 내 폴백을 표시한다. Three renderer.info의 calls/triangles를 모든 패스 합산하고 Xcode GPU Capture 또는 Android GPU Inspector로 검증한다. 정적 스캔만으로 합격 처리하지 않는다.

## 반입 순서와 품질 탈락선

1. 분리 조각, 로고·워터마크, 녹은 경계, 뒤틀린 귀·발, 기괴한 표정, 반복 생성 무늬, 플라스틱처럼 매끈한 반사와 쇠맛이 보이면 반려한다. 비금속은 metallic 0, roughness 0.65~0.9를 시작점으로 두고 실제 조명에서 본다. 파스텔은 아이콘에만 쓴다.
2. 제보 대형 모델은 자동 감면 한 번으로 끝내지 않는다. 가로수는 줄기와 잎 덩어리, 등은 기둥과 빵 실루엣을 다시 만들고 세부는 노멀·AO로 굽는다. 소품 LOD0/1/2는 8천/2천/400, 화면 높이 160px·64px 경계에 15% 히스테리시스를 둔다. 24px 미만은 빌보드 또는 생략한다. 교감은 5만/2.5만/1만으로 얼굴·눈꺼풀·귀 뒤 스킨 가중치를 보존한다.
3. UV·재질 병합 후 마을 512~1024, 대표 캐릭터 얼굴만 최대 2048로 줄인다. 색상 sRGB, 법선·마스크 선형. #14는 meshopt와 WebP 경로를 우선한다. Draco와 KTX2 필수 확장은 디코더 준비 전 차단한다. 향후 KTX2는 ASTC/ETC2 변환과 폴백 피크를 실측한 뒤 허용한다. 파일 압축으로 삼각형 수나 디코드 메모리가 자동 감소하지 않는다.
4. 최종 배율의 낮·밤·역광과 검은 털에서 작은 눈동자와 점 하이라이트가 구별되는지 확인한다. 눈 크기로 보정하지 않는다. 큰 타원 안구, 뒤집힌 눈꺼풀, 깜빡임 때 클리핑, 쓰다듬기 때 얼굴 붕괴, 장거리 반짝임, 분리된 발바닥은 반려한다. 기존 반려 고양이는 재등록하지 않는다.

## Claude용 슬롯 체크리스트

- [ ] props.json의 pantry/oven/shelf/counter는 빵·배지·주문 레이어 가림과 클릭 영역 확인. cattower는 perch와 베이크 재사용 확인. cat_cheese/milk/choco/calico는 kind actor와 꼬리·발 접지 확인.
- [ ] pet_cat 및 _milk/_calico/_choco/_grey 각각 data/coats.js와 파일명·본·클립·턱/귀 뒤 터치·눈 대비 확인. intro는 intro_cat.glb, ui/intro.js의 스킵·실패 폴백 확인.
- [ ] town.json ready에는 아래 접두사 없는 ID만 넣고 실제 파일은 town_<id>.glb로 둔다. js/data/town_content.js의 foot/fit/h·stage, js/game/town_props.js의 원점·Y축·앞 +Z·카메라 이동·이름표 및 동선 겹침 0 확인. 바닥 교체 시 기존 도형을 동시에 그리지 않는다. rejected와 recheck.passed 공란은 차단한다.

|마을 ID 묶음|개별 확인|
|---|---|
|bakery_lamps, bakery_flowerbox, bakery_roof_bread|벽 고정, 간판 y 6.3·1.8×0.9·높이 1.6|
|front_flowerbed, front_bench, front_streetlamp, front_arch|벤치 10,255면 메모는 8천 초과·발바닥 수정 전 보류. 가로등 합격본 해시 확인, 아치 통행 유지|
|lot_mailbox, lot_delivery_bike, lot_planters|바퀴·바구니 접합, 금속광 금지|
|plaza_flowerbeds, plaza_balloon_cart, plaza_flower_clock|풍선·시곗바늘 돌출, 분수와 거리|
|shops_fruit_stall, shops_bread_stand, shops_flower_cart, shops_lights, shops_jam_stand|꽃수레 rev2 검수자·날짜 기록 전 차단, 잼 가판 내보내기 후 재검사|
|farm_hay, farm_scarecrow, farm_bread_oven, farm_greenhouse|아궁이만 발광, 유리 오버드로 확인|
|station_vending, station_clock, station_town_sign, station_bike_rack|표지판 글자·로고 금지, 자전거 간섭 확인|
|park_sandbox, park_duck_boat, park_flowerfield, park_cat_statue, park_seesaw|동상 점눈, 꽃밭 원거리 LOD, 놀이기구 지면 확인|
|homes_mailboxes, homes_garden, homes_cat_well, homes_clothesline|우체통 합격본 반입 확인, 우물 안쪽 면·빨랫줄 실루엣 확인|
|farm_wheat, bakery_building, plaza_fountain|각각 12천/20천/10천 삼각형, 2/3/2 MiB, 3/5/4호출. 중복 바닥 제거|

## CI 적용

저장소 루트에서 실행한다. #14의 기존 단일 파일 검사와 저장소 가드는 유지한다. 협업 범위에 맞춰 아래 단계를 CI에 넣는 작업은 Claude에게 인계한다.

```yaml
- name: Mobile asset budget
  run: |
    python3 -B docs/mobile-asset-budget/test_budget.py
    python3 docs/mobile-asset-budget/audit.py > "$RUNNER_TEMP/mobile-assets.json"
```

```sh
# #14 체크아웃에서 새 소품 사전 검사
node tools/check_glb.mjs path/to/town_front_bench.glb --slot town_front_bench
python3 docs/mobile-asset-budget/audit.py --strict --slot town_front_bench path/to/town_front_bench.glb
# 고정 스냅샷 재현
tmp=$(mktemp -d)
git archive cbc4a99 www | tar -x -C "$tmp"
python3 docs/mobile-asset-budget/audit.py --root "$tmp" > "$tmp/report.json"
diff -u docs/mobile-asset-budget/results.json "$tmp/report.json"
```

기본은 GitHub Actions 경고를 stderr, JSON을 stdout으로 내보낸다. --strict는 경고 한 건부터 종료 1이다. 기존 캣타워 때문에 전체 트리에 strict를 적용하기 전에 신규 파일부터 검사한다. 미등록 다운로드명은 보수적으로 main 예산을 적용하며 실제 반입 시 --slot으로 재검사한다. 검사기는 GLB 2 JSON의 인덱스 또는 POSITION 개수로 TRIANGLES/STRIP/FAN을 세고 내장 이미지 헤더를 확인한다. 메시 정의당 한 번 계산하므로 인스턴스·노드 반복·실제 패스 수는 실기기에서 확인한다. 외부 참조·미인식 이미지·잘못된 헤더는 경고한다. 전체 glTF 유효성 검사나 시각 검수를 대체하지 않는다.
