const { chromium } = require('playwright');
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
(async () => {
  const browser = await chromium.launch();
  const combos = (process.env.COMBOS || 'html,own,xy').split(',');
  for (const n of [100, 300, 600, 1000]) for (const lib of combos) {
    const runs = [];
    for (let i = 0; i < 5; i++) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto('http://localhost:4789/bench.html');
      await page.waitForFunction(() => window.run);
      const r = await page.evaluate(([a, c]) => window.run(a, 'own', c), [lib, n]);
      const frames = async (fn) => {
        await page.evaluate(() => { window.__f = []; window.__on = true; let last = performance.now(); const loop = (t) => { window.__f.push(t - last); last = t; if (window.__on) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
        await fn();
        return page.evaluate(() => { window.__on = false; return window.__f.slice(2); });
      };
      await page.mouse.move(700, 450);
      const zf = await frames(async () => { for (let j = 0; j < 30; j++) { await page.mouse.wheel(0, j < 15 ? 60 : -60); await page.waitForTimeout(16); } });
      await page.mouse.move(8, 8); await page.mouse.down();
      const pf = await frames(async () => { for (let j = 0; j < 40; j++) { await page.mouse.move(8 + j * 10, 8 + j * 6); await page.waitForTimeout(16); } });
      await page.mouse.up();
      runs.push({ ...r, zoomP95: pct(zf, 0.95), panP95: pct(pf, 0.95), zoomMax: Math.max(...zf), panMax: Math.max(...pf) });
      await page.close();
    }
    const min = (k) => Math.min(...runs.map((x) => x[k])).toFixed(1);
    console.log(JSON.stringify({ n, lib, renderMs: min('tRender'), zoomFrameP95: min('zoomP95'), panFrameP95: min('panP95'), zoomFrameMax: min('zoomMax'), panFrameMax: min('panMax'), dom: runs[0].dom }));
  }
  await browser.close();
})();
