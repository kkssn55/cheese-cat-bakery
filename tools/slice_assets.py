#!/usr/bin/env python3
"""레퍼런스 스티커 시트(cats.jpg, breads.jpg)를 투명 배경 스프라이트로 잘라낸다.

사용법: python3 tools/slice_assets.py
입력:  art/reference/*.jpg
출력:  www/assets/img/cats/*.png, www/assets/img/breads/*.png, icon.png, keyart.jpg
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "art/reference"
OUT = ROOT / "www/assets/img"

BG = np.array([253, 245, 232])  # 시트 배경 크림색


def components(mask):
    """4방향 연결 요소 라벨링 (scipy 없이)."""
    h, w = mask.shape
    labels = np.zeros((h, w), np.int32)
    boxes = []
    n = 0
    for sy in range(h):
        row = np.nonzero(mask[sy] & (labels[sy] == 0))[0]
        for sx in row:
            if labels[sy, sx]:
                continue
            n += 1
            labels[sy, sx] = n
            q = deque([(sy, sx)])
            x0 = x1 = sx
            y0 = y1 = sy
            area = 0
            while q:
                y, x = q.popleft()
                area += 1
                x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                        labels[ny, nx] = n
                        q.append((ny, nx))
            boxes.append((n, area, x0, y0, x1 + 1, y1 + 1))
    return labels, boxes


def slice_sheet(src, names, out_dir, max_side):
    im = Image.open(src).convert("RGB")
    a = np.asarray(im).astype(int)
    near_bg = np.abs(a - BG).sum(axis=2) < 30
    # 테두리에서 이어진 배경만 제거 (스티커 안쪽의 크림색은 유지)
    lab, boxes = components(near_bg)
    border = set(lab[0]) | set(lab[-1]) | set(lab[:, 0]) | set(lab[:, -1])
    border.discard(0)
    bg = np.isin(lab, list(border))
    lab, boxes = components(~bg)
    biggest = max(b[1] for b in boxes)
    stickers = [b for b in boxes if b[1] > biggest * 0.25]
    # 읽는 순서(위→아래, 왼→오)로 정렬
    stickers.sort(key=lambda b: (round((b[3] + b[5]) / 2 / (im.height / 6)), b[2]))
    assert len(stickers) == len(names), (len(stickers), names)
    out_dir.mkdir(parents=True, exist_ok=True)
    for (n, _, x0, y0, x1, y1), name in zip(stickers, names):
        alpha = Image.fromarray(((lab[y0:y1, x0:x1] == n) * 255).astype(np.uint8))
        alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
        spr = im.crop((x0, y0, x1, y1)).convert("RGBA")
        spr.putalpha(alpha)
        spr.thumbnail((max_side, max_side), Image.LANCZOS)
        spr.save(out_dir / f"{name}.png", optimize=True)
        print(name, spr.size)


if __name__ == "__main__":
    slice_sheet(REF / "cats.jpg", ["cheese", "choco", "milk", "calico"], OUT / "cats", 320)
    slice_sheet(REF / "breads.jpg",
                ["cheese_bread", "croissant", "strawberry_cake", "melon_pan", "choco_donut", "baguette"],
                OUT / "breads", 200)
    Image.open(REF / "icon.jpg").convert("RGB").resize((512, 512), Image.LANCZOS).save(OUT / "icon.png", optimize=True)
    key = Image.open(REF / "keyart.jpg").convert("RGB")
    key.save(OUT / "keyart.jpg", quality=85)
