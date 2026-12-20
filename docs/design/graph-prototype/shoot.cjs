// Renders every option at 1440 x 900 (device scale 2) and writes docs/screenshots/graph/<key>.png.
const { chromium } = require('playwright');
const out = process.argv[2] ?? 'shots';
const only = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DSF ?? 2) });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto('http://localhost:4790/');
  const keys = await p.evaluate(() => [...new Set(window.__keys)]);
  for (const k of keys) { if (only && !k.startsWith(only)) continue; await p.evaluate((x) => (location.hash = x), k); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${k}.png` }); console.log(k); }
  if (errors.length) console.log('ERRORS', errors);
  await b.close();
})();
