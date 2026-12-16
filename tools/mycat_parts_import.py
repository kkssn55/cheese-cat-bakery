#!/usr/bin/env python3
"""나만의 고양이 파츠 반입: GPT 시트 4종 → 게임이 겹치는 파츠 그림 + 반입 목록(mycat.json).

사용법: python3 tools/mycat_parts_import.py        (numpy · Pillow 만 쓴다)
입력(원본 그대로, 다시 뽑으면 같은 이름으로 덮어씀): art/gpt/
  sheet_body_colors.webp   몸통 색 6종(정면, 얼굴 · 귀 · 꼬리까지 그려진 전신)
  sheet_ears_tails.webp    귀 모양 6종(크림 머리) + 꼬리 6종
  sheet_expressions.webp   표정 9종(크림 머리)
  sheet_accessories.webp   액세서리 8종
출력: www/assets/img/mycat/
  body/<몸>.webp             몸: 원래 눈 · 입 · 귀 · 꼬리를 걷어 낸 그림(볼 · 수염 · 무늬는 그대로)
  ears/<귀>_<몸>.webp        귀 + 머리 위 윤곽: 크림 귀를 그 몸의 귀 색으로(밝기 비율 · 분홍 속귀 · 윤곽선은 그대로)
  tail/<꼬리>_<몸>.webp      꼬리: 그 몸의 꼬리 색으로, 왼쪽 엉덩이 뒤에 꽂는 방향
  face/<표정>.webp           눈 · 입 · 눈썹 · 놀람 줄만(크림 바탕을 알파로 뺀 것)
  acc/<id>.webp              액세서리(안경알은 반투명)
  mycat.json                 반입 목록(ready · parts · 몸마다 붙는 자리 anchors) — 손으로 고치지 말고 이 도구를 다시 돌린다
그림은 새로 그리지 않는다: 자르기 · 지우기(둘레 색으로 메우기) · 색 맞추기 · 옮기기만 한다.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_assets import components  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art/gpt"
OUT = ROOT / "www/assets/img/mycat"

# 시트 조각 순서(위 줄부터, 왼쪽부터) → 파츠 id (data/mycat.js 의 PLAN id 와 같아야 한다)
BODIES = ["cheese", "cream", "grey", "tuxedo", "calico", "milktea"]
EARS = ["point", "fold", "round", "tuft", "half_fold", "small"]
TAILS = ["ring", "fluffy", "short", "long", "tip", "curl"]
FACES = ["open", "smile", "wink", "surprised", "sleepy", "worried", "heart", "tongue", "calm"]
SHUT = {"smile", "wink", "sleepy"}  # 눈 감은 표정: 깜빡이지 않는다
ACCS = ["ribbon", "red_ribbon", "round", "star", "chef", "beret", "scarf", "bell"]  # 액세서리 시트 순서
K = 1.5          # 시트 px → 조립판(1024) px
GROUND = 980     # 조립판 발바닥 줄(= MC_GROUND)
CX = 560         # 조립판에서 몸(두 눈 가운데)이 서는 x — 왼쪽으로 나오는 꼬리 자리만큼 오른쪽으로
RNG = np.random.default_rng(20261216)


# ───────── 공통 ─────────
def lum(a):
    return a[..., :3].astype(float) @ [0.299, 0.587, 0.114]


def mpil(m):
    return Image.fromarray((m * 255).astype(np.uint8))


def dil(m, r):
    return np.asarray(mpil(m).filter(ImageFilter.MaxFilter(2 * r + 1))) > 0


def ero(m, r):
    return np.asarray(mpil(m).filter(ImageFilter.MinFilter(2 * r + 1))) > 0


def blur(a, r):
    return np.dstack([np.asarray(Image.fromarray(np.clip(a[..., k], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) for k in range(a.shape[2])])


def classify(a):
    """윤곽선(진한 갈색) · 분홍(속귀 · 입 · 볼) 가중치 0~1"""
    a = a.astype(float)
    L = lum(a)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a[..., :3].max(2), a[..., :3].min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    dark = np.clip((160 - L) / 25, 0, 1) * np.clip((sat - 0.30) / 0.08, 0, 1)  # 갈색 선(진하고 채도 높음) · 짙은 회색 털(채도 0.3 밑)은 아님
    pink = np.clip((r - g - 34) / 18, 0, 1) * np.clip((b - g + 26) / 14, 0, 1) * (1 - dark)
    return dark, pink


def fur_color(a, m):
    dark, pink = classify(a)
    sel = m & (dark < 0.2) & (pink < 0.2) & (a[..., 3] > 200)
    return np.median(a[sel][:, :3].astype(float), 0) if sel.sum() > 40 else None


def line_color(a, m):
    """윤곽선 색(가운뎃값)"""
    dark, _ = classify(a)
    sel = m & (dark > 0.8) & (a[..., 3] > 200)
    return np.median(a[sel][:, :3].astype(float), 0)


def tint(a, ref, target, keep_white=False, line=None):
    """크림 털 → target 색(밝기 비율 유지 · 무늬 줄도 같이). 분홍은 그대로. keep_white: 바탕보다 확실히 흰 곳(흰 꼬리 끝)도 그대로.
    line=(이 그림 선 색, 몸 선 색): 윤곽선 색을 몸 그림 선 색에 맞춘다"""
    rgb = a[..., :3].astype(float)
    L = lum(a)
    Lr = float(np.dot(ref, [0.299, 0.587, 0.114]))
    dark, pink = classify(a)
    if line is not None:
        fix = np.clip(rgb * (line[1] / np.maximum(line[0], 1))[None, None, :], 0, 255)
        rgb = rgb * (1 - dark[..., None]) + fix * dark[..., None]
    w = np.clip((L - 135) / 25, 0, 1) * (1 - pink) * (1 - dark)
    if keep_white:
        w *= np.clip((Lr + 22 - L) / 10, 0, 1)
    new = np.clip(target[None, None, :] * (L / Lr)[..., None], 0, 255)
    q = a.copy()
    q[..., :3] = np.clip(rgb * (1 - w[..., None]) + new * w[..., None], 0, 255).astype(np.uint8)
    return q


def fill_rows(rgb, mask):
    """지운 자리를 줄마다 양 끝 색으로 잇고(털 경계가 가로로 이어진다), 둘레 결만큼 잔 무늬를 얹는다"""
    out = rgb.copy()
    W = rgb.shape[1]
    for y in np.nonzero(mask.any(1))[0]:
        xs = np.nonzero(mask[y])[0]
        for r in np.split(xs, np.nonzero(np.diff(xs) > 1)[0] + 1):
            x0, x1 = r[0] - 1, r[-1] + 1
            if x0 < 0 or x1 >= W:
                continue
            cl, cr = rgb[y, max(0, x0 - 2):x0 + 1].mean(0), rgb[y, x1:x1 + 3].mean(0)
            t = (r - x0) / (x1 - x0)
            out[y, r] = cl * (1 - t)[:, None] + cr * t[:, None]
    sm = blur(out, 1.6)
    out[mask] = sm[mask]
    ring = dil(mask, 6) & ~dil(mask, 1)
    tex = rgb - blur(rgb, 1.5)
    sd = np.minimum(np.median(np.abs(tex[ring]), 0) * 1.4826, 6)
    n = blur(RNG.normal(0, 1, rgb.shape) * 20 + 128, 0.7) - 128
    out[mask] += (n / max(n.std(), 1e-6) * sd)[mask]
    return out


def fill_patch(a, m):
    """눈 같은 작은 자리 메우기. 둘레 털이 두 색(턱시도 경계 같은)이면 둘레에서 두 색이 바뀌는 두 곳을 이은 선으로 나눠
    각 색으로 메운다(경계선은 둘레에 그려진 것을 잇기만 한다)"""
    rgb = a[..., :3]
    ring = dil(m, 4) & ~dil(m, 1)
    L = blur(a[..., :3], 1.2) @ [0.299, 0.587, 0.114]
    lo, hi = np.percentile(L[ring], [10, 90])
    if hi - lo < 45:
        return fill_rows(rgb, m)
    cls = L > (lo + hi) / 2
    cA, cB = ring & cls, ring & ~cls
    tr = (cA & dil(cB, 2)) | (cB & dil(cA, 2))  # 색이 바뀌는 둘레 점
    py, px = np.nonzero(tr)
    ys, xs = np.nonzero(m)
    mx, my = xs.mean(), ys.mean()
    ang = np.arctan2(py - my, px - mx)
    # 두 무리로: 가장 먼 두 각도 쪽
    ref = ang[0]
    side = np.cos(ang - ref) > 0
    if side.all() or (~side).all():
        return fill_rows(rgb, m)
    p1 = np.array([px[side].mean(), py[side].mean()])
    p2 = np.array([px[~side].mean(), py[~side].mean()])
    nrm = np.array([p2[1] - p1[1], p1[0] - p2[0]])
    nrm /= max(np.hypot(*nrm), 1e-6)
    d = (xs - p1[0]) * nrm[0] + (ys - p1[1]) * nrm[1]
    ry, rx = np.nonzero(ring)
    dr = (rx - p1[0]) * nrm[0] + (ry - p1[1]) * nrm[1]
    ringA = cls[ry, rx]
    pos_is_A = (ringA[dr > 0].mean() if (dr > 0).any() else 0.5) > 0.5
    colA = np.median(rgb[ry[ringA], rx[ringA]], 0)
    colB = np.median(rgb[ry[~ringA], rx[~ringA]], 0)
    t = np.clip(0.5 + d / 1.5, 0, 1)  # 선 둘레 1.5px 부드럽게
    if not pos_is_A:
        t = 1 - t
    out = rgb.copy()
    out[ys, xs] = colB * (1 - t)[:, None] + colA * t[:, None]
    tex = rgb - blur(rgb, 1.5)
    sd = np.minimum(np.median(np.abs(tex[ring]), 0) * 1.4826, 6)
    n = blur(RNG.normal(0, 1, rgb.shape) * 20 + 128, 0.7) - 128
    out[m] += (n / max(n.std(), 1e-6) * sd)[m]
    return out


def sample(img, X, Y):
    """RGBA 이중선형 표본(알파 곱해서 섞기 → 가장자리 색 번짐 없음)"""
    H, W = img.shape[:2]
    a = img.astype(float)
    pm = np.dstack([a[..., :3] * a[..., 3:4] / 255, a[..., 3:4]])
    x0, y0 = np.floor(X).astype(int), np.floor(Y).astype(int)
    fx, fy = X - x0, Y - y0
    out = np.zeros(X.shape + (4,))
    for dy, wy in ((0, 1 - fy), (1, fy)):
        for dx, wx in ((0, 1 - fx), (1, fx)):
            xx, yy = x0 + dx, y0 + dy
            ok = (xx >= 0) & (xx < W) & (yy >= 0) & (yy < H)
            v = np.zeros(X.shape + (4,))
            v[ok] = pm[yy[ok], xx[ok]]
            out += v * (wx * wy)[..., None]
    al = out[..., 3:4]
    rgb = np.where(al > 0.5, out[..., :3] * 255 / np.maximum(al, 1e-6), 0)
    return np.dstack([rgb, al]).clip(0, 255).astype(np.uint8)


def save(arr, rel):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr).save(p, "WEBP", quality=90, method=6)
    return rel


# ───────── 시트 → 조각 ─────────
def load_sheet(name, attach_gap=12):
    im = Image.open(SRC / name).convert("RGB")
    W, H = im.size
    fl = im.copy()
    for p in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1), (W // 2, 0), (W // 2, H - 1), (0, H // 2), (W - 1, H // 2)]:
        if fl.getpixel(p) != (255, 0, 255):
            ImageDraw.floodfill(fl, p, (255, 0, 255), thresh=40)
    f = np.asarray(fl)
    bg = (f[..., 0] == 255) & (f[..., 1] == 0) & (f[..., 2] == 255)
    a = np.asarray(im).astype(float)
    band = dil(bg, 3) & ~bg  # 배경 옆 띠: 흰색을 알파로 뺀다(색 → 알파)
    al = np.where(bg, 0.0, 1.0)
    al = np.where(band, np.clip((255 - a.min(2)) / (255 - 90), 0, 1), al)
    k = np.where(al > 0.02, al, 1)[..., None]
    c = np.where(band[..., None], np.clip((a - (1 - al[..., None]) * 255) / k, 0, 255), a)
    rgba = np.dstack([c, al * 255]).astype(np.uint8)
    # 조각: 4px 격자로 줄여 연결 요소 → 작은 조각(놀람 줄)은 가까운 큰 조각에 붙인다
    S = 4
    fg = ~bg
    h, w = fg.shape[0] // S, fg.shape[1] // S
    m = fg[:h * S, :w * S].reshape(h, S, w, S).any(axis=(1, 3))
    lab, boxes = components(m)
    big = [list(b) for b in boxes if b[1] >= 40]
    small = [b for b in boxes if 2 <= b[1] < 40]
    groups = {b[0]: [b[0]] for b in big}

    def gap(p, q):
        return max(q[2] - p[4], p[2] - q[4], q[3] - p[5], p[3] - q[5], 0)
    for s in small:
        near = min(big, key=lambda b: gap(b, s))
        if gap(near, s) <= attach_gap:
            groups[near[0]].append(s[0])
            near[2:] = [min(near[2], s[2]), min(near[3], s[3]), max(near[4], s[4]), max(near[5], s[5])]
    lines = []
    for b in sorted(big, key=lambda b: b[3]):
        cy = (b[3] + b[5]) / 2
        if lines and cy - lines[-1][0] < (b[5] - b[3]) / 2:
            lines[-1][1].append(b)
        else:
            lines.append([cy, [b]])
    out = []
    for _, items in lines:
        for b in sorted(items, key=lambda b: b[2]):
            full = np.repeat(np.repeat(np.isin(lab, groups[b[0]]), S, 0), S, 1)
            full = np.pad(full, ((0, fg.shape[0] - full.shape[0]), (0, fg.shape[1] - full.shape[1])))
            X0, Y0, X1, Y1 = max(0, b[2] * S - 4), max(0, b[3] * S - 4), min(fg.shape[1], b[4] * S + 4), min(fg.shape[0], b[5] * S + 4)
            p = rgba[Y0:Y1, X0:X1].copy()
            p[..., 3] = np.where(full[Y0:Y1, X0:X1], p[..., 3], 0)
            out.append(p)
    return out


def crop_alpha(p, pad=2):
    ys, xs = np.nonzero(p[..., 3] > 8)
    y0, y1, x0, x1 = max(0, ys.min() - pad), ys.max() + pad + 1, max(0, xs.min() - pad), xs.max() + pad + 1
    return p[y0:y1, x0:x1].copy(), (x0, y0)


# ───────── 얼굴 · 머리 곡선 ─────────
def eyes_of(p, ymax):
    a = p.astype(float)
    A = a[..., 3] > 128
    H = A.shape[0]
    lab, boxes = components((lum(a) < 125) & A)
    cand = sorted([b for b in boxes if 120 <= b[1] <= 320 and 0.6 < (b[4] - b[2]) / (b[5] - b[3]) < 1.6 and b[3] > H * 0.25 and b[5] < H * ymax], key=lambda b: -b[1])
    for i in range(len(cand)):
        for j in range(i + 1, len(cand)):
            u, v = cand[i], cand[j]
            if abs((u[3] + u[5]) - (v[3] + v[5])) / 2 < 12 and 80 < abs((u[2] + u[4]) - (v[2] + v[4])) / 2 < 160:
                l, r = (u, v) if u[2] < v[2] else (v, u)
                c = lambda b: ((b[2] + b[4]) / 2, (b[3] + b[5]) / 2)
                return c(l), c(r), boxes
    raise RuntimeError("눈을 못 찾음")


def silhouette(p):
    A = p[..., 3] > 128
    core = dil(ero(A, 6), 6)  # 수염 빼기
    lab, boxes = components(core)
    return lab == max(boxes, key=lambda b: b[1])[0]


def fit_head(core, y_wide):
    """머리 바깥 윤곽(귀 빼고) = 초타원 위쪽 반: (|x-cx|/a)^n + ((cy-y)/b)^n = 1"""
    row = np.nonzero(core[y_wide])[0]
    xl, xr = row[0], row[-1]
    a, cx = (xr - xl) / 2, (xl + xr) / 2
    tops = [np.nonzero(core[:, x])[0][0] for x in range(int(cx - a * 0.12), int(cx + a * 0.12) + 1)]
    b = y_wide - np.median(tops)
    pts = []
    for y in range(int(y_wide - b * 0.55), int(y_wide - b * 0.15)):
        r = np.nonzero(core[y])[0]
        if len(r):
            pts += [(r[0], y), (r[-1], y)]
    best = None
    for n in np.arange(2.0, 2.81, 0.05):
        e = sum((abs(x - cx) - a * max(0, 1 - ((y_wide - y) / b) ** n) ** (1 / n)) ** 2 for x, y in pts)
        if best is None or e < best[0]:
            best = (e, n)
    return dict(cx=cx, cy=float(y_wide), a=a, b=b, n=best[1])


def rho(n, th):
    return 1 / (np.abs(np.cos(th)) ** n + np.abs(np.sin(th)) ** n) ** (1 / n)


TH = np.linspace(0, np.pi, 361)  # 머리 위쪽 반: 정규 좌표(x/a, y/b)의 각도


def head_profile(core, h):
    """머리 윤곽 반지름 R(θ)(정규 좌표): 실제 실루엣이 머리에서 처음 빠져나가는 곳. 귀 자리는 실루엣이 불룩 솟으니
    초타원 맞춤 곡선 비율로 양 끝을 이어 메운다 → 귀 밖에서는 그린 윤곽과 정확히 겹친다"""
    rs = np.linspace(0.4, 2.4, 501)
    X = np.round(h["cx"] + np.cos(TH)[:, None] * rs[None, :] * h["a"]).astype(int)
    Y = np.round(h["cy"] - np.sin(TH)[:, None] * rs[None, :] * h["b"]).astype(int)
    ok = (X >= 0) & (X < core.shape[1]) & (Y >= 0) & (Y < core.shape[0])
    ins = np.zeros(X.shape, bool)
    ins[ok] = core[Y[ok], X[ok]]
    first_out = np.argmax(~ins, 1)
    R = rs[first_out]
    fit = rho(h["n"], TH)
    ratio = R / fit
    ear = ratio > 1.05
    ear = np.convolve(ear.astype(float), np.ones(25), "same") > 0  # 귀 둘레 6도씩 더
    good = ~ear
    ratio = np.where(ear, np.interp(TH, TH[good], ratio[good]), ratio)
    ratio = np.convolve(np.pad(ratio, 3, mode="edge"), np.ones(7) / 7, "valid")
    return fit * ratio, ear


def soft_range(mask, grow=0, feather=6):
    """θ 표본 위 0/1 → 부드러운 0~1(가장자리 feather 표본)"""
    m = mask.astype(float)
    if grow:
        m = (np.convolve(m, np.ones(2 * grow + 1), "same") > 0).astype(float)
    k = np.ones(2 * feather + 1) / (2 * feather + 1)
    return np.convolve(np.pad(m, feather, mode="edge"), k, "valid")


def polar(h, X, Y):
    """머리 가운데 기준 px 오프셋 → (정규 각도 θ, px 반지름, 그 각도에서 윤곽까지 px 반지름을 구할 계수)"""
    dx, dy = X / h["a"], -Y / h["b"]
    th = np.arctan2(dy, dx)
    return th, np.hypot(X, Y), np.hypot(h["a"] * np.cos(th), h["b"] * np.sin(th)), dx, dy


def prof_at(prof, th):
    return np.interp(np.clip(th, 0, np.pi), TH, prof)


# ───────── 몸 ─────────
LIM = 0.22  # 볼 줄: 머리 높이(b)의 이 비율보다 위만 귀 자리로 본다
T = 7       # 윤곽선 굵기


def do_body(p):
    (lx, ly), (rx, ry), boxes = eyes_of(p, 0.6)
    cx, ey, d = (lx + rx) / 2, (ly + ry) / 2, rx - lx
    a = p.astype(float)
    A = a[..., 3] > 128
    H, W = A.shape
    yy, xx = np.mgrid[:H, :W]
    # 1) 눈 · 입 지우기(볼 · 볼 줄 · 수염은 그대로)
    mouth = [b for b in boxes if b[1] > 300 and abs((b[2] + b[4]) / 2 - cx) < 25 and ey < (b[3] + b[5]) / 2 < ey + 60][0]
    m = np.zeros((H, W), bool)
    for ex, eyy in ((lx, ly), (rx, ry)):
        m |= ((xx - ex) / 9.5) ** 2 + ((yy - eyy) / 10.5) ** 2 <= 1
    m |= (xx >= mouth[2] - 3) & (xx < mouth[4] + 3) & (yy >= mouth[3] - 3) & (yy < mouth[5] + 3)
    reg = dil(m, 10)
    La = lum(a)
    for _ in range(8):  # 눈 · 입 번진 가장자리: 둘레 털보다 확실히 진하거나 분홍인 곳까지
        ring = dil(m, 1) & ~m & reg
        Lf = np.percentile(La[dil(m, 6) & ~dil(m, 3) & A], 10)
        _dk, pk_ = classify(a)
        add = ring & ((La < Lf - 15) | (pk_ > 0.5))
        if not add.any():
            break
        m |= add
    m = dil(m, 1) & A
    q = p.copy()
    fixed = a[..., :3].copy()
    lab_m, bx_m = components(m)
    for bm in bx_m:  # 눈 · 눈 · 입 따로따로
        one = lab_m == bm[0]
        fixed = np.where(one[..., None], fill_patch(np.dstack([fixed, a[..., 3:]]), one), fixed)
    q[..., :3] = np.clip(fixed, 0, 255).astype(np.uint8)
    # 2) 꼬리 떼기: 정면이라 좌우 대칭 — 오른쪽 몸을 뒤집어 왼쪽 몸 모양으로 쓴다(대칭축 = 눈 줄에서 머리 가운데:
    #    얼굴은 조금 오른쪽으로 치우쳐 그려져 있다)
    h0 = fit_head(silhouette(p), int(ey))
    axis = h0["cx"]
    src = np.round(2 * axis - np.arange(W)).astype(int)
    ok = (src >= 0) & (src < W)
    Am = np.zeros_like(A)
    Am[:, ok] = A[:, src[ok]]
    y_t = int(ey) + 45
    dk, _pk = classify(a)
    outl = dk > 0.5
    icx = int(axis)
    edge = np.full(H, -1.0)
    rebuild = np.zeros(H, bool)
    for y in range(y_t, H):
        ra, rm_ = np.nonzero(A[y, :icx])[0], np.nonzero(Am[y, :icx])[0]
        if not len(ra) or not len(rm_):
            continue
        xa, xm = ra[0], rm_[0]
        if xa >= xm - 6:
            continue  # 이 줄엔 꼬리가 없다
        seg = np.nonzero(outl[y, xa:xm + 30])[0] + xa
        runs = np.split(seg, np.nonzero(np.diff(seg) > 4)[0] + 1) if len(seg) else []  # 4px 넘게 끊긴 데서만 나눈다
        inwin = [r for r in runs[1:] if xm - 16 <= r[0] <= xm + 24]
        if inwin:  # 꼬리 바깥 선 · 꼬리 털 · 몸 선: 몸 선 바깥 끝에서 자른다
            edge[y] = inwin[0][0]
        elif runs and xm - 16 <= runs[-1][-1] <= xm + 24 and len(runs[-1]) > 1.6 * T:
            edge[y] = runs[-1][-1] + 1 - 1.4 * T  # 꼬리 선과 몸 선이 붙은 줄: 몸 선 굵기만 남긴다
        else:  # 꼬리에 가려 몸 선이 없는 줄: 위아래 줄 사이로 잇고, 오른쪽 몸 가장자리 띠를 뒤집어 옮겨 온다
            rebuild[y] = True
    ys_e = np.nonzero(edge >= 0)[0]
    span = np.nonzero((edge >= 0) | rebuild)[0]
    keep = A.copy()
    if len(ys_e):
        mid = np.arange(span[0], span[-1] + 1)
        # 꼬리 없는 바로 위아래 줄의 원래 가장자리도 잇는 점으로(이음매에 계단이 안 생기게)
        anc_y, anc_x = list(ys_e), list(edge[ys_e])
        for y in list(range(max(y_t, span[0] - 8), span[0])) + list(range(span[-1] + 1, min(H, span[-1] + 9))):
            ra = np.nonzero(A[y, :icx])[0]
            if len(ra):
                anc_y.append(y)
                anc_x.append(ra[0])
        o = np.argsort(anc_y)
        anc_y, anc_x = np.array(anc_y)[o], np.array(anc_x, float)[o]
        mid = np.arange(anc_y[0], anc_y[-1] + 1)
        e = np.interp(mid, anc_y, anc_x)
        e = np.array([np.median(e[max(0, k - 4):k + 5]) for k in range(len(e))])  # 위아래 9줄 가운뎃값
        e = np.convolve(np.pad(e, 2, mode="edge"), np.ones(5) / 5, "valid")
        edge = np.full(H, -1.0)
        edge[mid] = e
        for y in mid:
            keep[y, :int(edge[y])] = False
        rb = (np.convolve(rebuild.astype(float), np.ones(7), "same") > 0) & (edge >= 0)
        for y in np.nonzero(rb)[0]:
            x0 = int(edge[y])
            xr = np.nonzero(A[y])[0][-1]
            xs_ = np.arange(x0, min(x0 + 18, W))
            sx = np.clip(xr - (xs_ - x0), 0, W - 1)
            wgt = np.clip((x0 + 18 - xs_) / 6, 0, 1)[:, None]
            q[y, xs_, :3] = (q[y, sx, :3] * wgt + q[y, xs_, :3] * (1 - wgt)).astype(np.uint8)
            q[y, xs_, 3] = np.maximum(q[y, xs_, 3], p[y, sx, 3])
            keep[y, xs_] |= p[y, sx, 3] > 128
        # 꼬리 자리 둘레의 부스러기(13px 보다 가는 조각) 털기
        zone = np.zeros_like(keep)
        zone[max(0, span[0] - 40):span[-1] + 5, :int(np.max(edge[mid])) + 12] = True
        opened = dil(ero(keep, 6), 6)
        keep = np.where(zone, keep & opened, keep)
    lab, bx = components(keep)
    keep = lab == max(bx, key=lambda b: b[1])[0]
    tail = A & ~keep
    tail_color = fur_color(a, tail & ~dil(keep, 3))
    touch = tail & dil(keep, 5)
    ty, tx = np.nonzero(touch)
    hip = (float(tx.mean()), float(ty.mean()))
    q[..., 3] = np.where(keep, q[..., 3], 0)
    # 3) 귀 + 머리 위 윤곽 걷기(귀 파츠가 뒤에서 윤곽까지 채운다)
    pk = p.copy()
    pk[..., 3] = np.where(keep, p[..., 3], 0)
    core = silhouette(pk)
    h = fit_head(core, int(ey))
    prof, ear_th = head_profile(core, h)
    th, rpx, kk, _dx, ndy = polar(h, xx - h["cx"], yy - h["cy"])
    inner = prof_at(prof, th) * kk - (T + 1)
    ylim = h["cy"] - h["b"] * LIM
    # 귀 자리(각도)만 걷는다: 귀 밖 머리 윤곽은 몸 그림 그대로. 걷은 가장자리는 10px 에 걸쳐 흐리게(뒤 귀 파츠 털로 이어짐)
    wear = np.interp(np.clip(th, 0, np.pi), TH, soft_range(ear_th, 0, 6)) * (ndy > 0) * np.clip((ylim - yy) / 6, 0, 1)
    rm = (rpx > inner) & (wear > 0.5)
    earm = A & rm
    ear_l = fur_color(a, earm & (xx < cx))
    ear_r = fur_color(a, earm & (xx >= cx))
    dd = inner - rpx
    kp = 1 - wear * (1 - np.clip(dd / 10, 0, 1))
    q[..., 3] = (q[..., 3] * kp).astype(np.uint8)
    # 턱: 머리 아래 선은 가운데엔 안 그려져 있다 → 양옆(머리 폭 55 · 65 · 75% 자리)에서 머리 아래 선을 찾아 초타원 아래 반으로 잇는다
    ests = []
    for f in (0.55, 0.65, 0.75):
        for sg in (-1, 1):
            x = int(h["cx"] + sg * f * h["a"])
            col = outl[int(ey) + 20:, x]
            if col.any():
                ests.append((int(ey) + 20 + int(np.argmax(col)) - h["cy"]) / (1 - f ** h["n"]) ** (1 / h["n"]))
    chin = h["cy"] + float(np.median(ests))
    out, (ox, oy) = crop_alpha(q)
    ys = np.nonzero(out[..., 3] > 128)[0]
    feet = ys.max()
    g = dict(cx=cx - ox, ey=ey - oy, d=d, eyes=[(lx - ox, ly - oy), (rx - ox, ry - oy)], hip=(hip[0] - ox, hip[1] - oy),
             chin=chin - oy, feet=feet, W=out.shape[1], H=out.shape[0], tail_color=tail_color, ear=(ear_l, ear_r), line=line_color(a, A),
             head=dict(h, cx=h["cx"] - ox, cy=h["cy"] - oy), prof=prof, ear_th=ear_th, top=h["cy"] - h["b"] - oy)
    return out, g


def canvas_pt(g, x, y):
    """몸 그림 좌표 → 조립판 좌표"""
    return [round(CX + (x - g["cx"]) * K, 1), round(GROUND - (g["feet"] - y) * K, 1)]


# ───────── 귀 ─────────
EAR_BOX = (-272, -214, 272, 26)  # 머리 곡선 가운데(cx, cy) 기준 몸 px


def do_ear(e):
    (lx, ly), (rx, ry), _ = eyes_of(e, 0.9)
    core = silhouette(e)
    h = fit_head(core, int((ly + ry) / 2))
    prof, ear_th = head_profile(core, h)
    H, W = e.shape[:2]
    yy, xx = np.mgrid[:H, :W]
    th, rpx, kk, _dx, ndy = polar(h, xx - h["cx"], yy - h["cy"])
    inner = prof_at(prof, th) * kk - (T + 1)
    take = (rpx > inner - 16) & (yy < h["cy"] - h["b"] * (LIM - 0.05)) & (ndy > 0)
    q = e.copy()
    q[..., 3] = np.where(take, e[..., 3], 0)
    return q, dict(h, prof=prof, ear_th=ear_th, line=line_color(e.astype(float), e[..., 3] > 128)), fur_color(e.astype(float), e[..., 3] > 128)


def place_ear(q, he, ref, g):
    """귀 머리 곡선 → 몸 머리 곡선으로 정확히 겹치게(각도마다 반지름 비율로) 옮기고 몸 귀 색으로"""
    hb = g["head"]
    x0, y0, x1, y1 = EAR_BOX
    YY, XX = np.mgrid[y0:y1, x0:x1].astype(float)
    dx, dy = XX / hb["a"], -YY / hb["b"]
    th = np.arctan2(dy, dx)
    R = np.hypot(dx, dy) / prof_at(g["prof"], th)
    up = dy > 0
    ux = np.where(up, R * prof_at(he["prof"], th) * np.cos(th), dx)
    uy = np.where(up, R * prof_at(he["prof"], th) * np.sin(th), dy)
    out = sample(q, he["cx"] + ux * he["a"], he["cy"] - uy * he["b"])
    # 귀 자리(이 귀 + 몸에서 걷어 낸 원래 귀)만 남긴다: 그 밖 머리 윤곽은 몸 그림 것이 앞에 있다
    keep = np.interp(np.clip(th, 0, np.pi), TH, soft_range(he["ear_th"] | g["ear_th"], 12, 4)) * up
    out[..., 3] = (out[..., 3] * keep).astype(np.uint8)
    L = tint(out, ref, g["ear"][0], line=(he["line"], g["line"]))
    Rr = tint(out, ref, g["ear"][1], line=(he["line"], g["line"]))
    mid = -x0
    return np.concatenate([L[:, :mid], Rr[:, mid:]], 1)


# ───────── 꼬리 ─────────
TAIL_BOX = (-300, -280, 80, 60)  # 엉덩이 점 기준 몸 px
TAIL_LEN = 175                   # 꼬리 길이(몸 px)
TAIL_IN = (20, 8)                # 뿌리를 몸 뒤로 숨기는 만큼(오른쪽 · 아래)
TAIL_LEAN = -28                  # 모든 꼬리를 바깥(왼쪽)으로 눕히는 각(도, + = 시계 방향) — 원래 몸 그림의 꼬리 자세
TAIL_TILT = {"curl": -12, "short": 8}  # 꼬리마다 더하는 기울기


def do_tail(t, tid):
    t = t[:, ::-1].copy()  # 왼쪽으로 휘게 뒤집는다
    A = t[..., 3] > 128
    ys, xs = np.nonzero(A)
    y1 = ys.max()
    low = A & (np.arange(A.shape[0])[:, None] > y1 - (ys.max() - ys.min()) * 0.15)
    by, bx = np.nonzero(low)
    base = (bx.mean(), by.mean())
    length = np.hypot(*(np.array([xs.min(), ys.min()]) - base))
    return t, base, length, (fur_color(t.astype(float), A), line_color(t.astype(float), A))


def place_tail(t, base, length, ref, g, tilt, keep_white=False):
    s = TAIL_LEN / max(length, 1) if length > 60 else 1.0
    s = min(s, 1.1)
    x0, y0, x1, y1 = TAIL_BOX
    YY, XX = np.mgrid[y0:y1, x0:x1].astype(float)
    XX, YY = XX - TAIL_IN[0], YY - TAIL_IN[1]
    c, si = np.cos(np.radians(-tilt)), np.sin(np.radians(-tilt))
    u = (XX * c - YY * si) / s
    v = (XX * si + YY * c) / s
    out = sample(t, base[0] + u, base[1] + v)
    fur, line = ref
    return tint(out, fur, g["tail_color"], keep_white, (line, g["line"])) if g["tail_color"] is not None else out


# ───────── 표정 ─────────
FACE_BOX = (-252, -132, 252, 74)  # 두 눈 가운데 기준 표정 px


def do_face(e, fid):
    a = e.astype(float)
    A = a[..., 3] > 128
    core = silhouette(e)
    H, W = A.shape
    try:
        (lx, ly), (rx, ry), _ = eyes_of(e, 0.9)
    except RuntimeError:
        lx = ly = rx = ry = None
    fillc = np.median(a[ero(core, 30) & (lum(a) > 200)][:, :3], 0)
    fl = float(np.dot(fillc, [0.299, 0.587, 0.114]))
    inner = ero(core, 30)
    L = lum(a)
    stroke = np.clip((fl - L - 30) / (fl - 95 - 30), 0, 1) * inner
    # 입 속(윤곽으로 둘러싼 분홍): 진한 줄 안쪽 구멍
    sm = stroke > 0.35
    lab, boxes = components(~sm & inner)
    big = max(boxes, key=lambda b: b[1])[0]
    hole = (~sm) & inner & (lab != big) & (lab > 0)
    alpha = np.maximum(stroke, hole.astype(float))
    # 머리 밖 표시(놀람 줄): 머리 몸통과 안 붙은 조각
    extra = A & ~dil(core, 4)
    lab2, bx2 = components(extra)
    for b in bx2:
        if b[1] > 30 and (b[5] < H * 0.55):
            alpha = np.where(lab2 == b[0], a[..., 3] / 255, alpha)
    k = np.maximum(alpha, 1e-3)[..., None]
    rgb = np.clip((a[..., :3] - (1 - alpha[..., None]) * fillc) / k, 0, 255)
    # 수염 · 볼 줄은 몸 것을 쓴다: 두 눈 바깥으로 먼 진한 줄은 뺀다
    return rgb, alpha, (lx, ly, rx, ry)


# ───────── 액세서리 ─────────
# slot, 기준(anchor 슬롯), off(몸 px, 기준점에서), 폭(몸 px), pivot, rot(도)
ACC_PLACE = {
    "ribbon": ("head", (118, 24), 104, (0.5, 0.5), 14),
    "red_ribbon": ("head", (118, 24), 104, (0.5, 0.5), 14),
    "chef": ("head", (0, 22), 214, (0.5, 0.95), -4),
    "beret": ("head", (-6, 30), 236, (0.5, 0.82), -8),
    "round": ("glasses", (0, 0), 236, (0.5, 0.5), 0),
    "star": ("glasses", (0, -2), 246, (0.5, 0.5), 0),
    "scarf": ("neck", (8, 0), 270, (0.5, 0.2), 0),
    "bell": ("neck", (0, -4), 258, (0.5, 0.25), 0),
}


def do_acc(p, aid):
    if aid in ("round",):  # 안경알: 테두리 안 흰 판을 반투명으로
        a = p.astype(float)
        A = a[..., 3] > 128
        light = A & (lum(a) > 215)
        lab, boxes = components(light)
        for b in boxes:
            if b[1] > 400:
                sel = lab == b[0]
                p[..., 3] = np.where(sel, (p[..., 3] * 0.22).astype(np.uint8), p[..., 3])
    out, _ = crop_alpha(p)
    return out


def main():
    bodies = load_sheet("sheet_body_colors.webp")
    et = load_sheet("sheet_ears_tails.webp")
    faces = load_sheet("sheet_expressions.webp")
    accs = load_sheet("sheet_accessories.webp")
    assert (len(bodies), len(et), len(faces), len(accs)) == (6, 12, 9, 8), (len(bodies), len(et), len(faces), len(accs))
    man = {"_doc": "자동 생성: python3 tools/mycat_parts_import.py (원본 art/gpt/sheet_*.webp). 손으로 고치지 말고 도구를 다시 돌린다. 형식: www/js/data/mycat_manifest.js · docs/MY_CAT_PARTS.md",
           "ready": [], "anchors": {}, "parts": {}}
    P = man["parts"]
    G = {}
    for bid, p in zip(BODIES, bodies):
        out, g = do_body(p)
        G[bid] = g
        f = save(out, f"body/{bid}.webp")
        ec = ((g["eyes"][0][0] + g["eyes"][1][0]) / 2, (g["eyes"][0][1] + g["eyes"][1][1]) / 2)
        hb = g["head"]
        anchors = {
            "face": {"at": canvas_pt(g, *ec)},
            "glasses": {"at": canvas_pt(g, *ec)},
            "ears": {"at": canvas_pt(g, hb["cx"], hb["cy"])},
            "tail": {"at": canvas_pt(g, *g["hip"])},
            "neck": {"at": canvas_pt(g, g["cx"], g["chin"])},
            "head": {"at": canvas_pt(g, g["cx"], g["top"])},
        }
        P[f"body/{bid}"] = {"file": f, "at": [CX, GROUND], "pivot": [round(g["cx"] / g["W"], 4), round(g["feet"] / g["H"], 4)], "w": round(g["W"] * K, 1), "anchors": anchors}
        print(f"몸 {bid}: {g['W']}x{g['H']} 눈 간격 {g['d']:.0f}")
    # 귀: 몸마다 그 몸 색으로
    for eid, (e, _t) in zip(EARS, [(et[i], et[i + 1]) for i in range(0, 12, 2)]):
        q, he, ref = do_ear(e)
        for bid in BODIES:
            save(place_ear(q, he, ref, G[bid]), f"ears/{eid}_{bid}.webp")
        x0, y0, x1, y1 = EAR_BOX
        P[f"ears/{eid}"] = {"file": f"ears/{eid}_{{body}}.webp", "pivot": [round(-x0 / (x1 - x0), 4), round(-y0 / (y1 - y0), 4)], "w": round((x1 - x0) * K, 1)}
    print("귀", len(EARS), "종 ×", len(BODIES))
    for tid, t in zip(TAILS, [et[i + 1] for i in range(0, 12, 2)]):
        tt, base, length, ref = do_tail(t, tid)
        for bid in BODIES:
            save(place_tail(tt, base, length, ref, G[bid], TAIL_LEAN + TAIL_TILT.get(tid, 0), tid == "tip"), f"tail/{tid}_{bid}.webp")
        x0, y0, x1, y1 = TAIL_BOX
        P[f"tail/{tid}"] = {"file": f"tail/{tid}_{{body}}.webp", "pivot": [round(-x0 / (x1 - x0), 4), round(-y0 / (y1 - y0), 4)], "w": round((x1 - x0) * K, 1)}
    print("꼬리", len(TAILS), "종 ×", len(BODIES))
    # 표정: 눈 간격을 몸에 맞춘다
    dB = float(np.median([g["d"] for g in G.values()]))
    geo = []
    for fid, e in zip(FACES, faces):
        geo.append(do_face(e, fid))
    opens = [g for fid, g in zip(FACES, geo) if g[2][0] is not None and fid not in SHUT]
    dE = float(np.median([g[2][2] - g[2][0] for g in opens]))
    s = dB / dE
    # 눈 감은 표정: 머리 모양이 같으므로 뜬 눈 표정들의 눈 자리(머리 기준)를 쓴다
    ref_off = []
    for fid, e, (rgb, al, ey4) in zip(FACES, faces, geo):
        core = silhouette(e)
        ys, xs = np.nonzero(core)
        if ey4[0] is not None and fid not in SHUT:
            ref_off.append(((ey4[0] + ey4[2]) / 2 - (xs.min() + xs.max()) / 2, (ey4[1] + ey4[3]) / 2 - ys.min()))
    rox, roy = float(np.median([r[0] for r in ref_off])), float(np.median([r[1] for r in ref_off]))
    x0, y0, x1, y1 = FACE_BOX
    for fid, e, (rgb, al, ey4) in zip(FACES, faces, geo):
        core = silhouette(e)
        ys, xs = np.nonzero(core)
        ecx, ecy = ((ey4[0] + ey4[2]) / 2, (ey4[1] + ey4[3]) / 2) if (ey4[0] is not None and fid not in SHUT) else ((xs.min() + xs.max()) / 2 + rox, ys.min() + roy)
        # 볼 줄 · 수염은 몸 그림 것을 쓴다: 머리 안에서 두 눈 가운데로부터 멀리(눈 간격 0.86배 넘게) 있는 선은 뺀다
        Hh, Ww = al.shape
        xx_ = np.arange(Ww)[None, :]
        far = dil(core, 4) & (np.abs(xx_ - ecx) > 0.86 * dE)
        al = np.where(far, 0, al)
        img = np.dstack([rgb, al * 255]).astype(np.uint8)
        YY, XX = np.mgrid[y0:y1, x0:x1].astype(float)
        out = sample(img, ecx + XX, ecy + YY)
        f = save(out, f"face/{fid}.webp")
        part = {"file": f, "pivot": [round(-x0 / (x1 - x0), 4), round(-y0 / (y1 - y0), 4)], "w": round((x1 - x0) * s * K, 1)}
        if fid in SHUT:
            part["blink"] = False
        else:
            # 눈 깜빡임 자리: 기본 자리(얼굴 기준점) 기준 조립판 px — 게임이 몸마다 옮긴다
            part["eyes"] = [[round((ey4[0] - ecx) * s * K, 1), round((ey4[1] - ecy) * s * K, 1), round(9 * s * K, 1)],
                            [round((ey4[2] - ecx) * s * K, 1), round((ey4[3] - ecy) * s * K, 1), round(9 * s * K, 1)]]
        P[f"face/{fid}"] = part
    print("표정", len(FACES), "종 (눈 간격 몸", round(dB), "/ 표정", round(dE), ")")
    for aid, p in zip(ACCS, accs):
        slot, off, w, pivot, rot = ACC_PLACE[aid]
        out = do_acc(p, aid)
        f = save(out, f"acc/{aid}.webp")
        piece = {"file": f, "pivot": list(pivot), "w": round(w * K, 1)}
        if off != (0, 0):
            piece["off"] = [round(off[0] * K, 1), round(off[1] * K, 1)]
        if rot:
            piece["rot"] = rot
        P[f"{'glasses' if slot == 'glasses' else slot}/{aid}"] = piece
    print("액세서리", len(ACCS), "종")
    man["ready"] = list(P.keys())
    (OUT / "mycat.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n")
    total = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"반입 {len(P)} 파츠 · 파일 {sum(1 for _ in OUT.rglob('*.webp'))}장 · {total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
