#!/usr/bin/env python3
"""Hyper3D 경량화의 텍스처 굽기 — tools/hyper3d_import.mjs 가 부른다(혼자 쓰지 않는다).

Hyper3D GLB 는 삼각형 100만에 UV 섬이 잘게 나뉘어 있어, 원래 UV 를 지닌 채 8,000 으로 줄이면 솔기에서 텍스처가 찢어지고
귀 · 꼭지 같은 모양이 녹는다. 그래서 모양만(위치만 이어 붙여) 줄인 낮은 폴리곤에 새 UV 아틀라스(xatlas)를 펴고,
아틀라스의 텍셀마다 낮은 폴리곤 위 점에서 가장 가까운 원래 표면(높은 폴리곤)을 찾아 그 자리의 원래 텍스처 색을 옮겨 굽는다.

입력(작업 폴더 안): high.bin(위치 f32 N×3 · UV f32 N×2 · 인덱스 u32 M×3) · low.bin(위치 f32 n×3 · 인덱스 u32 m×3) · meta.json · base.png
출력(같은 폴더): out.bin(vmapping u32 V · UV f32 V×2 · 법선 f32 V×3 · 인덱스 u32 F×3) · out.json · baked.png
필요: pip install numpy scipy xatlas pillow
"""
import json
import sys

import numpy as np
import xatlas
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree

RES = 1024      # 구운 텍스처 한 변 (팩은 이것을 512 WebP 로 다시 줄인다)
PAD = 4         # 아틀라스 섬 사이 틈(텍셀)
K = 12          # 텍셀마다 견줄 가까운 원래 삼각형 수


def read(path, parts):
    raw = open(path, 'rb').read()
    out, off = [], 0
    for dtype, shape in parts:
        n = int(np.prod(shape))
        a = np.frombuffer(raw, dtype=dtype, count=n, offset=off).reshape(shape)
        out.append(a)
        off += a.nbytes
    return out


def closest_on_tri(p, a, b, c):
    """점 p 에서 삼각형 abc 위 가장 가까운 점의 무게중심 좌표 (Ericson, Real-Time Collision Detection 5.1.5) — 벡터화"""
    ab, ac, ap = b - a, c - a, p - a
    d1, d2 = (ab * ap).sum(-1), (ac * ap).sum(-1)
    bp = p - b
    d3, d4 = (ab * bp).sum(-1), (ac * bp).sum(-1)
    cp = p - c
    d5, d6 = (ab * cp).sum(-1), (ac * cp).sum(-1)
    va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
    den = va + vb + vc
    den = np.where(np.abs(den) < 1e-20, 1e-20, den)
    v, w = vb / den, vc / den
    bary = np.stack([1 - v - w, v, w], -1)
    # 바깥 영역(꼭짓점 · 모서리)은 가장자리로 자른다 — 근사: 음수 성분을 0 으로 두고 다시 나눈다
    bary = np.clip(bary, 0, None)
    bary /= bary.sum(-1, keepdims=True) + 1e-20
    q = bary[..., :1] * a + bary[..., 1:2] * b + bary[..., 2:] * c
    return bary, q


