// Genera docs/prototipo.html: un único archivo para probar la app sin servidor (tablet, página web y panel)
// con formaciones inventadas. Usa el CSS, el JS, el icono y las ilustraciones reales de wwwroot, así que
// basta con volver a ejecutarlo tras cambiar la app:  node tools/prototipo/build.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');            // carpeta Formaciones
const W = p => path.join(ROOT, 'wwwroot', p);
const read = p => fs.readFileSync(p, 'utf8');
const b64 = (p, mime) => `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;

// Sustituye un fragmento que debe existir exactamente una vez (si la app cambia, el generador avisa)
function patch(src, from, to, what) {
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`No se puede adaptar ${what}: el fragmento aparece ${n} veces.\n${from}`);
  return src.replace(from, () => to);
}

/* ---------- Imágenes y fuentes ---------- */
const ASSETS = {};
for (const f of fs.readdirSync(W('img/themes')).filter(f => f.endsWith('.jpg')))
  ASSETS['img/themes/' + f] = b64(W('img/themes/' + f), 'image/jpeg');
for (const f of fs.readdirSync(W('img/themes/thumbs')).filter(f => f.endsWith('.jpg')))
  ASSETS['img/themes/thumbs/' + f] = b64(W('img/themes/thumbs/' + f), 'image/jpeg');
for (const f of fs.readdirSync(W('img/sample')).filter(f => f.endsWith('.png')))
  ASSETS['media/' + f] = b64(W('img/sample/' + f), 'image/png');
const FONTS = {};
for (const f of fs.readdirSync(W('fonts')).filter(f => f.endsWith('.woff2')))
  FONTS[f] = b64(W('fonts/' + f), 'font/woff2');

/* ---------- Temas de portada (Services/Themes.cs) ---------- */
const themesCs = read(path.join(ROOT, 'Services/Themes.cs'));
const THEMES = [];
for (const m of themesCs.matchAll(/new\("(\w+)", "([^"]+)", new\[\] \{([^}]*)\}\)/g))
  THEMES.push({ key: m[1], label: m[2], words: [...m[3].matchAll(/"([^"]+)"/g)].map(x => x[1]) });
const gen = themesCs.match(/new\(General, "([^"]+)", Array\.Empty<string>\(\)\)/);
if (THEMES.length < 10 || !gen) throw new Error('No se han podido leer los temas de Services/Themes.cs');
THEMES.push({ key: 'general', label: gen[1], words: [] });

/* ---------- Tablet: vista Home/Index + kiosk.js ---------- */
let kioskBody = read(path.join(ROOT, 'Views/Home/Index.cshtml'));
kioskBody = patch(kioskBody, '@ViewBag.Title', 'Formaciones', 'la vista de la tablet');
kioskBody = kioskBody.replace(/@section Scripts \{[\s\S]*\}\s*$/, '');
if (/@[A-Za-z(]/.test(kioskBody.replace(/[\w.-]+@[\w.-]+\.\w+/g, ''))) throw new Error('La vista de la tablet tiene código Razor que el generador no conoce.');

let kioskJs = read(W('js/kiosk.js'));
kioskJs = patch(kioskJs, "const media = p => p ? CFG.base + p : '';", "const media = p => p ? window.DEMO_IMG(p) : '';", 'kiosk.js (imágenes)');
// Ganchos del prototipo: catering y web de la empresa en la tarjeta y en la ficha,
// aviso al cerrar la ficha y enlace directo a la reserva de una formación (/f/<id>)
kioskJs = patch(kioskJs, "      `<span>${icon('i-clock')}${durLabel(dur)}</span>`,\n",
  "      `<span>${icon('i-clock')}${durLabel(dur)}</span>`,\n      ...(window.DEMO_META ? window.DEMO_META(t, icon, esc) : []),\n", 'kiosk.js (datos de la tarjeta)');
kioskJs = patch(kioskJs, "    $('shDur').textContent = durLabel(toMin(t.end) - toMin(t.start));\n",
  "    $('shDur').textContent = durLabel(toMin(t.end) - toMin(t.start));\n    if (window.DEMO_SIDE) window.DEMO_SIDE(t);\n", 'kiosk.js (ficha)');
kioskJs = patch(kioskJs, "    closeOv($('sheet'));\n    current = null;\n",
  "    closeOv($('sheet'));\n    current = null;\n    if (window.DEMO_CLOSED) window.DEMO_CLOSED();\n", 'kiosk.js (cerrar ficha)');
kioskJs = patch(kioskJs, "  /* ---------------- Arranque ---------------- */\n", `  window.KIOSK = {
    ready: () => !!feed,
    current: () => current,
    async open(id, m) {
      for (let k = 0; k < 40 && refreshing; k++) await new Promise(r => setTimeout(r, 50));
      await refresh();
      const i = items.findIndex(x => x.id === id);
      if (i < 0) return false;
      if (isOpen($('sheet'))) closeSheet();
      go(i, false);
      const t = items[i];
      if (m === 'cancel' ? !t.canCancel : !t.canRegister) return false;
      openSheet(t, m);
      return true;
    }
  };

  /* ---------------- Arranque ---------------- */
`, 'kiosk.js (enlace directo)');
// En el prototipo la tablet va dentro de la página: solo pantalla completa con su botón
kioskJs = patch(kioskJs, "fsAuto = localStorage.getItem('formaciones.fs') !== '0';", 'fsAuto = false;', 'kiosk.js (pantalla completa)');

/* ---------- Panel: admin.js (vista previa y tema de portada) ---------- */
let adminJs = read(W('js/admin.js'));
adminJs = patch(adminJs, "$('thAutoImg').src = themeUrl + 'thumbs/' + auto + '.jpg';",
  "$('thAutoImg').src = parent.DEMO.img('img/themes/thumbs/' + auto + '.jpg');", 'admin.js (miniatura)');
adminJs = patch(adminJs, "return k === 'none' ? '' : themeUrl + k + '.jpg';",
  "return k === 'none' ? '' : parent.DEMO.img('img/themes/' + k + '.jpg');", 'admin.js (portada)');

const sprite = read(path.join(ROOT, 'Views/Shared/_Sprite.cshtml'));
if (sprite.includes('@')) throw new Error('_Sprite.cshtml tiene código Razor que el generador no conoce.');

const DATA = {
  ASSETS, FONTS, THEMES,
  CSS: { kiosk: read(W('css/kiosk.css')), public: read(W('css/public.css')), admin: read(W('css/admin.css')) },
  SPRITE: sprite, KIOSK_BODY: kioskBody, KIOSK_JS: kioskJs, ADMIN_JS: adminJs,
  FAVICON: b64(W('img/favicon.svg'), 'image/svg+xml'),
};

// Dentro de <script>: "</" se escribe "<\/" para no cerrar la etiqueta antes de tiempo
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
let html = read(path.join(__dirname, 'shell.html'));
html = patch(html, '/*@DATA@*/', 'window.DEMO_DATA = ' + safe(JSON.stringify(DATA)) + ';', 'shell.html');
html = patch(html, '/*@DEMO@*/', safe(read(path.join(__dirname, 'demo.js'))), 'shell.html');
html = patch(html, '@FAVICON@', DATA.FAVICON, 'shell.html');

const out = path.join(ROOT, 'docs', 'prototipo.html');
fs.writeFileSync(out, html);
console.log(`${path.relative(ROOT, out)} · ${(html.length / 1024 / 1024).toFixed(1)} MB · ${THEMES.length} temas · ${Object.keys(ASSETS).length} imágenes`);
