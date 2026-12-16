#!/usr/bin/env python3
"""GPT 에셋 4차(+5 · 6차 중 기능 화면에 쓰는 것) → 게임 에셋. 나머지 장면 · 카드 · 스티커 시트는 이야기 앨범(tools/gpt_story_import.py).

원본: art/gpt/ (season_summer · season_halloween · season_autumn · season_winter · sheet_marong ·
      bg_oven_rush · banner_season_pass · banner_jelly_shop · bg_night_square)
결과:
  www/assets/img/ui/title_{summer,halloween,autumn,winter}.webp  계절 타이틀(data/gpt_art2.js titleSeason)
  www/assets/img/cats/marong_{1..4}.webp   라이벌 마롱 2×2(css/art.css 대결 카드 대사 옆)
  www/assets/img/ui/oven_rush.webp         오븐 러시 창 배경
  www/assets/img/ui/{season_pass,jelly_shop}.webp  상점 › 냥젤리 · 냥패스 머리 그림
  www/assets/img/ui/town_square_night.webp 밤에 마을 여는 동안 배경

    python3 tools/gpt_art4_import.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gpt_art_import import save_webp, fit, backdrop, IMG  # noqa: E402
from gpt_art2_import import cells, SRC  # noqa: E402


def main():
  out = {"ui": {n: backdrop(f, n + ".webp", 1280) for n, f in [
    ("title_summer", "season_summer.webp"), ("title_halloween", "season_halloween.webp"),
    ("title_autumn", "season_autumn.webp"), ("title_winter", "season_winter.webp"),
    ("oven_rush", "bg_oven_rush.webp"), ("town_square_night", "bg_night_square.webp")]}}
  out["ui"].update({n: backdrop(f, n + ".webp", 960) for n, f in [("season_pass", "banner_season_pass.webp"), ("jelly_shop", "banner_jelly_shop.webp")]})
  out["cats"] = {f"marong_{i + 1}": save_webp(fit(im, 320), IMG / "cats" / f"marong_{i + 1}.webp", 86)
                 for i, im in enumerate(cells(SRC / "sheet_marong.webp", 2, 2))}
  (IMG / "gpt_art4.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
  print(json.dumps(out, ensure_ascii=False)[:300], "\n합계", sum(v["kb"] for g in out.values() for v in g.values()), "KB")


if __name__ == "__main__":
  main()
