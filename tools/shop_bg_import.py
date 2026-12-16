#!/usr/bin/env python3
"""가게(베이커리 메인 화면) 배경 그림: GPT 에셋 2차 빵집 실내(art/gpt/bg_interior.webp) → www/assets/img/ui/shop_bg.webp.

받은 크기(1672×941) 그대로 — 휴대폰 고해상도 화면에서 흐려 보이지 않게(이웃 가게 그림 ui/interior.webp 는 1280).
앞에 서는 설비 · 손님 · 내 고양이가 그림 속 가구와 섞이지 않게 살짝 흐리게(가우스 1.1px) 구워 둔다
(캔버스 filter 는 오래된 iOS WebView 가 무시하므로 파일에 굽는다). 옅은 크림색 덮개는 game/render.js 가 그린다.

    python3 tools/shop_bg_import.py
"""
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art/gpt/bg_interior.webp"
OUT = ROOT / "www/assets/img/ui/shop_bg.webp"


def main():
  im = Image.open(SRC).convert("RGB").filter(ImageFilter.GaussianBlur(1.1))
  im.save(OUT, "WEBP", quality=80, method=6)
  print(OUT.relative_to(ROOT), im.size, OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
  main()
