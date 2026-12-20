const { chromium } = require('playwright');
(async () => { const b = await chromium.launch();
 for (const layout of ['own','elk','dagre']) { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('http://localhost:4789/bench.html'); await p.waitForFunction(() => window.run);
  await p.evaluate(([l]) => { window.doFit = true; return window.run('html', l, 40); }, [layout]);
  await p.screenshot({ path: `shot-${layout}.png` }); await p.close(); }
 await b.close(); })();
