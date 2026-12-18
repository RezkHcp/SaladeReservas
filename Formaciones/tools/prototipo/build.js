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
// Sin QR en el prototipo: queda un contenedor vacío (kiosk.js solo lo oculta)
kioskBody = patch(kioskBody, kioskBody.match(/<div id="shWeb"[\s\S]*?<\/div>/)[0], '<div id="shWeb" hidden></div>', 'la vista de la tablet (QR)');
if (/@[A-Za-z(]/.test(kioskBody.replace(/[\w.-]+@[\w.-]+\.\w+/g, ''))) throw new Error('La vista de la tablet tiene código Razor que el generador no conoce.');

let kioskJs = read(W('js/kiosk.js'));
kioskJs = patch(kioskJs, "const media = p => p ? CFG.base + p : '';", "const media = p => p ? window.DEMO_IMG(p) : '';", 'kiosk.js (imágenes)');
// El prototipo no muestra códigos QR: el bloque de la web de la empresa queda siempre oculto
const webBlock = kioskJs.match(/ *\/\/ Web de la empresa:[^\n]*\n *\$\('shWeb'\)\.hidden = !t\.website;\n *if \(t\.website\) \{[\s\S]*?\n *\}\n/);
if (!webBlock) throw new Error('No se puede adaptar kiosk.js (QR): no se encuentra el bloque de la web de la empresa.');
kioskJs = patch(kioskJs, webBlock[0], "    $('shWeb').hidden = true;\n", 'kiosk.js (QR)');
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
