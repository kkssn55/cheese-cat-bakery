import assert from 'node:assert/strict';

// 잔액 갱신과 손가락 입력이 겹쳐도 잡고 있던 탭·상품·포커스는 그대로여야 한다.
// UI의 실제 300ms 갱신 경로를 사용한다. 지갑이 바뀌었는지 확인한 뒤 기존 노드를 검사한다.
export async function checkDecoWallet(page) {
  const original = await page.evaluate(() => __game.S.gems);
  const next = original === 731 ? 732 : 731;
  const watch = await page.evaluateHandle(n => {
    const tab = document.querySelector('.tdeco-shop-tabs [data-shop-tab="building"]');
    const panel = tab.closest('.panel'), shelf = panel.querySelector('.shop-deco').firstElementChild;
    tab.focus({ preventScroll: true });
    __game.S.gems = n;
    return { tab, panel, shelf };
  }, next);
  const amount = n => page.waitForFunction(n => document.querySelector('.tdeco-wallet')
    ?.getAttribute('aria-label').includes('냥젤리 ' + n.toLocaleString('ko-KR') + ' · '), n);
  try {
    await amount(next);
    const result = await watch.evaluate(({ tab, panel, shelf }) => ({
      tab: tab.isConnected && tab.closest('.panel') === panel,
      focus: document.activeElement === tab,
      shelf: shelf.isConnected && shelf === panel.querySelector('.shop-deco').firstElementChild,
      wallet: panel.querySelector('.tdeco-wallet').textContent.includes(String(__game.S.gems)),
    }));
    assert.deepEqual(result, { tab: true, focus: true, shelf: true, wallet: true }, '지갑 갱신 중 탭·포커스·상품 유지');
  } finally {
    await page.evaluate(n => { __game.S.gems = n; }, original);
    await amount(original);
    await watch.dispose();
  }
}
