#!/usr/bin/env python3
"""고양이 '분리 파츠 시트'(한 장에 머리·몸통·꼬리 등을 떨어뜨려 그린 그림)를 파츠별 투명 PNG 로 나눈다.

절차와 파일명 규칙은 art/sheets/README.md 참고.

  1) 조각 확인:  python3 tools/split_parts_sheet.py art/sheets/sheet13_maine_coon.png --list
  2) 시트 옆에 같은 이름의 .json(매니페스트)을 쓰고
  3) 분할:       python3 tools/split_parts_sheet.py art/sheets/sheet13_maine_coon.png

입력:  art/sheets/sheet<번호>_<고양이>.png  +  같은 이름의 .json
출력:  www/assets/img/cats/<고양이>/<파츠>.png  +  parts.json (시트 안에서의 위치 · 크기)
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_assets import components  # noqa: E402  (연결 요소 라벨링 재사용)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "www/assets/img/cats"


def find_pieces(im, bg=None, min_area=0.004):
    """배경에서 떨어진 조각들을 읽는 순서(위→아래, 왼→오)로 돌려준다: [(라벨, 넓이, x0, y0, x1, y1)], 라벨 맵."""
    rgba = np.asarray(im.convert("RGBA")).astype(int)
    if (rgba[..., 3] < 250).mean() > 0.02:  # 투명 배경 PNG
        is_bg = rgba[..., 3] < 40
    else:  # 단색 배경: 지정한 색 또는 왼쪽 위 모서리 색
        color = np.array(bg if bg else rgba[0, 0, :3])
        near = np.abs(rgba[..., :3] - color).sum(axis=2) < 30
        lab, _ = components(near)  # 테두리에서 이어진 배경만 지운다 (파츠 안쪽의 같은 색은 남긴다)
        border = set(lab[0]) | set(lab[-1]) | set(lab[:, 0]) | set(lab[:, -1])
        border.discard(0)
        is_bg = np.isin(lab, list(border))
    lab, boxes = components(~is_bg)
    pieces = [b for b in boxes if b[1] >= min_area * im.width * im.height]  # 먼지 · 글자 부스러기는 버린다
    # 줄 묶기: 세로 중심이 앞 조각 높이의 절반 안쪽이면 같은 줄
    pieces.sort(key=lambda b: (b[3] + b[5]) / 2)
    rows = []
    for b in pieces:
        cy = (b[3] + b[5]) / 2
        if rows and cy - rows[-1]["cy"] < rows[-1]["h"] / 2:
            rows[-1]["items"].append(b)
        else:
            rows.append({"cy": cy, "h": b[5] - b[3], "items": [b]})
    return [b for r in rows for b in sorted(r["items"], key=lambda b: b[2])], lab


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("sheet", type=Path)
    ap.add_argument("--list", action="store_true", help="조각만 찾아서 번호 · 위치를 보여 준다 (매니페스트를 쓰기 전에)")
    ap.add_argument("--out", type=Path, default=OUT, help="출력 폴더 (기본: www/assets/img/cats)")
    args = ap.parse_args()

    manifest_path = args.sheet.with_suffix(".json")
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    im = Image.open(args.sheet)
    pieces, lab = find_pieces(im, manifest.get("bg"), manifest.get("min_area", 0.004))

    if args.list or not manifest:
        print(f"{args.sheet.name}: {im.width}x{im.height}, 조각 {len(pieces)}개 (읽는 순서)")
        for i, (_, area, x0, y0, x1, y1) in enumerate(pieces):
            print(f"  {i:2d}  x={x0:4d} y={y0:4d} w={x1 - x0:4d} h={y1 - y0:4d}  넓이 {area}")
        if not args.list:
            sys.exit(f"매니페스트가 없습니다: {manifest_path} (art/sheets/README.md 의 예시를 보고 만드세요)")
        return

    cat, names = manifest["cat"], manifest["parts"]
    skip = set(manifest.get("skip", []))  # --list 번호 중 파츠가 아닌 조각(글자 · 장식)
    pieces = [b for i, b in enumerate(pieces) if i not in skip]
    if len(names) != len(pieces):
        sys.exit(f"매니페스트의 파츠 {len(names)}개와 시트에서 찾은 조각 {len(pieces)}개가 다릅니다. --list 로 확인하세요.")
    if len(set(names)) != len(names) or any(n != n.lower() or " " in n for n in names):
        sys.exit("파츠 이름은 겹치지 않는 소문자 snake_case 여야 합니다.")
    out_dir = args.out / cat
    out_dir.mkdir(parents=True, exist_ok=True)
    scale = min(1, manifest.get("max_side", 512) / max(max(b[4] - b[2], b[5] - b[3]) for b in pieces))  # 모든 파츠를 같은 비율로
    meta = {"sheet": args.sheet.name, "sheet_size": [im.width, im.height], "scale": round(scale, 4), "parts": {}}
    rgb = im.convert("RGB")
    for (n, _, x0, y0, x1, y1), name in zip(pieces, names):
        alpha = Image.fromarray(((lab[y0:y1, x0:x1] == n) * 255).astype(np.uint8))
        alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
        part = rgb.crop((x0, y0, x1, y1)).convert("RGBA")
        part.putalpha(alpha)
        if scale < 1:
            part = part.resize((max(1, round(part.width * scale)), max(1, round(part.height * scale))), Image.LANCZOS)
        part.save(out_dir / f"{name}.png", optimize=True)
        meta["parts"][name] = {"x": int(x0), "y": int(y0), "w": int(x1 - x0), "h": int(y1 - y0)}  # 시트 원본 좌표
        print(f"{cat}/{name}.png", part.size)
    (out_dir / "parts.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
