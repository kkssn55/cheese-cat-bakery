// Read the pinned Git objects, never the app in the current (main) checkout.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export const revision = '4553f6c205918b6f4b381f8e955379dc4671bcdf';
export function checkout(...extra) {
  const root = mkdtempSync(join(tmpdir(), 'cheese-offline-'));
  process.on('exit', () => rmSync(root, { recursive: true, force: true }));
  try {
    const input = execFileSync('git', ['archive', revision, 'www/js', 'firebase/functions/detect.js', ...extra],
      { cwd: join(import.meta.dirname, '..', '..'), maxBuffer: 16 * 1024 * 1024 });
    execFileSync('tar', ['-xf', '-', '-C', root], { input });
  } catch (cause) {
    throw new Error('Need git, tar and PR #14. Run git fetch origin ' + revision, { cause });
  }
  return root;
}
