import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GROUPS, planGroups } from './ci_groups.mjs';

const commands = [['first', ['file.mjs', '--all'], 1], ['second', ['other.mjs'], 8]];
const cli = (...args) => spawnSync(process.execPath,
  [fileURLToPath(new URL('./run_tests.mjs', import.meta.url)), ...args], { encoding: 'utf8' });

test('묶음은 전체 검사의 명령과 인자를 그대로 사용한다', () => {
  const plan = planGroups(commands, { one: ['second'], two: ['first'] });
  assert.equal(plan.get('two')[0], commands[0]);
  assert.equal(plan.get('one')[0], commands[1]);
});

test('누락·중복·오타·빈 묶음이 있으면 행렬을 발행하지 않는다', () => {
  assert.throws(() => planGroups(commands, { a: ['first'] }), /미배정.*second/);
  assert.throws(() => planGroups(commands, { a: ['first'], b: ['first', 'second'] }), /중복.*first/);
  assert.throws(() => planGroups(commands, { a: ['first', 'second', 'typo'] }), /미등록.*typo/);
  assert.throws(() => planGroups(commands, { a: ['first', 'second'], b: [] }), /묶음/);
  assert.throws(() => planGroups([commands[0], commands[0]]), /중복/);
});

test('다른 PR이 추가한 검사도 정확히 한 번 배정하며 3D 전용 작업과 기존 묶음은 보존한다', () => {
  const original = Object.values(GROUPS).flat().map(name => [name, [name + '.mjs'], 10]);
  const incoming = ['new_ui', ['new_ui.mjs'], 40];
  const first = planGroups([...original, incoming]);
  const second = planGroups(original);
  assert.deepEqual([...first.values()].flat().filter(t => t === incoming), [incoming]);
  assert.equal([...second.values()].flat().length, original.length);
  for (const id of ['walkers', 'coats', 'props']) assert.deepEqual(first.get(id), second.get(id));
});

test('실제 CI 행렬을 JSON으로 출력하고 묶음 필터 오용은 검사 전에 실패한다', () => {
  const matrix = cli('--ci-matrix');
  assert.equal(matrix.status, 0, matrix.stderr);
  const ids = JSON.parse(matrix.stdout);
  assert.ok(ids.length > 1);
  assert.equal(new Set(ids).size, ids.length);
  for (const args of [[], ['unknown'], [ids[0], 'unit'], [ids[0], '--group', ids[1]]]) {
    assert.equal(cli('--group', ...args).status, 2);
  }
});
