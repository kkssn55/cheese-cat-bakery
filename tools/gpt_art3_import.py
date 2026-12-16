#!/usr/bin/env python3
"""GPT 에셋 3차 8장(12-16, 파스텔 크레용 손그림 · 메인 치즈) → 게임 에셋.

원본: art/gpt/ (sheet_guest_cats · sheet_cheese_poses · sheet_ingredients · sheet_ui_icons ·
      season_spring · bg_interior_night · tutorial_steps · loading_cheese)
결과:
  www/assets/img/guest_cats/*.webp        새 손님 6종(data/customers.js sticker 'guest_cats/<이름>')
  www/assets/img/cheese/pose_*.webp   치즈 포즈 8종(ui 창 머리 그림: 이름 짓기 · 다녀오셨어요 · 놀이 결과 · 추억 지키기)
  www/assets/img/ingredients/*.webp   재료 아이콘 12종(재료 창고 선반은 밀가루 · 우유 · 달걀, 나머지 9종은 다음 레시피용)
  www/assets/img/icons/*.webp         UI 아이콘 12종(메뉴 버튼)
  www/assets/img/ui/title_spring.webp 3–5월 타이틀(ui/intro 의 #title.spring)
  www/assets/img/ui/interior_night.webp 밤(19–6시) 이웃 가게 그림
  www/assets/img/ui/tutorial_[1-3].webp 게임 방법 3단계(설정 › 게임 방법)
  www/assets/img/cheese/loading.webp  첫 로딩 화면 치즈

    python3 tools/gpt_art3_import.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gpt_art_import import save_webp, fit, backdrop, IMG  # noqa: E402
from gpt_art2_import import cells, SRC  # noqa: E402
from logo_import import cutout  # noqa: E402
from PIL import Image  # noqa: E402

GUESTS = ["baby_cat", "student_cat", "granny_cat", "gentleman_cat", "lady_cat", "sporty_cat"]  # 2×3
POSES = ["idle", "run", "oven", "serve", "surprise", "joy", "sleepy", "wave"]  # 2×4
INGREDIENTS = ["flour", "milk", "egg", "butter", "strawberry", "chocolate",
               "sugar", "honey", "cheese", "cream", "vanilla", "nuts"]  # 3×4
ICONS = ["coin", "heart", "star", "gear", "mail", "home", "bag", "calendar", "bell", "search", "check", "gift"]  # 3×4


def main():
  out = {}
  out["guest_cats"] = {n: save_webp(fit(im, 320), IMG / "guest_cats" / (n + ".webp"), 86)
                   for n, im in zip(GUESTS, cells(SRC / "sheet_guest_cats.webp", 2, 3))}
  out["cheese"] = {"pose_" + n: save_webp(fit(im, 320), IMG / "cheese" / ("pose_" + n + ".webp"), 86)
                   for n, im in zip(POSES, cells(SRC / "sheet_cheese_poses.webp", 2, 4))}
  out["cheese"]["loading"] = save_webp(fit(cutout(Image.open(SRC / "loading_cheese.webp").convert("RGB")), 360),
                                       IMG / "cheese" / "loading.webp", 86)
  out["ingredients"] = {n: save_webp(fit(im, 128), IMG / "ingredients" / (n + ".webp"), 86)
                        for n, im in zip(INGREDIENTS, cells(SRC / "sheet_ingredients.webp", 3, 4))}
  out["icons"] = {n: save_webp(fit(im, 96), IMG / "icons" / (n + ".webp"), 88)
                  for n, im in zip(ICONS, cells(SRC / "sheet_ui_icons.webp", 3, 4))}
  out["ui"] = {n: backdrop(f, n + ".webp", 1280) for n, f in [
    ("title_spring", "season_spring.webp"), ("interior_night", "bg_interior_night.webp")]}
  out["ui"].update({f"tutorial_{i + 1}": save_webp(fit(im, 420), IMG / "ui" / f"tutorial_{i + 1}.webp", 86)
                    for i, im in enumerate(cells(SRC / "tutorial_steps.webp", 1, 3))})
  (IMG / "gpt_art3.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
  kb = sum(v["kb"] for g in out.values() for v in g.values())
  print(json.dumps(out, ensure_ascii=False)[:500], f"\n합계 {kb} KB")


if __name__ == "__main__":
  main()
