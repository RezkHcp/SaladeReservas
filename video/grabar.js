// Graba el recorrido completo del tutorial (portal -> PC -> tablet) en una sola toma.
// Uso: DISPLAY=:99 node grabar.js <marcas.json>   (con ffmpeg x11grab grabando la pantalla)
// Las marcas v01..v12 indican dónde arranca cada clip de voz; el script espera lo necesario
// para que una frase nunca pise a la siguiente.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8765/';
const DUR = { v01: 9.69, v02: 10.4, v03: 3.6, v04: 6.03, v05: 12.3, v06: 5.88, v07: 11.47, v08: 6.16, v09: 4.68, v10: 11.65, v11: 6.11, v12: 3.94 };
const out = process.argv[2] || 'marcas.json';
const T0 = Date.now();
const marks = {};
const wait = ms => new Promise(r => setTimeout(r, ms));
let last = null;
async function mark(k) {
  if (last && DUR[last]) {
    const earliest = marks[last] + DUR[last] * 1000 + 600;
    const now = Date.now() - T0;
    if (now < earliest) await wait(earliest - now);
  }
  marks[k] = Date.now() - T0;
  if (k.startsWith('v')) last = k;
  fs.writeFileSync(out, JSON.stringify(marks, null, 1));
}

// Cursor falso (flecha en PC, toque en la tablet), inyectado en cada página
const CURSOR = () => {
  const touch = location.pathname.includes('tablet');
  const mk = () => {
    if (document.getElementById('__c')) return;
    const st = document.createElement('style');
    st.textContent = `#__c{position:fixed;left:0;top:0;z-index:99999;pointer-events:none;will-change:transform}
    #__c svg{width:34px;height:34px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
    #__c.t svg{display:none}#__c.t i{display:block;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(0,0,0,.55);opacity:0;transition:opacity .25s}
    #__c.t.on i{opacity:1}#__c i{display:none}
    .__r{position:fixed;z-index:99998;pointer-events:none;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:3px solid #6B35FF;animation:__r .55s ease-out forwards}
    @keyframes __r{from{transform:scale(.6);opacity:1}to{transform:scale(3.2);opacity:0}}`;
    document.head.append(st);
    const c = document.createElement('div'); c.id = '__c'; if (touch) c.className = 't';
    c.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2l14 9.5-6.2 1.3 3.7 7.4-2.9 1.4-3.6-7.4L4 18.5z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg><i></i>';
    document.body.append(c);
    const p = JSON.parse(sessionStorage.getItem('__cp') || '[960,700]');
    let x = p[0], y = p[1]; c.style.transform = `translate(${x}px,${y}px)`;
    window.__cur = {
      move(nx, ny, ms) {
        const sx = x, sy = y, t0 = performance.now();
        if (touch) c.classList.add('on');
        return new Promise(res => {
          const f = now => {
            let k = Math.min(1, (now - t0) / ms); k = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
            x = sx + (nx - sx) * k; y = sy + (ny - sy) * k; c.style.transform = `translate(${x}px,${y}px)`;
            sessionStorage.setItem('__cp', JSON.stringify([x, y]));
            k < 1 ? requestAnimationFrame(f) : res();
          }; requestAnimationFrame(f);
        });
      },
      press() { const r = document.createElement('div'); r.className = '__r'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.append(r); setTimeout(() => r.remove(), 700); },
      hide() { c.classList.remove('on'); },
    };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mk); else mk();
};

