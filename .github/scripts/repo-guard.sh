#!/usr/bin/env bash
# 추적 중인 파일에서 병합 충돌 표식, 10 MB 초과 파일, 시크릿으로 보이는 파일을 찾는다.
set -u
fail=0
MAX_BYTES=$((10 * 1024 * 1024))

# 1) 충돌 표식 (텍스트 파일만)
if hits=$(git grep -nI -E '^(<{7} |={7}$|>{7} )' -- . ':!.github/scripts/repo-guard.sh' ':!*.md'); then
  echo "::error::병합 충돌 표식이 남아 있다"
  echo "$hits"
  fail=1
fi

# 2) 큰 파일
while IFS= read -r -d '' f; do
  [ -f "$f" ] || continue
  size=$(wc -c < "$f")
  if [ "$size" -gt "$MAX_BYTES" ]; then
    echo "::error file=$f::$f 가 10 MB 를 넘는다 ($size bytes). 압축하거나 저장소 밖에 둔다 (AGENTS.md 7)"
    fail=1
  fi
done < <(git ls-files -z)

# 3) 시크릿으로 보이는 파일
if hits=$(git ls-files | grep -E '(^|/)(\.env(\..+)?|google-services\.json|GoogleService-Info\.plist|keystore\.properties)$|\.(jks|keystore|p8|p12|mobileprovision)$|service-account.*\.json$'); then
  echo "::error::시크릿으로 보이는 파일이 커밋되어 있다"
  echo "$hits"
  fail=1
fi

# 4) 잡파일 (경고만)
if hits=$(git ls-files | grep -E '(^|/)(__pycache__/|\.DS_Store$|node_modules/)|\.pyc$'); then
  while IFS= read -r f; do echo "::warning file=$f::커밋하면 안 되는 파일: $f"; done <<< "$hits"
fi

[ "$fail" -eq 0 ] && echo "저장소 검사 통과"
exit "$fail"
