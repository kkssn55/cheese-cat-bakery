// 마을 에셋 팩 규격 — 팩 만들기(tools/build_town_pack.mjs)와 게임(town_pack.js)이 같이 쓴다
export const PACK_SCHEMA = 1;
export const PACK_MANIFEST = 'town_pack.json';
export const PACK_TRIS = 8000, PACK_TEX = 512;   // 받는 팩: 탑뷰 화면에서 소품 한 개가 차지하는 크기(확대 2.6배까지)에 맞춘 크기
export const LITE_TRIS = 2500, LITE_TEX = 256;   // 앱에 든 소형본(오프라인 · 받기 실패 폴백)
/** 팩 버전 = 파일 이름 · 해시로 정한다(에셋이 하나라도 바뀌면 버전이 바뀌어 기기가 바뀐 파일만 다시 받는다) */
export function packFileVersion(files) {
  let h = 2166136261 >>> 0;
  for (const k of Object.keys(files).sort()) for (const ch of k + ':' + files[k].sha256 + ';') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return 'p' + h.toString(16).padStart(8, '0');
}
