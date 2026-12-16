#!/usr/bin/env python3
"""Tripo 이미지 합격본(파스텔 스티커 시트)을 투명 배경 스프라이트로 자른다.

사용법: python3 tools/slice_stickers.py
입력:  art/tripo_pass/tripo_<번호>.png (1024², Drive 'cheese-cat tripo/tripo-images-pass' 의 파스텔 스티커 29장 중
       중복 시트를 하나씩만 남긴 21장 — 167=166, 178·179=177, 190·191=189, 171=170, 185·186=184. 195 수채풍은 받지 않음)
출력:  www/assets/img/stickers/<이름>.webp (긴 변 320 이하) + stickers.json (이름 → 쓰는 곳 · 원본 시트 · 크기)
쓰는 곳(group): guest 손님 · shop 가게 꾸미기 · season 계절 장식 · food/drink 손님 말풍선 곁들임 · room 교감 방 테마 · pose 교감 포즈 앨범 · town 마을 빌보드
자르는 법: 배경(가장자리 중앙값)과 24 넘게 다른 픽셀 → 4px 칸으로 줄여 연결 요소 → 작은 조각(별 · 반짝이)은 가까운 큰 조각에 합침 →
           바깥 배경만 테두리에서 채워 투명(R px 닫기로 흐린 외곽선 틈을 막고, 안쪽 흰 털 · 유리는 남김).
"""
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art/tripo_pass"
OUT = ROOT / "www/assets/img/stickers"
MAX_SIDE = 320
SKIP = {113: [2], 165: [7]}  # 113 의 2번 = 흰 고양이 얼굴 부스러기, 165 의 7번 = 사진 테두리 선
SPLIT = {140}                # 붙어 나오는 두 고양이를 가운데 빈 열에서 나눔
R = 9

NAMES = {
 110: ('shop', ['cafe_table_set','cat_chair','bread_shelf','pastry_counter','cat_pendant_lamp','cat_face_pot','leafy_cat_pot','chalk_easel','oval_rug']),
 113: ('guest', ['chef_cat_orange','chef_cat_white','chef_cat_black','chef_cat_calico']),
 131: ('room', ['cream_sofa','cat_bookshelf','cat_wall_clock','cat_curtain_window','wood_stairs','brick_fireplace_tall','paw_runner_rug','brick_fireplace','rocking_chair']),
 133: ('guest', ['tabby_cat_grey','cream_cat_apron','brown_cat_gingham','white_cat_bow']),
 134: ('town', ['red_roof_cottage','cat_bakery_house','wood_sign','cat_street_lamp','red_mailbox','red_mailbox_flag','park_bench','cat_fountain','picket_fence']),
 140: ('guest', ['tuxedo_cat','siamese_cat','odd_eye_white_cat','fluffy_cream_cat']),
 147: ('food', ['cat_pretzel','strawberry_cream_cake','mont_blanc','tiramisu_cup','fruit_parfait','cat_dango','cat_daifuku','cat_cookie','taiyaki']),
 149: ('room', ['cat_piano','cat_study_desk','retro_tv','floor_lamp','cushion_stack','bread_basket','display_ladder']),
 151: ('pose', ['pose_napping','pose_kneading','pose_backpack','pose_sweeping']),
 155: ('town', ['cherry_blossom_tree','snowy_pine','apple_tree','bamboo','sunflower_bed','stone_bridge','waterfall_rock','cat_moon','twin_stars','star_plain','star_smile','star_smile_glow','star_cluster']),
 157: ('room', ['hammock_swing','knit_armchair','coat_tree','cat_drawer','shoe_bench','plant_stand','cat_stool','folded_blankets']),
 164: ('guest', ['fold_cat_pretzel','ginger_cat_whisk','grey_cat_bowtie','bengal_cat_croissant','silver_tabby_cookie','persian_white','ragdoll_grey','blue_bicolor_cat','longhair_tabby']),
 165: ('town', ['blue_roof_house','tiny_street_row','cat_clinic','barber_shop','camera_shop','stationery_shop','ice_cream_shop']),
 166: ('season', ['rice_soup_bowl','dumpling_plate','holiday_wreath','pumpkin_candy_basket','balloon_arch','swim_ring','swim_ring_paw','knit_mittens','flower_bouquet']),
 169: ('shop', ['flour_sifter','wood_ladle','bread_tongs','cutting_board','plate_stack','cup_stack','wood_tray','measuring_cup']),
 170: ('drink', ['milk_bottle','choco_milk_bottle','coffee_milk_bottle','melon_soda','lemon_soda','blue_soda','green_tea_soda','grapefruit_ade','strawberry_ade']),
 176: ('food', ['apple','pear','cherry','grape','peach','lemon','carrot','pumpkin']),
 177: ('guest', ['bunny','puppy','chick','piglet','hamster','squirrel','chipmunk','penguin','duckling']),
 184: ('room', ['cat_wall_shelf','clothes_rack','cat_armchair','low_bookcase','cat_bed','storage_boxes','folding_table','cat_tower']),
 189: ('pose', ['pose_yawn','pose_stretch','pose_lick_paw','pose_pounce','pose_box_peek','pose_window_watch','pose_milk_bowl','pose_yarn_play']),
 192: ('town', ['park_gate','signpost','twin_trees','playground_slide','seesaw','sandbox','gazebo','carousel','water_wheel']),
}


