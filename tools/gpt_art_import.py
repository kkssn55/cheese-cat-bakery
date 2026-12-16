#!/usr/bin/env python3
"""GPT 이미지 8장(12-16, 파스텔 크레용 손그림 기준 그림)을 게임 에셋으로 바꾼다.

사용법: python3 tools/gpt_art_import.py
입력(원본 그대로, 다시 뽑으면 같은 이름으로 덮어씀): art/gpt/
  loading_bg.webp        로딩 화면 (아래 띠 · 오른쪽 위 빈 간판)
  title_keyvisual.webp   타이틀 키비주얼 (가운데 빈 간판)
  empty_cat.webp         빈 상태 (빈 접시 든 치즈)
  event_banner.webp      이벤트 배너 (위쪽 빈 하늘)
  sheet_body_colors.webp 몸통 색 6종
  sheet_ears_tails.webp  귀 · 꼬리 6쌍 (나만의 고양이 레인에 넘김: 여기서는 자르지 않는다 — PR 본문 참고)
  sheet_expressions.webp 크림 고양이 표정 9종
  sheet_accessories.webp 액세서리 8종
출력:
  www/assets/img/ui/{loading,title_kv,event_banner}.webp   배경 그림(불투명)
  www/assets/img/ui/empty_cat.webp                         빈 상태(투명)
  www/assets/img/cats/cream.png                            새 직원 '크림' (원화 고양이와 같은 키 320)
  www/assets/img/cats/cream_<표정>.webp                     크림 표정 9종: 표정 시트의 얼굴만 몸 그림 얼굴 자리에 옮겨 붙인 전신
  www/assets/img/coats/coat_<털색>.webp                     털색 고르기 썸네일 5종(data/coats.js 순서)
  www/assets/img/acc/acc_<id>.webp                         액세서리 8종(투명)
  www/assets/img/gpt_art.json                              목록 · 크기 · 크림 눈 자리
자르기: tools/slice_stickers.py 의 slice_sheet(배경을 테두리에서 채워 투명 · 안쪽 흰 털은 남김)를 그대로 쓴다.
"""
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_stickers import slice_sheet  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art/gpt"
IMG = ROOT / "www/assets/img"

# 시트 조각 순서(위 → 아래, 왼 → 오른)의 이름
BODY = ["cheese", "cream", "grey", "choco", "calico", "brown"]  # brown(갈색 태비)은 맞는 털색이 없어 내보내지 않는다
COAT_OF_BODY = {"cheese": "cheese", "cream": "milk", "grey": "grey", "choco": "choco", "calico": "calico"}
FACES = ["happy", "joy", "wink", "surprised", "sleepy", "worried", "love", "tongue", "calm"]
SHUT = {"joy", "wink", "sleepy"}  # 눈을 감거나(^^ · 졸음) 한쪽 감은(윙크) 표정: 깜빡이지 않는다
ACC = ["ribbon_pink", "ribbon_red", "glasses", "star_glasses", "chef_hat", "beret", "scarf", "bell"]
CAT_H = 320


