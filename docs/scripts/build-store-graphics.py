#!/usr/bin/env python3
"""
치즈냥 베이커리 (com.studioashbell.cheesecatbakery)
스토어 그래픽(Play Feature Graphic 1024x500 · 가로 스크린샷) 임시본 제작 & 규격 검증 파이프라인.

주의:
- 현재 출력물(docs/store-assets/provisional/)은 이슈 #7(임시 아트 교체: 알바생 5종 · 3D 고양이 리깅 GLB)
  완료 전 스토어 페이지 레이아웃 점검용 **임시본(PROVISIONAL)** 입니다.
- 실제 스토어 제출 전 반드시 최종 아트로 재캡처 후 이 스크립트를 다시 실행하거나 디자이너 최종본으로 교체하세요.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "docs" / "store-assets" / "provisional"
FONT_PATH = REPO_ROOT / "www" / "assets" / "fonts" / "Jua-Regular.ttf"
KEYART_PATH = REPO_ROOT / "www" / "assets" / "img" / "keyart.jpg"
ICON_PATH = REPO_ROOT / "www" / "assets" / "img" / "icon.png"

# 현재 저장소 내 16:9 고해상도(2560x1440) 스크린샷 4종 (이슈 #7 최종 아트 및 신코어 UI 교체 전 임시본)
PROVISIONAL_SHOTS = [
    ("01_bakery", REPO_ROOT / "docs/screenshots/bakery.png", "압박 없이 꾸미고 키우는 2.5D 고양이 빵집"),
    ("02_cat_room", REPO_ROOT / "docs/screenshots/cat-room.png", "쓰다듬고 교감하는 나만의 아기 치즈냥"),
    ("03_night", REPO_ROOT / "docs/screenshots/night.png", "반자동 수익과 알바생으로 느긋한 베이커리"),
    ("04_photo_mode", REPO_ROOT / "docs/screenshots/photo-mode.png", "소중한 순간을 기록하고 친구에게 자랑해요"),
]


def load_font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_PATH), size=size)


def build_feature_graphic(out_path: Path) -> None:
    """Google Play Feature Graphic: 정확히 1024 x 500 px, RGB PNG (알파 없음, 외곽 15% 안전 여백)."""
    W, H = 1024, 500
    bakery = Image.open(REPO_ROOT / "docs/screenshots/bakery.png").convert("RGB")
    bg = bakery.resize((W, int(W * bakery.height / bakery.width)), Image.Resampling.LANCZOS)
    top = max(0, (bg.height - H) // 2)
    bg = bg.crop((0, top, W, top + H)).filter(ImageFilter.GaussianBlur(radius=6))

    # 부드러운 따뜻한 크림 오버레이 (좌측 텍스트 가독성 확보, 인게임 에셋 톤 유지)
    overlay = Image.new("RGBA", (W, H), (250, 240, 224, 155))
    canvas = Image.alpha_composite(bg.convert("RGBA"), overlay)

    # 우측: keyart.jpg 에서 아기 치즈냥 얼굴·빵 중심 영역 크롭 후 라운드 프레임 카드 배치
    keyart = Image.open(KEYART_PATH).convert("RGB")
    # keyart (941x1672): 치즈냥이 y=450~1480 구간에 위치
    hero_crop = keyart.crop((0, 440, keyart.width, 1460))
    hero_size = 380
    hero_img = hero_crop.resize((hero_size, hero_size), Image.Resampling.LANCZOS).convert("RGBA")

    mask = Image.new("L", (hero_size, hero_size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, hero_size, hero_size), radius=42, fill=255)

    # 카드 외곽 테두리(브라운)
    hx, hy = 576, 60
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        (hx - 8, hy - 8, hx + hero_size + 8, hy + hero_size + 8),
        radius=48,
        fill=(255, 250, 240, 255),
        outline=(150, 100, 74, 255),
        width=6,
    )
    canvas.paste(hero_img, (hx, hy), mask)

    # 좌측: 안전 여백(좌측 80px 이상) 안에 타이틀·부제·배지 배치
    tx = 84
    f_badge = load_font(24)
    f_title = load_font(74)
    f_sub = load_font(28)

    # 상단 pill 배지 (textbbox 기준 자동 폭 계산)
    badge_txt = "힐링 고양이 베이커리 경영 시뮬"
    bb = draw.textbbox((0, 0), badge_txt, font=f_badge)
    bw = bb[2] - bb[0]
    draw.rounded_rectangle((tx, 104, tx + bw + 44, 148), radius=22, fill=(255, 212, 94, 255), outline=(150, 100, 74, 255), width=4)
    draw.text((tx + 22, 113), badge_txt, font=f_badge, fill=(122, 78, 54, 255))

    # 메인 타이틀 (살짝 외곽선 효과)
    for ox, oy in [(-3, 0), (3, 0), (0, -3), (0, 3), (0, 4)]:
        draw.text((tx + ox, 168 + oy), "치즈냥", font=f_title, fill=(255, 250, 240, 255))
        draw.text((tx + ox, 248 + oy), "베이커리", font=f_title, fill=(255, 250, 240, 255))
    draw.text((tx, 168), "치즈냥", font=f_title, fill=(122, 78, 54, 255))
    draw.text((tx, 248), "베이커리", font=f_title, fill=(186, 98, 42, 255))

    draw.text((tx, 344), "내 고양이와 함께하는 따뜻한 빵집", font=f_sub, fill=(122, 78, 54, 255))
    draw.text((tx, 384), "Studio Ashbell  |  PROVISIONAL PREVIEW", font=load_font(19), fill=(150, 100, 74, 220))

    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


def build_play_screenshot(src: Path, out_path: Path) -> None:
    """Google Play 휴대전화 가로 스크린샷: 정확히 1920 x 1080 px (16:9), RGB JPEG."""
    im = Image.open(src).convert("RGB")
    resized = im.resize((1920, 1080), Image.Resampling.LANCZOS)
    resized.save(out_path, format="JPEG", quality=92, subsampling=0, optimize=True)


def build_ios_69_screenshot(src: Path, caption: str, out_path: Path) -> None:
    """App Store iPhone 6.9인치 가로 스크린샷: 정확히 2868 x 1320 px, RGB JPEG (알파 없음)."""
    W, H = 2868, 1320
    im = Image.open(src).convert("RGB")

    # 배경: 원본을 가로 폭에 맞춰 크롭 후 블러 + 따뜻한 크림 틴트
    bg = im.resize((W, int(W * im.height / im.width)), Image.Resampling.LANCZOS)
    top = max(0, (bg.height - H) // 2)
    bg = bg.crop((0, top, W, top + H)).filter(ImageFilter.GaussianBlur(radius=22))
    canvas = Image.alpha_composite(bg.convert("RGBA"), Image.new("RGBA", (W, H), (250, 243, 232, 130)))

    # 상단 간결한 헤드카피 바 (116px) + 중앙 16:9 인게임 캡처 (2048x1152)
    gw, gh = 2048, 1152
    gx, gy = (W - gw) // 2, 132
    game_im = im.resize((gw, gh), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (gw, gh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, gw, gh), radius=34, fill=255)

    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((gx - 8, gy - 8, gx + gw + 8, gy + gh + 8), radius=40, fill=(255, 250, 240, 255), outline=(150, 100, 74, 255), width=6)
    canvas.paste(game_im, (gx, gy), mask)

    font = load_font(54)
    bbox = draw.textbbox((0, 0), caption, font=font)
    tw = bbox[2] - bbox[0]
    tx = (W - tw) // 2
    ty = 40
    draw.rounded_rectangle((tx - 38, ty - 12, tx + tw + 38, ty + 68), radius=36, fill=(255, 250, 240, 245), outline=(150, 100, 74, 255), width=5)
    draw.text((tx, ty), caption, font=font, fill=(122, 78, 54, 255))

    canvas.convert("RGB").save(out_path, format="JPEG", quality=90, subsampling=0, optimize=True)


def verify_outputs() -> None:
    expected = [
        (OUT_DIR / "play_feature_graphic_1024x500.png", (1024, 500), "RGB", 15 * 1024 * 1024),
    ]
    for slug, _, _ in PROVISIONAL_SHOTS:
        expected.append((OUT_DIR / f"play_1920x1080_{slug}.jpg", (1920, 1080), "RGB", 8 * 1024 * 1024))
        expected.append((OUT_DIR / f"ios_69_2868x1320_{slug}.jpg", (2868, 1320), "RGB", 8 * 1024 * 1024))

    for path, exp_size, exp_mode, max_bytes in expected:
        assert path.exists(), f"Missing output: {path}"
        size_bytes = path.stat().st_size
        assert size_bytes <= min(max_bytes, 10 * 1024 * 1024), f"File too large: {path} ({size_bytes} bytes)"
        im = Image.open(path)
        assert im.size == exp_size, f"Size mismatch for {path.name}: {im.size} != {exp_size}"
        assert im.mode == exp_mode, f"Mode mismatch for {path.name}: {im.mode} != {exp_mode}"
        print(f"[PASS] {path.relative_to(REPO_ROOT)}: {im.size[0]}x{im.size[1]} {im.mode} ({size_bytes // 1024} KB)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build & verify provisional store graphics")
    parser.add_argument("--verify-only", action="store_true", help="Only verify existing provisional assets")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if not args.verify_only:
        build_feature_graphic(OUT_DIR / "play_feature_graphic_1024x500.png")
        for slug, src, caption in PROVISIONAL_SHOTS:
            build_play_screenshot(src, OUT_DIR / f"play_1920x1080_{slug}.jpg")
            build_ios_69_screenshot(src, caption, OUT_DIR / f"ios_69_2868x1320_{slug}.jpg")

    verify_outputs()
    print("=== ALL PROVISIONAL STORE GRAPHICS VERIFIED ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())
