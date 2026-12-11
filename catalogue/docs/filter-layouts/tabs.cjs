const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const o of ['columns', 'sheet', 'fold', 'chips']) {
    const ctx = await b.newContext({ viewport: { width: 1080, height: 810 } });
    await ctx.addInitScript((x) => localStorage.setItem('tarol-proto-filters', x), o);
    const p = await ctx.newPage();
    await p.goto('http://127.0.0.1:5174/#/systems');
    await p.locator('tbody tr').first().waitFor();
    const has = async () => (await p.locator('section.t-list').getByText('Lifecycle', { exact: false }).count());
    const before = await has();
    await p.getByRole('tab', { name: 'Sunset' }).click();
    await p.waitForTimeout(200);
    const lifecycleTrigger = o === 'columns' ? await p.getByRole('button', { name: /^Filter by Lifecycle/ }).count()
      : o === 'chips' ? await p.locator('.t-list-chips').getByRole('button', { name: /^Lifecycle/ }).count()
      : await p.getByLabel('Lifecycle', { exact: true }).count();
    console.log(o, 'Lifecycle filter on the Sunset tab:', lifecycleTrigger, '| rows', (await p.locator('.t-list-count').first().textContent()).trim());
    await ctx.close();
  }
  await b.close();
})();
