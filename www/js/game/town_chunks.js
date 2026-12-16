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
  async function preview(ids, current, fill) {
    const list = missing(ids);
    let count = 0;
    const live = () => !disposed() && current();
    for (let i = 0; i < list.length && live(); i += 3) {
      await pause();
      while (picks.size && live()) await Promise.allSettled([...picks]);
      if (!live()) return count;
      await read(list.slice(i, i + 3));
      if (live()) count += fill();
    }
    // 이미 받은 모형은 새 지면이 생겼을 때도 바로 세운다.
    if (!list.length && live()) count += fill();
    return count;
  }
  return { pick, preview };
}
