// Graba la app real SalaRDP (ref/rdp.html) para la escena 02. Uso (con Xvfb y ffmpeg grabando): DISPLAY=:99 node grabar_rdp.js
// T0 = instante en que desaparece un fotograma rojo de sincronía = inicio de la escena RDP en la animación.
const { chromium } = require('playwright');
const path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--allow-file-access-from-files', '--disable-features=Translate,TranslateUI', '--window-position=0,0', '--window-size=1920,1080', '--force-device-scale-factor=1'] });
  const ctx = await b.newContext({ viewport: null, locale: 'es-ES' });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  const { windowId } = await cdp.send('Browser.getWindowForTarget');
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
  await p.goto('file://' + path.join(__dirname, 'ref/rdp.html'));
  await p.mouse.move(1100, 900);
  await wait(4800);                                         // se va el aviso de «modo demostración» y el de pantalla completa
  await p.evaluate(() => { const d = document.createElement('div'); d.id = '__sync'; d.style.cssText = 'position:fixed;inset:0;background:#f00;z-index:999999'; document.body.append(d); });
  await wait(800);
  await p.evaluate(() => document.getElementById('__sync').remove());
  const T0 = Date.now();
  const at = async s => { const d = T0 + s * 1000 - Date.now(); if (d > 0) await wait(d); };
  const glide = async (sel, steps = 30) => { const bb = await p.locator(sel).first().boundingBox(); await p.mouse.move(bb.x + bb.width * .45, bb.y + bb.height / 2, { steps }); };
  // v06: repaso de la lista
  await at(0.9); await glide('.user-row[data-idx="0"]');
  await at(2.4); await glide('.user-row[data-idx="1"]', 20);
  await at(3.9); await glide('.user-row[data-idx="2"]', 20);
  await at(5.4); await glide('.user-row[data-idx="3"]', 20);
  // v07: buscar y seleccionar
  await at(7.5); await glide('#search-input', 30); await p.mouse.down(); await p.mouse.up();
  await at(8.0); await p.keyboard.type('luc', { delay: 260 });
  await at(9.4); await glide('.user-row[data-idx="0"]', 25);
  // v08: teclado
  await at(11.6); await p.mouse.move(1660, 1000, { steps: 20 });
  await p.focus('#search-input');
  await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace');
  await at(12.3); await p.keyboard.press('ArrowDown');
  await at(12.8); await p.keyboard.press('ArrowDown');
  await at(13.3); await p.keyboard.press('ArrowDown');
  await at(13.8); await p.keyboard.press('ArrowUp');
  await at(16.0); await p.keyboard.press('Escape');
  await at(17.0); await p.keyboard.type('luc', { delay: 200 });
  await at(18.0); await glide('.user-row[data-idx="0"]', 25);
  await at(18.9); await p.screenshot({ path: path.join(__dirname, 'build/rdp_sel.png') });
  // v09: Conectar
  await at(19.1); await glide('#preview-btn', 25);
  await at(19.7); await p.mouse.down(); await p.mouse.up();
  await at(21.6);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
