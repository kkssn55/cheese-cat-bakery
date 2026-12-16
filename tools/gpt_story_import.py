#!/usr/bin/env python3
"""GPT 에셋 4–29차 중 기능 화면에 쓰지 않은 그림 → 이야기 앨범(앨범 › 이야기 탭).

원본: art/gpt/story/ (긴 변 1024px 로 줄여 보관 — 받은 그대로는 수십 MB)
  scene_<id>.webp  가로 장면 104장(4–29차 놀이 · 장소 · 직업 장면 + 엔딩)
  card_<id>.webp   카드 40장(명절 · 계절 · 기념일 · 인생 이벤트)
  sheet_<id>.webp  스티커 시트 29장(건물 · 소품 · 말풍선 · 표정 · 도장 · 배지 · 간판 · 헤어 · 안경 · 모자 · 신발 · 가방 · 장신구 · 시계 · 선글라스 · 머리띠 · 스카프 · 장갑 · 양말 · 우산 · 부채 · 손수건)
  cover_album_cover.webp  앨범 표지(이야기 탭 머리 그림)
결과: www/assets/img/story/{scene,card,sheet,cover}_<id>.avif + story.json(크기 · 용량)
  AVIF(장면 608px · 카드 536px q40, 시트 640px q46): 크레용 결이 많은 그림이라 같은 크기 WebP(q64)의 약 55% — 앱 용량을 늘리지 않으려고 고른 형식.
  27–29차를 넣으며 합계 5 MB 를 넘지 않도록 장면 640→608px · q44→40 으로 낮췄다(앨범 칸 · 전체 보기에서 차이 없음을 확인).
  iOS 16+ · Android WebView 85+ 가 읽는다(앱 최소 iOS 16). 못 읽는 기기는 ui.js 가 칸을 '그림 없음'으로 둔다.
목록 · 제목 · 해금 조건은 www/js/data/story.js 가 기준이다(tools/gpt_story.test.mjs 가 파일과 맞춰 본다).

    python3 tools/gpt_story_import.py
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gpt_art_import import fit, IMG  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402
import numpy as np  # noqa: E402
from scipy import ndimage  # noqa: E402

SRC = Path(__file__).resolve().parent.parent / "art/gpt/story"
OUT = IMG / "story"
SIZE = {"scene": (608, 40), "card": (536, 40), "cover": (560, 50), "sheet": (640, 46)}  # 긴 변 px, AVIF 품질


def sticker_sheet(im):
  """가장자리와 이어진 흰 바탕만 투명하게(logo_import.cutout 과 달리 안쪽 흰 틈은 남긴다 — 얼굴 주둥이 · 말풍선 속이 뚫리지 않게)"""
  a = np.asarray(im).astype(int)
  lab, _ = ndimage.label((255 - a).max(2) <= 30)
  edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
  alpha = (~np.isin(lab, list(edge))).astype(np.uint8) * 255
  alpha = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(1.2))
  out = im.convert("RGBA"); out.putalpha(alpha)
  return out


def save_avif(im, path, q):
  path.parent.mkdir(parents=True, exist_ok=True)
  im.save(path, "AVIF", quality=q, speed=4)
  return {"w": im.width, "h": im.height, "kb": round(path.stat().st_size / 1024)}


def convert(p):
  kind = p.stem.split("_", 1)[0]
  side, q = SIZE[kind]
  im = Image.open(p).convert("RGB")
  im = sticker_sheet(im) if kind == "sheet" else im  # 스티커 시트만 흰 바탕을 지운다
  return save_avif(fit(im, side), OUT / (p.stem + ".avif"), q)


def main():
  for old in OUT.glob("*.webp"): old.unlink()  # 예전 WebP 결과물
  files = sorted(SRC.glob("*.webp"))
  with ProcessPoolExecutor() as ex:  # AVIF 인코딩이 느려서 코어마다 나눠 굽는다
    out = dict(zip((p.stem for p in files), ex.map(convert, files)))
  (OUT / "story.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
  print(len(out), "장 · 합계", sum(v["kb"] for v in out.values()), "KB")


if __name__ == "__main__":
  main()
