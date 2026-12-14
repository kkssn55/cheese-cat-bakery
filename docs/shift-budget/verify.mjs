import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cases } from './budget.mjs';
import { revision } from './snapshot.mjs';
import { abuse, energy, likes, wallet } from './checks.mjs';
import { report } from './report.mjs';

console.log('PR #14',revision);
for (const probe of [energy,likes,abuse,wallet]) {
  await probe();
  console.log('PASS',probe.name);
}
const data = await report();
let rows = 0;
for (const [file,actual] of Object.entries(data)) {
  const expected = readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r\n','\n');
  const lines = actual.trimEnd().split('\n');
  const refs = expected.trimEnd().split('\n');
  assert.equal(lines.length,refs.length,file);
  lines.forEach((line,i)=>assert.equal(line,refs[i],file+' line '+(i+1)));
  rows += lines.length-1;
  console.log('PASS',file,lines.length-1,'rows');
}
assert.equal(rows,146);
console.log('PASS',Object.keys(cases).length*2,'runs x 91 days,',rows,'rows. Known risks reproduced.');
