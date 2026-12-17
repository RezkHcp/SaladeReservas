/* HCP · Formaciones — panel de gestión: imágenes y vista previa de la tarjeta de la tablet. */
(() => {
  'use strict';
  const form = document.getElementById('editForm');
  if (!form) return;

  const $ = id => document.getElementById(id);
  const pv = $('pv');
  const known = JSON.parse(pv.dataset.known || '{}');
  const field = name => form.querySelector(`[data-pv="${name}"]`);
  const key = s => (s || '').trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const initial = { cover: $('pvCover').getAttribute('src') || '', logo: $('pvLogo').getAttribute('src') || '' };

  /* ---------- Tema de portada (misma regla que el servidor: Services/Themes.cs) ---------- */
  const themeWords = JSON.parse(pv.dataset.themes || '{}');
  const themeUrl = pv.dataset.themeUrl || '';
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const count = (text, w) => (text.match(new RegExp('(?<![\\p{L}\\p{N}])' + esc(w), 'gu')) || []).length;
  function detect() {
    const t = ' ' + key(field('title').value) + ' ', d = ' ' + key(field('desc').value) + ' ';
    let best = 'general', bestScore = 1;   // mínimo: una palabra en el título o dos en la descripción
    for (const [k, words] of Object.entries(themeWords)) {
      const score = words.reduce((n, w) => n + 2 * count(t, w) + count(d, w), 0);
      if (score > bestScore) { best = k; bestScore = score; }
    }
    return best;
  }
  const labelOf = k => { const r = form.querySelector(`input[name="Theme"][value="${k}"]`); return r ? r.closest('label').title : k; };
  function themeCover() {
    const r = form.querySelector('input[name="Theme"]:checked');
    const auto = detect();
    $('thAutoImg').src = themeUrl + 'thumbs/' + auto + '.jpg';
    $('thAutoName').textContent = labelOf(auto);
    const k = r && r.value ? r.value : auto;
    return k === 'none' ? '' : themeUrl + k + '.jpg';
  }
  const chosen = { cover: null, logo: null };   // URL local de la imagen elegida (aún sin subir)

  /* ---------- Vista previa ---------- */
  function fmtDate() {
    const d = field('date').value, s = field('start').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 'Día · hora';
    const [y, m, dd] = d.split('-').map(Number);
    const txt = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(y, m - 1, dd))).replace(/\./g, '');
    return txt + (s ? ' · ' + s : '');
  }

  function render() {
    $('pvTitle').textContent = field('title').value.trim() || 'Título de la formación';
    $('pvCompany').textContent = field('company').value.trim() || 'Empresa organizadora';
    $('pvDate').textContent = fmtDate();

    const rmCover = form.querySelector('[data-remove="cover"]');
    const own = chosen.cover || (rmCover && rmCover.checked ? '' : initial.cover);   // foto propia
    const illustration = themeCover();
    const cover = own || illustration;
    form.querySelector('.themes').classList.toggle('overridden', !!own);
    const ci = $('pvCover');
    if (cover) { ci.src = cover; ci.hidden = false; } else { ci.removeAttribute('src'); ci.hidden = true; }

    const rmLogo = form.querySelector('[data-remove="logo"]');
    let logo = chosen.logo || (rmLogo && rmLogo.checked ? '' : initial.logo);
    if (!logo && !(rmLogo && rmLogo.checked)) logo = known[key(field('company').value)] || '';  // logo ya guardado de esa empresa
    $('pvLogo').src = logo || '';
    $('pvLogoBox').hidden = !logo;
  }
  /* ---------- Web de la empresa: se propone la ya guardada para esa empresa ---------- */
  const web = field('web'), webs = JSON.parse(web.dataset.webs || '{}');
  let webAuto = !web.value;
  web.addEventListener('input', () => { webAuto = !web.value; });
  field('company').addEventListener('input', () => {
    if (!webAuto) return;
    web.value = webs[key(field('company').value)] || '';
  });

  form.addEventListener('input', render);
  form.addEventListener('change', render);

  /* ---------- Reducción de imágenes antes de subir ----------
     Una foto de móvil o cámara (5–15 MB) se reduce a 1920 px de lado (portada) o 800 px (logo):
     la tablet carga más rápido y el servidor ocupa menos. Si el navegador no puede, se sube tal cual. */
  const LIMITS = { cover: { max: 1920, type: 'image/jpeg', q: .85 }, logo: { max: 800, type: 'image/png', q: 1 } };

  async function shrink(file, kind) {
    const lim = LIMITS[kind];
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, lim.max / Math.max(bmp.width, bmp.height));
    // Logo JPEG sin transparencia: se deja en JPEG (más ligero)
    const type = kind === 'logo' && file.type === 'image/jpeg' ? 'image/jpeg' : lim.type;
    if (scale === 1 && file.type === type && file.size < 1.5 * 1024 * 1024) { bmp.close && bmp.close(); return file; }
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d');
    if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    const blob = await new Promise(res => c.toBlob(res, type, lim.q));
    if (!blob) return file;
    const ext = type === 'image/png' ? '.png' : '.jpg';
    return new File([blob], (file.name.replace(/\.[^.]+$/, '') || kind) + ext, { type });
  }

  form.querySelectorAll('input[type=file][data-kind]').forEach(input => {
    input.addEventListener('change', async () => {
      const kind = input.dataset.kind, f = input.files && input.files[0];
      if (chosen[kind]) URL.revokeObjectURL(chosen[kind]);
      chosen[kind] = null;
      if (!f) { render(); return; }
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
        alert('La imagen debe ser JPG, PNG o WebP.');
        input.value = ''; render(); return;
      }
      let out = f;
      try {
        out = await shrink(f, kind);
        if (out !== f) { const dt = new DataTransfer(); dt.items.add(out); input.files = dt.files; }
      } catch (e) { /* se sube el original */ }
      chosen[kind] = URL.createObjectURL(out);
      const rm = form.querySelector(`[data-remove="${kind}"]`); if (rm) rm.checked = false;
      render();
    });
  });

  // Evita el doble envío (subida lenta de imágenes)
  form.addEventListener('submit', () => {
    const b = form.querySelector('button[type=submit]');
    setTimeout(() => { b.disabled = true; b.firstChild.textContent = 'Guardando… '; }, 0);
  });

  render();
})();
