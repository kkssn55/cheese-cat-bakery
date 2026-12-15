// 마을 빌보드: 파스텔 스티커(data/stickers.js TOWN_BILLBOARDS)를 카메라를 보는 판(THREE.Sprite)으로 세운다.
// 발밑에 옅은 동그란 그림자(가게 2D 그림 · 손님과 같은 그늘) — 하늘 장식(띄움 > 0)은 그림자 없이. 그림을 못 읽으면 그 판만 빠진다.
import { TOWN_BILLBOARDS } from '../data/stickers.js';
import { STICKER_DIR, WARN_TAG } from './stickers.js';

let shadowTex = null;
function blobTexture(THREE) {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(90,60,40,0.55)'); r.addColorStop(1, 'rgba(90,60,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

/** @returns {{ group, ready: Promise<{loaded:number, failed:string[]}>, dispose() }} */
export function buildTownBillboards(THREE, list = TOWN_BILLBOARDS) {
  const group = new THREE.Group(); group.name = 'townBillboards';
  const loader = new THREE.TextureLoader(), mats = [], texs = [], failed = [];
  const shadowMat = new THREE.MeshBasicMaterial({ map: blobTexture(THREE), transparent: true, depthWrite: false, opacity: 0.5 });
  const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2);
  let loaded = 0;
  const ready = Promise.all(list.map(([name, x, z, h, lift = 0]) => new Promise((done) => {
    loader.load(STICKER_DIR + name + '.webp', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; texs.push(tex);
      const mat = new THREE.SpriteMaterial({ map: tex, alphaTest: 0.35, transparent: false }); mats.push(mat);
      const sp = new THREE.Sprite(mat), w = (h * tex.image.width) / tex.image.height;
      sp.center.set(0.5, 0); sp.scale.set(w, h, 1); sp.position.set(x, lift, z);
      sp.name = 'billboard:' + name; sp.userData.sticker = name;
      group.add(sp);
      if (!lift) { const sh = new THREE.Mesh(plane, shadowMat); sh.scale.set(w * 0.9, 1, Math.min(1.2, w * 0.4)); sh.position.set(x, 0.02, z); sh.renderOrder = -1; group.add(sh); }
      loaded++; done();
    }, undefined, () => { failed.push(name); done(); });
  }))).then(() => {
    if (failed.length) console.warn(`${WARN_TAG} 마을 빌보드 못 읽음 ${failed.length}장: ${failed.join(', ')}`);
    return { loaded, failed };
  });
  return {
    group, ready,
    dispose() { group.removeFromParent(); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose()); shadowMat.dispose(); plane.dispose(); },
  };
}
