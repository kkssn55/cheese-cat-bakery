import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAKE_QUEUE_MAX,
  FRESH_SEC,
  COMBO_MAX,
  comboBonus,
  bigOrderQty,
  createOrderRushSession,
  pendingOf,
  demandOf,
  needsBake,
  enqueueBake,
  tickOven,
  collectFreshOven,
  ovenHasStale,
  scoreCheckout,
  greetCustomer,
  layoutOrderBubbles,
} from '../www/js/minigame/order_rush_core.js';

test('order_rush_core: enqueue, queue cap, fresh bonus, and stale auto-shelve', () => {
  const s = createOrderRushSession(2);
  assert.equal(enqueueBake(s, 'cheese', { count: 2, bakeSec: 2 }).status, 'baking');
  assert.equal(enqueueBake(s, 'croissant', { count: 1, bakeSec: 3 }).status, 'baking');
  for (let i = 0; i < BAKE_QUEUE_MAX; i++) {
    assert.equal(enqueueBake(s, 'cheese', { count: 2, bakeSec: 2 }).status, 'queued');
  }
  assert.equal(enqueueBake(s, 'cheese', { count: 2, bakeSec: 2 }).status, 'full');
  assert.equal(pendingOf(s, 'cheese'), 8);

  s.customers.push({ id: 1, state: 'browse', has: 0, want: 'cheese', qty: 10 });
  assert.equal(demandOf(s, 'cheese'), 10);
  assert.equal(needsBake(s, 'cheese'), true);

  tickOven(s, 2.5); // slot 0 done (doneT = 0), still fresh
  assert.equal(ovenHasStale(s), false);
  const fresh = collectFreshOven(s, 20);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].freshBonus, 1);
  assert.equal(s.stock.cheese, 3);

  tickOven(s, 1.0); // slot 1 finishes & queued bread enters slot 0
  const stale = tickOven(s, FRESH_SEC + 0.1);
  assert.ok(stale.some((item) => item.breadId === 'croissant'));
});

test('order_rush_core: combo scaling, big order, greet, and bubble anti-overlap', () => {
  assert.equal(comboBonus(1), 0);
  assert.equal(comboBonus(COMBO_MAX + 3), 0.4);
  assert.equal(bigOrderQty(1), 3);
  assert.equal(bigOrderQty(4), 4);

  const s = createOrderRushSession(2);
  const r1 = scoreCheckout(s, { basePrice: 100, qty: 1, byPlayer: true });
  const r2 = scoreCheckout(s, { basePrice: 100, qty: 1, byPlayer: true, big: true, greeted: true, tipRoll: 0.1 });
  assert.equal(r1.pay, 100);
  assert.equal(r2.combo, 2);
  assert.equal(r2.tip, true);
  assert.ok(r2.pay > 140);

  const c = { state: 'browse', patience: 10, patience0: 14, greeted: false };
  assert.equal(greetCustomer(c), true);
  assert.equal(c.patience, 14);
  assert.equal(greetCustomer(c), false);

  const placed = layoutOrderBubbles([
    { id: 1, x: 500, y: 640, top: 520, w: 60, h: 48 },
    { id: 2, x: 505, y: 620, top: 500, w: 60, h: 48 },
  ]);
  assert.equal(placed[0].lift, 0);
  assert.ok(placed[1].lift > 0, 'overlapping bubbles must lift upward');
});