def main(work):
    meta = json.load(open(f'{work}/meta.json'))
    N, M, n, m = meta['N'], meta['M'], meta['n'], meta['m']
    hp, huv, hi = read(f'{work}/high.bin', [(np.float32, (N, 3)), (np.float32, (N, 2)), (np.uint32, (M, 3))])
    lp, li = read(f'{work}/low.bin', [(np.float32, (n, 3)), (np.uint32, (m, 3))])
    tex = np.asarray(Image.open(f'{work}/base.png').convert('RGB'), dtype=np.float32)
    TH, TW = tex.shape[:2]

    # 1) 새 UV 아틀라스
    atlas = xatlas.Atlas()
    atlas.add_mesh(lp, li)
    po = xatlas.PackOptions()
    po.resolution, po.padding, po.bilinear = RES, PAD, True
    atlas.generate(pack_options=po)
    vmap, fi, uv = atlas[0]
    vpos = lp[vmap]

    # 2) 낮은 폴리곤의 매끈한 법선(위치로 이어진 원래 꼭짓점 기준, 면적 가중)
    fn = np.cross(lp[li[:, 1]] - lp[li[:, 0]], lp[li[:, 2]] - lp[li[:, 0]])
    vn = np.zeros_like(lp)
    for k in range(3):
        np.add.at(vn, li[:, k], fn)
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
    nrm = vn[vmap]

    # 3) 아틀라스 텍셀 → 낮은 폴리곤 위 3D 점 · 면 법선
    px = uv * RES - 0.5
    pts, nors, tix = [], [], []
    for f in range(len(fi)):
        i0, i1, i2 = fi[f]
        t = px[[i0, i1, i2]]
        x0, y0 = np.floor(t.min(0)).astype(int) - 1
        x1, y1 = np.ceil(t.max(0)).astype(int) + 1
        xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, RES - 1) + 1), np.arange(max(y0, 0), min(y1, RES - 1) + 1))
        q = np.stack([xs.ravel(), ys.ravel()], -1).astype(np.float64)
        e0, e1 = t[1] - t[0], t[2] - t[0]
        den = e0[0] * e1[1] - e0[1] * e1[0]
        if abs(den) < 1e-12:
            continue
        r = q - t[0]
        v = (r[:, 0] * e1[1] - r[:, 1] * e1[0]) / den
        w = (e0[0] * r[:, 1] - e0[1] * r[:, 0]) / den
        u = 1 - v - w
        eps = 0.6 / max(np.abs(e0).max(), np.abs(e1).max(), 1)   # 가장자리 텍셀도 칠한다(보간 번짐 막기)
        ok = (u >= -eps) & (v >= -eps) & (w >= -eps)
        if not ok.any():
            continue
        b = np.clip(np.stack([u[ok], v[ok], w[ok]], -1), 0, None)
        b /= b.sum(-1, keepdims=True)
        P = b[:, :1] * vpos[i0] + b[:, 1:2] * vpos[i1] + b[:, 2:] * vpos[i2]
        Nn = b[:, :1] * nrm[i0] + b[:, 1:2] * nrm[i1] + b[:, 2:] * nrm[i2]
        pts.append(P)
        nors.append(Nn)
        tix.append(q[ok].astype(int))
    pts, nors, tix = np.concatenate(pts), np.concatenate(nors), np.concatenate(tix)
    nors /= np.linalg.norm(nors, axis=1, keepdims=True) + 1e-12

    # 4) 가장 가까운 원래 표면 찾기: 원래 삼각형 중심 kd 트리에서 K 개 후보 → 삼각형 위 최근접점, 법선이 반대인 면(얇은 지붕 뒷면)은 벌점
    A, B, C = hp[hi[:, 0]].astype(np.float64), hp[hi[:, 1]].astype(np.float64), hp[hi[:, 2]].astype(np.float64)
    hn = np.cross(B - A, C - A)
    hn /= np.linalg.norm(hn, axis=1, keepdims=True) + 1e-20
    tree = cKDTree((A + B + C) / 3)
    _, cand = tree.query(pts, k=K, workers=-1)
    best_d = np.full(len(pts), np.inf)
    best_b = np.zeros((len(pts), 3))
    best_f = np.zeros(len(pts), dtype=np.int64)
    for j in range(K):
        f = cand[:, j]
        bary, q = closest_on_tri(pts, A[f], B[f], C[f])
        d = np.linalg.norm(q - pts, axis=1)
        facing = (hn[f] * nors).sum(-1)
        d = d + np.where(facing < -0.3, 0.05, 0.0)
        better = d < best_d
        best_d[better], best_b[better], best_f[better] = d[better], bary[better], f[better]
    hf = hi[best_f]
    tuv = best_b[:, :1] * huv[hf[:, 0]] + best_b[:, 1:2] * huv[hf[:, 1]] + best_b[:, 2:] * huv[hf[:, 2]]

    # 5) 원래 텍스처에서 색 뽑기(쌍선형) — glTF UV 는 v 가 아래로(이미지 행과 같음)
    sx = np.clip(tuv[:, 0] % 1.0 * TW - 0.5, 0, TW - 1.001)
    sy = np.clip(tuv[:, 1] % 1.0 * TH - 0.5, 0, TH - 1.001)
    x0, y0 = sx.astype(int), sy.astype(int)
    fx, fy = (sx - x0)[:, None], (sy - y0)[:, None]
    col = (tex[y0, x0] * (1 - fx) * (1 - fy) + tex[y0, x0 + 1] * fx * (1 - fy)
           + tex[y0 + 1, x0] * (1 - fx) * fy + tex[y0 + 1, x0 + 1] * fx * fy)

    img = np.zeros((RES, RES, 3), np.float32)
    filled = np.zeros((RES, RES), bool)
    img[tix[:, 1], tix[:, 0]] = col
    filled[tix[:, 1], tix[:, 0]] = True
    # 6) 빈 텍셀은 가장 가까운 칠한 텍셀 색으로(섬 가장자리 번짐 · 밉맵 틈 막기)
    _, (iy, ix) = distance_transform_edt(~filled, return_indices=True)
    img = img[iy, ix]
    Image.fromarray(np.clip(img + 0.5, 0, 255).astype(np.uint8)).save(f'{work}/baked.png')

    out = [vmap.astype(np.uint32), uv.astype(np.float32), nrm.astype(np.float32), fi.astype(np.uint32)]
    with open(f'{work}/out.bin', 'wb') as fh:
        for a in out:
            fh.write(np.ascontiguousarray(a).tobytes())
    far = float(np.percentile(best_d, 99))
    json.dump({'V': int(len(vmap)), 'F': int(len(fi)), 'texels': int(len(tix)), 'dist99': far}, open(f'{work}/out.json', 'w'))


if __name__ == '__main__':
    main(sys.argv[1])
