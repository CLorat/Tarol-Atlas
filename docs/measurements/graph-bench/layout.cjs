const { chromium } = require('playwright');
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
(async () => {
  const browser = await chromium.launch();
  const out = [];
  const combos = [['own','own'],['own','elk'],['own','dagre']];
  for (const n of [100, 300, 600]) for (const [lib, layout] of combos) {
    const runs = [];
    for (let i = 0; i < 5; i++) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto('http://localhost:4789/bench.html');
      await page.waitForFunction(() => window.run);
      const r = await page.evaluate(([a, b, c]) => window.run(a, b, c), [lib, layout, n]);
      await page.evaluate(() => { window.__lat = { wheel: [], move: [] }; for (const [ev, key] of [['wheel','wheel'],['mousemove','move']]) addEventListener(ev, () => { const t0 = performance.now(); requestAnimationFrame(() => setTimeout(() => window.__lat[key].push(performance.now() - t0), 0)); }, { capture: true }); });
      await page.mouse.move(700, 450);
      for (let j = 0; j < 10; j++) { await page.mouse.wheel(0, j < 5 ? 100 : -100); await page.waitForTimeout(60); }
      await page.evaluate(() => { window.__lat.move = []; });
      await page.mouse.move(5, 5); await page.mouse.down();
      for (let j = 0; j < 20; j++) { await page.mouse.move(5 + j * 15, 5 + j * 8); await page.waitForTimeout(30); }
      await page.mouse.up();
      const lat = await page.evaluate(() => window.__lat);
      runs.push({ ...r, wheel: median(lat.wheel), move: median(lat.move) });
      await page.close();
    }
    const min = (k) => Math.min(...runs.map((x) => x[k]));
    out.push({ n, lib, layout, layoutMs: min('tLayout').toFixed(1), renderMs: min('tRender').toFixed(1), zoomMs: min('wheel').toFixed(1), panMs: min('move').toFixed(1), dom: runs[0].dom });
    console.log(JSON.stringify(out.at(-1)));
  }
  await browser.close();
})();
