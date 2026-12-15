#!/usr/bin/env bash
# 마을 화면 ↔ 꾸미기 연결 (#99). 비주얼 재작업 브랜치가 들어간 main 위에서 저장소 루트에서 실행.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
git apply --index --check tools/patches/deco_town_hookup.patch
git rm -q --ignore-unmatch -r \
  tools/deco_thumbs.mjs \
  tools/town_deco.test.mjs \
  www/js/data/town_deco.js \
  www/js/ui/town_edit.js \
  www/assets/img/deco
git apply --index tools/patches/deco_town_hookup.patch
echo "연결 완료: npm test 로 확인 (tools/deco_town_e2e.mjs 포함)"
