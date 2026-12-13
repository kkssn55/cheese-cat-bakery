# 스토어 그래픽 임시본 (`PROVISIONAL` — 최종 아트 교체 전)

> **중요 안내**: 이 폴더의 모든 이미지는 **이슈 #7(임시 아트 교체: 알바생 5종 · 3D 고양이 리깅 GLB)** 및 **인트로 3D** 최종 에셋이 합류하기 전에, 기존 `www/assets/img/keyart.jpg`와 `docs/screenshots/*.png`를 바탕으로 스토어 규격과 레이아웃을 미리 검증하기 위해 생성한 **임시본(PROVISIONAL)** 입니다.
>
> - **실제 스토어 제출 금지**: 최종 아트 확정 후 `docs/screenshots/`에 6컷 최종 스크린샷을 갱신하고 `python3 docs/scripts/build-store-graphics.py`를 다시 실행하거나 디자이너 최종본으로 교체하세요.
> - **반려 에셋 미사용**: 기존 Tripo 고양이 GLB는 반려 상태이므로 일절 포함하지 않았습니다.
> - **스타일 원칙**: 앱 아이콘만 파스텔톤이며, Feature Graphic 및 스크린샷은 게임 에셋 본연의 색감과 명암을 유지합니다.

## 포함 파일 (규격 검증 완료)

| 파일 | 플랫폼 용도 | 해상도 / 포맷 | 상태 |
| :--- | :--- | :---: | :---: |
| `play_feature_graphic_1024x500.png` | Google Play Feature Graphic | `1024 × 500`, RGB PNG | 임시본 (규격 PASS) |
| `play_1920x1080_01_bakery.jpg` ~ `04_photo_mode.jpg` | Google Play 가로형 스크린샷 (4/6컷) | `1920 × 1080`, RGB JPEG | 임시본 (규격 PASS) |
| `ios_69_2868x1320_01_bakery.jpg` ~ `04_photo_mode.jpg` | App Store iPhone 6.9" 가로형 스크린샷 (4/6컷) | `2868 × 1320`, RGB JPEG | 임시본 (규격 PASS) |

## 최종 출시 전 추가 필요한 2컷 & 옵션
- 5번 컷: 이벤트 & 미니게임 가로 16:9 최종 캡처 (`docs/screenshots/meta_events.png`는 현재 1280×1080이라 재캡처 필요)
- 6번 컷: 친구 베이커리 방문·자랑·경쟁 가로 16:9 최종 캡처 (`docs/screenshots/social.png`는 현재 1280×1080이라 재캡처 필요)
- iPad 13인치 가로형(`2752 × 2064`) 6컷 (`TARGETED_DEVICE_FAMILY`에서 iPad 지원 유지 시 필수)
- 2번 컷(교감 탭)은 **리깅된 3D 고양이 최종 GLB**(이슈 #7) 교체 후 재캡처
