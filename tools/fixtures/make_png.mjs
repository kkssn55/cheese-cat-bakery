// 테스트 전용: 메모리에서 작은 PNG 를 만든다 (손님 파츠 시트 테스트가 쓰는 가짜 파츠). 저장소에 그림 파일로 넣지 않는다.
//   encodePNG(w, h, (x, y) => [r, g, b, a], { alpha: true })
import zlib from 'node:zlib';

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function encodePNG(w, h, px, { alpha = true } = {}) {
  const ch = alpha ? 4 : 3, row = 1 + w * ch, raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px(x, y);
    for (let k = 0; k < ch; k++) raw[y * row + 1 + x * ch + k] = v[k] ?? 255;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** 가운데가 채워진 둥근 덩어리(바깥은 투명) — 파츠 하나 흉내 */
export const blob = (w, h, rgb = [240, 200, 150]) => encodePNG(w, h, (x, y) => {
  const dx = (x + 0.5) / w - 0.5, dy = (y + 0.5) / h - 0.5;
  return dx * dx + dy * dy < 0.22 ? [...rgb, 255] : [0, 0, 0, 0];
});
