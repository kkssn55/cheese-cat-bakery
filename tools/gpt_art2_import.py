#!/usr/bin/env python3
"""GPT 에셋 2차 8장(12-16, 파스텔 크레용 손그림 · 메인 치즈) → 게임 에셋.

원본: art/gpt/ (bg_interior · bg_town_square · sheet_staff_cats · sheet_desserts · sheet_furniture ·
      season_christmas · bg_capsule_machine · friend_visit)
결과:
  www/assets/img/ui/interior.webp       이웃 가게 그림 배경(ui/social_ui.js shopArt)
  www/assets/img/ui/town_square.webp    마을 여는 동안 배경(ui/town.js .town-loading)
  www/assets/img/ui/title_xmas.webp     12월 타이틀 키비주얼(ui/intro 의 #title.xmas)
  www/assets/img/ui/friend_visit.webp   이웃 '놀러가기' 머리 그림
  www/assets/img/cats/helper_*.webp     알바생 라떼 · 모카 · 베리 그림(data/meta.js art) + chef_cheese(마을 여는 중)
  www/assets/img/desserts/*.webp        디저트 아이콘 12종(ui/minigames.js 빵 받기 · 짝 맞추기)
  www/assets/img/furniture/*.webp       가게 가구 8종(data/furniture.js → 꾸미기 · 젤리 전용 · 수익 0)
bg_capsule_machine(뽑기 기계)은 반영하지 않는다: AGENTS.md '뽑기 없음' — 쓰임은 사람이 정한다(needs:human).

    python3 tools/gpt_art2_import.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gpt_art_import import save_webp, fit, backdrop, IMG  # noqa: E402
from logo_import import cutout  # noqa: E402  흰 배경을 가장자리부터 지운다(효과선처럼 떨어진 조각도 같이 남는다)
from PIL import Image  # noqa: E402
import numpy as np  # noqa: E402
from scipy import ndimage  # noqa: E402


def cells(path, rows, cols):
  """rows × cols 칸마다 한 조각(위 줄부터, 왼쪽부터). 칸 안의 흰 배경만 빼고 남은 것 전부를 한 그림으로"""
  im = Image.open(path).convert("RGB")
  return [cutout(clean(im.crop((im.width * c // cols, im.height * r // rows, im.width * (c + 1) // cols, im.height * (r + 1) // rows))))
          for r in range(rows) for c in range(cols)]


def clean(cell):
  """칸 가장자리에 걸친 옆 조각 부스러기(가장 큰 덩어리의 15% 미만이면서 칸 테두리에 닿는 것)를 흰색으로 지운다"""
  a = np.asarray(cell).copy()
  lab, n = ndimage.label((255 - a.astype(int)).max(2) > 30)
  if n < 2: return cell
  size = np.bincount(lab.ravel()); size[0] = 0
  edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
  for k in edge:
    if size[k] < 0.15 * size.max(): a[lab == k] = 255
  return Image.fromarray(a)

SRC = Path(__file__).resolve().parent.parent / "art/gpt"
STAFF = ["chef_cheese", "helper_latte", "helper_berry", "helper_mocha"]  # 2×2: 치즈 셰프 · 크림 베레(라떼) · 삼색 두건(베리) · 회색 안경(모카)
DESSERTS = ["croissant", "bread_loaf", "baguette", "cupcake", "shortcake", "choco_donut",
            "macaron", "cookie", "cheesecake", "pudding", "fruit_tart", "cinnamon_roll"]  # 3×4
FURNITURE = ["dessert_counter", "pastry_case", "brick_oven", "round_table",
             "gingham_chair", "jam_shelf", "pendant_lamp", "flower_pot"]  # 2×4


def main():
  out = {}
  out["ui"] = {n: backdrop(f, n + ".webp", 1280) for n, f in [
    ("interior", "bg_interior.webp"), ("town_square", "bg_town_square.webp"),
    ("title_xmas", "season_christmas.webp"), ("friend_visit", "friend_visit.webp")]}
  out["cats"] = {n: save_webp(fit(im, 320), IMG / "cats" / (n + ".webp"), 86)
                 for n, im in zip(STAFF, cells(SRC / "sheet_staff_cats.webp", 2, 2))}
  out["desserts"] = {n: save_webp(fit(im, 160), IMG / "desserts" / (n + ".webp"), 86)
                     for n, im in zip(DESSERTS, cells(SRC / "sheet_desserts.webp", 3, 4))}
  out["furniture"] = {n: save_webp(fit(im, 320), IMG / "furniture" / (n + ".webp"), 86)
                      for n, im in zip(FURNITURE, cells(SRC / "sheet_furniture.webp", 2, 4))}
  (IMG / "gpt_art2.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
  kb = sum(v["kb"] for g in out.values() for v in g.values())
  print(json.dumps(out, ensure_ascii=False)[:600], f"\n합계 {kb} KB")


if __name__ == "__main__":
  main()
