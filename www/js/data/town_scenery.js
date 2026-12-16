// 반입된 원본 GLB에 대응하는 세움 그림만 입체로 교체한다. 검수 탈락 나무는 이 표에 넣지 않는다.
import { TOWN_GROUND_GLB, TOWN_HAMLET_GLB } from './town_content.js';

export const TREE_REPLACEMENTS = {
  cherry_blossom_tree: 'ground_blossom_tree', apple_tree: 'hamlet_blossom_topiary',
  twin_trees: 'ground_pine_trees', bamboo: 'ground_fern_grove',
};
export const PROP_REPLACEMENTS = {
  red_mailbox: 'ground_mailbox', gazebo: 'ground_gazebo', carousel: 'hamlet_cinnamon_carousel',
  picket_fence: 'hamlet_white_fence', playground_slide: 'hamlet_cheese_slide',
  signpost: 'ground_signpost', wood_sign: 'hamlet_wood_signpost',
  sunflower_bed: 'hamlet_sunflower_patch', park_gate: 'hamlet_rose_gate',
};
// 건물에 붙은 정면 나무가 간판과 지붕을 가리지 않게 지면에 닿는 크기를 맞춘다.
export function preferModels(rows, glbs) {
  const models = [], flat = [];
  for (const row of rows) {
    const [zone, name, x, z, height] = row;
    const tree = TREE_REPLACEMENTS[name];
    const id = tree || PROP_REPLACEMENTS[name];
    const def = TOWN_GROUND_GLB[id] || TOWN_HAMLET_GLB[id];
    if (!def || !glbs.has(id)) { flat.push(row); continue; }
    const cap = tree ? 3.42 : 2.45;
    const s = Math.min(Math.min(height, cap) / def.h, (tree ? 3.3 : height * .83) / Math.max(...def.foot));
    models.push([zone, id, x, z, tree ? x * .35 : Math.PI * .18, s]);
  }
  return { models, flat };
}

// 길이 끝나는 두 방향을 낮은 언덕과 군집으로 마감한다. 나무 몸통은 전부 땅 바깥에 있다.
// [모델, x, z, 회전, 배율, 수직 위치, 가로 배율, 세로 배율]
export const OUTSKIRTS = [
  ['ground_hill_mound', -30.2, -22.1, -.62, 9, -.62, 2.22, .68],
  ['ground_hill_mound', -6, -24.3, -.04, 8.9, -.72, 2.02, .59],
  ['ground_hill_mound', 21, -24.4, .18, 9.3, -.71, 2.32, .63],
  ['ground_pine_trees', -33.4, -19.5, .45, 2.17],
  ['ground_cherry_tree', -29.1, -20.6, .65, 1.58],
  ['ground_fern_grove', -31.8, -18.7, -.55, 1.64],
  ['ground_shrub_cluster', -27.1, -19.6, 1.1, 1.61],
  ['ground_rose_shrub', -12.1, -20.6, 1.1, 1.93],
  ['ground_fern_grove', -9.5, -21, -.4, 2.24],
  ['ground_cherry_tree', -7.1, -20.4, .21, 1.61],
  ['ground_blossom_tree', 12.9, -20.4, -.49, 1.83],
  ['ground_shrub_cluster', 15.3, -20, .7, 1.86],
  ['ground_rose_shrub', 10.8, -20.7, -.7, 1.56],
  // 정류장 건너와 남문, 동쪽 고갯길. 새 모델을 받지 않고 이미 있는 수종을 이어 심는다.
  ['ground_pine_trees', -30.6, 28.6, -.4, 2.2],
  ['ground_blossom_tree', -27.9, 27.6, -.62, 1.65],
  ['ground_fern_grove', -25.8, 27.2, .75, 1.72],
  ['ground_cherry_tree', -16.2, 28.6, .5, 1.59],
  ['ground_rose_shrub', -14.5, 27.7, 1.4, 1.43],
  ['ground_pine_trees', 12.3, 28.5, .3, 2.05],
  ['ground_shrub_cluster', 15.1, 27.4, -.43, 1.5],
  ['ground_blossom_tree', 38.3, 14.2, .51, 1.48],
];
export const SCENERY_MODELS = [...new Set([...OUTSKIRTS.map(a => a[0]), ...Object.values(TREE_REPLACEMENTS)])];
