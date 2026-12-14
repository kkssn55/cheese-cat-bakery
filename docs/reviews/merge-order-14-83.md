# PR #14와 검수 문서 4건의 병합 순서

2026-12-14 KST, main e0b3a52 기준. **#14 → #77 → #79 → #81 → #83** 순을 권장한다. 본체 기준을 먼저 고정하고 Batch 10 결과, 반입 후보 대조 두 건, 최종 검수표 순으로 읽기 위한 순서다. 문서 간 Git 의존성은 없어 #14가 대기 중이면 문서만 먼저 검토해도 된다.

| PR | 헤드 | 변경 범위 |
|---|---|---|
| #14 | f7c7c5f | GitHub 272파일, docs/reviews/ 변경 없음 |
| #77 | 1210548 | docs/reviews/batch10-topbar-7005222.md |
| #79 | 738f6a8 | docs/reviews/batch11-tripo-intake.md |
| #81 | 601fea8 | docs/reviews/tripo-four-roles.md |
| #83 | 5754d62 | docs/reviews/batch11/README.md |

각 헤드에 git diff --name-only --no-renames origin/main...HEAD를 적용했다. 이름 변경 양쪽을 포함해 #14는 275경로, 문서 PR은 각각 1경로다. 본체 대 문서 4쌍과 문서 간 6쌍 모두 동일 경로 및 파일·디렉터리 충돌 0건이다. GitHub도 5건 모두 main에 MERGEABLE로 표시했다.

경로 충돌 위험은 낮다. #79의 미확인 4종과 #81의 별도 후보 4종을 동일 목록으로 간주하지 않고 #83의 반입 보류 상태를 우선한다. 헤드나 main 변경 시 경로와 병합 가능 여부를 다시 확인한다. 실제 병합은 수행하지 않았다.
