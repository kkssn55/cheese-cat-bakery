#!/usr/bin/env node
// 로컬 npm test는 전체 목록을 기본 3개 레인으로 실행하고, CI는 그 목록을
// 독립 러너로 나눈다. 어느 쪽이든 한 검사 실패 후 나머지 검사까지 실행한다.
// 로컬: npm test -- [--jobs N | --serial] [이름 일부 ...]
// CI: node tools/run_tests.mjs --ci-matrix → npm test -- --group <이름> --serial
import { planGroups } from './ci_groups.mjs';
import { spawn } from 'node:child_process';
import os from 'node:os';

const W = '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON';
// [이름, 명령 인자, 대략 걸리는 초(4코어 로컬 순차 기준 — 순서 정하는 데만 쓴다)]
const TESTS = [
  ['idle_sim', [W, 'tools/idle_sim.mjs'], 1],
  ['check_glb', ['tools/check_glb.mjs', '--all'], 2],
  ['smoke_test', ['tools/smoke_test.mjs'], 93],
  ['mobile_qa_test', ['tools/mobile_qa_test.mjs'], 48],
  ['landscape_gate', ['tools/landscape_gate.mjs'], 45],
  ['startup_test', ['tools/startup_test.mjs'], 6],
  ['card_print_test', [W, 'tools/card_print_test.mjs'], 10],
  ['interface_test', ['tools/interface_test.mjs'], 45],
  ['online_test', ['tools/online_test.mjs'], 5],
  ['intro_test', ['tools/intro_test.mjs'], 38],
  ['scene_shapes_e2e', [W, 'tools/scene_shapes_e2e.mjs'], 10],
  ['toast_ribbon_e2e', [W, 'tools/toast_ribbon_e2e.mjs'], 150],
  ['greeting_test', [W, 'tools/greeting_test.mjs'], 18],
  ['guest_test', ['tools/guest_test.mjs'], 11],
  ['coat_glb_test', ['tools/coat_glb_test.mjs'], 124],
  ['town_props_test', ['tools/town_props_test.mjs'], 181],
  ['town_pack_test', [W, 'tools/town_pack_test.mjs'], 1],
  ['rival_e2e', [W, 'tools/rival_e2e.mjs'], 36],
  ['panel_keep_e2e', [W, 'tools/panel_keep_e2e.mjs'], 40],
  ['town_return_e2e', [W, 'tools/town_return_e2e.mjs'], 20],
  ['town_walkers_e2e', [W, 'tools/town_walkers_e2e.mjs'], 214],
  ['town_edit_e2e', [W, 'tools/town_edit_e2e.mjs'], 42],
  ['deco_benefits_e2e', [W, 'tools/deco_benefits_e2e.mjs'], 18],
  ['gift_reward_e2e', [W, 'tools/gift_reward_e2e.mjs'], 15],
  ['town_first_view_e2e', [W, 'tools/town_first_view_e2e.mjs'], 20],
  ['mycat_e2e', [W, 'tools/mycat_e2e.mjs'], 60],
  ['modal_stack_e2e', [W, 'tools/modal_stack_e2e.mjs'], 15],
  ['unit', [W, '--test',
    'firebase/functions/detect.test.js', 'tools/check_glb.test.mjs', 'tools/check_guest_parts.test.mjs',
    'tools/town_chunks.test.mjs', 'tools/town_rig.test.mjs',
    'tools/town_content.test.mjs', 'tools/stickers.test.mjs', 'tools/town_walk.test.mjs',
    'tools/town_plots.test.mjs', 'tools/town_deco.test.mjs', 'tools/town_layout.test.mjs', 'tools/town_paths.test.mjs',
    'tools/rival_share_growth.test.mjs', 'tools/card_onboarding.test.mjs', 'tools/gpt_art2.test.mjs',
    'tools/gpt_art3.test.mjs', 'tools/gpt_art4.test.mjs', 'tools/gpt_story.test.mjs',
    'tools/marong_guest.test.mjs', 'tools/mycat.test.mjs', 'tools/shop_bg.test.mjs', 'tools/offline_reward.test.mjs', 'tools/recipes.test.mjs', 'tools/first_pace.test.mjs', 'tools/walk_facing.test.mjs', 'tools/coat_match.test.mjs',
    'tools/ci_groups.test.mjs'], 45],
];

const argv = process.argv.slice(2);
const plan = planGroups(TESTS);
if (argv.length === 1 && argv[0] === '--ci-matrix') {
  console.log(JSON.stringify([...plan.keys()]));
  process.exit(0);
}

let group;
let jobs = Number(process.env.TEST_JOBS) || 3;
const only = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--serial') jobs = 1;
  else if (argv[i] === '--jobs') jobs = Number(argv[++i]);
  else if (argv[i] === '--group') {
    if (group || !plan.has(argv[i + 1])) {
      console.error('검사 묶음을 한 개 지정하세요: ' + [...plan.keys()].join(', '));
      process.exit(2);
    }
    group = argv[++i];
  } else only.push(argv[i]);
}
jobs = Math.max(1, Math.min(jobs | 0 || 1, os.availableParallelism?.() || os.cpus().length));
if (group && only.length) {
  console.error('묶음에는 검사 이름 필터를 함께 쓸 수 없습니다.');
  process.exit(2);
}
const list = group ? plan.get(group).slice()
  : TESTS.filter(([n]) => !only.length || only.some((o) => n.includes(o)));
if (!list.length) { console.error(`맞는 검사가 없다: ${only.join(' ')}`); process.exit(2); }
// 가장 긴 것 먼저. --serial 이면 package.json 에 적던 원래 순서 그대로.
const queue = jobs === 1 ? list : list.sort((a, b) => b[2] - a[2]);

const t0 = Date.now();
const sec = (ms) => `${(ms / 1000).toFixed(1)}s`;
const results = [];

function run([name, args]) {
  return new Promise((resolve) => {
    const t = Date.now();
    const out = [];
    const ch = spawn(process.execPath, args, { env: { ...process.env, FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    ch.stdout.on('data', (d) => out.push(d));
    ch.stderr.on('data', (d) => out.push(d));
    ch.on('close', (code, signal) => {
      const ms = Date.now() - t, ok = code === 0;
      process.stdout.write(`\n━━ ${ok ? '통과' : '실패'} · ${name} · ${sec(ms)} (시작 +${sec(t - t0)})${ok ? '' : ` · exit ${code ?? signal}`}\n`);
      process.stdout.write(Buffer.concat(out).toString());
      results.push({ name, ok, ms });
      resolve();
    });
  });
}

async function lane() { for (let job; (job = queue.shift());) await run(job); }
console.log(`npm test: 검사 ${list.length}개 · 동시에 ${jobs}줄`);
await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, lane));

const failed = results.filter((r) => !r.ok);
console.log(`\n━━ 요약 · ${sec(Date.now() - t0)} · 통과 ${results.length - failed.length} / ${results.length}`);
for (const r of results.slice().sort((a, b) => b.ms - a.ms)) console.log(`  ${r.ok ? '✓' : '✗'} ${r.name.padEnd(16)} ${sec(r.ms)}`);
if (failed.length) { console.log(`실패: ${failed.map((r) => r.name).join(', ')}`); process.exit(1); }