def slice_sheet(inp, SPLIT=0):
  im=Image.open(inp).convert('RGB'); a=np.asarray(im).astype(int); H,W,_=a.shape
  # 배경: 가장자리 띠의 중앙값 → 거리 (그라데이션 대비: 큰 블러로 배경 추정)
  bgimg=np.asarray(im.filter(ImageFilter.MedianFilter(3)).resize((16,16),Image.BILINEAR).resize((W,H),Image.BILINEAR)).astype(int)
  edge=np.concatenate([a[:8].reshape(-1,3),a[-8:].reshape(-1,3),a[:,:8].reshape(-1,3),a[:,-8:].reshape(-1,3)])
  bg=np.median(edge,0)
  d=np.abs(a-bg).max(2)
  mask=d>24
  S=4; h,w=H//S,W//S
  m=mask[:h*S,:w*S].reshape(h,S,w,S).any(axis=(1,3))
  # 팽창 2칸
  from numpy.lib.stride_tricks import sliding_window_view as sw
  for _ in range(2):
    p=np.pad(m,1); m=p[1:-1,1:-1]|p[:-2,1:-1]|p[2:,1:-1]|p[1:-1,:-2]|p[1:-1,2:]
  lab=np.zeros((h,w),int); boxes=[]
  for y in range(h):
    for x in range(w):
      if m[y,x] and not lab[y,x]:
        n=len(boxes)+1; q=deque([(y,x)]); lab[y,x]=n; y0=y1=y; x0=x1=x; c=0
        while q:
          cy,cx=q.popleft(); c+=1; y0=min(y0,cy);y1=max(y1,cy);x0=min(x0,cx);x1=max(x1,cx)
          for ny,nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
            if 0<=ny<h and 0<=nx<w and m[ny,nx] and not lab[ny,nx]: lab[ny,nx]=n; q.append((ny,nx))
        boxes.append([x0,y0,x1,y1,c])
  # 작은 조각(별 · 반짝이)은 가까운 큰 조각에 합치거나 버린다
  big=[b for b in boxes if b[4]>=120]; small=[b for b in boxes if 12<=b[4]<120]
  def gap(a,b): return max(b[0]-a[2],a[0]-b[2],b[1]-a[3],a[1]-b[3],0)
  for s in small:
    near=min(big,key=lambda b:gap(b,s)) if big else None
    if near and gap(near,s)<=6: near[0]=min(near[0],s[0]);near[1]=min(near[1],s[1]);near[2]=max(near[2],s[2]);near[3]=max(near[3],s[3])
    elif s[4]>=40: big.append(s)
  if SPLIT:
    nb=[]
    for b in big:
      cols=m[b[1]:b[3]+1,b[0]:b[2]+1].copy()
      # 팽창 전 마스크로 열 빈칸 찾기
      raw=mask[:h*S,:w*S].reshape(h,S,w,S).any(axis=(1,3))[b[1]:b[3]+1,b[0]:b[2]+1].any(0)
      cuts=[i for i in range(1,len(raw)-1) if not raw[i]]
      if cuts and (b[2]-b[0])>90:
        mid=min(cuts,key=lambda i:abs(i-len(raw)/2)); nb.append([b[0],b[1],b[0]+mid,b[3],b[4]//2]); nb.append([b[0]+mid+1,b[1],b[2],b[3],b[4]//2])
      else: nb.append(b)
    big=nb
  big.sort(key=lambda b:((b[1]+b[3])//2//40,b[0]))
  res=[]
  for k,(x0,y0,x1,y1,c) in enumerate(big):
    X0,Y0,X1,Y1=max(0,x0*S-2),max(0,y0*S-2),min(W,(x1+1)*S+2),min(H,(y1+1)*S+2)
    crop=a[Y0:Y1,X0:X1]; cm=mask[Y0:Y1,X0:X1]
    # 바깥 배경: 테두리에서 시작해 배경색인 곳만 채움(스티커 안 흰 부분은 남김)
    hh,ww=cm.shape
    def dil(b,r):
      for _ in range(r):
        p=np.pad(b,1); b=p[1:-1,1:-1]|p[:-2,1:-1]|p[2:,1:-1]|p[1:-1,:-2]|p[1:-1,2:]
      return b
    cm0=cm; cm=dil(cm,R)
    outside=np.zeros_like(cm); q=deque()
    for yy in range(hh):
      for xx in (0,ww-1):
        if not cm[yy,xx] and not outside[yy,xx]: outside[yy,xx]=1; q.append((yy,xx))
    for xx in range(ww):
      for yy in (0,hh-1):
        if not cm[yy,xx] and not outside[yy,xx]: outside[yy,xx]=1; q.append((yy,xx))
    while q:
      cy,cx=q.popleft()
      for ny,nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
        if 0<=ny<hh and 0<=nx<ww and not cm[ny,nx] and not outside[ny,nx]: outside[ny,nx]=1; q.append((ny,nx))
    # 다른 조각이 이 상자에 걸치면 지움: 이 조각 라벨 밖 픽셀(저해상 라벨 기준)
    ids=set(int(v) for v in np.unique(lab[y0:y1+1,x0:x1+1]) if v)
    own=[i+1 for i,b in enumerate(boxes) if b[0]>=x0 and b[2]<=x1 and b[1]>=y0 and b[3]<=y1]
    lm=np.isin(np.kron(lab,np.ones((S,S),int))[Y0:Y1,X0:X1] if lab.shape[0]*S>=Y1 else 0, own or list(ids))
    if SPLIT: lm=np.isin(np.kron(lab,np.ones((S,S),int))[Y0:Y1,X0:X1], list(ids))
    outside=dil(outside.astype(bool),R)&~cm0
    # 소유 마스크 구멍 메우기(흰 털 · 유리처럼 배경색과 같은 안쪽)
    hole=np.zeros_like(lm); q=deque([(yy,xx) for yy in range(hh) for xx in (0,ww-1) if not lm[yy,xx]]+[(yy,xx) for xx in range(ww) for yy in (0,hh-1) if not lm[yy,xx]])
    for yy,xx in q: hole[yy,xx]=1
    while q:
      cy,cx=q.popleft()
      for ny,nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
        if 0<=ny<hh and 0<=nx<ww and not lm[ny,nx] and not hole[ny,nx]: hole[ny,nx]=1; q.append((ny,nx))
    lm=~hole.astype(bool)
    alpha=(~outside)&lm
    al=Image.fromarray((alpha*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    rgba=np.dstack([crop.astype(np.uint8),np.asarray(al)])
    ys,xs=np.nonzero(alpha)
    if len(ys)==0: continue
    rgba=rgba[ys.min():ys.max()+1, xs.min():xs.max()+1]
    res.append(Image.fromarray(rgba,'RGBA'))
  return res


# 손님 그림이 바라보는 쪽(1 = 오른쪽, -1 = 왼쪽) — 30장 모두 눈으로 본 값(12-15 영상 · 12-16 '아직도 일부 동물이 반대를 보고 걸어온다').
#   정한 법: ① 머리 · 코 · 부리가 돌아간 쪽 ② 얼굴이 정면이면 꼬리 반대쪽(꼬리가 앞장서면 뒷걸음질로 보인다).
#   머리 무게중심 추정(아래 main)은 정면 그림에서 자주 틀려서(토끼 · 강아지 · 펭귄 · 오리 · 앞치마 고양이들) 새 그림에만 쓴다.
FACE = {
  "chef_cat_orange": -1, "chef_cat_white": -1, "chef_cat_black": -1, "chef_cat_calico": -1,      # 정면 · 꼬리 오른쪽
  "tabby_cat_grey": 1, "cream_cat_apron": 1, "brown_cat_gingham": -1, "white_cat_bow": -1,       # 얼굴이 조금 돌아간 쪽 · 꼬리 반대
  "tuxedo_cat": 1, "siamese_cat": -1, "odd_eye_white_cat": -1, "fluffy_cream_cat": -1,           # 정면 · 꼬리 반대
  "fold_cat_pretzel": 1, "ginger_cat_whisk": -1, "grey_cat_bowtie": -1, "bengal_cat_croissant": -1, # 옆모습: 머리 쪽
  "silver_tabby_cookie": -1, "persian_white": -1, "ragdoll_grey": -1, "blue_bicolor_cat": 1, "longhair_tabby": -1,
  "bunny": 1, "puppy": -1, "chick": -1, "piglet": 1, "hamster": 1,                                 # 코 · 주둥이 · 부리 쪽
  "squirrel": -1, "chipmunk": 1, "penguin": 1, "duckling": -1,
}


def main():
  OUT.mkdir(parents=True, exist_ok=True)
  man = {"_doc": "tools/slice_stickers.py 가 만든다(손으로 고치지 않음). 이름 → group(쓰는 곳) · sheet(Tripo 이미지 번호) · w · h(px)", "items": {}}
  for n, (group, names) in NAMES.items():
    parts = [p for k, p in enumerate(slice_sheet(SRC / f"tripo_{n}.png", int(n in SPLIT))) if k not in SKIP.get(n, [])]
    assert len(parts) == len(names), (n, len(parts), len(names))
    for name, im in zip(names, parts):
      im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
      im.save(OUT / f"{name}.webp", "WEBP", quality=88, method=6)
      man["items"][name] = {"group": group, "sheet": n, "w": im.width, "h": im.height}
      if group == "guest":  # 바라보는 쪽: 머리(위 40%) 무게중심이 몸 전체보다 폭의 3% 넘게 왼쪽이면 왼쪽(-1) — 가게에서 걷는 쪽으로 뒤집을 때 씀
        al = np.asarray(im)[:, :, 3] > 128; ys, xs = np.nonzero(al); top = ys < ys.min() + 0.4 * (ys.max() - ys.min())
        man["items"][name]["face"] = FACE.get(name, -1 if (xs[top].mean() - xs.mean()) / im.width < -0.03 else 1)
  (OUT / "stickers.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n")
  print(len(man["items"]), "stickers")


if __name__ == "__main__":
  main()
