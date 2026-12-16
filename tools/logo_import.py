#!/usr/bin/env python3
"""치즈냥 베이커리 로고 CI 3종 → 게임 에셋.

원본(확정본, 흰 배경): art/logo/logo_{horizontal,emblem,vertical}.webp
결과: www/assets/img/logo/logo_{horizontal,emblem,vertical}.webp (투명 배경)
  - 가로형: 배너 · 헤더 (로딩 화면 위 간판 · 설정 머리)
  - 원형 엠블럼: 간판 · 배지 (타이틀 키비주얼 가게 간판 · 마을 베이커리 이름표 · 폴라로이드 사진 도장)
  - 세로형: 타이틀 화면
앱 아이콘은 바꾸지 않는다(assets/ 그대로).

    python3 tools/logo_import.py
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art/logo'
OUT = ROOT / 'www/assets/img/logo'
# 이름: (긴 변 픽셀, 원형인가)
LOGOS = {'horizontal': (1200, False), 'emblem': (512, True), 'vertical': (800, False)}


def cutout(im, round_=False):
    a = np.asarray(im.convert('RGB')).astype(int)
    H, W, _ = a.shape
    d = (255 - a).max(2)  # 흰 배경에서 얼마나 먼가
    if round_:
        # 원형: 갈색 테두리 바깥만 지운다 — 가장 바깥 어두운 고리를 찾아 그 반지름 밖을 투명
        dark = d > 90
        yy, xx = np.mgrid[:H, :W]
        cy, cx = (H - 1) / 2, (W - 1) / 2
        r = np.hypot(yy - cy, xx - cx)
        ri = r.astype(int)
        frac = np.bincount(ri[dark], minlength=ri.max() + 1) / np.maximum(np.bincount(ri.ravel()), 1)
        rmax = max(i for i, f in enumerate(frac) if f > 0.5)  # 바깥 갈색 고리의 바깥 끝
        alpha = np.clip((rmax + 1.5 - r) / 2.0, 0, 1)
    else:
        bgish = d <= 30
        lab, _ = ndimage.label(bgish)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        bg = np.isin(lab, list(edge))
        # 글자 · 테두리로 둘러싸인 작은 흰 틈도 배경(거의 순백만)
        lab2, n = ndimage.label(d <= 8)
        for k in range(1, n + 1):
            m = lab2 == k
            if m.sum() < 0.002 * H * W: bg |= m
        alpha = 1 - bg.astype(float)
        alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))) / 255
        alpha = np.minimum(alpha, np.clip(d / 30, 0, 1) + (1 - bg))  # 가장자리 흰 번짐 줄이기
    rgba = np.dstack([a, (np.clip(alpha, 0, 1) * 255).astype(int)]).astype(np.uint8)
    out = Image.fromarray(rgba, 'RGBA')
    return out.crop(out.getbbox())


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name, (side, round_) in LOGOS.items():
        im = cutout(Image.open(SRC / f'logo_{name}.webp'), round_)
        s = side / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        p = OUT / f'logo_{name}.webp'
        im.save(p, 'WEBP', quality=88, method=6)
        total += p.stat().st_size
        print(f'{p.relative_to(ROOT)} {im.size} {p.stat().st_size // 1024} KB')
    print(f'합계 {total // 1024} KB')


if __name__ == '__main__':
    sys.exit(main())
