// Saca fotogramas sueltos de la animación: node stills.js t1 t2 ...
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + path.join(__dirname, 'anim/tablet.html'));
  await p.evaluate(() => window.ready);
  for (const t of process.argv.slice(2)) {
    await p.evaluate(t => window.render(+t), t);
    await p.screenshot({ path: path.join(__dirname, `build/st_${t}.png`) });
  }
  await b.close();
})();
