// 치즈냥 베이커리 서버 (Cloud Functions for Firebase, 2세대).
//   watchSave    세이브가 올라올 때마다 이상 플레이 감지 → flags/{uid} 기록 + 운영 알림, 심하면 랭킹에서 숨김
//   onLike       좋아요 집계 (shops/{uid}.likes)
//   onLog        오류 로그 급증 감지 → 운영 알림, 로그에 만료 시각(30일) 부여
//   dailyReport  매일 아침 운영 요약 (신규/활성/결제/이상 징후/오류)
// 알림은 ALERT_WEBHOOK_URL (Slack 또는 Discord 수신 웹훅) 로 보낸다.
const { onDocumentWritten, onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineString } = require('firebase-functions/params');
const admin = require('firebase-admin');
const { detect } = require('./detect');

admin.initializeApp();
const db = admin.firestore();
const { FieldValue, Timestamp } = admin.firestore;
const WEBHOOK = defineString('ALERT_WEBHOOK_URL', { default: '' });
const REGION = 'asia-northeast3'; // 서울

async function alert(text) {
  const url = WEBHOOK.value();
  console.log('[alert]', text);
  if (!url) return;
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }) });
  } catch (e) { console.error('alert failed', e.message); }
}
const day = (d = new Date()) => new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10); // 한국 날짜
const bump = (field, n = 1) => db.doc(`ops/daily-${day()}`).set({ [field]: FieldValue.increment(n), day: day() }, { merge: true });

exports.watchSave = onDocumentWritten({ document: 'users/{uid}', region: REGION }, async (event) => {
  const before = event.data.before.data(), after = event.data.after.data();
  if (!after) return;
  const uid = event.params.uid;
  if (!before) { await bump('newUsers'); return; }
  await db.doc(`ops/active-${day()}`).set({ [uid]: true }, { merge: true }).catch(() => {});
  const live = (await db.doc('config/live').get()).data() || {};
  const dt = (event.data.after.updateTime.toMillis() - event.data.before.updateTime.toMillis()) / 1000;
  const hits = detect(before.sum, after.sum, dt, live.limits);
  if (!hits.length) return;
  const severe = hits.some((h) => h.severity === 'high');
  const ref = db.doc(`flags/${uid}`), cur = (await ref.get()).data() || { count: 0 };
  await ref.set({
    count: cur.count + hits.length, last: hits, lastAt: FieldValue.serverTimestamp(),
    sum: after.sum, v: after.v || '', os: after.os || '',
    history: FieldValue.arrayUnion({ t: Date.now(), rules: hits.map((h) => h.rule).join(',') }),
  }, { merge: true });
  await bump('flags', hits.length);
  // 심한 건이 두 번 이상이면 랭킹/이웃 목록에서 숨긴다 (세이브는 건드리지 않는다. 풀 때는 hidden 을 false 로)
  if (severe && cur.count >= 1) await db.doc(`shops/${uid}`).set({ hidden: true }, { merge: true });
  if (severe || cur.count === 0) {
    await alert(`🚩 이상 플레이 감지 uid=${uid} v${after.v || '?'} ${after.os || ''}\n${hits.map((h) => `• ${h.rule} (${h.severity}) 값=${h.value} / ${Math.round(h.dt)}초`).join('\n')}`);
  }
});

exports.onLike = onDocumentCreated({ document: 'shops/{uid}/likes/{likeId}', region: REGION }, async (event) => {
  await db.doc(`shops/${event.params.uid}`).set({ likes: FieldValue.increment(1) }, { merge: true });
});

exports.onLog = onDocumentCreated({ document: 'logs/{id}', region: REGION }, async (event) => {
  const d = event.data.data();
  await event.data.ref.set({ expireAt: Timestamp.fromMillis(Date.now() + 30 * 86400 * 1000) }, { merge: true });
  await bump(`log_${d.type}`);
  if (d.type === 'purchase') return;
  if (d.type === 'anomaly') return alert(`🚩 기기 이상 징후 ${d.msg} uid=${d.uid} ${d.data}`);
  if (d.type !== 'error') return;
  // 같은 오류가 10분 안에 5번째로 쌓이는 순간 한 번 알린다
  const key = `${d.v}|${d.msg}`.replace(/[/.#$[\]]/g, '_').slice(0, 200);
  const ref = db.doc(`ops/errors-${day()}`);
  const n = await db.runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data() || {};
    const e = cur[key] || { n: 0, since: Date.now() };
    const fresh = Date.now() - e.since > 10 * 60 * 1000 ? { n: 1, since: Date.now() } : { n: e.n + 1, since: e.since };
    tx.set(ref, { [key]: fresh }, { merge: true });
    return fresh.n;
  });
  if (n === 5) await alert(`🐞 오류 급증 v${d.v} (${d.os}): ${d.msg} — 10분 안에 5건\n${d.data}`);
});

exports.dailyReport = onSchedule({ schedule: '0 9 * * *', timeZone: 'Asia/Seoul', region: REGION }, async () => {
  const y = day(new Date(Date.now() - 86400 * 1000));
  const d = (await db.doc(`ops/daily-${y}`).get()).data() || {};
  const active = Object.keys((await db.doc(`ops/active-${y}`).get()).data() || {}).length;
  await db.doc(`ops/daily-${y}`).set({ active }, { merge: true });
  await alert(`📊 치즈냥 ${y}\n신규 ${d.newUsers || 0} · 활성 ${active} · 결제 로그 ${d.log_purchase || 0} · 계정 연결 ${d.log_account || 0}\n이상 징후 ${d.flags || 0} · 오류 ${d.log_error || 0}`);
});
