// 실제 게임의 교감 화면과 같은 저장 상태에서 렌더러별 그림을 비교한다.
// node tools/character_audit.mjs <결과 폴더> · 로컬 브라우저 격리 세션, 게임 데이터/배포 에셋을 저장소에 쓰지 않는다.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { ROOT, serve, newGame } from './deco_harness.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
if (!process.argv[2]) throw Error('출력할 검수 전용 폴더를 지정하세요');
const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const { server, url } = serve();
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
p.setDefaultTimeout(60000);
const issues = [];
p.on('pageerror', e => issues.push(e.message));
p.on('response', r => { if (r.status() >= 400) issues.push(new URL(r.url()).pathname); });
const shot = async name => {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(420);
  await p.screenshot({ path: join(out, name + '.png') });
  console.log(name);
};
const root = join(ROOT, 'www/assets/models');
const models = readdirSync(root).filter(k => /^town_.*(cat|kitten).*\.glb$/.test(k) && !/cattower/.test(k)).map(k => k.slice(5, -4)).sort();
const thumbs = new Set(readdirSync(join(ROOT, 'www/assets/img/deco')));
try {
  await newGame(p, url);
  await p.evaluate(() => {
    const { S, UI } = __game;
    S.goal.i = 10;
    S.cat.name = '치즈';
    UI.updateHud();
    UI.openCatRoom();
  });
  await p.waitForFunction(() => !__game.UI.toastState().shown);
  const coats = await p.evaluate(async () => (await import('/js/data/coats.js')).COATS);
  const inventory = { coats: [], parts: [], glb: [], shots: [], issues };
  for (const co of coats) {
    await p.tap('button[data-coat="' + co.id + '"]');
    await p.waitForSelector('.cat-stage[data-coat="' + co.id + '"]');
    const row = await p.evaluate(async co => {
      const { img } = await import('/js/game/art.js');
      return { id: co.id, name: co.name, parts: img.mycat.rig.parts, mode: document.querySelector('.cat-stage').dataset.mode,
        thumb: document.querySelector('button[data-coat="' + co.id + '"] .coat-pic')?.getAttribute('src') };
    }, co);
    row.model = existsSync(join(root, co.file)) ? co.file : null;
    assert.equal(row.thumb, 'assets/img/coats/coat_' + co.id + '.webp');
    assert.equal(row.mode, '2.5d');
    inventory.coats.push(row);
    await shot('pet_' + co.id);
  }
  await p.evaluate(async () => {
    const { S, UI, G } = __game;
    UI.closeLive();
    Object.assign(S.staff, { calico: true, choco: true, milk: true, cream: true });
    for (const id of Object.keys(S.staff)) S.staffLv[id] = 1;
    S.cat.coat = 'cheese';
    (await import('/js/game/art.js')).composeMyCat('none', 'cheese');
    G.initWorld(); UI.updateHud();
  });
  await p.waitForTimeout(2000);
  await p.waitForFunction(() => !__game.UI.toastState().shown);
  await shot('staff_bakery');
  await p.evaluate(() => __game.UI.openHire('staff'));
  await shot('staff_hire');
  await p.locator('.hire-card').last().evaluate(el => el.scrollIntoView({ block: 'end' }));
  await shot('staff_hire2');
  await p.evaluate(() => { __game.S.shopLv = 5; __game.UI.openHire('helpers'); });
  await shot('helper_hire');
  await p.evaluate(async () => {
    const { S, UI } = __game;
    for (const guest of (await import('/js/data/customers.js')).CUSTOMERS) S.dex[guest.id] = 1;
    UI.openCards('dex');
  });
  await shot('guests_index');
  for (const [i, id] of ['cat_grey_tabby', 'cat_fold', 'cat_baby', 'gourmet'].entries()) {
    await p.locator('[data-dex="' + id + '"]').evaluate(el => el.scrollIntoView({ block: 'start' }));
    await shot('dex_' + (i + 1));
  }
  // 비교용 보드만 별도 DOM에 둔다. 게임 본체에서는 캔버스나 아트 슬롯을 교체하지 않는다.
  const catalog = await p.evaluate(async () => {
    const { img, CREAM_FACES } = await import('/js/game/art.js');
    const { STAFF } = await import('/js/data/staff.js');
    const { HELPERS } = await import('/js/data/meta.js');
    const { CUSTOMERS } = await import('/js/data/customers.js');
    const { DECO } = await import('/js/data/town_deco.js');
    const { items, lookFromTemp } = await import('/js/data/mycat.js');
    const { partsSprite } = await import('/js/game/mycat_compose.js');
    const { drawPuppet } = await import('/js/game/puppet.js');
    const { COATS } = await import('/js/data/coats.js');
    const groups = { swatches: [], team: [], guests: [], bodies: [], expressions: [], variants: [], decor: [] };
    const pictures = {};
    const add = (group, id, label, asset, art, thumb) => {
      if (!art) throw Error('그림 누락 ' + id);
      pictures[group + '/' + id] = art;
      groups[group].push({ id, label, asset, thumb });
    };
    for (const c of COATS) add('swatches', c.id, c.name, 'coats/coat_' + c.id + '.webp', 'coats/coat_' + c.id + '.webp');
    for (const c of STAFF) add('team', c.id, c.name, 'cats/' + c.sprite + '.png', img[c.sprite + '_pup']);
    for (const c of HELPERS) add('team', c.id, c.name, c.art ? 'cats/' + c.art + '.webp' : c.base + ' tint', img['h_' + c.id]);
    for (const c of CUSTOMERS) {
      if (!c.id.startsWith('cat_') && !c.id.startsWith('chef_') && !c.secret && c.id !== 'marong') continue;
      const art = c.base ? c.base + ' tint' : (c.sticker.includes('/') ? '' : 'stickers/') + c.sticker + '.webp';
      add('guests', c.id, c.name, art, img[c.id]);
    }
    for (const c of groups.guests) {
      const el = document.querySelector('[data-dex="' + c.id + '"] img');
      await el.decode();
      if (!el.naturalWidth) throw Error('썸네일 누락 ' + c.id);
      c.thumb = el.src.startsWith('data:') ? 'composite' : new URL(el.src).pathname.split('/assets/img/').pop();
    }
    for (const c of items('body')) add('bodies', c.id, c.name, 'mycat/body/' + c.id + '.webp', partsSprite({ ...lookFromTemp({}), body: c.id }));
    for (const f of CREAM_FACES) add('expressions', f, '크림 · ' + f, 'cats/cream_' + f + '.webp', img['cream_' + f + '_pup']);
    const names = ['idle', 'wave', 'run', 'oven', 'serve', 'surprise', 'joy', 'sleepy'];
    for (const f of names) add('variants', 'cheese_' + f, '치즈 · ' + f, 'cheese/pose_' + f + '.webp', 'cheese/pose_' + f + '.webp');
    for (const f of [1, 2, 3, 4]) add('variants', 'marong_' + f, '마롱 · ' + f, 'cats/marong_' + f + '.webp', 'cats/marong_' + f + '.webp');
    for (const f of ['cats/cheese.png', 'cats/chef_cheese.webp', 'cheese/loading.webp', 'stickers/chef_cat_orange.webp'])
      add('variants', f, f.split('/')[1], f, f);
    for (const c of DECO.filter(d => /cat|kitten/.test(d.glb))) add('decor', c.id, c.name, c.glb, 'deco/' + c.id + '.webp', 'deco/' + c.id + '.webp');
    __game.UI.closeLive();
    __game.G.world.paused = true;
    const board = document.createElement('div');
    board.id = 'audit';
    board.style.cssText = 'position:fixed;inset:0;background:#fff9ef;color:#563928;z-index:99999;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:240px';
    document.body.append(board);
    window.showSheet = async (group, start) => {
      board.replaceChildren();
      for (const c of groups[group].slice(start, start + 12)) {
        let art = pictures[group + '/' + c.id];
        if (typeof art === 'string') {
          const im = new Image(); im.src = 'assets/img/' + art; await im.decode(); art = im;
        }
        const box = document.createElement('article');
        box.style.cssText = 'text-align:center;padding-top:4px;font-size:19px;line-height:22px';
        const frame = document.createElement('canvas');
        frame.width = 280; frame.height = 180; frame.style.display = 'block'; frame.style.margin = 'auto';
        const ctx = frame.getContext('2d');
        const k = Math.min(260 / art.width, 174 / art.height), w = k * art.width, h = k * art.height;
        const args = [(280-w)/2, (180-h)/2, w, h];
        if (art.puppet) drawPuppet(ctx, art, ...args, { t: 0, idle: 0, breathe: 0, blink: false });
        else ctx.drawImage(art, ...args);
        const small = document.createElement('div'); small.style.font = '13px monospace'; small.textContent = c.id;
        box.append(frame, c.label, small); board.append(box);
      }
    };
    return groups;
  });
  Object.assign(inventory, { catalog });
  const persist = () => writeFileSync(join(out, 'inventory.json'), JSON.stringify(inventory, null, 2));
  persist();
  for (const [group, rows] of Object.entries(catalog)) {
    for (let start = 0; start < rows.length; start += 12) {
      await p.evaluate(([g, i]) => showSheet(g, i), [group, start]);
      const name = group + '_' + (start / 12 + 1);
      await shot(name); inventory.shots.push(name); persist();
    }
  }
  for (const item of catalog.decor) assert(thumbs.has(item.id + '.webp'), item.id);
  await p.evaluate(() => document.querySelector('#audit').remove());
  for (const co of inventory.coats.filter(c => c.model)) {
    await p.evaluate(async id => {
      const { createCat3D } = await import('/js/ui/cat3d.js');
      const stage = document.createElement('div');
      stage.id = 'pet-proof';
      stage.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#fff9ef;z-index:9999';
      const cv = document.createElement('canvas');
      cv.style.cssText = 'width:480px;height:610px';
      stage.append(cv); document.body.append(stage);
      const c = await createCat3D(cv, { coat: id, accessory: 'none', glbOnly: true });
      if (!c?.isGLB) throw Error('등록 GLB 누락 ' + id);
      window.catProof = c;
    }, co.id);
    await p.waitForTimeout(900); await shot('model_' + co.id);
    await p.evaluate(() => { window.catProof.dispose(); document.querySelector('#pet-proof').remove(); });
  }
  await p.evaluate(() => {
    const stage = document.createElement('div');
    stage.id = 'story-proof';
    stage.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:#fff9ef';
    document.body.append(stage);
  });
  for (const kind of ['regulars','staff_faces']) {
    await p.evaluate(async id => {
      const frame = new Image(); frame.src = 'assets/img/story/sheet_' + id + '.avif';
      await frame.decode(); frame.style.cssText = 'max-width:100%;max-height:100vh';
      document.querySelector('#story-proof').replaceChildren(frame);
    }, kind);
    await shot('story_' + kind);
  }
  inventory.glb = models;
  persist();
  assert.deepEqual(issues, []);
} finally { await browser.close(); server.close(); }
