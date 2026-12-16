#!/usr/bin/env node
// 원본 ↔ 앱의 좌표표. node tools/ui_sheets.mjs
// 모든 좌표는 art/gpt/interface/*.png 원본 기준(오른쪽·아래 끝 제외).
// 리본과 테두리는 원본 픽셀을 그대로 쓰고, 길이가 다른 자리는 같은 시트의
// 빈 종이 부분만 늘린다. 런타임에 흰색 제거, 외부 그림, 그림 생성이 필요 없다.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'www/assets/img/interface');
await mkdir(out, { recursive: true });
let count = 0, bytes = 0;

// 바깥쪽과 연결된 흰 여백만 투명하게 만든다. 선 안의 아이보리색 종이,
// 흰 광택, 구름, 스티치는 남긴다. 외곽선에 남을 흰 가장자리는 반투명 처리.
function clearPaper(data, w, h, tab = false) {
  const seen = new Uint8Array(w * h), q = new Uint32Array(w * h);
  let end = 0;
  function visit(p) {
    if (seen[p]) return;
    seen[p] = 1;
    const i = 4 * p, m = Math.min(data[i], data[i + 1], data[i + 2]);
    if (tab) {
      if (data[i] + data[i + 1] * 2 + data[i + 2] < 608) return;
      data[i + 3] = 0;
      q[end++] = p;
      return;
    }
    if (m < 125) return;
    const a = Math.max(0, Math.min(255, (218 - m) * 3));
    data[i + 3] = a;
    if (a) for (let j = i; j < i + 3; j++) data[j] = Math.max(0, 255 - Math.round((255 - data[j]) * 255 / a));
    if (m >= 178) q[end++] = p;
  }
  for (let x = 0; x < w; x++) { visit(x); visit(w * (h - 1) + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  for (let i = 0; i < end; i++) {
    const p = q[i];
    if (p % w) visit(p - 1);
    if (p % w !== w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }
}

async function sheet(name) {
  const { data, info: { width: w, height: h } } = await sharp(path.join(root, 'art/gpt/interface', name + '.png'))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  clearPaper(data, w, h);
  return (x, y, r, b) => sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: x, top: y, width: r - x, height: b - y });
}

// 경계가 엇갈리는 그림(말풍선, 토글 등)은 옆 칸의 작은 파편을 잘라낸다.
function connected(data, w, h) {
  const q = new Uint32Array(w * h), keep = new Uint8Array(w * h);
  let end = 0;
  function visit(p) {
    if (keep[p] || !data[4 * p + 3]) return;
    keep[p] = 1;
    q[end++] = p;
  }
  visit(Math.floor(h / 2) * w + Math.floor(w / 2));
  for (let i = 0; i < end; i++) {
    const p = q[i];
    if (p % w) visit(p - 1);
    if (p % w !== w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < w * (h - 1)) visit(p + w);
  }
  if (end < w * h / 4) throw Error('그림 중심 또는 외곽선 확인 필요');
  for (let i = 0; i < keep.length; i++) if (!keep[i]) data[4 * i + 3] = 0;
}

async function save(name, image, width) {
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  if (name.startsWith('tab')) clearPaper(data, info.width, info.height, true);
  if (!['quest', 'gift', 'event', 'reward', 'tutorial', 'levelup', 'offline', 'rewards', 'dialogue', 'placement'].includes(name)) {
    connected(data, info.width, info.height);
  }
  const result = await sharp(data, { raw: info }).resize({ width, withoutEnlargement: true })
    .webp({ quality: 89, alphaQuality: 95, effort: 5 }).toFile(path.join(out, name + '.webp'));
  count++; bytes += result.size;
}
async function cuts(crop, table) {
  for (const [name, x, y, r, b, width] of table) await save(name, crop(x, y, r, b), width);
}

// 시트에서 잘라 붙이는 부분의 위치. 빈 칸 복원에도 같은 그림의 이웃 픽셀만 사용.
async function part(image, left, top) {
  return { input: await image.png().toBuffer(), left, top };
}

// 리본과 꽃을 보존하고 가로·세로 길이는 종이/스티치 구간을 번갈아 뒤집어 맞춘다.
// 닫기 버튼은 따로 배치하므로 인쇄된 X가 있는 모서리에는 반대편 모서리를 쓴다.
const mirror = (p, size) => Math.min(p % (size * 2), size * 2 - 1 - p % (size * 2));
async function frame(image, seam, y1, y2, width, height) {
  const { data, info: { width: w, height: h } } = await image.raw().toBuffer({ resolveWithObject: true });
  const buf = Buffer.alloc(width * height * 4);
  const src = new Uint32Array(data.buffer, data.byteOffset), dst = new Uint32Array(buf.buffer, buf.byteOffset);
  for (let y = 0; y < height; y++) {
    const sy = y < y1 ? y : y >= height - (h - y2) ? h + y - height : y1 + mirror(y - y1, y2 - y1);
    for (let x = 0; x < width; x++) {
      const d = Math.min(x, width - x - 1);
      let sx;
      if (sy < y1) {
        const mid = x - (width - w) / 2;
        sx = d < seam ? d : mid < seam || mid >= w - seam ? seam + mirror(d - seam, 18) : mid;
        if (sx >= w - seam - 54) sx = w - 1 - sx;
      } else if (sy < y2) {
        sx = d < seam ? d : seam + mirror(x - seam, w - seam * 2);
      } else {
        const edge = Math.floor(w / 4);
        sx = d < edge ? (x === d ? x : w - 1 - d) : edge + mirror(x - edge, w - 2 * edge);
      }
      dst[y * width + x] = src[sy * w + sx];
    }
  }
  return sharp(buf, { raw: { width, height, channels: 4 } });
}

// 1차. 닫을 수 없는 창에는 X가 없는 모서리를 쓴다.
{
  const c = await sheet('popup');
  const panel = (w, h) => frame(c(8, 8, 886, 602), 100, 199, 380, w, h);
  // 자랑 카드와 프로필의 빈 여백도 같은 손그림 종이로 채운다.
  await save('stationery', c(154, 216, 681, 427), 520);
  await save('panel', await panel(1818, 1068), 1200);
  await save('dialog', await panel(978, 814), 852);
  await save('portrait', await panel(1078, 1438), 1080);
  await save('album', await frame(c(903, 47, 1525, 532), 66, 160, 325, 1436, 845), 1200);
  // X 버튼의 원형 외곽 바깥만 자른다. 원·글리프 자체는 원본 그림.
  const close = await c(753, 68, 859, 174).raw().toBuffer();
  for (let i = 0; i < close.length; i += 4) {
    const p = i / 4;
    if (Math.hypot(p % 106 - 52.5, Math.floor(p / 106) - 52.5) > 52) close[i + 3] = 0;
  }
  await save('close', sharp(close, { raw: { width: 106, height: 106, channels: 4 } }), 106);
}
{
  const c = await sheet('buttons');
  for (const [tone, x, y] of [['rose', 8, 105], ['honey', 892, 105], ['mint', 8, 489], ['peach', 892, 489]]) {
    for (const pressed of [false, true]) {
      const l = x + (pressed ? 444 : 0);
      await save('button_' + tone + (pressed ? '_press' : ''), c(l, y, l + 436, y + 300), 252);
    }
  }
}
{
  const c = await sheet('currency');
  await cuts(c, [['gold', 20, 223, 710, 498, 400], ['jelly', 731, 223, 1426, 498, 360], ['heart', 1447, 223, 2152, 498, 360]]);
  // 가격표에는 왼쪽 냥젤리만 쓴다. 귀 뒤 테두리와 아래 리본이 맞닿은 부분은
  // 원본의 행별 양 끝점을 따라 잘라낸다.
  const gem = await c(750, 211, 990, 417).raw().toBuffer();
  const edge = [[0, 10, 196], [44, 10, 199], [80, 24, 213], [108, 18, 221],
    [133, 19, 221], [156, 26, 211], [173, 43, 194], [178, 53, 180], [188, 110, 136], [191, 120, 120]];
  for (let y = 0; y < 206; y++) {
    const i = edge.findIndex(p => p[0] > y);
    if (i < 0) { gem.fill(0, y * 960); break; }
    const [a, l, r] = edge[i - 1], [b, ll, rr] = edge[i], t = (y - a) / (b - a);
    for (let x = 0; x < 240; x++) {
      if (x < l + (ll - l) * t || x > r + (rr - r) * t) gem[(y * 240 + x) * 4 + 3] = 0;
    }
  }
  await save('gem', sharp(gem, { raw: { width: 240, height: 206, channels: 4 } }), 128);
}
{
  const c = await sheet('tray');
  // 세 번째 칸의 '강조'까지 고정하지 않는다. 대칭인 네 번째 칸의 평상시 상태를 복사.
  // 상단 리본 자리에는 같은 시트의 수평 가장자리를 잇는다. 실제 탭 행을 놓아도
  // 리본이 글자를 가리지 않고 여섯 칸과 양쪽 꽃은 원본 크기를 유지한다.
  const { data, info } = await c(2, 110, 2171, 657).composite([await part(c(1088, 180, 1422, 600).flop(), 752, 70)])
    .raw().toBuffer({ resolveWithObject: true });
  const pixels = new Uint32Array(data.buffer, data.byteOffset);
  for (let y = 0; y < 149; y++) for (let x = 590; x < 1598; x++) {
    pixels[y * info.width + x] = pixels[y * info.width + 420 + mirror(x - 590, 168)];
  }
  await save('tray', sharp(data, { raw: info }), 1450);
  // 같은 시트 네 번째 슬롯의 손바느질만 떼어 고스트 밑에 쓴다.
  // 종이 명도에서 투명도를 구한다. 윤곽과 불규칙한 바느질 위치는 원본 그대로다.
  const stitch = await c(1095, 255, 1385, 545).raw().toBuffer();
  for (let i = 0; i < stitch.length; i += 4) {
    const green = stitch[i + 1];
    stitch[i + 3] = Math.min(255, Math.max(0, (205 - green) * 3));
    if (green > 56) stitch[i] = stitch[i + 1] = stitch[i + 2] = 255;
  }
  await save('placement', sharp(stitch, { raw: { width: 290, height: 290, channels: 4 } }), 224);
}
{
  const c = await sheet('tabs');
  // 5칸보다 적거나 많은 메뉴도 같은 고양이 탭을 쓴다. 빨간 알림은 상태에 따라 별도로 표시.
  for (const [key, x, y, w, h] of [['tab', 228, 324, 314, 251], ['tab_on', 920, 320, 326, 260]]) {
    const half = c(x, y, x + w / 2, y + h);
    const image = c(x, y, x + w, y + h).composite([await part(half.flop(), w / 2, 0)]);
    await save(key, image, 210);
  }
}
await cuts(await sheet('quest'), [['quest', 8, 2, 1528, 1016, 1120]]);
{
  const c = await sheet('shop');
  await cuts(c, ['rose', 'honey', 'mint', 'berry'].map((k, i) => ['card_' + k, 7 + 490 * i, 40, 490 + 490 * i, 746, 340]));
  // 가게 안에서 읽는 가격표. 양 옆의 치즈와 발바닥 장식은 빼고 종이 꼬리표만 분리.
  const label = await c(582, 550, 910, 713).raw().toBuffer();
  const edge = [[21, 73, 256], [25, 58, 269], [32, 49, 280], [48, 37, 291], [68, 37, 292],
    [80, 18, 300], [95, 21, 301], [113, 34, 296], [133, 53, 279], [144, 68, 256], [147, 130, 198]];
  for (let y = 0; y < 163; y++) {
    const i = edge.findIndex(p => p[0] > y);
    const [a, l, r] = edge[i - 1] || edge[0], [b, ll, rr] = edge[i] || edge[0];
    const t = i > 0 ? (y - a) / (b - a) : 0;
    for (let x = 0; x < 328; x++) {
      if (i <= 0 || x < l + (ll - l) * t || x > r + (rr - r) * t) label[(y * 328 + x) * 4 + 3] = 0;
    }
  }
  await save('ticket', sharp(label, { raw: { width: 328, height: 163, channels: 4 } }).extract({ left: 14, top: 16, width: 294, height: 136 }), 294);
}
{
  const c = await sheet('speech');
  // 말풍선 꼬리와 아랫줄 리본의 경계가 서로 다른 높이에 있다.
  await save('speech', c(944, 14, 1710, 382), 654);
  await save('hint', c(56, 357, 878, 710), 720);
}

// 2차. 출석 완료 도장은 실제로 받은 날에만, 설정과 알림은 실제 상태에만 표시.
{
  const c = await sheet('attendance');
  await cuts(c, [['day_rose', 15, 186, 311, 518, 200], ['day_gold', 326, 185, 620, 519, 200],
    ['day_done', 630, 185, 927, 520, 200], ['day_mint', 1238, 185, 1534, 522, 200]]);
}
await cuts(await sheet('events'), [['event', 886, 11, 1772, 423, 680], ['gift', 887, 455, 1772, 874, 620]]);
// 확률 상품이 없다. 기계·공은 빼고 고정 출석 선물의 금색 리본만 쓴다.
await cuts(await sheet('gacha'), [['reward', 20, 359, 681, 701, 480]]);
{
  const c = await sheet('inventory');
  await cuts(c, [['slot', 65, 110, 468, 632, 286], ['slot_mint', 480, 110, 881, 632, 286],
    ['slot_blue', 891, 110, 1291, 632, 286], ['slot_lock', 1712, 110, 2118, 632, 286]]);
}
await cuts(await sheet('profile'), [['profile', 17, 43, 532, 670, 332], ['guest', 538, 105, 1051, 670, 286]]);
{
  const c = await sheet('progress');
  // 진행 중인 양은 게임 수치로 결정. 빈 트랙과 채운 트랙의 좌표계를 맞춘다.
  for (const [key, y, bottom] of [['star', 74, 284], ['love', 359, 550], ['oven', 622, 835]]) {
    await save(key + '_track', c(20, y, 580, bottom), 350);
    await save(key + '_fill', c(1152, y, 1720, bottom), 350);
  }
}
{
  const c = await sheet('settings');
  // 시트에 고정된 음악·진동·언어 스위치는 실제 기능과 다르다. 같은 창 안의 종이로
  // 본문을 비우고 기존 효과음·시간·계정·도움말을 올린다. X는 원래 자리에 둔다.
  const paper = c(402, 397, 845, 490).resize(950, 644, { fit: 'fill' });
  await save('settings', c(32, 3, 1280, 1194).composite([await part(paper, 148, 358)]), 990);
}
await cuts(await sheet('toggles'), [['on', 112, 102, 517, 324, 202], ['off', 618, 102, 1058, 324, 202],
  ['checked', 1373, 124, 1564, 312, 112], ['radio', 1674, 124, 1858, 310, 128], ['radio_on', 1892, 124, 2080, 310, 128]]);

// 3차. 인쇄된 화살표는 게임 방법의 확인 버튼, 모래시계는 실제 누적 시간이다.
await cuts(await sheet('dialogue'), [['dialogue', 0, 10, 1774, 863, 1060]]);
await cuts(await sheet('tutorial'), [['tutorial', 53, 56, 536, 614, 164]]);
await cuts(await sheet('levelup'), [['levelup', 8, 18, 1296, 1190, 220]]);
await cuts(await sheet('offline'), [['offline', 6, 10, 1530, 1018, 620]]);
await cuts(await sheet('rewards'), [['rewards', 4, 0, 1308, 1190, 600]]);
await cuts(await sheet('pins'), [['pin_paw', 1140, 94, 1503, 522, 122], ['pin_lock', 313, 550, 687, 995, 122],
  ['pin_bread', 24, 94, 386, 522, 122], ['pin_star', 400, 94, 763, 522, 122]]);
{
  // 이웃 카드는 방문 동작 하나다. 좋아요와 선물은 방문 후에만 가능하므로
  // 미리 그려진 두 버튼은 카드 안의 빈 종이 부분으로 비운다.
  const c = await sheet('friend');
  const blank = c(647, 780, 1163, 790).resize(739, 161, { fit: 'fill' });
  await save('friend', c(36, 534, 1510, 1014).composite([await part(blank, 520, 253)]), 820);
}
{
  // 고정 4줄인 순위표는 한 줄씩 잘라 실제 참가 수만큼만 반복한다.
  const c = await sheet('ranking');
  await cuts(c, [['rank_row', 71, 588, 1114, 730, 950], ['crown', 110, 621, 205, 696, 95]]);
}
{
  // 말풍선의 잎을 제외하고 파스텔 꽃핀 원화만 분리한다.
  const c = await sheet('speech');
  const flower = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="116" height="120"><path d="M30 28 C33 -2 70 -6 82 19 C111 17 124 53 104 66 C118 95 94 119 63 106 C45 128 2 115 12 77 C-11 64 3 26 30 28Z"/></svg>');
  await save('flower', c(158, 359, 274, 479).composite([{ input: flower, blend: 'dest-in' }]), 116);
}
// 배경 ZIP. 마을은 3D 마을에 들어갈 때, 로딩은 원래 CI 밑에만 노출한다.
// 출석에는 왼편의 빵집과 셰프만 담는다(기계와 바닥의 공 제외).
for (const [src, key] of [['interior_bg', 'bakery'], ['village_plaza_bg', 'plaza'], ['loading', 'loading'], ['gacha_bg', 'attendance_chef']]) {
  let bg = sharp(path.join(root, 'art/gpt/interface/backgrounds', src + '.png'));
  if (key === 'attendance_chef') bg = bg.extract({ left: 56, top: 222, width: 620, height: 540 }).resize(360);
  const info = await bg.webp({ quality: key === 'plaza' ? 80 : 87, effort: 5 }).toFile(path.join(out, key + '.webp'));
  count++; bytes += info.size;
}
// 기존 레시피 카드 원본(1024×1024) 노란 카드의 빵 두 개를 오린다.
// path는 알파 마스크로만 쓴다. 색과 무늬는 모두 카드의 픽셀 그대로다.
const recipeCards = path.join(root, 'art/gpt/story/sheet_recipe_cards.webp');
async function cutBread(key, left, width, outline) {
  const height = 128;
  const crop = sharp(recipeCards).extract({ left: 518 + left, top: 276 + 66, width, height });
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} 66 ${width} ${height}"><path d="${outline}"/></svg>`);
  await save(key, crop.ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]), width);
}
await cutBread('cheese_bread', 22, 197,
  'M28 105 C33 76 66 68 96 74 Q147 85 165 126 C176 112 192 120 194 134 C214 129 221 156 205 163 C212 185 187 191 178 180 C166 192 151 181 151 175 C117 191 16 157 28 105Z');
await cutBread('melon_pan', 287, 216,
  'M294 146 Q301 125 332 129 C336 90 401 58 453 95 Q474 82 498 92 Q495 115 471 122 C472 169 414 186 373 174 Q366 189 350 182 Q327 194 327 166 Q300 167 294 146Z');
console.log(`${count} images · ${(bytes / 1024).toFixed(1)} KiB`);
