// Genera las ilustraciones de portada (wwwroot/img/themes/*.jpg) y sus miniaturas.
// Uso (desde esta carpeta, con Node y Playwright instalados):  node render.js [bim,fachadas,…]
// Las miniaturas (thumbs/) se hacen después con ImageMagick:  magick X.jpg -resize 320x200 -quality 82 -strip thumbs/X.jpg
const { chromium } = require('playwright');
const path = require('path');
const out = path.join(__dirname, '..', '..', 'wwwroot', 'img', 'themes') + path.sep;
const keys = (process.argv[2] || 'bim,parametrico,visualizacion,fachadas,energia,sostenibilidad,madera,estructuras,obra,interiorismo,paisaje,urbanismo,general').split(',');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  for (const k of keys) {
    await p.goto('file://' + path.join(__dirname, 'index.html') + '#' + k); await p.reload();
    await p.screenshot({ path: out + k + '.jpg', type: 'jpeg', quality: 88 });
    console.log(k);
  }
  await b.close();
})();
