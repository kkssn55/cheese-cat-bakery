// 인앱결제 어댑터. 게임 코드는 purchase()/restore() 만 호출한다.
//
// 스토어 연동 지점: StoreKit / Play Billing 플러그인(예: @revenuecat/purchases-capacitor)을 설치하고
// nativePurchase()/nativeRestore() 안만 채우면 된다. 연동 전까지 기기에서는 "준비 중"으로 안내한다.
// (개발용 브라우저 미리보기에서만 확인 창으로 테스트 지급)
import { PRODUCTS, priceLabel } from '../data/products.js';
import { giveDeco } from '../data/town_deco.js';
import { S, saveState } from '../core/state.js';
import { emit } from '../core/bus.js';
import { isNative } from './native.js';

const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

async function nativePurchase(product) {
  // TODO(스토어 연동): 스토어 결제 호출 후 영수증 검증 결과를 반환
  //   const { Purchases } = Capacitor.Plugins; await Purchases.purchaseStoreProduct(...)
  console.warn('[billing] 스토어 결제 미연동:', product.storeId);
  emit('toast', '스토어 결제는 준비 중이에요');
  return false;
}

async function nativeRestore() {
  // TODO(스토어 연동): 보유 중인 상품 id 목록 반환
  return [];
}

function grant(product) {
  if (product.type === 'non_consumable') {
    if (S.iap[product.id]) return;
    S.iap[product.id] = true;
  }
  if (product.type === 'season') S.pass.premium = true; // 냥패스: 이번 시즌만
  if (product.type === 'monthly') { // 월간 냥젤리: 30일 동안 매일(game/meta.js tickMeta 가 하루 몫을 준다). 남은 기간에 이어 붙인다
    const from = Math.max(Date.now(), S.monthly?.until || 0);
    S.monthly = { until: from + product.days * 86400e3, daily: product.daily, last: S.monthly?.last || '' };
  }
  const g = product.grant || {};
  if (g.deco) g.deco.forEach((id) => giveDeco(S, id));
  if (g.gold) S.gold += g.gold;
  if (g.gems) S.gems += g.gems;
  if (g.themes) g.themes.forEach((t) => { S.themes[t] = true; });
  saveState();
  emit('purchased', product);
}

export const owns = (id) => (id === 'nyanPass' ? !!S.pass.premium : !!S.iap[id]);

export async function purchase(id, confirmFn) {
  const product = byId[id];
  if (!product || owns(id)) return false;
  const ok = isNative()
    ? await nativePurchase(product)
    : await confirmFn(`[테스트 결제] ${product.name} (${priceLabel(product.id)})\n실제 결제 없이 지급할까요?`);
  if (ok) grant(product);
  return ok;
}

export async function restore() {
  if (!isNative()) return 0;
  const ids = await nativeRestore();
  PRODUCTS.filter((p) => p.type === 'non_consumable' && ids.includes(p.storeId)).forEach(grant);
  return ids.length;
}
