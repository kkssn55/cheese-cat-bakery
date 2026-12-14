import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

export const head = '079d21192d84b78a91e167e6559b48580904e02e';
const old = '66cb05889c3871b72c1f66dd17996240e9171378';
export const reports = [
  [48, 'cat-collection', '1ca8a1c21cbc0dd56ab2e9b3c94261fb861609d0', old, 'source'],
  [49, 'bond-zones', '1b136dcca3b3768d967d81dfc54f72bcefc17b8e', old, 'source'],
  [52, 'event-tutorial', '6830e71c1955b3233878a06839cd7a0cf997edbd', old, 'snapshot'],
  [53, 'return-budget', '1e952a95fa15072cd7d1442209f9c919a6fd7239', '057fc1fe5339db38a37842d8dfaf879d707c1718', 'game'],
  [54, 'shift-budget', 'cd1b13e829cf2b192c0374d487c3db78277f42b1', '288b7bac43141b2683f6a098b5bf2009e493211f', 'snapshot'],
  [55, 'town-economy', 'dffdf10e824a85f131f712f7426933ac648c4e25', head, 'snapshot'],
];
const root = join(import.meta.dirname, '../..');
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 ** 2 });
export const objects = [...new Set(reports.flatMap(([, , commit, base]) => [commit, base]))];

export function prepare(latest) {
  const dir = mkdtempSync(join(tmpdir(), 'economy-crosscheck-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  for (const [, name, commit, base, mod] of reports) {
    const input = git('archive', commit, 'docs/' + name);
    execFileSync('tar', ['-xf', '-', '-C', dir], { input });
    const path = join(dir, 'docs', name, mod + '.mjs');
    const src = readFileSync(path, 'utf8');
    assert.equal(src.split(base).length, 2);
    assert.ok(readFileSync(join(dir, 'docs', name, 'README.md'), 'utf8').includes(base));
    if (latest) writeFileSync(path, src.replace(base, head));
  }
  // Each report loads its own clock and game globals in a separate Node process.
  return { dir, gitDir: git('rev-parse', '--absolute-git-dir').toString().trim() };
}
