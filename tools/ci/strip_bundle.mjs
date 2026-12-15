// 앱 번들에서 마을 원본 GLB 를 뺀다: node tools/ci/strip_bundle.mjs <public 폴더>…  (npx cap sync 뒤에 CI 가 부른다)
//   앱 본체에는 핵심 에셋 + 마을 소형본(assets/models/lite/)만 남긴다.
//   - assets/models/town_<id>.glb : 저장소 원본(팩 · 소형본을 만드는 재료) → 뺀다
//   - assets/models/pack/         : 첫 마을 진입 때 받는 팩(앱은 저장소 main 의 팩을 받는다, game/town_pack.js PACK_REMOTE) → 뺀다
// 빠진 뒤에도 마을은 팩(받은 것) → 없으면 소형본으로 그린다(game/town_pack.js ensureTownPack).
import fs from 'node:fs'; import path from 'node:path';

export function stripBundle(pub) {
  const models = path.join(pub, 'assets/models');
  if (!fs.existsSync(path.join(models, 'lite'))) throw new Error(`${models}/lite 없음 — 소형본 없이 원본을 빼면 마을이 빈다`);
  let n = 0, bytes = 0;
  for (const f of fs.readdirSync(models)) if (/^town_[a-z0-9_]+\.glb$/.test(f)) { const p = path.join(models, f); bytes += fs.statSync(p).size; fs.rmSync(p); n++; }
  const pack = path.join(models, 'pack');
  if (fs.existsSync(pack)) { for (const f of fs.readdirSync(pack)) { bytes += fs.statSync(path.join(pack, f)).size; n++; } fs.rmSync(pack, { recursive: true }); }
  const left = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? left(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
  return { removed: n, removedMB: +(bytes / 1048576).toFixed(1), publicMB: +(left(pub) / 1048576).toFixed(1) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dirs = process.argv.slice(2);
  if (!dirs.length) { console.error('사용법: node tools/ci/strip_bundle.mjs <public 폴더>…'); process.exit(2); }
  for (const d of dirs) { const r = stripBundle(d); console.log(`${d}: 마을 원본 · 팩 ${r.removed}개(${r.removedMB} MB) 뺌 → 웹 자산 ${r.publicMB} MB`); }
}
