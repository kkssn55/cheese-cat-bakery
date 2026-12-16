#!/usr/bin/env python3
"""진열대 · 오븐 러시 · 레시피 화면의 빵 그림 6종에서 얼굴(눈 · 입 · 볼터치)을 없앤다(12-16 '얼굴 있는 빵은 빼줘').

- 같은 빵의 얼굴 없는 GPT 디저트 그림(www/assets/img/desserts)이 있으면 그것으로 바꾼다:
  바게트 · 크루아상 · 초코 도넛 · 딸기 케이크(쇼트케이크)
- 없는 치즈빵 · 멜론빵은 얼굴 자리(상자 안의 짙은 선 · 분홍 볼)를 지우고 주변 빵 결로 메운다(OpenCV inpaint).
원본(얼굴 있는 그림)은 art/reference/breads_with_face/ 에 둔다. 결과: www/assets/img/breads/<id>.png (파일 이름 그대로 덮어쓴다)

    pip install opencv-python-headless && python3 tools/noface_breads.py
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art/reference/breads_with_face"
OUT = ROOT / "www/assets/img/breads"
DESSERT = ROOT / "www/assets/img/desserts"
SWAP = {"baguette": "baguette", "croissant": "croissant", "choco_donut": "choco_donut", "strawberry_cake": "shortcake"}
FACE_BOX = {"cheese_bread": (0.28, 0.5, 0.78, 0.86), "melon_pan": (0.25, 0.45, 0.78, 0.78)}  # 얼굴이 있는 자리(가로 · 세로 비율)


def erase_face(im, box):
  import cv2
  a = np.asarray(im.convert("RGBA")); rgb = a[..., :3].astype(int); alpha = a[..., 3]
  h, w = alpha.shape; x0, y0, x1, y1 = box
  inbox = np.zeros((h, w), bool); inbox[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = True
  r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
  dark = (r * 3 + g * 6 + b) / 10 < 120                      # 눈 · 입 선
  pink = ((r - g) > 25) & (r > 180) & ((r - g) > (g - b) + 5)  # 볼터치 · 입 속(빵 결의 노랑 · 주황은 g - b 가 더 크다)
  mask = cv2.dilate(((dark | pink) & inbox & (alpha > 200)).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2)
  out = cv2.cvtColor(cv2.inpaint(cv2.cvtColor(np.ascontiguousarray(a[..., :3]), cv2.COLOR_RGB2BGR), mask, 6, cv2.INPAINT_NS), cv2.COLOR_BGR2RGB)
  return Image.fromarray(np.dstack([out, alpha]))


def main():
  for p in sorted(SRC.glob("*.png")):
    k = p.stem
    if k in SWAP: im = Image.open(DESSERT / f"{SWAP[k]}.webp").convert("RGBA")
    else: im = erase_face(Image.open(p), FACE_BOX[k])
    im.save(OUT / f"{k}.png", optimize=True)
    print(k, im.size, (OUT / f"{k}.png").stat().st_size // 1024, "KB")


if __name__ == "__main__":
  main()
