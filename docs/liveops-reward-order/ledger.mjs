// Local transaction experiment. Each worker owns a separate connection.
import { DatabaseSync } from 'node:sqlite';

export function open(path) {
  const db = new DatabaseSync(path,{timeout:15000});
  db.exec(`CREATE TABLE IF NOT EXISTS receipts (
    uid TEXT, id TEXT, payload TEXT NOT NULL, PRIMARY KEY(uid,id)
  );
  CREATE TABLE IF NOT EXISTS accounts (
    uid TEXT PRIMARY KEY, wallet TEXT NOT NULL
  );`);
  return db;
}

export function wallet(db,uid) {
  const row = db.prepare('SELECT wallet FROM accounts WHERE uid=?').get(uid);
  return row ? JSON.parse(row.wallet) : {
    gold:0, gems:0, energy:0, visits:0, themes:[], windows:[], offers:[], calendars:{}
  };
}

// Rows have already been priced from server records. Receipt conflicts are surfaced,
// never silently replaced. A simulated crash aborts even the inserted receipts.
export function apply(db,uid,rows,crash = false) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const w = wallet(db,uid);
    const get = db.prepare('SELECT payload FROM receipts WHERE uid=? AND id=?');
    const insert = db.prepare('INSERT INTO receipts VALUES(?,?,?)');
    const credited = [];
    for (const row of rows) {
      const { key, reward, schedule, from, to, requires, offerAt } = row;
      const payload = JSON.stringify(row);
      const prior = get.get(uid,key);
      if (prior) {
        if (prior.payload !== payload) throw Error('conflicting snapshot');
        continue;
      }
      if (requires && !get.get(uid,requires)) throw Error('base pending');
      if (from !== undefined) {
        if (w.windows.some(([a,b]) => from < b && a < to)) throw Error('overlapping interval');
        w.windows.push([from,to]);
      }
      if (offerAt !== undefined) {
        if (row.owner !== uid) throw Error('wrong offer owner');
        if (w.offers.some(o => o.day === row.day || Math.abs(o.at-offerAt) < 12*3600000)) continue;
        w.offers.push({at:offerAt,day:row.day});
      }
      if (schedule) {
        const month = key.split('/')[1];
        if (w.calendars[month] && w.calendars[month] !== schedule) throw Error('calendar conflict');
        w.calendars[month] = schedule;
      }
      insert.run(uid,key,payload);
      for (const k of ['gold','gems','energy','visits']) w[k] += reward[k] ?? 0;
      if (reward.theme && !w.themes.includes(reward.theme)) w.themes.push(reward.theme);
      credited.push(key);
    }
    if (crash) throw Error('interrupted');
    db.prepare('INSERT OR REPLACE INTO accounts VALUES(?,?)').run(uid,JSON.stringify(w));
    db.exec('COMMIT');
    return credited;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