def slice_grid(path, rows, cols):
  """시트를 rows × cols 칸으로 나눠 칸마다 한 조각씩 자른다 → 위 줄부터, 왼쪽부터 정확한 순서.
  (slice_sheet 의 줄 묶음은 세로 가운데로 줄을 나눠, 키가 다른 조각(긴 목도리)이 옆 조각보다 뒤로 밀릴 때가 있다)"""
  im = Image.open(path).convert("RGB")
  out = []
  for r in range(rows):
    for c in range(cols):
      cell = im.crop((im.width * c // cols, im.height * r // rows, im.width * (c + 1) // cols, im.height * (r + 1) // rows))
      buf = io.BytesIO(); cell.save(buf, "PNG"); buf.seek(0)
      parts = slice_sheet(buf)
      assert len(parts) == 1, (path, r, c, len(parts))
      out += parts
  return out


def save_webp(im, path, q=84):
  path.parent.mkdir(parents=True, exist_ok=True)
  im.save(path, "WEBP", quality=q, method=6)
  return {"w": im.width, "h": im.height, "kb": round(path.stat().st_size / 1024)}


def backdrop(name, out, w):
  im = Image.open(SRC / name).convert("RGB")
  if im.width > w:
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
  return save_webp(im, IMG / "ui" / out, 80)


def fit(im, side):
  im = im.copy()
  im.thumbnail((side, side), Image.LANCZOS)
  return im


def head_box(body):
  """몸 그림에서 머리(수염 포함) 상자: 위쪽 52% 줄의 불투명 범위"""
  a = np.asarray(body)[:, :, 3] > 128
  top = a[: int(a.shape[0] * 0.52)]
  ys, xs = np.nonzero(top)
  return xs.min(), ys.min(), xs.max() + 1


def face_swap(body, face):
  """표정 시트의 얼굴(눈 · 입 · 볼 · 표시)만 몸 그림 얼굴 자리에 옮겨 붙인다. 털색이 같아 타원 가장자리를 흐리면 이음매가 안 보인다"""
  hx0, hy0, hx1 = head_box(body)
  s = (hx1 - hx0) / face.width
  f = face.resize((round(face.width * s), round(face.height * s)), Image.LANCZOS)
  W, H = f.size
  m = Image.new("L", f.size, 0)
  ImageDraw.Draw(m).ellipse([W * 0.16, H * 0.40, W * 0.84, H * 0.86], fill=255)
  m = m.filter(ImageFilter.GaussianBlur(5))
  m = Image.fromarray(np.minimum(np.asarray(m), np.asarray(f)[:, :, 3]))
  out = body.copy()
  out.paste(f.convert("RGB"), (hx0, hy0), m)
  return out


def eyes_of(im):
  """점눈 두 개: 얼굴 띠(키의 22 ~ 50%) 안 진한 갈색 덩어리 중 가장 큰 둘 → [[x, y, r], ...] (왼쪽부터)"""
  a = np.asarray(im).astype(int)
  H, W = a.shape[:2]
  lum = a[:, :, :3].mean(2)
  dark = (lum < 95) & (a[:, :, 3] > 200)
  y0, y1 = int(H * 0.22), int(H * 0.5)
  band = dark[y0:y1]
  from scipy import ndimage
  lab, n = ndimage.label(band)
  blobs = []
  for k in range(1, n + 1):
    ys, xs = np.nonzero(lab == k)
    w, h = np.ptp(xs) + 1, np.ptp(ys) + 1
    if len(ys) < 12 or w > 1.6 * h or h > 1.6 * w or max(w, h) > H * 0.06:  # 수염 · 입선 · 입(크다)은 빼고 작고 둥근 점눈만
      continue
    blobs.append((len(ys), xs.mean(), ys.mean() + y0, max(w, h) / 2))
  blobs = sorted(sorted(blobs, reverse=True)[:2], key=lambda b: b[1])
  return [[round(b[1], 1), round(b[2], 1), round(b[3] + 1.5, 1)] for b in blobs]


def lens_clear(im):
  """동글 안경 알: 테 안쪽 흰 부분을 거의 투명하게(눈이 비쳐 보이게)"""
  a = np.asarray(im).copy()
  rgb = a[:, :, :3].astype(int)
  whiteish = (rgb.min(2) > 215) & (rgb.max(2) - rgb.min(2) < 40)
  a[:, :, 3] = np.where(whiteish & (a[:, :, 3] > 0), 46, a[:, :, 3])
  return Image.fromarray(a, "RGBA")


def main():
  man = {"_doc": "tools/gpt_art_import.py 가 만든다(손으로 고치지 않음). 원본 art/gpt/*.webp", "ui": {}, "coats": {}, "acc": {}, "cream": {}}
  man["ui"]["loading"] = backdrop("loading_bg.webp", "loading.webp", 1280)
  man["ui"]["title_kv"] = backdrop("title_keyvisual.webp", "title_kv.webp", 1672)
  man["ui"]["event_banner"] = backdrop("event_banner.webp", "event_banner.webp", 1280)
  (empty,) = slice_sheet(SRC / "empty_cat.webp")
  man["ui"]["empty_cat"] = save_webp(fit(empty, 360), IMG / "ui/empty_cat.webp", 88)

  bodies = dict(zip(BODY, slice_grid(SRC / "sheet_body_colors.webp", 2, 3)))
  assert len(bodies) == len(BODY)
  for b, coat in COAT_OF_BODY.items():
    man["coats"][coat] = save_webp(fit(bodies[b], 160), IMG / f"coats/coat_{coat}.webp", 88)

  faces = slice_sheet(SRC / "sheet_expressions.webp")  # 세 줄 모두 키가 같아 줄 묶음이 맞다(12-16 눈으로 확인)
  assert len(faces) == len(FACES), len(faces)
  cream = bodies["cream"]
  k = CAT_H / cream.height
  size = (round(cream.width * k), CAT_H)
  base = cream.resize(size, Image.LANCZOS)
  base.save(IMG / "cats/cream.png", optimize=True)
  man["cream"] = {"w": size[0], "h": size[1], "eyes": eyes_of(base), "faces": {}}
  for name, face in zip(FACES, faces):
    im = face_swap(cream, face).resize(size, Image.LANCZOS)
    man["cream"]["faces"][name] = save_webp(im, IMG / f"cats/cream_{name}.webp", 88)
    if name not in SHUT:  # 뜬 점눈 두 개 → 퍼펫이 깜빡인다(puppet.js CREAM_FACE_EYES)
      man["cream"]["faces"][name]["eyes"] = eyes_of(im)

  accs = slice_grid(SRC / "sheet_accessories.webp", 2, 4)
  assert len(accs) == len(ACC), len(accs)
  for name, im in zip(ACC, accs):
    if name == "scarf":  # 줄무늬 목도리: 내 고양이 원화는 목이 빵 · 앞발에 가려 둘 자리가 없다 → 보류(PR 본문)
      continue
    if name == "glasses":
      im = lens_clear(im)
    man["acc"][name] = save_webp(fit(im, 256), IMG / f"acc/acc_{name}.webp", 90)

  (IMG / "gpt_art.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n")
  print(json.dumps(man["cream"]["eyes"]), sum(v["kb"] for g in ("ui", "coats", "acc") for v in man[g].values()), "KB")


if __name__ == "__main__":
  main()
