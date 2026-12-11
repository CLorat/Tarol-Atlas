// Screenshots of the catalogue's systems and components lists per filter prototype, device and state.
// node shoot.cjs <option> [outDir]   (option: the localStorage value 'tarol-proto-filters'; 'fields' = today)
const { chromium, devices } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const option = process.argv[2] ?? 'fields';
const out = path.join(process.argv[3] ?? path.join(process.cwd(), 'shots'), option);
fs.mkdirSync(out, { recursive: true });
const base = 'http://127.0.0.1:5174/';
const targets = {
  'ipad-portrait': devices['iPad (gen 7)'],
  'ipad-landscape': devices['iPad (gen 7) landscape'],
  phone: devices['iPhone 15'],
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
};
const lists = {
  systems: { hash: '#/systems', two: '?list=systems&availability=High&state=Live', pick: 'Frameworks' },
  components: { hash: '#/components', two: '?list=components&kind=Database&confidentiality=High', pick: 'Integrity' },
};
// how a filter is being chosen, per option: opens the chooser of the filter `label`
const choose = require(path.join(__dirname, 'choose.cjs'));
(async () => {
  const browser = await chromium.launch();
  const metrics = [];
  for (const [device, opts] of Object.entries(targets)) {
    for (const [name, l] of Object.entries(lists)) {
      const ctx = await browser.newContext({ ...opts });
      await ctx.addInitScript((o) => localStorage.setItem('tarol-proto-filters', o), option);
      const page = await ctx.newPage();
      for (const state of ['none', 'two', 'choosing']) {
        await page.goto(base + (state !== 'none' ? l.two : '') + l.hash);
        await page.locator('tbody tr').first().waitFor();
        await page.waitForTimeout(300);
        // on a phone AppShell's menu starts open above the page: close it, as a person would
        const menu = page.getByRole('button', { name: 'Menu' });
        if (device === 'phone' && (await menu.getAttribute('aria-expanded')) === 'true') {
          await menu.click();
          await page.waitForTimeout(200);
        }
        // room above the first row: the first data row's top, in CSS px, at scroll 0
        const top = await page.locator('tbody tr').first().evaluate((e) => Math.round(e.getBoundingClientRect().top));
        // the filters' room: from the list's title row to the table's header
        const filters = await page.evaluate(() => {
          const h = document.querySelector('.t-list-header')?.getBoundingClientRect().bottom ?? 0;
          const t = document.querySelector('.t-table')?.getBoundingClientRect().top ?? 0;
          return Math.round(t - h);
        });
        let taps;
        if (state === 'choosing') taps = await choose(option, page, l.pick, device);
        await page.waitForTimeout(250);
        const file = `${name}-${device}-${state}.png`;
        await page.screenshot({ path: path.join(out, file) });
        metrics.push({ option, device, list: name, state, firstRowTop: top, filters, taps, viewportHeight: page.viewportSize().height });
      }
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(metrics, null, 1));
  console.log(metrics.filter((m) => m.state !== 'choosing').map((m) => `${m.device} ${m.list} ${m.state}: row ${m.firstRowTop}/${m.viewportHeight} filters ${m.filters}`).join('\n'));
  await browser.close();
})();
