// Proposal only. The authenticated account and authoritative data come from
// the transaction, never from a client save, displayed price or clock.
import { STAFF, data, CUSTOMERS, DEX_GEMS } from './source.mjs';

const prices = new Map([
  ...STAFF.map(d => [d.id, { shop: 1, gold: d.cost }]),
  ...data.HELPERS.map(d => [d.id, { shop: d.needShop, gold: d.gold, gems: d.gems }]),
]);
// IDs are frozen for the first album. A later season cannot move its goalposts.
export const crew = ['milk', 'calico', 'choco', 'latte', 'mocha', 'berry', 'mint', 'star'];
export const guests = ['bunny', 'bear', 'puppy', 'chick', 'pig', 'moon', 'purr', 'gourmet'];
const sets = {
  team: ['owned', crew.slice(0, 7)],
  family: ['owned', crew],
  album: ['seen', guests],
};
export function account(uid) {
  return { uid, rev: 0, shop: 1, gold: 0, gems: 0, owned: [], seen: [], badges: [], stamps: [] };
}

// Return the original row for any denied or repeated operation. Model a
// conditional write by testing the expected revision against the latest row.
export function apply(row, uid, rev, request, verifiedGrant = null) {
  if (uid !== row.uid || rev !== row.rev) return row;
  const { kind, id, currency } = request;
  const next = structuredClone(row);
  if (kind === 'hire') {
    const cost = prices.get(id);
    if (!cost || row.owned.includes(id) || row.shop < cost.shop) return row;
    if (!['gold', 'gems'].includes(currency) || !cost[currency] || row[currency] < cost[currency]) return row;
    next[currency] -= cost[currency];
    next.owned.push(id);
  } else if (kind === 'discover') {
    // The server must supply accepted evidence independently of request fields.
    const g = verifiedGrant;
    if (g?.kind !== 'discover' || g.uid !== uid || g.guest !== id
        || !guests.includes(id) || row.seen.includes(id)) return row;
    next.seen.push(id);
    next.gems += CUSTOMERS.find(d => d.id === id).secret ? DEX_GEMS.secret : DEX_GEMS.normal;
  } else if (kind === 'claim') {
    if (!Object.hasOwn(sets, id) || row.badges.includes(id)) return row;
    const [field, required] = sets[id];
    if (!required.every(k => row[field].includes(k))) return row;
    next.badges.push(id);
  } else if (kind === 'duplicate') {
    // Example finite campaign. Only a distinct server-confirmed duplicate grant
    // earns a stamp. No conversion for ad callbacks, rehiring or repeat visits.
    const g = verifiedGrant;
    if (g?.kind !== 'duplicate' || g.uid !== uid || g.cat !== id || !crew.includes(id) || !row.owned.includes(id)
        || !['gift-1', 'gift-2', 'gift-3'].includes(g.slot) || row.stamps.includes(g.slot)) return row;
    next.stamps.push(g.slot);
    if (next.stamps.length === 3) next.badges.push('paw-frame');
  } else return row;
  next.rev++;
  return next;
}

// Illustrative gem ad quota. 'receipt' is the trusted result of verification,
// tied to one immutable account, placement, day and server-allocated slot.
// An expired receipt needs reconciliation, never a new slot on the next day.
export function creditAd(row, nowMs, receipt) {
  const day = Math.floor((nowMs + 9 * 3600000) / 86400000);
  if (!Number.isSafeInteger(nowMs) || receipt?.uid !== row.uid || receipt.kind !== 'gems'
      || receipt.day !== day || !Number.isInteger(receipt.slot)
      || receipt.slot < 0 || receipt.slot >= data.AD_LIMIT.gems || row.ads?.day > day) return row;
  const mask = row.ads?.day === day ? row.ads.mask : 0;
  const bit = 1 << receipt.slot;
  if (mask & bit) return row;
  return { ...row, rev: row.rev + 1, gems: row.gems + data.AD_GEMS, ads: { day, mask: mask | bit } };
}
