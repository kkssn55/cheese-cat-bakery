import assert from 'node:assert/strict';

// 실제 300ms 갱신을 기다린다. 그 사이 첫 손님 보상이 들어오면 도감 기록과 지급표로
// 기댓값을 계산한다. 실제 잔액이나 화면에 찍힌 숫자에 기댓값을 맞추지 않는다.
export async function checkDecoWallet(page, { firstVisit = false } = {}) {
  const watch = await page.evaluateHandle(async firstVisit => {
    const { CUSTOMER_BY_ID, DEX_GEMS } = await import('./js/data/customers.js');
    const { S, G } = __game;
    const tab = document.querySelector('.tdeco-shop-tabs [data-shop-tab="building"]');
    const panel = tab.closest('.panel'), shelf = panel.querySelector('.shop-deco').firstElementChild;
    const wallet = panel.querySelector('.tdeco-wallet');
    const seen = { ...S.dex };
    const earned = () => Object.keys(S.dex).reduce((sum, id) =>
      !seen[id] && S.dex[id] ? sum + (CUSTOMER_BY_ID[id].secret ? DEX_GEMS.secret : DEX_GEMS.normal) : sum, 0);
    const original = S.gems, next = original === 731 ? 732 : 731;
    tab.focus({ preventScroll: true });
    S.gems = next;
    if (firstVisit) {
      // 별도 새 게임에서 지갑이 갱신되기 전에 실제 첫 구매와 도감 지급을 끝낸다.
      const guest = G.spawnCustomer('bunny');
      Object.assign(guest, { state: 'browse', t: 0 });
      G.update(1 / 30);
    }
    return { tab, panel, shelf, wallet, original, next, earned };
  }, firstVisit);
  const amount = restore => page.waitForFunction(({ watch: w, restore }) => {
    const expected = (restore ? w.original : w.next) + w.earned();
    return __game.S.gems === expected && w.wallet.isConnected &&
      w.wallet.getAttribute('aria-label').includes('냥젤리 ' + expected.toLocaleString('ko-KR') + ' · ');
  }, { watch, restore });
  try {
    await amount(false);
    const result = await watch.evaluate(({ tab, panel, shelf, wallet, next, earned }) => ({
      tab: tab.isConnected && tab.closest('.panel') === panel,
      focus: document.activeElement === tab,
      shelf: shelf.isConnected && shelf === panel.querySelector('.shop-deco').firstElementChild,
      wallet: wallet.querySelector('.gem').nextSibling.textContent === (next + earned()).toLocaleString('ko-KR'),
    }));
    assert.deepEqual(result, { tab: true, focus: true, shelf: true, wallet: true }, '지갑 갱신 중 탭·포커스·상품 유지');
  } catch (error) {
    console.error('지갑 갱신 표본', await watch.evaluate(w => ({ target: w.next, earned: w.earned(),
      gems: __game.S.gems, label: w.wallet.getAttribute('aria-label'), connected: w.tab.isConnected })));
    throw error;
  } finally {
    // 테스트가 더한 차액만 뺀다. 검사 중 얻은 첫 방문 보상을 지우면 안 된다.
    await watch.evaluate(({ original, next }) => { __game.S.gems -= next - original; });
    try { await amount(true); } finally { await watch.dispose(); }
  }
}
