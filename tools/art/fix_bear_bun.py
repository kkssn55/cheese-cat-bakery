# 진열장 곰 얼굴 빵 → 같은 원화 위 칸의 멜론빵으로 바꾼다(새 그림 생성 없음, 원화 안 픽셀만 사용).
# 사용: python3 fix_bear_bun.py <기준 bakery 원본(1672x941)> <고칠 파일...>  — 파일을 그 자리에 덮어쓴다.
# 실루엣은 기준 그림에서 잰 타원(외곽선 포함). 다른 크기 그림은 템플릿 매칭으로 위치 · 배율을 맞춘다.
import sys, cv2, numpy as np
from PIL import Image

BEAR_BOX = (194, 574, 340, 668)
MELON_BOX = (128, 342, 270, 441)
load = lambda p: cv2.cvtColor(np.array(Image.open(p).convert('RGB')), cv2.COLOR_RGB2BGR)
ref = load(sys.argv[1])

def bear_shape(m, s, ox, oy):
    """곰빵: 얼굴 타원 + 귀 두 개 (기준 좌표 → 이 그림 좌표)"""
    P = lambda x, y: (round(ox + (x - BEAR_BOX[0]) * s), round(oy + (y - BEAR_BOX[1]) * s))
    cv2.ellipse(m, P(265, 630), (round(71 * s), round(37 * s)), 0, 0, 360, 255, -1)
    for c, r in (((221, 604), 25), ((307, 601), 26)): cv2.circle(m, P(*c), round(r * s), 255, -1)

def melon_shape(m, s, ox, oy):
    P = lambda x, y: (round(ox + (x - MELON_BOX[0]) * s), round(oy + (y - MELON_BOX[1]) * s))
    cv2.ellipse(m, P(198, 400), (round(70 * s), round(54 * s)), 0, 0, 360, 255, -1)
    cut = P(0, 439)[1]; m[cut:] = 0

def fix(path):
    im = load(path); H, W = im.shape[:2]; s = W / ref.shape[1]
    def find(b):
        t = cv2.resize(ref[b[1]:b[3], b[0]:b[2]], None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        _, sc, _, (x, y) = cv2.minMaxLoc(cv2.matchTemplate(im, t, cv2.TM_CCOEFF_NORMED))
        return x, y, sc
    bx, by, bs = find(BEAR_BOX); mx, my, ms = find(MELON_BOX)
    assert bs > 0.8 and ms > 0.8, (bs, ms)
    bear = np.zeros((H, W), np.uint8); bear_shape(bear, s, bx, by)
    mel_m = np.zeros((H, W), np.uint8); melon_shape(mel_m, s, mx, my)
    ys, xs = np.nonzero(mel_m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    mel = im[y0:y1, x0:x1].copy(); a = mel_m[y0:y1, x0:x1].astype(np.float32) / 255
    # 곰빵 폭에 맞춰 키우고, 곰빵 바닥선에 맞춘다
    ys, xs = np.nonzero(bear)
    k = (xs.max() - xs.min() + 1) / mel.shape[1]
    mel = cv2.resize(mel, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    a = cv2.resize(a, (mel.shape[1], mel.shape[0]), interpolation=cv2.INTER_LINEAR)
    a = cv2.GaussianBlur(a, (5, 5), 0)
    px = xs.min(); py1 = ys.max() + 1; py0 = py1 - mel.shape[0]
    # 1) 멜론빵이 덮지 못하는 곰빵 자리(귀 끝 등)만 둘레 색으로 메운다
    cover = np.zeros((H, W), np.float32); cover[py0:py1, px:px + mel.shape[1]] = a
    left = ((bear > 0) & (cover < 0.7)).astype(np.uint8) * 255
    # 곰 귀 · 얼굴 외곽선이 실루엣 밖으로 남은 어두운 픽셀(위 칸 선반 줄무늬보다 아래만)
    ring = cv2.dilate(bear, np.ones((round(17 * s), round(17 * s)), np.uint8)) & ~bear
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    yy, xx = np.mgrid[0:H, 0:W]
    rx = bx + (xx - bx); stripe = by + ((580 - (180 + (xx - bx) / s - 180) * 0 - BEAR_BOX[1]) - ((xx - bx) / s + BEAR_BOX[0] - 180) * 14 / 170) * s
    dark = (hsv[..., 2] < 205) & (hsv[..., 1] > 50) & (yy > stripe + 3 * s) & (yy < by + (650 - BEAR_BOX[1]) * s)
    left |= ((ring > 0) & dark & (cover < 0.7)).astype(np.uint8) * 255
    left = cv2.dilate(left, np.ones((3, 3), np.uint8))
    # 둘레의 밝은 유리 배경 색(중앙값)으로 채우고, 원래 그림의 종이 결(밝기 잔무늬)은 근처 배경에서 옮겨 온다
    bg = (ring > 0) & ~dark & (hsv[..., 2] >= 205) & (yy > stripe + 3 * s)
    base = np.median(im[bg], axis=0)
    fill = np.zeros_like(im, np.float32); fill[:] = base
    shift = round(60 * s)  # 오른쪽 유리 배경의 결
    tex = np.roll(im, -shift, axis=1).astype(np.float32)
    tex = tex - cv2.GaussianBlur(tex, (0, 0), 3)
    fill = np.clip(fill + tex * 0.6, 0, 255)
    soft = cv2.GaussianBlur(left.astype(np.float32) / 255, (0, 0), 1.2)[..., None]
    im = (im.astype(np.float32) * (1 - soft) + fill * soft).round().astype(np.uint8)
    # 2) 멜론빵 얹기
    roi = im[py0:py1, px:px + mel.shape[1]].astype(np.float32)
    im[py0:py1, px:px + mel.shape[1]] = (roi * (1 - a[..., None]) + mel.astype(np.float32) * a[..., None]).round().astype(np.uint8)
    print(path, 'bear@', (bx, by), round(bs, 3), 'melon@', (mx, my), round(ms, 3), 'scale', round(k, 3), 'filled px', int((left > 0).sum()))
    return im

import io, os
for p in sys.argv[2:]:
    out = Image.fromarray(cv2.cvtColor(fix(p), cv2.COLOR_BGR2RGB))
    limit = os.path.getsize(p) * 1.05  # 원본 용량 +5% 안에서 가장 높은 화질
    for q in range(95, 60, -2):
        b = io.BytesIO(); out.save(b, 'WEBP', quality=q, method=6)
        if b.tell() <= limit: break
    open(p, 'wb').write(b.getvalue()); print('  saved q', q, b.tell(), 'bytes')
