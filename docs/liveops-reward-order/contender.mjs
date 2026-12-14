import { workerData, parentPort } from 'node:worker_threads';
import { open, apply } from './ledger.mjs';

const { path, uid, rows, gate } = workerData;
const db = open(path);
const latch = new Int32Array(gate);
parentPort.postMessage('ready');
Atomics.wait(latch,0,0);
try {
  parentPort.postMessage(apply(db,uid,rows));
} finally {
  db.close();
}
