// #162 실행 49926785608의 검사별 소요 시간 기준. WebGL을 오래 쓰는 세 검사는
// 러너를 서로 공유하지 않는다. 다른 PR에서 추가한 검사도 전체 실행에 곧바로 포함한다.
export const GROUPS = {
  walkers: ['town_walkers_e2e'],
  coats: ['coat_glb_test'],
  props: ['town_props_test', 'check_glb', 'town_pack_test'],
  bakery: ['smoke_test', 'intro_test', 'guest_test', 'greeting_test', 'idle_sim',
    'startup_test', 'card_print_test', 'online_test'],
  screens: ['mobile_qa_test', 'landscape_gate', 'interface_test', 'mycat_e2e', 'unit'],
  town: ['rival_e2e', 'town_return_e2e', 'town_edit_e2e', 'deco_benefits_e2e'],
};

// 새 검사는 우선 예상 소요 시간이 짧은 일반 묶음에 배정한다. 기존 3D 전용 러너는 유지한다.
function assignNewTests(tests) {
  const groups = structuredClone(GROUPS);
  const known = new Set(Object.values(groups).flat());
  const light = ['bakery', 'screens', 'town'];
  const weight = new Map(tests.map(([name, , seconds]) => [name, seconds]));
  const seconds = id => groups[id].reduce((n, name) => n + (weight.get(name) || 0), 0);
  for (const [name] of tests) {
    if (known.has(name)) continue;
    const target = light.reduce((a, b) => seconds(a) <= seconds(b) ? a : b);
    groups[target].push(name);
  }
  return groups;
}

// 로컬 전체 실행과 CI 행렬이 동일한 명령을 정확히 한 번씩 실행하도록 양쪽을 대조한다.
export function planGroups(tests, groups = assignNewTests(tests)) {
  const remaining = new Set(tests.map(([name]) => name));
  if (!remaining.size || remaining.size !== tests.length) throw new Error('전체 검사 목록이 비었거나 중복됨');
  const plan = new Map();
  for (const [id, members] of Object.entries(groups)) {
    if (!/^[a-z][a-z0-9_-]*$/.test(id) || !members.length) throw new Error('잘못된 검사 묶음: ' + id);
    for (const name of members) {
      if (!remaining.delete(name)) throw new Error('미등록 또는 중복 검사: ' + name);
    }
    plan.set(id, tests.filter(([name]) => members.includes(name)));
  }
  if (remaining.size) throw new Error('CI 미배정 검사: ' + [...remaining].join(', '));
  return plan;
}
