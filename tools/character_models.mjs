// 실제 마을 GLB 원본 검수용. 캐릭터로 연결되지 않은 조각·건축물을 구별하도록 독립 렌더.
// node tools/character_models.mjs <character_audit.mjs 결과 폴더>
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from './deco_harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
if (!process.argv[2]) throw Error('검수 폴더를 지정하세요');
const out = resolve(process.argv[2]);
const items = JSON.parse(readFileSync(join(out, 'inventory.json'))).glb;
assert(items.length);
const { server, url } = serve();
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1400, height: 804 } });
  await p.route('**/inspect.html', r => r.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><style>body{margin:0;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:268px;background:#fff9ef;color:#553525;text-align:center;font:15px/20px monospace}img{display:block;width:245px;height:242px;object-fit:contain;margin:auto}</style><body></body>' }));
  await p.goto(new URL('inspect.html', url).href);
  await p.evaluate(async () => {
    const T = await import('/vendor/three/three.module.js');
    const { GLTFLoader } = await import('/vendor/three/addons/loaders/GLTFLoader.js');
    const props = await import('/js/data/town_content.js');
    const loader = new GLTFLoader();
    const r = new T.WebGLRenderer({ antialias: true, alpha: true });
    r.setSize(480, 480);
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 100);
    cam.position.set(.6, 1.8, 7);
    cam.lookAt(0, 0, 0);
    const sc = new T.Scene();
    const sun = new T.DirectionalLight(0xffe2b8, 1.48);
    sun.position.set(-18, 30, 14);
    sc.add(new T.HemisphereLight(0xfff3de, 0xeac596, 1.86), sun);
    window.drawGLB = async (key, yaw = 0) => {
      const gltf = await loader.loadAsync('/assets/models/town_' + key + '.glb');
      const item = gltf.scene;
      const bounds = new T.Box3().setFromObject(item, true);
      const size = bounds.getSize(new T.Vector3());
      const group = new T.Group();
      group.add(item);
      group.rotation.y = yaw;
      item.position.sub(bounds.getCenter(new T.Vector3()));
      group.scale.setScalar(1.69 / Math.max(size.x, size.y, size.z));
      sc.add(group);
      r.render(sc, cam);
      const img = new Image(); img.src = r.domElement.toDataURL();
      await img.decode();
      const col = document.createElement('div');
      col.append(img, key + (yaw ? ' · ' + Math.round(180 * yaw / Math.PI) + '°' : '')); document.body.append(col);
      sc.remove(group);
      item.traverse(node => {
        node.geometry?.dispose();
        for (const m of [node.material].flat().filter(Boolean)) {
          for (const t of Object.values(m)) if (t?.isTexture) { t.image?.close?.(); t.dispose(); }
          m.dispose();
        }
      });
      return Object.values(props).find(v => v?.[key]?.name)?.[key]?.name || null;
    };
  });
  const labels = {};
  for (let start = 0; start < items.length; start += 12) {
    await p.evaluate(() => document.body.replaceChildren());
    for (const key of items.slice(start, start + 12)) labels[key] = await p.evaluate(key => drawGLB(key), key);
    const name = 'glb_' + (start / 12 + 1) + '.png';
    await p.screenshot({ path: join(out, name) });
    console.log(name);
  }
  await p.evaluate(() => document.body.replaceChildren());
  for (const key of ['hamlet_cat_cream_clay', 'hamlet_cat_peach_clay', 'hamlet_cat_kitten', 'hamlet_cat_grey_chibi']) {
    for (const yaw of [-Math.PI / 2, Math.PI / 2, Math.PI]) {
      await p.evaluate(([k, y]) => drawGLB(k, y), [key, yaw]);
    }
  }
  await p.screenshot({ path: join(out, 'glb_side.png') });
  writeFileSync(join(out, 'models.json'), JSON.stringify(labels, null, 2));
} finally { await browser.close(); server.close(); }
