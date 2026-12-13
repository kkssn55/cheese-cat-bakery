// 마을 탑뷰 손님 · 내 고양이 · 수레가 걷는 길과 쉬는 자리 (마을 브랜치 claude/fervent-pascal-5302mc e8c4f24 사본).
//   data/town.js 의 NODES · ROADS · LEISURE, ui/town.js 의 makeWalkers · advance · rest 규칙에서 옮겼다.
//   통합 뒤에는 이 사본 대신 www/js/data/town.js 를 import 한다 (docs/merge-checklist-v07.md 6.3).
const ROAD_Z = 3, ROAD_X = 3;
export const NODES = {
  west: [-32.5, ROAD_Z], stationG: [-26, ROAD_Z], station: [-26, 8], farmG: [-22, ROAD_Z], farm: [-22, -2.6],
  yardG: [-9.5, ROAD_Z], yard: [-9.5, -1.2], door: [-9.5, -4.4],
  lotG: [1, ROAD_Z], lot: [1, -2.6], cross: [ROAD_X, ROAD_Z],
  plazaG: [12.5, ROAD_Z], plaza: [12.5, -3], shopsG: [25.5, ROAD_Z], shops: [25.5, -2.4], east: [32.5, ROAD_Z],
  south: [ROAD_X, 13.5], park: [-2.5, 13.5], homes: [8.5, 13.5], southEnd: [ROAD_X, 22.5],
};
export const ROADS = [
  ['west', 'stationG'], ['stationG', 'station'], ['stationG', 'farmG'], ['farmG', 'farm'], ['farmG', 'yardG'],
  ['yardG', 'yard'], ['yard', 'door'], ['yardG', 'lotG'], ['lotG', 'lot'], ['lotG', 'cross'],
  ['cross', 'plazaG'], ['plazaG', 'plaza'], ['plazaG', 'shopsG'], ['shopsG', 'shops'], ['shopsG', 'east'],
  ['cross', 'south'], ['south', 'park'], ['south', 'homes'], ['south', 'southEnd'],
];
/** 걷는 중: 길 중심선에서 진행 방향 오른쪽으로 lane 만큼 (손님 |lane| 0.35~0.95, 고양이 0.4, 수레 0.9).
 *  출발 · 도착 1.5 안에서는 0 으로 줄어든다 → 막다른 노드(문 · 구역 안쪽 끝)에서는 길 방향으로 몸만큼만 나간다.
 *  꺾이는 갈림길에서는 차선이 부드럽게 돌아서 길 방향으로도 차선만큼 나갈 수 있다. */
export const LANE_MAX = 0.95;
/** 쉬는 곳: 노드에서 흩어지는 폭 [x, z] (rest: 문 0, 수레가 쉬는 농장 0.3, 나머지 1.3 · 0.78) */
export const REST = { plaza: [1.3, 0.78], park: [1.3, 0.78], homes: [1.3, 0.78], station: [1.3, 0.78], east: [1.3, 0.78], yard: [1.3, 0.78], door: [0, 0], farm: [0.3, 0.18] };
/** 마을 캐릭터 몸 반지름 (손님 · 고양이 메시 둘레, 넉넉히) */
export const BODY_R = 0.4;