(async () => {
  const browser = await chromium.launch({ headless: false, args: ['--disable-features=Translate,TranslateUI', '--lang=es-ES', '--window-position=0,0', '--window-size=1920,1080', '--disable-infobars', '--hide-scrollbars', '--force-device-scale-factor=1'] });
  const ctx = await browser.newContext({ viewport: null, locale: 'es-ES' });
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const { windowId } = await cdp.send('Browser.getWindowForTarget');
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
  await page.goto(BASE + 'card.html'); await wait(4500);   // deja que desaparezca el aviso de pantalla completa
  const open = async url => { await page.goto(BASE + url); await page.evaluate(() => document.fonts.ready); await wait(400); };

  async function to(sel, { click = true, ms = 750, dx = 0, dy = 0 } = {}) {
    const loc = page.locator(sel).first();
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    const x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy;
    await page.evaluate(([x, y, ms]) => window.__cur.move(x, y, ms), [x, y, ms]);
    await page.mouse.move(x, y);
    if (click) { await page.evaluate(() => window.__cur.press()); await page.mouse.click(x, y); }
    await wait(click ? 250 : 120);
  }
  // Escribir con el teclado táctil de la tablet, tecla a tecla
  async function vkType(text) {
    let first = true;
    for (const ch of text) {
      const acc = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u' }[ch];
      if (ch === ' ') { await to('#vk [data-k="space"]', { ms: 320 }); first = false; continue; }
      if (acc) { await to('#vk [data-k="dead"]', { ms: 320 }); await to(`#vk button[data-ch="${acc}"]`, { ms: 320 }); continue; }
      const low = ch.toLowerCase();
      if (ch !== low && !first) await to('#vk [data-k="shift"]', { ms: 320 });
      await to(`#vk button[data-ch="${low}"]`, { ms: 320 });
      first = false;
    }
  }

  const hl = async (sel, on) => page.evaluate(([sel, on]) => { const e = document.querySelector(sel); e.style.outline = on ? '5px solid #6B35FF' : ''; e.style.outlineOffset = on ? '5px' : ''; }, [sel, on]);
  // ---------- Intro ----------
  await open('card.html?k=logo&e=Tutorial%20%C2%B7%20Sala%20de%20reuniones&t=Reservar%20la|sala%20de%20reuniones');
  await page.evaluate(() => document.getElementById('__c').style.display = 'none');
  await mark('start');
  await wait(900); await mark('v01');
  await wait(9700);
  // ---------- Parte 1: ordenador ----------
  await open('card.html?k=plus&light&e=Parte%2001&t=Desde%20el%20ordenador&s=HCP%20Tools%20%C2%B7%20Sala%20de%20reuniones');
  await page.evaluate(() => document.getElementById('__c').style.display = 'none');
  await mark('sec1'); await wait(3200);
  // Navegador: barra de favoritos -> HCP Tools
  await open('navegador.html');
  await mark('v02'); await wait(1500);
  await to('#fav-hcp', { click: false, ms: 1500 });
  await page.evaluate(() => document.getElementById('fav-hcp').classList.add('on'));
  await wait(2400);
  await to('#fav-hcp');
  await page.waitForURL(/index\.html/); await page.evaluate(() => document.fonts.ready); await wait(500);
  await mark('v03'); await wait(400);
  await to('#reservar', { click: false, ms: 1200 });
  await page.evaluate(() => document.getElementById('reservar').classList.add('hl'));
  await wait(1700);
  await to('#reservar');
  await page.waitForURL(/pc\.html/); await page.evaluate(() => document.fonts.ready); await wait(900);
  await mark('v04');
  await to('#stateLabel', { click: false, ms: 1100 }); await wait(1600);
  await to('#focusCard', { click: false, ms: 900 }); await wait(1200);
  await to('#agenda li:nth-child(2)', { click: false, ms: 1100 }); await wait(1800);
  await mark('v05');
  await to('#btnBook', { click: false, ms: 900 }); await hl('#btnBook', true); await wait(2700);   // «…en la parte inferior de la pantalla»
  await hl('#btnBook', false); await to('#btnBook', { ms: 200 }); await wait(1000);
  await to('#fTitle'); await page.keyboard.type('Revisión de proyecto', { delay: 70 }); await wait(400);
  await to('#fPersona', { click: false }); await page.selectOption('#fPersona', 'ana.perez'); await page.dispatchEvent('#fPersona', 'change'); await wait(700);
  await to('#bkDay', { click: false, ms: 700 }); await wait(500);
  await to('#durations button:text-is("1 h")'); await wait(600);
  await to('#slots button:text-is("13:30")'); await wait(1500);
  await mark('v06');
  await to('#btnConfirm'); await wait(4200);
  await to('#btnDoneOk', { click: false, ms: 700 }); await wait(600);
  await to('#btnUndo', { click: false, ms: 600 }); await wait(900);
  await to('#btnDoneOk'); await wait(1300);
  // Cancelar más tarde: la reunión propia en la agenda -> «Cancelar reserva» (dos pulsaciones)
  await mark('v07'); await wait(1600);
  await to('#agenda li:has-text("Revisión de proyecto")', { click: false, ms: 1000 }); await wait(900);
  await to('#agenda li:has-text("Revisión de proyecto")', { ms: 200 }); await wait(1300);
  await to('#mtCancel', { click: false, ms: 900 }); await wait(600);
  await to('#mtCancel', { ms: 200 }); await wait(1300);
  await to('#mtCancel', { ms: 200 }); await wait(2200);
  await mark('v08');
  await to('#btnCal'); await wait(1500);
  await to('#calNext', { click: false, ms: 800 }); await wait(700);
  await to('#calGrid .cd:not(.is-fuera):not(.is-pasado):not(.is-hoy):not([disabled]):has(.ev) .n'); await wait(2400);
  await to('#diaReservar', { click: false, ms: 800 }); await wait(1200);
  await to('#diaCerrar'); await wait(500); await to('#calClose'); await wait(900);
  await mark('pcEnd');
  // ---------- Parte 2: tablet ----------
  await open('card.html?k=plus&light&e=Parte%2002&t=En%20la%20sala&s=La%20tablet%20de%20la%20puerta');
  await page.evaluate(() => document.getElementById('__c').style.display = 'none');
  await mark('sec2'); await wait(3200);
  await page.evaluate(() => sessionStorage.setItem('__cp', '[1100,820]'));
  await open('tablet.html?hora=11:20');
  await mark('tabStart'); await wait(300);
  await mark('v09'); await wait(4800);
  await mark('v10');
  await to('#btnBook', { click: false, ms: 900 }); await hl('#btnBook', true); await wait(3200);
  await hl('#btnBook', false); await to('#btnBook', { ms: 200 }); await wait(900);
  await to('#fTitle'); await wait(500);
  await vkType('Formación Revit'); await wait(400);
  await to('#fBuscar'); await wait(600);
  await vkType('mar'); await wait(700);
  await to('#fSug button:has-text("Marta")'); await wait(700);
  await to('#durations button:text-is("30 min")'); await wait(400);
  await to('#slots button:text-is("15:00")'); await wait(900);
  await to('#btnConfirm'); await wait(3600);
  await to('#btnDoneOk'); await wait(1500);
  await mark('v11');
  await to('#btnEnd'); await wait(1100);
  await to('#btnEnd'); await wait(1400);
  await page.evaluate(() => window.__cur.hide()); await wait(3200);
  await mark('tabEnd');
  // ---------- Cierre ----------
  await open('card.html?k=logo&e=Sala%20de%20reuniones%20HCP&t=Reserva|y%20re%C3%BAnete.');
  await page.evaluate(() => document.getElementById('__c').style.display = 'none');
  await mark('outro'); await wait(800);
  await mark('v12'); await wait(5500);
  await mark('end');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
