// 원화의 실제 접지 자국, 볼터치, 하트만 분리한다. 경계와 연결된 종이색만 투명하게 한다.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
const root = new URL('../www/assets/img/', import.meta.url).pathname;
await mkdir(root + 'pet', { recursive: true });
async function piece(name, src, left, top, width, height, paper) {
  const rgba = await sharp(root + src + '.webp').extract({ left, top, width, height })
    .ensureAlpha().raw().toBuffer();
  if (paper) {
    const q = [], seen = new Uint8Array(width * height);
    const visit = (x, y) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const i = y * width + x;
      if (seen[i]) return;
      seen[i] = 1;
      const p = i * 4;
      if (paper(rgba[p], rgba[p + 1], rgba[p + 2])) {
        rgba[p + 3] = 0;
        q.push([x, y]);
      }
    };
    for (let i = 0; i < width; i++) { visit(i, 0); visit(i, height - 1); }
    for (let i = 0; i < height; i++) { visit(0, i); visit(width - 1, i); }
    for (const [x, y] of q) { visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1); }
  }
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true }).toFile(root + 'pet/' + name + '.webp');
}
await piece('ground', 'cheese/pose_joy', 90, 303, 70, 17);
await piece('blush', 'cheese/pose_idle', 71, 144, 41, 30, (r, g, b) => r - g < 21 || g - b > 18);
await piece('heart', 'icons/heart', 17, 30, 61, 53, (r, g) => g > 151 && r - g < 38 || g > 157 && r > 220);
