// 광장 원화에서 건물, 깃발, 로고가 없는 하늘만 자른다. 밝기 보정이나 새 그림을 더하지 않는다.
import sharp from 'sharp';
const root = new URL('../www/assets/img/ui/', import.meta.url).pathname;
for (const [key, left, top, width, height] of [['day', 570, 0, 188, 98], ['night', 583, 0, 310, 141]]) {
  const name = key === 'day' ? 'town_square' : 'town_square_night';
  await sharp(root + name + '.webp').extract({ left, top, width, height })
    .webp({ quality: 94 }).toFile(root + 'sky_' + key + '.webp');
}
