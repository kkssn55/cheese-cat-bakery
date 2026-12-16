// 브라우저 e2e 공용: www 정적 서버 · 새 게임 시작(타이틀 → 이름 → 첫 포토카드 닫기).
// (예전 #100 꾸미기 편집기 시험 장면 mountHarness 는 #100 꾸미기와 함께 12-16 에 뺐다 — 꾸미기는 ui/town_edit.js 하나)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const www = path.join(ROOT, 'www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff': 'font/woff', '.avif': 'image/avif', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

export function serve() {
  const server = http.createServer((req, res) => {
    const file = path.join(www, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(www) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  }).listen(0);
  return { server, url: `http://localhost:${server.address().port}/` };
}

/** 타이틀 → 이름 → 첫 포토카드 닫기 */
export async function newGame(p, url) {
  await p.goto(url);
  await p.waitForSelector('#title:not([hidden])');
  await p.mouse.click(900, 400);
  await p.fill('#name-input', '모찌'); await p.dispatchEvent('#name-ok', 'pointerdown');
  await p.waitForFunction(() => __game.S.cards?.open);
  await p.waitForTimeout(1300);
  while (await p.$('.card-get .btn')) { await p.dispatchEvent('.card-get .btn', 'pointerdown'); await p.waitForTimeout(150); }
}
