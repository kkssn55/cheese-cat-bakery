#!/usr/bin/env node
// node tools/greeting_art.mjs — 계절 원화 좌표에서 관절별로 오려 한 계절 한 장으로 묶는다.
// 윤곽은 잘라 쓰는 알파 마스크다. 배경, 털, 귀와 눈, 빵은 전부 입고된 그림의 픽셀이다.
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const img = path.join(root, 'www/assets/img');
const out = path.join(img, 'greeting');
await mkdir(out, { recursive: true });

const raster = async im => {
  const { data, info } = await im.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const read = r => sharp(r.data, { raw: { width: r.w, height: r.h, channels: 4 } });
const mask = async (r, path) => (await sharp(Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="' + r.w + '" height="' + r.h + '"><path d="' + path + '"/></svg>'))
  .ensureAlpha().extractChannel('alpha').raw().toBuffer());
function clip(r, alpha) {
  if (alpha.length !== r.w * r.h) throw Error('알파 크기');
  const data = Buffer.from(r.data);
  for (let i = 0; i < alpha.length; i++) data[4 * i + 3] = Math.round(alpha[i] * data[4 * i + 3] / 255);
  return { ...r, data };
}
// 겹친 두 파츠의 접합선 뒤 18px는 가장 가까운 원화 픽셀을 연장한다.
// 눈꺼풀/쿠키는 같은 그림에서 표시한 원단 조각을 복사해 인쇄 무늬만 덮는다.
function extend(r, alpha, width = 18) {
  const { w, h, data } = r;
  const work = Uint8Array.from(alpha, a => a ? 1 : 0), edge = [];
  for (let i = w; i < w * (h - 1); i++) {
    if (work[i] && (!work[i-1] || !work[i+1] || !work[i-w] || !work[i+w])) edge.push(i);
  }
  const dirs = [-1, 1, -w, w];
  let q = edge;
  for (let n = 0; n < width; n++) {
    const next = [];
    for (const i of q) {
      const from = dirs.map(d => i + d).filter(j => work[j] === 0);
      if (from.length) for (let k = 0; k < 4; k++)
        data[4*i+k] = Math.round(from.reduce((v, j) => v + data[4*j+k], 0) / from.length);
    }
    for (const i of q) work[i] = 0;
    for (const i of q) for (const d of dirs) {
      const j = i + d;
      if (work[j] === 1) { work[j] = 2; next.push(j); }
    }
    q = next;
    if (!q.length) break;
  }
}
async function swatch(r, d, x, y, w, h) {
  const a = await mask(r, d);
  const paper = await raster(read(r).extract({ left: x, top: y, width: w, height: h }));
  const fold = (k, m) => k % (2*m) < m ? k % m : (2*m - 1 - k % (2*m));
  for (let i = 0; i < a.length; i++) {
    if (!a[i]) continue;
    const j = fold(Math.floor(i / r.w), h) * w + fold(i % r.w, w);
    for (let k = 0; k < 3; k++) r.data[4*i+k] = Math.round((r.data[4*i+k] * (255 - a[i]) + paper.data[4*j+k] * a[i]) / 255);
  }
}
const season = async s => raster(sharp(path.join(root, 'art/gpt/season_' + (s === 'xmas' ? 'christmas' : s) + '.webp')).resize({ width: 1280 }));
const crops = {
  xmas: [456, 224, 388, 456], spring: [432, 182, 374, 416], summer: [418, 178, 358, 404],
  autumn: [439, 156, 349, 395], halloween: [437, 148, 357, 358], winter: [65, 346, 315, 354],
};
const region = (r, [left, top, width, height]) => raster(read(r).extract({ left, top, width, height }));
const xmas = await season('xmas'), halloween = await season('halloween');
// 진저브레드 눈·입과 할로윈 머핀 크림, 유령 과자, 손에 든 호박 과자의 얼굴은 재료 질감만 남긴다.
// 바구니와 집의 등불은 음식이 아니다.
await swatch(xmas, 'M265 545 L305 544 L309 554 L302 562 L289 569 L270 565 L264 560Z', 313, 592, 8, 14);
await swatch(halloween, 'M387 572 L398 565 L400 554 H440 L442 565 L448 574 L443 584 L396 586Z', 405, 587, 20, 8);
await swatch(halloween, 'M719 633 H755 L759 659 L715 662Z', 732, 665, 16, 11);
await swatch(halloween, 'M766 571 L783 573 L798 575 L816 579 L815 601 L804 606 L777 605 L766 599Z', 754, 585, 10, 9);
await swatch(halloween, 'M850 456 L879 454 L896 462 L890 486 L861 487 L849 480Z', 846, 454, 9, 7);
for (const [s, r] of Object.entries({ xmas, halloween })) {
  await read(r).webp({ quality: 83, effort: 5 }).toFile(path.join(img, 'ui/title_' + s + '.webp'));
}


// 목·어깨·귀 뿌리·꼬리 뿌리 관절과 먹선 바깥의 윤곽. 지역 좌표는 crops 참고.
const poses = {
  xmas: {
    head: [166, 282, 'M52 233 Q43 217 66 222 L64 215 Q39 206 64 199 L72 201 Q87 179 98 175 Q129 107 158 131 Q237 65 294 170 C335 172 339 239 285 229 L285 262 L291 269 L289 284 L280 284 L283 300 L263 312 L214 326 L90 300 L63 264Z'],
    ear: [126, 175, 'M97 176 Q130 104 162 135 L148 148 L151 164 L130 173Z'],
    earR: [256, 226, 'M225 196 Q245 166 275 176 C294 183 285 220 281 238 L268 245Z'],
    arm: [141, 334, 'M17 301 Q22 283 49 273 Q65 233 129 271 Q174 253 199 294 L225 304 L233 335 Q216 378 175 353 L168 340 L78 325 Q31 367 20 315Z'],
    tail: [266, 372, 'M255 340 C280 285 341 327 306 372 Q301 393 278 398 L288 366 L261 362Z'],
    eyes: [[141, 218], [207, 237]], open: true,
  },
  spring: {
    head: [174, 256, 'M54 216 L65 202 Q39 184 70 186 L94 155 Q104 88 155 115 C109 64 156 35 196 57 C220 36 254 58 256 73 Q310 83 275 139 Q305 132 292 199 L300 220 Q313 230 295 241 L278 267 L240 277 L115 267 L76 259 L60 229 L52 229Z'],
    ear: [123, 158, 'M91 162 Q101 86 153 115 L165 137 L133 153Z'],
    earR: [263, 189, 'M238 157 C276 116 309 134 292 199 L273 200Z'],
    arm: [166, 301, 'M76 278 Q85 257 109 258 Q175 203 229 273 Q259 277 246 314 L205 324 L185 301 L151 296 Q117 327 76 302Z'],
    eyes: [[144, 193], [216, 203]], open: true,
  },
  summer: {
    head: [179, 255, 'M47 189 L67 178 L55 164 L58 152 L81 155 L102 136 Q126 56 168 96 C108 39 166 14 200 32 Q242 4 268 54 C303 52 326 120 270 129 Q314 104 301 185 L306 203 L315 216 L303 227 L306 244 L277 266 L207 272 L90 245 L66 217 L60 195Z'],
    ear: [135, 133, 'M100 140 Q126 57 171 97 L158 123 L139 130Z'],
    earR: [276, 178, 'M245 136 Q323 89 297 189 L282 186Z'],
    arm: [161, 298, 'M71 258 L92 243 L96 209 Q136 203 229 227 L242 235 L237 262 Q284 285 248 315 Q216 332 195 306 L138 308 L113 296 Q52 312 71 258Z'],
    eyes: [[139, 172], [224, 190]],
  },
  autumn: {
    head: [171, 258, 'M33 179 L54 178 L43 158 L52 151 L69 153 L90 126 Q120 46 166 85 C135 42 174 -1 224 22 Q272 -2 291 57 C316 48 352 98 291 128 Q329 104 315 184 L314 207 L331 231 L312 239 L321 256 L293 273 Q202 285 93 250 Q49 240 46 190 L33 193Z'],
    ear: [128, 126, 'M88 136 Q114 40 170 88 L164 110 L126 129Z'],
    earR: [280, 175, 'M246 139 Q338 84 311 190 L296 193Z'],
    arm: [82, 308, 'M79 262 Q74 214 102 209 Q146 202 148 248 L120 265 L119 282 Q137 324 98 336 Q43 336 50 283Z'],
    eyes: [[133, 174], [222, 201]],
  },
  halloween: {
    head: [184, 297, 'M65 227 L91 205 L96 194 Q42 150 94 121 L163 127 Q255 18 324 83 L355 109 L349 131 L316 128 L318 191 Q362 215 346 250 L316 263 L325 283 L306 292 L316 312 L262 322 L110 288 L82 253 L67 249Z'],
    ear: [148, 194, 'M107 199 L122 162 L143 138 L164 148 L180 174 L157 187Z'],
    arm: [96, 300, 'M14 212 Q7 188 33 188 L57 175 L73 184 L87 223 L65 238 L77 257 Q119 248 117 294 L97 322 L105 333 L90 343 L72 314 Q34 303 63 261 L52 241 L28 240Z'],
    eyes: [[149,230], [232,252]],
  },
  winter: {
    // 겨울길에는 크리스마스 원화 왼쪽의 흰 고양이를 배치한다. 양눈이 작은 선물에 가리지 않는다.
    outline: 'M42 208 L50 201 L53 178 Q60 169 55 155 Q51 89 112 117 C65 103 58 84 83 76 C79 30 116 49 114 74 C150 52 143 86 123 105 L165 94 C138 70 164 53 174 64 C168 26 213 42 210 85 Q213 102 198 106 Q241 49 258 130 L272 142 L287 143 L281 158 L289 175 L275 180 L271 204 Q309 219 278 250 Q303 297 255 298 L253 321 C256 348 219 349 201 334 L177 333 Q134 370 108 326 L83 319 C37 311 38 241 88 265 L87 251 L51 235 L55 218Z',
    head: [149, 235, 'M42 208 L50 201 L53 178 Q60 169 55 155 Q51 89 112 117 C65 103 58 84 83 76 C79 30 116 49 114 74 C150 52 143 86 123 105 L165 94 C138 70 164 53 174 64 C168 26 213 42 210 85 Q213 102 198 106 Q241 49 258 130 L272 142 L287 143 L281 158 L289 175 L275 180 L271 204 L206 220 L165 221 L103 237 L85 251 L51 235 L55 218Z'],
    ear: [89, 162, 'M55 176 Q40 93 113 121 L114 143 L81 173Z'],
    earR: [228, 132, 'M201 109 Q250 50 259 132 L232 138Z'],
    arm: [160, 274, 'M150 291 L149 265 L174 249 C163 229 194 213 193 201 C208 174 248 176 257 214 C284 191 304 229 278 248 Q299 301 251 296 L209 307 L195 294 L163 302Z'],
    tail: [87, 293, 'M87 316 C42 315 35 241 86 265 L100 282Z'],
    eyes: [[145, 172], [215, 151]],
  },
  loading: {
    head: [172, 192, 'M41 160 L50 118 L74 109 L95 88 L111 38 L145 30 L149 0 H289 L293 85 L295 167 L306 192 L273 215 L143 190 L77 189Z'],
    ear: [130, 95, 'M93 87 Q112 18 156 48 L164 75 L128 96Z'],
    earR: [256, 127, 'M222 106 Q306 35 278 142Z'],
    tail: [235, 287, 'M221 302 L246 283 L257 257 L282 225 L323 234 L321 288 L260 315Z'],
    arm: [141, 210, 'M70 205 L83 188 Q80 133 125 148 L168 179 Q222 193 193 233 L146 229 L122 219 Q78 239 70 205Z'],
    foot: [168, 283, 'M126 301 L168 286 L214 285 L208 315 L183 340 L148 338Z'],
    eyes: [[143,123], [207,139]], open: true,
  },
};


const posesByMonth = {};
// 눈은 같은 주인공의 활짝 뜬 봄과 웃는 여름 그림을 교차한다. 원본 펜선만 남긴다.
async function eyeCrop(src, [x, y], open) {
  const [w, h] = open ? [22, 22] : [36, 24];
  const eye = await region(src, [x - w/2, y - h/2, w, h]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = 4 * (j * w + i);
    const outside = ((i - w/2) / (w/2)) ** 2 + ((j - h/2) / (h/2)) ** 2 > 1;
    if (outside) eye.data[p+3] = 0;
    else eye.data[p+3] = Math.round(255 * Math.min(1, Math.max(0, (204 - eye.data[p+1]) / 65)));
  }
  return eye;
}
const source = {};
for (const [s, box] of Object.entries(crops)) {
  const base = s === 'winter' ? xmas : await raster(sharp(path.join(img, 'ui/title_' + s + '.webp')));
  source[s] = await region(base, box);
}
source.loading = await raster(sharp(path.join(img, 'cheese/loading.webp')));

async function unpack(name, pose) {
  let art = source[name];
  const isWinter = name === 'winter', loading = name === 'loading';
  const [x, y] = isWinter ? [478, 185] : loading ? [0, 0] : crops[name];
  let snow;
  if (pose.outline) {
    art = clip(art, await mask(art, pose.outline));
    const ground = await sharp(path.join(img, 'pet/ground.webp')).resize(183, 30).png().toBuffer();
    const winter = await season('winter');
    const groundLayer = { input: ground, left: x + 73, top: y + 316 };
    snow = await region(await raster(read(winter).composite([groundLayer])), [x, y, art.w, art.h]);
    await read(winter).composite([groundLayer,
      { input: await read(art).png().toBuffer(), left: x, top: y }])
      .webp({ quality: 82, effort: 5 }).toFile(path.join(img, 'ui/title_winter.webp'));
  }
  const layers = [], {w, h} = art;
  async function add(id, picture, pivot = [0, 0], left = 0, top = 0) {
    let x0 = picture.w, x1 = 0, y0 = picture.h, y1 = 0;
    for (let j = 0; j < picture.h; j++) for (let i = 0; i < picture.w; i++) {
      if (picture.data[(j * picture.w + i) * 4 + 3] < 2) continue;
      x0 = Math.min(i, x0); x1 = Math.max(i+1, x1); y0 = Math.min(j, y0); y1 = Math.max(j+1, y1);
    }
    if (x0 >= x1 || y0 >= y1) throw Error(name + ' ' + id + ': 빈 파츠');
    const pic = await region(picture, [x0,y0,x1-x0,y1-y0]);
    layers.push({ id, pic, left: left+x0, top: top+y0, px: pivot[0], py: pivot[1] });
  }
  const alpha = {};
  for (const key of ['head', 'ear', 'earR', 'tail', 'arm', 'foot'])
    if (pose[key]) alpha[key] = await mask(art, pose[key][2]);
  const back = { ...art, data: Buffer.from(art.data) };
  // 관절 아래에 같은 장식이 두 번 보이지 않도록 손과 빵을 하나로 뗀다.
  for (const key of ['arm','foot','tail']) if (alpha[key]) extend(back, alpha[key]);
  const face = { ...art, data: Buffer.from(back.data) };
  extend(back, alpha.head);
  if (loading || isWinter) {
    for (const key of ['head', 'foot', 'tail']) if (alpha[key]) {
      // 실루엣 바깥은 투명하다. 발 끝/귀 끝이 한 번 더 남지 않게 한다.
      for (let i=0; i<w*h; i++) if (alpha[key][i] && (key !== 'head' || i / w < pose.head[1]-20))
        back.data[i*4+3] = 0;
    }
  }
  // 앞발과 접시가 들릴 때 드러나는 옷자락도 원화에서 이어 붙인다.
  if (name === 'spring') {
    await swatch(back, 'M84 292 Q115 272 133 297 L182 305 Q207 309 242 298 L243 320 Q167 323 90 315Z', 178, 333, 21, 12);
  }
  if (name === 'summer') {
    await swatch(back, 'M82 270 L187 252 L244 286 Q221 323 176 315 L129 311 L88 304Z', 139, 328, 32, 9);
  }
  if (name === 'autumn') {
    await swatch(back, 'M61 302 L100 290 L111 329 L77 338 L64 328Z', 144, 276, 8, 12);
  }
  if (snow) {
    await swatch(back, 'M150 284 L252 241 L244 312 L166 310Z', 162, 312, 11, 9);
    for (let i = 0; i < w*h; i++) if (i % w >= 255 && i / w > 229) back.data[4*i+3] = 0;
    await add('paper', await raster(read(snow).composite([{ input: await read(back).png().toBuffer() }])));
  } else await add('paper', back);
  for (const key of ['tail', 'foot']) if (pose[key]) await add(key, clip(art, alpha[key]), pose[key]);
  for (const key of ['ear', 'earR']) if (pose[key]) extend(face, alpha[key]);
  const eyes = [];
  for (const [i, pos] of pose.eyes.entries()) {
    const [cx, cy] = pos;
    const open = pose.open ? art : source.spring, smile = pose.open ? source.summer : art;
    const side = i;
    const iris = await eyeCrop(open, pose.open ? pos : poses.spring.eyes[side], true);
    const shut = await eyeCrop(smile, pose.open ? poses.summer.eyes[side] : pos, false);
    const rx = pose.open ? 11 : name === 'autumn' ? 21 : 18;
    const ry = name === 'autumn' ? 15 : 12;
    extend(face, await mask(face, `M${cx-rx} ${cy}a${rx} ${ry} 0 1 1 ${2*rx} 0a${rx} ${ry} 0 1 1 ${-2*rx} 0Z`));
    for (const [id, im] of [['iris', iris], ['shut', shut]])
      eyes.push([id + i, im, pos, cx - im.w/2, cy - im.h/2]);
  }
  await add('head', clip(face, alpha.head), pose.head);
  for (const key of ['ear', 'earR', 'arm']) if (pose[key]) await add(key, clip(art, alpha[key]), pose[key]);
  for (const eye of eyes) await add(...eye);

  // 여백을 두어 배율이 소수인 브라우저에서도 옆 셀의 색이 섞이지 않는다.
  let left = 3, top = 3, floor = 0, width = 0;
  const inputs = [], parts = {};
  for (const { id, pic, left: l, top: t, px, py } of layers) {
    if (left + pic.w + 3 > 720) { left = 3; top = floor; }
    parts[id] = [l, t, pic.w, pic.h, px-l, py-t, left, top];
    inputs.push({ left, top, input: await read(pic).png().toBuffer() });
    floor = Math.max(floor, top + pic.h + 5);
    left += pic.w + 5;
    width = Math.max(width, left);
  }
  const result = await sharp({ create: { width, height: floor, channels: 4, background: '#0000' } }).composite(inputs)
    .webp({ quality: 88, alphaQuality: 97, effort: 5 }).toFile(path.join(out, name + '.webp'));
  console.log(name, Object.keys(parts).length, result.size, 'bytes');
  posesByMonth[name] = { size: loading ? [w,h] : [1280, name === 'autumn' ? 721 : 720], x, y, open: !!pose.open, parts };
}
for (const [s, p] of Object.entries(poses)) await unpack(s, p);
await writeFile(path.join(root, 'www/js/data/greeting.js'), '// tools/greeting_art.mjs로 원화 분리. [x,y,가로,세로,축x,축y,시트x,시트y]\nexport const GREETINGS = {\n' +
  Object.entries(posesByMonth).map(([id, pose]) => '  ' + id + ': ' + JSON.stringify(pose) + ',').join('\n') + '\n};\n');
