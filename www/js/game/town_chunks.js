// 마을 앞쪽에 놓을 장식을 먼저 읽는다. 잠긴 구역은 작은 묶음 사이에 입력과 렌더링에 양보한다.
// 레이어마다 하나. 미리보기를 받는 중 같은 파일을 눌러도 한 번만 디코딩하고, 폐기 중이면 더 요청하지 않는다.
export function townChunks({ has, load, disposed, pause = () => new Promise(done => setTimeout(done, 0)) }) {
  const pending = new Map();
  const picks = new Set();
  const missing = ids => [...new Set(ids)].filter(id => !has(id));
  function read(ids) {
    const need = missing(ids);
    const fresh = need.filter(id => !pending.has(id));
    if (fresh.length) {
      const batch = Promise.resolve().then(() => !disposed() && load(fresh)).finally(() => {
        for (const id of fresh) pending.delete(id);
      });
      for (const id of fresh) pending.set(id, batch);
    }
    return Promise.all(new Set(need.map(id => pending.get(id))));
  }
  async function pick(ids) {
    if (disposed()) return [];
    const job = read(ids);
    picks.add(job);
    try { await job; }
    finally { picks.delete(job); }
    return disposed() ? [] : ids.filter(has);
  }
  async function preview(ids, current, fill, choose) {
    const list = new Set(missing(ids));
    let count = 0;
    const live = () => !disposed() && current();
    const empty = list.size === 0;
    while (list.size && live()) {
      await pause();
      while (picks.size && live()) await Promise.allSettled([...picks]);
      if (!live()) return count;
      const group = choose?.(list);
      const batch = group?.length ? group : [...list].slice(0, 3);
      for (const id of batch) list.delete(id);
      await read(batch);
      if (live()) count += fill();
    }
    // 이미 받은 모형은 새 지면이 생겼을 때도 바로 세운다.
    if (empty && live()) count += fill();
    return count;
  }
  return { pick, preview };
}

// 같은 모델을 쓰는 위치를 함께 묶되, 카메라가 움직이면 다음에 읽을 구역부터 다시 고른다.
// 동점이면 내 땅, 지도 순서를 따른다. 같은 구역 안에서 가까운 물건 세 개를 먼저 받는다.
export function zoneQueue(owned, locked, camera) {
  const groups = new Map();
  for (const rows of [owned, locked]) for (const row of rows) {
    const [zone] = row;
    if (!groups.has(zone)) groups.set(zone, []);
    groups.get(zone).push(row);
  }
  return remaining => {
    const { cx, cz } = camera();
    const distance = ([, , x, z]) => (x - cx) ** 2 + (z - cz) ** 2;
    let next = [], best = Infinity;
    for (const list of groups.values()) {
      const rows = list.filter(row => remaining.has(row[1]));
      if (!rows.length) continue;
      const min = Math.min(...rows.map(distance));
      if (min < best) { next = rows; best = min; }
    }
    return [...new Set(next.sort((a, b) => distance(a) - distance(b)).map(row => row[1]))].slice(0, 3);
  };
}
