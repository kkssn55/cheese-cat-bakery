// 나만의 고양이 파츠 가이드 그림: data/mycat_slots.js 표로 템플릿 1024 위에 원화 포즈 · 슬롯 상자 · 기준점을 그린다.
// node tools/mycat_guide.mjs → art/mycat/guide_1024.png (사람이 보는 가이드) · art/mycat/template_pose_1024.png (포즈 참고용, 투명 배경)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MC_SIZE, MC_GROUND, MC_SAFE, MC_REF, MC_SLOTS, MC_PIN, MC_RIG } from '../www/js/data/mycat_slots.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'art/mycat');
fs.mkdirSync(out, { recursive: true });
const ref = fs.readFileSync(path.join(root, 'www', MC_REF.img));
const meta = await sharp(ref).metadata();
const rw = Math.round(meta.width * MC_REF.k), rh = Math.round(meta.height * MC_REF.k);
const refBig = await sharp(ref).resize(rw, rh).png().toBuffer();
const S = MC_SIZE, href = `data:image/png;base64,${refBig.toString('base64')}`;
const COL = { body: '#9a6a4e', tail: '#b38b6d', paws: '#c79a72', blush: '#e57986', eyes: '#3b6fd6', mouth: '#d1495b', face: '#7c4dd6', neck: '#2f9e6a', held: '#e08a1e', head: '#d63b8f' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rect = ([x0, y0, x1, y1], c, label, dash = '', low = false) => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${c}" fill-opacity="0.08" stroke="${c}" stroke-width="3" ${dash ? `stroke-dasharray="${dash}"` : ''}/>` +
  `<text x="${x0 + 6}" y="${low ? y1 - 8 : y0 + 24}" font-size="22" fill="${c}" font-family="WenQuanYi Zen Hei" font-weight="bold">${esc(label)}</text>`;
const cross = ([x, y], c) => `<path d="M${x - 14} ${y}H${x + 14}M${x} ${y - 14}V${y + 14}" stroke="${c}" stroke-width="3"/><circle cx="${x}" cy="${y}" r="4" fill="${c}"/>`;
let g = `<rect width="${S}" height="${S}" fill="#fff6ea"/>`;
g += `<rect x="${MC_SAFE}" y="${MC_SAFE}" width="${S - MC_SAFE * 2}" height="${S - MC_SAFE * 2}" fill="none" stroke="#c9b29c" stroke-width="2" stroke-dasharray="10 8"/>`;
g += `<image href="${href}" x="${MC_REF.x}" y="${MC_REF.y}" width="${rw}" height="${rh}" opacity="0.32"/>`;
g += `<line x1="0" x2="${S}" y1="${MC_GROUND}" y2="${MC_GROUND}" stroke="#9a6a4e" stroke-width="3"/><text x="40" y="${MC_GROUND - 8}" font-size="20" fill="#9a6a4e" font-family="WenQuanYi Zen Hei">바닥선 y ${MC_GROUND}</text>`;
for (const [id, sl] of Object.entries(MC_SLOTS)) {
  const dash = sl.kind === 'frame' ? '14 8' : '';
  g += rect(sl.box, COL[id], `${sl.name}${sl.kind === 'sticker' ? ` · 폭 ${sl.w}` : ''}`, dash, id === 'paws' || id === 'mouth');
  if (sl.at) g += cross(sl.at, COL[id]);
  if (sl.pivot && Array.isArray(sl.pivot)) g += cross(sl.pivot, COL[id]);
}
for (const [id, p] of Object.entries(MC_PIN)) { g += cross(p.at, '#555'); g += `<text x="${p.at[0] + 16}" y="${p.at[1] - 10}" font-size="18" fill="#555" font-family="WenQuanYi Zen Hei">${id} · 폭 ${p.w}</text>`; }
for (const [x, y, r] of MC_RIG.eyes) g += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#3b6fd6" stroke-width="2"/>`;
g += `<text x="${S / 2}" y="${MC_SAFE + 2}" text-anchor="middle" font-size="22" fill="#7a4e36" font-family="WenQuanYi Zen Hei" font-weight="bold">나만의 고양이 파츠 템플릿 1024 × 1024</text>`;
g += `<text x="${S / 2}" y="${MC_SAFE + 28}" text-anchor="middle" font-size="18" fill="#7a4e36" font-family="WenQuanYi Zen Hei">점선 = 1024 판 그대로 겹침(몸 · 꼬리 · 앞발) · 실선 = 스티커(잘라서 기준점 + 에 폭만큼)</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${g}</svg>`;
await sharp(Buffer.from(svg)).png().toFile(path.join(out, 'guide_1024.png'));
await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: refBig, left: MC_REF.x, top: MC_REF.y }]).png().toFile(path.join(out, 'template_pose_1024.png'));
console.log('art/mycat/guide_1024.png · art/mycat/template_pose_1024.png');
