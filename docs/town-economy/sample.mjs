import { run } from './simulate.mjs';
import assert from 'node:assert/strict';

const samples = [];
for (const route of ['skip', 'rush', 'decor']) {
  for (let seed = 1; seed <= 15; seed++) {
    const long = run(route, seed);
    const short = run(route, seed, 600);
    assert.deepEqual({ ...long.rows[0], online: 600 }, short.rows[0]);
    long.rows.push(short.rows.at(-1));
    samples.push(long);
  }
}
process.stdout.write(JSON.stringify(samples));
