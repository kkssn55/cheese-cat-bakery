#!/usr/bin/env python3
"""나만의 고양이 화면 UI 그림 반입: GPT UI 시트 → www/assets/img/mycat/ui/*.webp + ui.json

사용법: python3 tools/mycat_ui_import.py        (numpy · Pillow 만 쓴다)
입력(원본 그대로, 다시 뽑으면 같은 이름으로 덮어씀): art/gpt/
  story/sheet_frames.webp        말풍선 4 · 알약 버튼 4 · 빵집 차양 판 · 리본 액자 판 · 리본 이름표 2
  story/sheet_recipe_cards.webp  레시피 카드 액자 4색(분홍 · 노랑 · 초록 · 보라 — 초록은 안 쓴다)
  story/sheet_stamps.webp        발도장 12
  story/sheet_badges.webp        월계수 배지 12
  sheet_ui_icons.webp            동그란 레이스 아이콘 12
  bg_interior.webp               빵집 안 배경
출력: www/assets/img/mycat/ui/ — 이름은 ui.json 이 알려 준다(손으로 고치지 말고 이 도구를 다시 돌린다)
그림은 새로 그리지 않는다. 하는 일:
  자르기 · 지우기(아이콘 자리를 같은 시트의 빈 종이결로 메우기) · 늘리기(무늬 없는 띠나 같은 무늬 한 주기를 되풀이) · 색 맞추기
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mycat_parts_import import load_sheet, SRC  # noqa: E402
from slice_assets import components  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "www/assets/img/mycat/ui"
META = {}


def save(a, name, q=88, **info):
    """RGBA 배열 → ui/<name>.webp, ui.json 에 크기 · 정보 기록"""
    OUT.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray(a.astype(np.uint8), "RGBA") if isinstance(a, np.ndarray) else a
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6)
    META[name] = dict(file=f"ui/{name}.webp", w=im.width, h=im.height, **info)
    return im


def largest(p):
    """가장 큰 덩어리만(옆에 튄 반짝 선 · 작은 장식 빼기)"""
    m = p[..., 3] > 24
    lab, boxes = components(m)
    if len(boxes) <= 1:
        return p
    keep = max(boxes, key=lambda b: b[1])[0]
    q = p.copy()
    q[..., 3] = np.where(lab == keep, q[..., 3], 0)
    return trim(q)


def trim(p, pad=2):
    ys, xs = np.nonzero(p[..., 3] > 8)
    y0, y1, x0, x1 = max(0, ys.min() - pad), min(p.shape[0], ys.max() + pad + 1), max(0, xs.min() - pad), min(p.shape[1], xs.max() + pad + 1)
    return p[y0:y1, x0:x1].copy()


def vrep(a, y0, y1, n):
    """행 [y0, y1) 띠를 n 번 더 되풀이해 키를 늘린다(옆선 · 안쪽이 무늬 없는 줄만 고른다)"""
    if n <= 0:
        return a
    band = a[y0:y1]
    return np.concatenate([a[:y1]] + [band] * n + [a[y1:]], 0)


def hrep(a, x0, x1, n):
    if n <= 0:
        return a
    band = a[:, x0:x1]
    return np.concatenate([a[:, :x1]] + [band] * n + [a[:, x1:]], 1)


def widen(p, ratio):
    """알약 버튼: 가운데 [0.34, 0.62) 띠를 되풀이해 가로:세로 = ratio 근처로, 끝 몇 px 은 살짝 줄이고 늘려 맞춘다"""
    H, W = p.shape[:2]
    x0, x1 = round(W * 0.34), round(W * 0.62)
    n = max(0, round((ratio * H - W) / (x1 - x0)))
    q = hrep(p, x0, x1, n)
    want = round(ratio * H)
    if q.shape[1] != want:
        q = np.asarray(Image.fromarray(q.astype(np.uint8), "RGBA").resize((want, H), Image.LANCZOS))
    return q


def hrep_split(a, ym, top, bot):
    """위 절반(행 < ym)과 아래 절반을 따로 넓힌다: top · bot = [(x0, x1, n)] (같은 만큼 넓어져야 한다)"""
    t, b = a[:ym], a[ym:]
    for x0, x1, n in sorted(top, reverse=True):
        t = hrep(t, x0, x1, n)
    for x0, x1, n in sorted(bot, reverse=True):
        b = hrep(b, x0, x1, n)
    assert t.shape[1] == b.shape[1], (t.shape, b.shape)
    return np.concatenate([t, b], 0)


def fit_rows(a, ratio, y0, y1, kind):
    """가로:세로 = ratio 가 되도록 [y0, y1) 띠를 되풀이 → 모자라거나 넘친 몇 줄은 살짝 줄이고 늘려 맞춘다.
    돌려주는 것: 그림, 안쪽 빈 칸 [x0, y0, x1, y1](그림 px)"""
    want = a.shape[1] / ratio
    band = y1 - y0
    n = max(0, round((want - a.shape[0]) / band))
    q = vrep(a, y0, y1, n)
    H = round(want)
    sy = H / q.shape[0]
    if q.shape[0] != H:
        q = np.asarray(Image.fromarray(q.astype(np.uint8), "RGBA").resize((q.shape[1], H), Image.LANCZOS))
    return q, inner_box(kind, a.shape[1], q.shape[1], n * band, sy)


def paper(src, box):
    """같은 시트의 빈 종이결 조각(지우개 메우기용)"""
    x0, y0, x1, y1 = box
    return src[y0:y1, x0:x1, :3].astype(float)


def erase_disc(p, cx, cy, r, tex, feather=4):
    """동그란 아이콘 자리를 종이결로 메운다: 둘레 띠의 평균 색에 맞춘 빈 종이 조각을 깔고 가장자리는 부드럽게"""
    H, W = p.shape[:2]
    Y, X = np.mgrid[0:H, 0:W]
    d = np.hypot(X - cx, Y - cy)
    ring = (d > r + 2) & (d < r + 10) & (p[..., 3] > 200)
    target = np.median(p[ring][:, :3].astype(float), 0)
    t = np.asarray(Image.fromarray(tex.astype(np.uint8)).resize((2 * r + 8, 2 * r + 8), Image.LANCZOS)).astype(float)
    t = t - t.reshape(-1, 3).mean(0) + target
    out = p.astype(float).copy()
    y0, x0 = int(cy - r - 4), int(cx - r - 4)
    sub = out[y0:y0 + t.shape[0], x0:x0 + t.shape[1]]
    w = np.clip((r + feather - d[y0:y0 + t.shape[0], x0:x0 + t.shape[1]]) / feather, 0, 1)[..., None]
    sub[..., :3] = sub[..., :3] * (1 - w) + t[:sub.shape[0], :sub.shape[1]] * w
    sub[..., 3] = np.maximum(sub[..., 3], w[..., 0] * 255)
    return out.clip(0, 255)


def hue_to(p, mask_fn, rot):
    """분홍 → 보라처럼 색만 돌린다(밝기 · 결은 그대로). mask_fn(hsv) 로 고른 칸만"""
    im = Image.fromarray(p.astype(np.uint8), "RGBA")
    hsv = np.asarray(im.convert("RGB").convert("HSV")).astype(int)
    m = mask_fn(hsv)
    hsv[..., 0] = np.where(m, (hsv[..., 0] + rot) % 256, hsv[..., 0])
    rgb = np.asarray(Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB"))
    return np.dstack([rgb, p[..., 3]])


def main():
    # ───────── 시트 조각 ─────────
    frames = load_sheet("story/sheet_frames.webp", attach_gap=0)
    recipes = load_sheet("story/sheet_recipe_cards.webp")
    stamps = [s for s in load_sheet("story/sheet_stamps.webp") if min(s.shape[:2]) > 150]
    badges = load_sheet("story/sheet_badges.webp")
    icons = load_sheet("sheet_ui_icons.webp")
    assert len(frames) >= 13 and len(recipes) == 4 and len(stamps) == 12 and len(badges) == 12 and len(icons) == 12, (len(frames), len(recipes), len(stamps), len(badges), len(icons))
    bubble, _cloud, _think, _heart, *pills = frames[:8]
    awning, ribbon = largest(frames[8]), largest(frames[9])
    tag_yellow, tag_pink = largest(frames[11]), largest(frames[12])
    rsrc = np.asarray(Image.open(SRC / "story/sheet_recipe_cards.webp").convert("RGB"))
    tex = paper(rsrc, (100, 210, 400, 330))  # 레시피 카드 안쪽 빈 종이(무늬 없는 크림)

    # ───────── 배경 ─────────
    bg = Image.open(SRC / "bg_interior.webp").convert("RGB").resize((1600, 900), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    bg.save(OUT / "bg_room.webp", "WEBP", quality=80, method=6)
    META["bg_room"] = dict(file="ui/bg_room.webp", w=1600, h=900)

    # ───────── 버튼 · 이름표 · 말풍선 ─────────
    for p, nm in zip(pills, ["pink", "yellow", "green", "purple"]):
        q = largest(p)
        # 글자가 들어가게 가운데 무늬 없는 띠(왼쪽 장식 뒤 · 오른쪽 윤기 앞)만 되풀이해 옆으로 늘린다(원본 2.4:1 → 3.2:1)
        # 글자 자리: 왼쪽 끝 장식(리본 · 별 · 클로버 · 꽃) 다음부터 오른쪽 끝 둥근 곳 앞까지
        for suffix, ratio in [("", 3.2), ("_long", 5.4)]:
            w = widen(q, ratio)
            save(w, f"pill_{nm}{suffix}", text=[round(q.shape[1] * 0.2), round(w.shape[1] - q.shape[1] * 0.07)])
    save(tag_yellow, "tag_yellow", text=[round(tag_yellow.shape[1] * 0.2), round(tag_yellow.shape[1] * 0.8)])
    save(tag_pink, "tag_pink", text=[round(tag_pink.shape[1] * 0.2), round(tag_pink.shape[1] * 0.8)])
    b = largest(bubble)
    save(b, "bubble", text=[0.12, 0.1, 0.88, 0.72], tail=[0.12, 0.98])  # 글자 칸(비율) · 꼬리 끝(비율)

    # ───────── 아이콘(동그란 레이스) ─────────
    for i, nm in [(5, "home"), (4, "mail"), (11, "gift"), (10, "check"), (2, "star")]:
        save(icons[i], f"icon_{nm}")
    # 칸: 별 아이콘 자리를 지운 빈 레이스(무료) · 월계수 배지(젤리, 더 화려한 칸)
    s = icons[2].astype(float)
    H, W = s.shape[:2]
    slot = erase_disc(s, W * 0.5, H * 0.555, int(W * 0.33), tex)
    for fx, fy in [(0.215, 0.33), (0.785, 0.33)]:  # 별 둘레 반짝이 두 쌍
        slot = erase_disc(slot, W * fx, H * fy, int(W * 0.095), tex)
    save(slot, "slot", inner=[0.5, 0.555, 0.30])
    j = badges[1].astype(float)
    H, W = j.shape[:2]
    jelly = erase_disc(j, W * 0.5, H * 0.45, int(W * 0.25), tex)
    for fx, fy, fr in [(0.5, 0.2, 0.07), (0.355, 0.245, 0.065), (0.645, 0.245, 0.065), (0.39, 0.665, 0.075), (0.61, 0.665, 0.075)]:
        jelly = erase_disc(jelly, W * fx, H * fy, int(W * fr), tex)  # 왕관 · 받침 남은 노랑
    save(jelly, "slot_jelly", inner=[0.5, 0.45, 0.25])
    # 탭: 발도장(부위마다 하나)
    for i, nm in [(1, "body"), (0, "ears"), (2, "tail"), (5, "face"), (11, "head"), (8, "glasses"), (6, "neck"), (9, "held")]:
        save(largest(stamps[i]), f"paw_{nm}")

    # ───────── 늘리는 판(무늬 없는 띠 · 같은 무늬 한 주기만 되풀이) ─────────
    # 리본 액자(분홍): 위 별 · 리본 아래와 아래 꽃 위 사이 행 [100, 160) 은 옆선 · 안쪽이 무늬 없다
    RB = (100, 160)
    # 빵집 차양 판: 옆선 · 안쪽이 무늬 없는 행 [118, 140)
    AB = (118, 140)
    def pink(hsv):
        """분홍 칸만(밤색 선 · 크림 종이 · 노란 별은 빼고). 밤색 노끈 테두리의 밝은 결은 옆 2 px 까지 빼서 그대로 둔다"""
        dark = Image.fromarray(((hsv[..., 2] < 150) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
        return (hsv[..., 1] > 25) & (hsv[..., 2] > 150) & ((hsv[..., 0] > 215) | (hsv[..., 0] < 6)) & (np.asarray(dark) == 0)
    # 자랑 카드 테마 액자(정사각 하나: 카드는 '액자 사진 + 아래 글' 짜임이라 세 비율 모두 같은 액자를 쓴다)
    #  무료 테마 = 리본 액자 · 빵집 차양 판(색만 바꿈) / 젤리 테마 = 레시피 카드(체크 띠 · 셰프 모자 · 빵 장식이 붙은 더 화려한 판)
    THEME_FRAME = [
        ("cream", "awning", 29),       # 치즈 주황 차양(기본 테마)
        ("strawberry", "ribbon", 0),
        ("mint", "ribbon", -134),
        ("sky", "ribbon", -91),
        ("stamp", "awning", 45),       # 노란 차양(첫 자랑)
        ("friend", "ribbon", -40),     # 라벤더(친구 코드)
        ("sakura", "recipe:0", 0),     # 분홍 레시피 카드(젤리)
        ("bakery", "recipe:1", 0),     # 노랑(젤리)
        ("starry", "recipe:3", 0),     # 보라(젤리)
    ]
    for theme, kind, rot in THEME_FRAME:
        if kind.startswith("recipe"):
            src, band, k = largest(recipes[int(kind[7:])]), (195, 250), "recipe"
        else:
            src, band, k = (ribbon, RB, "ribbon") if kind == "ribbon" else (awning, AB, "awning")
        if rot:
            src = hue_to(src, pink, rot)
        q, box = fit_rows(src, 1.0, *band, k)
        save(q, f"frame_{theme}", inner=box, kind=k, jelly=k == "recipe")
    q, box = fit_rows(ribbon, 1.45, *RB, "ribbon")
    save(q, "dialog", inner=box)
    # 트레이: 차양 판을 옆으로 넓힌다 — 위(차양)는 줄무늬 한 주기를 모자 왼쪽 · 오른쪽에, 아래는 빵 사이 무늬 없는 곳을 되풀이
    P = AWNING_PERIOD
    tray = hrep_split(awning, 160, [(AWNING_L, AWNING_L + P, 4), (AWNING_R, AWNING_R + P, 4)], [(BOT_X, BOT_X + P, 8)])
    tray = vrep(tray, *AB, 2)
    save(tray, "tray", inner=inner_box("awning", awning.shape[1], tray.shape[1], 2 * (AB[1] - AB[0])))

    (OUT / "ui.json").write_text(json.dumps({"_doc": "자동 생성: python3 tools/mycat_ui_import.py (원본 art/gpt/). 손으로 고치지 말고 도구를 다시 돌린다. 문서: docs/MY_CAT_UI.md",
                                             "parts": META}, ensure_ascii=False, indent=1))
    total = sum((OUT / f"{k}.webp").stat().st_size for k in META)
    print(f"UI 그림 {len(META)}장 · {total // 1024} KB → {OUT.relative_to(ROOT)}")


# 판마다 안쪽(글자 · 고양이를 놓을 빈 칸) — 원본 조각 기준 px, 늘린 만큼 아래 끝을 내린다
INNER = {
    "ribbon": (34, 92, 438, 196),     # 리본 액자: 옆선 안쪽, 위 리본 아래 ~ 아래 꽃 위
    "awning": (40, 108, 440, 212),    # 차양 판: 차양 아래 ~ 아래 선 위
    "recipe": (50, 180, 458, 420),    # 레시피 카드: 체크 띠 아래 ~ 빵 장식 위
}
AWNING_PERIOD, AWNING_L, AWNING_R, BOT_X = 97, 60, 300, 190


def inner_box(kind, w0, w1, added, sy=1.0):
    """원본 조각의 안쪽 칸 → 넓히고(w0 → w1) 키운(added 줄 · 마지막 sy 배) 그림에서의 안쪽 칸"""
    x0, y0, x1, y1 = INNER[kind]
    return [x0, round(y0 * sy), x1 + (w1 - w0), round((y1 + added) * sy)]

if __name__ == "__main__":
    main()
