#!/usr/bin/env node
// npm test 실행기 — 전체 검사를 여러 줄(레인)로 나눠 동시에 돌린다.
//
// 예전에는 package.json 에서 15개 검사를 `&&` 로 하나씩 돌려, 느린 CI 러너에서
// 15분 제한(ci.yml timeout-minutes)을 넘겨 잡이 취소됐다(#108).
// 검사 목록 · 내용은 그대로이고, 도는 방식만 바꾼다:
//   - 검사마다 서버는 listen(0)(빈 포트) · 스크린샷 파일도 저마다 달라 동시에 돌려도 부딪치지 않는다.
//   - 오래 걸리는 것부터 빈 레인에 넣는다(가장 긴 작업 먼저 → 끝나는 시각이 고르다).
//   - 검사마다 출력은 모아 두었다가 끝날 때 한 덩어리로 찍는다(로그가 섞이지 않게).
//   - 하나라도 실패하면 나머지는 끝까지 돌리고, 실패 목록과 함께 exit 1.
//
// 사용: node tools/run_tests.mjs [--jobs N] [--serial] [이름 일부 ...]
//   TEST_JOBS=N 으로도 줄 수를 정한다(기본 3, CI 러너 4코어 중 하나는 브라우저 · 서버 몫).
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
  ['toast_ribbon_e2e', [W, 'tools/toast_ribbon_e2e.mjs'], 150],
  ['greeting_test', [W, 'tools/greeting_test.mjs'], 18],
  ['guest_test', ['tools/guest_test.mjs'], 11],
  ['coat_glb_test', ['tools/coat_glb_test.mjs'], 124],
  ['town_props_test', ['tools/town_props_test.mjs'], 181],
  ['town_pack_test', [W, 'tools/town_pack_test.mjs'], 1],
  ['rival_e2e', [W, 'tools/rival_e2e.mjs'], 36],
  ['town_return_e2e', [W, 'tools/town_return_e2e.mjs'], 20],
  ['town_walkers_e2e', [W, 'tools/town_walkers_e2e.mjs'], 214],
  ['town_edit_e2e', [W, 'tools/town_edit_e2e.mjs'], 42],
  ['deco_benefits_e2e', [W, 'tools/deco_benefits_e2e.mjs'], 18],
  ['town_first_view_e2e', [W, 'tools/town_first_view_e2e.mjs'], 20],
  ['mycat_e2e', [W, 'tools/mycat_e2e.mjs'], 60],
  ['unit', [W, '--test',
    'firebase/functions/detect.test.js', 'tools/check_glb.test.mjs', 'tools/check_guest_parts.test.mjs',
    'tools/town_chunks.test.mjs', 'tools/town_rig.test.mjs',
    'tools/town_content.test.mjs', 'tools/stickers.test.mjs', 'tools/town_walk.test.mjs',
    'tools/town_plots.test.mjs', 'tools/town_deco.test.mjs', 'tools/town_layout.test.mjs', 'tools/town_paths.test.mjs',
    'tools/rival_share_growth.test.mjs', 'tools/card_onboarding.test.mjs', 'tools/gpt_art2.test.mjs',
    'tools/gpt_art3.test.mjs', 'tools/gpt_art4.test.mjs', 'tools/gpt_story.test.mjs',
    'tools/marong_guest.test.mjs', 'tools/mycat.test.mjs', 'tools/shop_bg.test.mjs', 'tools/offline_reward.test.mjs', 'tools/recipes.test.mjs', 'tools/first_pace.test.mjs', 'tools/walk_facing.test.mjs', 'tools/coat_match.test.mjs'], 45],
];

const argv = process.argv.slice(2);
let jobs = Number(process.env.TEST_JOBS) || 3;
const only = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--serial') jobs = 1;
  else if (argv[i] === '--jobs') jobs = Number(argv[++i]);
  else only.push(argv[i]);
}
jobs = Math.max(1, Math.min(jobs | 0 || 1, os.availableParallelism?.() || os.cpus().length));
const list = (only.length ? TESTS.filter(([n]) => only.some((o) => n.includes(o))) : TESTS).slice();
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
