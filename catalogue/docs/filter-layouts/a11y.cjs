// Keyboard and axe checks of each option on the systems list (desktop and iPad portrait).
const { chromium, devices } = require('playwright');
const { AxeBuilder } = require(require('node:path').join(__dirname, '../../ui/node_modules/@axe-core/playwright'));
const out = [];
(async () => {
  const b = await chromium.launch();
  for (const option of ['fields', 'columns', 'sheet', 'fold', 'chips']) {
    for (const [dev, opts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['ipad-portrait', devices['iPad (gen 7)']]]) {
      const ctx = await b.newContext(opts);
      await ctx.addInitScript((o) => localStorage.setItem('tarol-proto-filters', o), option);
      const p = await ctx.newPage();
      await p.goto('http://127.0.0.1:5174/#/systems');
      await p.locator('tbody tr').first().waitFor();
      const r = { option, dev };
      const axe = async () => (await new AxeBuilder({ page: p }).include('main').analyze()).violations.map((v) => `${v.id}(${v.nodes.length})`);
      r.axeClosed = await axe();
      if (option === 'fields') { r.note = 'native selects'; out.push(r); await ctx.close(); continue; }
      // the trigger for Availability
      const trigger =
        option === 'columns' ? p.getByRole('button', { name: 'Filter by Availability' })
        : option === 'chips' ? p.locator('.t-list-chips').getByRole('button', { name: 'Availability' })
        : p.getByRole('button', { name: /^Filters/ });
      if (option === 'fold' && !(await trigger.isVisible())) { r.note = 'unfolded at this width: native selects'; out.push(r); await ctx.close(); continue; }
      r.triggerName = await trigger.evaluate((e) => e.getAttribute('aria-label') ?? e.textContent.trim());
      await trigger.focus();
      await p.keyboard.press('Enter');
      await p.waitForTimeout(200);
      r.expanded = await trigger.getAttribute('aria-expanded');
      r.focusAfterOpen = await p.evaluate(() => { const a = document.activeElement; return `${a.tagName.toLowerCase()}[${a.getAttribute('role') ?? a.getAttribute('type') ?? ''}] ${(a.getAttribute('aria-label') ?? a.textContent).trim().slice(0, 25)}`; });
      r.axeOpen = await axe();
      if (option === 'fold') {
        await p.keyboard.press('Tab'); // first select
        r.focusTab = await p.evaluate(() => document.activeElement.labels?.[0]?.textContent ?? document.activeElement.tagName);
        await p.keyboard.press('Shift+Tab');
        await p.keyboard.press('Enter');
        r.closedByEnter = (await trigger.getAttribute('aria-expanded')) === 'false';
      } else {
        await p.keyboard.press('Escape');
        await p.waitForTimeout(150);
        r.escapeCloses = (await trigger.getAttribute('aria-expanded')) === 'false';
        r.focusBackOnTrigger = await trigger.evaluate((e) => e === document.activeElement);
        if (option !== 'sheet') {
          await p.keyboard.press('Enter');
          await p.waitForTimeout(150);
          await p.keyboard.press('ArrowDown'); // from "All" to the first value
          await p.keyboard.press('Enter');
          await p.waitForTimeout(200);
          r.chosenByKeyboard = (await p.locator('.t-list-count').textContent()).trim();
          r.focusBackAfterChoice = await trigger.evaluate((e) => e === document.activeElement);
          r.triggerNameAfter = await trigger.evaluate((e) => e.getAttribute('aria-label') ?? e.textContent.trim());
        }
      }
      out.push(r);
      await ctx.close();
    }
  }
  console.log(JSON.stringify(out, null, 1));
  require('fs').writeFileSync(__dirname + '/a11y.json', JSON.stringify(out, null, 1));
  await b.close();
})();
