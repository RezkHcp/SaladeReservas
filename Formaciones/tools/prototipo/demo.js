/* HCP · Formaciones — prototipo sin servidor.
   Reproduce las reglas de la app (Services/TrainingService.cs) con datos inventados guardados en el navegador.
   La tablet usa kiosk.js real; la página web y el panel se dibujan con el mismo HTML que las vistas Razor. */
(() => {
  'use strict';
  const D = window.DEMO_DATA;
  const $ = id => document.getElementById(id);

  const ROOM = 'Sala de formación';
  const ROOT = 'https://servidor/formaciones';
  const USER = 'OFICINA\\gestion.formacion';
  const STORE = 'hcp-formaciones-prototipo-v1';

  /* =========================================================
     Utilidades
     ========================================================= */
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const toMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
  const at = (date, hm) => { const d = parseD(date); d.setHours(0, toMin(hm), 0, 0); return d.getTime(); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cleanName = s => String(s || '').trim().replace(/\s+/g, ' ');
  const key = s => cleanName(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const fonts = css => css.replace(/url\("\.\.\/fonts\/([^"]+)"\)/g, (m, f) => D.FONTS[f] ? `url("${D.FONTS[f]}")` : m);
  const sprite = D.SPRITE;

  const intl = (s, o) => new Intl.DateTimeFormat('es-ES', o).format(parseD(s));
  const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
  /** Mismos textos que Services/Fmt.cs */
  const Fmt = {
    day: s => `${intl(s, { weekday: 'short' })} ${parseD(s).getDate()} ${intl(s, { month: 'short' })} ${parseD(s).getFullYear()}`.replace(/\./g, ''),
    longDay: s => capFirst(intl(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
    dayMonth: s => intl(s, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''),
    parts: s => [String(parseD(s).getDate()), intl(s, { month: 'short' }).replace('.', ''), intl(s, { weekday: 'long' })],
    duration: (a, b) => { const m = toMin(b) - toMin(a); if (m <= 0) return ''; return m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`; },
    host: u => { try { const h = new URL(u).host; return h.startsWith('www.') ? h.slice(4) : h; } catch { return u || ''; } },
    state: t => t.state === 'past' ? 'Finalizada' : t.state === 'live' ? 'En curso' : t.taken >= t.capacity ? 'Completa' : !t.canRegister ? 'Inscripción cerrada' : 'Abierta',
    stamp: ms => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; },
  };

  /* =========================================================
     Temas de portada (Services/Themes.cs)
     ========================================================= */
  const THEMES = D.THEMES;
  const rxEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const count = (text, w) => (text.match(new RegExp('(?<![\\p{L}\\p{N}])' + rxEsc(w), 'gu')) || []).length;
  function detect(title, desc) {
    const t = ' ' + key(title) + ' ', d = ' ' + key(desc) + ' ';
    let best = 'general', bestScore = 1;
    for (const th of THEMES) {
      const s = th.words.reduce((n, w) => n + 2 * count(t, w) + count(d, w), 0);
      if (s > bestScore) { best = th.key; bestScore = s; }
    }
    return best;
  }
  const validTheme = k => k === 'none' || THEMES.some(t => t.key === k);
  const themeLabel = k => k === 'none' ? 'Sin imagen (color de la marca)' : (THEMES.find(t => t.key === k) || {}).label || k;
  function coverOf(t) {
    if (t.cover) return t.cover;
    const k = validTheme(t.theme) ? t.theme : detect(t.title, t.description);
    return k === 'none' ? null : `img/themes/${k}.jpg`;
  }

  /* =========================================================
     Imágenes y QR
     ========================================================= */
  const img = p => !p ? '' : /^(data|blob):/.test(p) ? p : (D.ASSETS[p] || '');
  const qrCache = {};
  function qr(text) {
    if (qrCache[text]) return qrCache[text];
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 4, cell = 10;
    const c = document.createElement('canvas'); c.width = c.height = (n + 2 * m) * cell;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + m) * cell, (r + m) * cell, cell, cell);
    return (qrCache[text] = c.toDataURL('image/png'));
  }
  function download(name, href) {
    const a = document.createElement('a'); a.href = href; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  const downloadText = (name, mime, text) => {
    const u = URL.createObjectURL(new Blob([text], { type: mime }));
    download(name, u); setTimeout(() => URL.revokeObjectURL(u), 5000);
  };

  let toastTimer = null;
  function toast(html) {
    const t = $('toast'); t.innerHTML = html; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4200);
  }
  const extLink = url => toast(`En la app real se abre <b>${esc(Fmt.host(url))}</b> en otra pestaña. En el prototipo las webs de las empresas son inventadas.`);

  /* =========================================================
     Datos de ejemplo (empresas ficticias, fechas relativas a hoy)
     ========================================================= */
  function seed() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const Day = n => { const d = new Date(today); d.setDate(d.getDate() + n); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); return ymd(d); };
    const webs = {
      'Lumen BIM Lab': 'https://www.lumenbim.example', 'Norte Ingeniería': 'https://norte-ingenieria.example',
      'Atlas Paisaje': 'https://atlaspaisaje.example', 'Madera Viva': 'https://maderaviva.example',
      'Trama Interiores': 'https://tramainteriores.example', 'Obra Clara': 'https://obraclara.example',
    };
    const mail = n => key(n).replace(/ /g, '.') + '@ejemplo.com';
    let k = 0;
    const T = (day, start, end, title, company, logo, capacity, description, people, extra) => {
      const date = Day(day), first = at(date, start);
      const t = Object.assign({
        id: rid(), title, company, description, date, start, end, capacity, location: ROOM,
        logo: logo ? 'media/' + logo : '', cover: '', theme: '', website: webs[company] || '', published: true,
        updated: Math.min(Date.now(), first) - 86400000 * 6, updatedBy: 'ejemplo',
      }, extra || {});
      // Inscripciones repartidas en los días anteriores, de la tablet, del enlace o del panel
      t.regs = (people || []).map((p, i) => ({
        id: rid(), name: p, email: mail(p), source: ['tablet', 'web', 'tablet', 'admin'][(i + k) % 4],
        created: Math.min(Date.now(), first) - 3600000 * (5 + 19 * (people.length - i)),
      }));
      k++;
      return t;
    };
    const staff = ['Ana Ruiz', 'Pablo Martín', 'Elena Vidal', 'Jorge Sanz', 'Iván López', 'Sara Molina', 'Carlos Gil', 'Marta Díaz', 'Raúl Navarro',
      'Clara Romero', 'Hugo Castro', 'Nuria Santos', 'Lucía Pérez', 'Daniel Ortega', 'Óscar Medina', 'Paula Iglesias', 'Alberto Vega', 'Irene Cano',
      'Marina Rubio', 'Adrián Molina', 'Beatriz Lozano', 'Tomás Herrera'];
    const some = (from, n) => Array.from({ length: n }, (_, i) => staff[(from + i * 5) % staff.length]).filter((v, i, a) => a.indexOf(v) === i);

    const list = [
      T(-26, '16:00', '18:00', 'Twinmotion: render y recorridos virtuales', 'Lumen BIM Lab', 'logo-lumen.png', 16,
        'Del modelo de Revit a imágenes y vídeos para concurso: materiales, luz, vegetación y recorridos en realidad virtual.', some(3, 14)),
      T(-12, '10:00', '12:00', 'Introducción a la metodología BIM', 'Lumen BIM Lab', 'logo-lumen.png', 16,
        'Conceptos básicos de BIM, niveles de desarrollo (LOD) y flujo de trabajo colaborativo entre disciplinas.',
        ['Ana Ruiz', 'Pablo Martín', 'Elena Vidal', 'Jorge Sanz', 'Beatriz Lozano', 'Tomás Herrera']),
      T(-4, '16:00', '17:30', 'Comunicar el proyecto al cliente', 'Relato Estudio', '', 20,
        'Cómo presentar un proyecto: estructura del relato, soporte gráfico y gestión de preguntas.', ['Lucía Pérez', 'Daniel Ortega', 'Marina Rubio']),
      T(0, '09:30', '11:30', 'Revit avanzado: familias paramétricas', 'Lumen BIM Lab', 'logo-lumen.png', 14,
        'Creación de familias paramétricas, parámetros compartidos y fórmulas. Buenas prácticas para la biblioteca de la oficina.',
        ['Ana Ruiz', 'Iván López', 'Sara Molina', 'Carlos Gil', 'Marta Díaz', 'Raúl Navarro', 'Clara Romero', 'Hugo Castro', 'Nuria Santos']),
      T(0, '16:30', '18:00', 'Iluminación natural en oficinas', 'Trama Interiores', '', 15,
        'Estrategias de luz natural y artificial en espacios de trabajo: deslumbramiento, confort visual y acabados.', some(6, 11)),
      T(2, '12:00', '14:00', 'Código Técnico: DB-HE 2026', 'Norte Ingeniería', 'logo-norte.png', 20,
        'Novedades del Documento Básico de Ahorro de Energía y su aplicación en proyecto de edificación residencial.',
        ['Jorge Sanz', 'Elena Vidal', 'Óscar Medina', 'Paula Iglesias', 'Alberto Vega', 'Irene Cano']),
      T(5, '10:00', '13:00', 'Paisaje y gestión del agua', 'Atlas Paisaje', 'logo-atlas.png', 18,
        'Sistemas urbanos de drenaje sostenible (SUDS), especies de bajo consumo hídrico y casos de proyecto.', ['Lucía Pérez', 'Marina Rubio', 'Adrián Molina']),
      T(8, '15:30', '17:30', 'Rhino + Grasshopper para fachadas', 'Estudio Cierzo', 'logo-cierzo.png', 12,
        'Modelado paramétrico de fachadas: lamas, celosías y optimización de soleamiento.', some(0, 12)),
      T(12, '09:00', '11:00', 'Estructuras de madera contralaminada (CLT)', 'Madera Viva', 'logo-madera.png', 20,
        'Predimensionado, uniones y comportamiento frente al fuego de estructuras CLT en edificación en altura.', ['Óscar Medina', 'Alberto Vega']),
      T(16, '11:00', '12:30', 'Certificaciones LEED, BREEAM y VERDE', 'Norte Ingeniería', 'logo-norte.png', 24,
        'Comparativa de sistemas de certificación, créditos clave y cómo integrarlos desde el anteproyecto.', some(9, 4)),
      T(22, '10:00', '12:00', 'Urbanismo táctico y espacio público', 'Plaza Común', 'logo-plaza.png', 18,
        'Estrategias de intervención rápida y de bajo coste en el espacio público. Ejemplos nacionales e internacionales.', []),
      T(29, '09:30', '13:30', 'Dirección de obra y planificación con Presto', 'Obra Clara', '', 16,
        'Mediciones, presupuesto y planificación de obra. Control de certificaciones y desviaciones con casos reales.', some(4, 3)),
      T(36, '15:00', '17:00', 'Hormigón visto: acabados y patologías', 'Norte Ingeniería', 'logo-norte.png', 20,
        'Encofrados, desencofrantes y curado. Cómo evitar coqueras y manchas, y cómo repararlas.', [], { published: false }),
    ];
    db = { version: 1, seededOn: ymd(new Date()), dirty: false, trainings: list };
    persist();
  }

  /* =========================================================
     Almacén (localStorage) y reglas de negocio
     ========================================================= */
  let db = null, memoryOnly = false;
  function load() {
    try { db = JSON.parse(localStorage.getItem(STORE)); } catch { db = null; memoryOnly = true; }
    // Sin cambios propios: los ejemplos se vuelven a generar cada día para que las fechas sigan siendo actuales
    if (!db || !Array.isArray(db.trainings) || (!db.dirty && db.seededOn !== ymd(new Date()))) seed();
  }
  function persist() {
    if (memoryOnly) return;
    try { localStorage.setItem(STORE, JSON.stringify(db)); }
    catch (e) { toast('El navegador no tiene más espacio para el prototipo: prueba con una imagen más pequeña.'); }
  }
  function commit() { db.version++; db.dirty = true; persist(); }
  const byId = id => db.trainings.find(t => t.id === id);
  const ordered = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));

  function dto(t, now = Date.now()) {
    const s = at(t.date, t.start), e = at(t.date, t.end), taken = t.regs.length;
    return {
      id: t.id, title: t.title, description: t.description, company: t.company, website: t.website || null,
      location: t.location || ROOM, cover: coverOf(t), logo: t.logo || null, date: t.date, start: t.start, end: t.end,
      capacity: t.capacity, taken, state: e <= now ? 'past' : s <= now ? 'live' : 'upcoming',
      canRegister: t.published && now < s && taken < t.capacity,
      canCancel: t.published && now < s && taken > 0,
    };
  }

  function feed() {
    const from = new Date(); from.setDate(from.getDate() - 30);
    const f = ymd(from), now = Date.now();
    return {
      version: 'prototipo', dataVersion: db.version, nowMs: now, utcOffsetMinutes: -new Date().getTimezoneOffset(), today: ymd(new Date()),
      items: ordered(db.trainings.filter(t => t.published && t.date >= f)).map(t => dto(t, now)),
    };
  }

  function validatePerson(name, email) {
    if (name.length < 3 || name.length > 80 || !/\p{L}/u.test(name)) return 'Escribe tu nombre y apellidos.';
    if (!email.length) return 'Escribe tu correo electrónico.';
    if (email.length > 120 || !/^[^\s@"(),:;<>[\]\\]+@[^\s@"(),:;<>[\]\\.][^\s@"(),:;<>[\]\\]*\.[^\s@"(),:;<>[\]\\.]{2,}$/.test(email)) return 'El correo electrónico no es válido.';
    return null;
  }

  function register(id, nameIn, emailIn, source) {
    const name = cleanName(nameIn), email = String(emailIn || '').trim().toLowerCase();
    const err = validatePerson(name, email);
    if (err) return { success: false, message: err };
    const t = byId(id);
    if (!t || (!t.published && source !== 'admin')) return { success: false, message: 'Esta formación ya no está disponible.' };
    const d = dto(t);
    if (source !== 'admin' && !d.canRegister)
      return { success: false, message: d.taken >= t.capacity ? 'No quedan plazas libres en esta formación.' : 'Las inscripciones para esta formación están cerradas.', training: d };
    if (t.regs.some(r => r.email === email)) return { success: false, message: `El correo ${email} ya tiene plaza reservada en esta formación.`, training: d };
    if (t.regs.some(r => key(r.name) === key(name))) return { success: false, message: `${name} ya tiene plaza reservada en esta formación.`, training: d };
    t.regs.push({ id: rid(), name, email, source, created: Date.now() });
    commit();
    return { success: true, message: 'Plaza reservada.', training: dto(t) };
  }

  function cancel(id, emailIn) {
    const email = String(emailIn || '').trim().toLowerCase();
    if (!email || email.length > 120 || !email.includes('@')) return { success: false, message: 'Escribe el correo con el que reservaste.' };
    const t = byId(id);
    if (!t || !t.published) return { success: false, message: 'Esta formación ya no está disponible.' };
    if (at(t.date, t.start) <= Date.now()) return { success: false, message: 'La formación ya ha empezado: la reserva ya no se puede cancelar.', training: dto(t) };
    const r = t.regs.find(x => x.email === email);
    if (!r) return { success: false, message: 'No hay ninguna reserva con ese correo en esta formación.', training: dto(t) };
    t.regs.splice(t.regs.indexOf(r), 1);
    commit();
    return { success: true, message: r.name, training: dto(t) };
  }

  const shareUrl = id => `${ROOT}/f/${id}`;

  /* =========================================================
     Marcos (tablet 1280 × 800, navegador 1440 de ancho) y pestañas
     ========================================================= */
  const views = {
    tablet: { frame: $('fTablet'), screen: $('sTablet'), w: 1280, h: 800 },
    web: { frame: $('fWeb'), screen: $('sWeb'), w: 1440 },
    admin: { frame: $('fAdmin'), screen: $('sAdmin'), w: 1440 },
  };
  function fit() {
    const st = $('stage').getBoundingClientRect();
    const availW = st.width - 44, availH = st.height - 44;
    // Tablet: se escala entera dentro del marco
    const t = views.tablet, bezel = 46;
    const s = Math.min(1, (availW - bezel) / t.w, (availH - bezel) / t.h);
    Object.assign(t.screen.style, { width: t.w * s + 'px', height: t.h * s + 'px' });
    Object.assign(t.frame.style, { width: t.w + 'px', height: t.h + 'px', transform: `scale(${s})` });
    // Navegador: ventana de escritorio de 1440 px de ancho
    for (const k of ['web', 'admin']) {
      const v = views[k], box = $(k === 'web' ? 'bWeb' : 'bAdmin');
      const bw = Math.min(availW, 1480), sc = Math.min(1, bw / v.w);
      box.style.width = bw + 'px'; box.style.height = availH + 'px';
      const sh = availH - 44;
      Object.assign(v.screen.style, { width: '100%', height: sh + 'px' });
      Object.assign(v.frame.style, { width: (bw - 2) / sc + 'px', height: sh / sc + 'px', transform: `scale(${sc})` });
    }
  }
  new ResizeObserver(fit).observe($('stage'));

  const HELP = {
    tablet: ['Desliza las tarjetas con el ratón o usa las flechas y los puntos',
      'Pulsa «Reservar plaza» y escribe con el teclado de la pantalla',
      '«Cancelar mi plaza» pide el mismo correo con el que reservaste',
      'El QR de la web de la empresa aparece al reservar'],
    web: ['Es la página que se abre con el enlace del correo o del QR del panel',
      'Reserva o cancela una plaza: se ve al momento en la tablet y en el panel',
      '«Añadir al calendario» descarga el evento para Outlook',
      'Cambia de formación con «Abrir otra»'],
    admin: ['«Nueva formación»: la portada se elige sola según el título',
      'Abre una formación para ver los inscritos, copiar el enlace o el QR',
      'Prueba «Duplicar», «Exportar CSV» o quitar una inscripción',
      '«Visible en la tablet» oculta o muestra la formación'],
  };

  let tab = 'tablet';
  function go(name, opts) {
    tab = name;
    try { localStorage.setItem(STORE + '.tab', name); } catch { }
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + name));
    $('help').innerHTML = HELP[name].map(h => `<li>${esc(h)}</li>`).join('');
    if (name === 'web') {
      if (opts && opts.id) Object.assign(web, { id: opts.id, mode: '', name: '', email: '', error: null });
      renderWeb(true);
    }
    if (name === 'admin') { if (opts && opts.route) route = opts.route; renderAdmin(true); }
    views[name].frame.contentWindow && views[name].frame.contentWindow.focus();
  }

  function blankDoc(frame, css) {
    return new Promise(res => {
      frame.addEventListener('load', () => res(frame.contentWindow), { once: true });
      frame.srcdoc = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>${fonts(css)}</style></head><body></body></html>`;
    });
  }

  /* =========================================================
     01 · Tablet: vista real con kiosk.js; la API se atiende aquí
     ========================================================= */
  function bootTablet() {
    const cfg = { base: '', title: 'Formaciones', refreshMs: 2000, idleMs: 60000, autoplayMs: 10000, room: ROOM };
    const shim = `
      window.DEMO_IMG = p => parent.DEMO.img(p);
      window.DEMO_QR = u => parent.DEMO.qr(u);
      window.fetch = async (url, opt) => {
        opt = opt || {};
        const D = parent.DEMO, u = String(url);
        const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
        if (u === 'api/trainings') return json(D.feed());
        if (u === 'api/token') return json({ token: 'prototipo' });
        const m = u.match(/^api\\/trainings\\/([^/]+)\\/(register|cancel)$/);
        if (m) {
          const b = JSON.parse(opt.body || '{}'), id = decodeURIComponent(m[1]);
          const r = m[2] === 'register' ? D.register(id, b.name, b.email, 'tablet') : D.cancel(id, b.email);
          await new Promise(res => setTimeout(res, r.success ? 250 : m[2] === 'cancel' ? 600 : 250));
          return json(r, r.success ? 200 : 409);
        }
        return json({}, 404);
      };`;
    const doc = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Formaciones · HCP</title><style>${fonts(D.CSS.kiosk)}</style></head>
<body>${sprite}${D.KIOSK_BODY}
<script>window.FORM_CFG = ${JSON.stringify(cfg)};<\/script>
<script>${shim}<\/script>
<script>${D.KIOSK_JS}<\/script>
</body></html>`;
    views.tablet.frame.srcdoc = doc;
  }

  /* =========================================================
     02 · Página de la formación (Views/Public/Page.cshtml)
     ========================================================= */
  const web = { id: null, mode: '', name: '', email: '', error: null };
  let webWin = null;

  function webPicker() {
    const sel = $('webPick'), now = Date.now();
    const list = ordered(db.trainings.filter(t => t.published)).map(t => dto(t, now));
    sel.innerHTML = list.map(t => `<option value="${t.id}"${t.id === web.id ? ' selected' : ''}>${esc(Fmt.day(t.date))} · ${esc(t.title)}${t.state === 'past' ? ' (realizada)' : ''}</option>`).join('');
    if (!list.some(t => t.id === web.id)) sel.insertAdjacentHTML('afterbegin', '<option selected disabled>Formación no disponible</option>');
  }

  function icsFor(t) {
    const utc = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const ics = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const link = shareUrl(t.id);
    const desc = `Organiza: ${t.company}\n\n${t.description}\n\n${link}`.trim();
    const fold = line => { let out = '', n = 0; for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (n + b > 75) { out += '\r\n '; n = 1; } out += ch; n += b; } return out; };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HCP//Formaciones//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      `UID:${t.id}@formaciones`, `DTSTAMP:${utc(Date.now())}`, `DTSTART:${utc(at(t.date, t.start))}`, `DTEND:${utc(at(t.date, t.end))}`,
      `SUMMARY:${ics(t.title)}`, `LOCATION:${ics(t.location || ROOM)}`, `DESCRIPTION:${ics(desc)}`, `URL:${link}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(t.title)}`, 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR']
      .map(fold).join('\r\n') + '\r\n';
  }

  function webPage(t) {
    const [day, month, weekday] = Fmt.parts(t.date);
    const free = Math.max(0, t.capacity - t.taken);
    const tone = ['violet', 'pink', 'graphite'][[...t.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 3];
    const when = `${Fmt.dayMonth(t.date)} a las ${t.start}`;
    const ext = (cls, inner) => `<a${cls ? ` class="${cls}"` : ''} href="${esc(t.website)}" data-ext target="_blank" rel="noopener noreferrer">${inner}</a>`;
    let badge, kind;
    if (t.state === 'past') { badge = 'Finalizada'; kind = 'off'; }
    else if (t.state === 'live') { badge = 'En curso'; kind = 'live'; }
    else if (free === 0) { badge = 'Completa'; kind = 'off'; }
    else if (!t.canRegister) { badge = 'Inscripción cerrada'; kind = 'off'; }
    else { badge = free === 1 ? 'Queda 1 plaza' : `${free} plazas libres`; kind = free <= 3 ? 'few' : 'open'; }

    const plate = !t.logo ? '' : t.website
      ? `<a class="p-plate" href="${esc(t.website)}" data-ext target="_blank" rel="noopener noreferrer" title="Web de ${esc(t.company)}"><img src="${img(t.logo)}" alt="${esc(t.company)}" /></a>`
      : `<span class="p-plate"><img src="${img(t.logo)}" alt="${esc(t.company)}" /></span>`;
    const err = web.error ? `<p class="p-error" role="alert">${esc(web.error)}</p>` : '';
    const asideCancel = t.canCancel ? `<p class="p-aside">¿Ya tienes plaza y no puedes venir? <a href="#" data-mode="cancel">Cancelar mi reserva</a></p>` : '';

    let act;
    if (web.mode === 'booked') {
      act = `<div class="p-done"><svg class="p-plus"><use href="#hcp-plus"/></svg><h2 class="p-h2">Plaza reservada</h2>
        <p>${esc(web.name)}, te esperamos el ${esc(when)} en ${esc(t.location)}.</p>
        <a class="p-btn dark" href="#" data-ics><svg><use href="#i-cal"/></svg>Añadir a mi calendario</a></div>`;
    } else if (web.mode === 'cancelled') {
      act = `<div class="p-done cancel"><svg class="p-plus"><use href="#hcp-plus"/></svg><h2 class="p-h2">Reserva cancelada</h2>
        <p>${esc(web.name)}, hemos liberado tu plaza para el ${esc(when)}.</p>
        <a class="p-link" href="#" data-mode="">Volver a la formación</a></div>`;
    } else if (web.mode === 'cancel') {
      act = `<h2 class="p-h2">Cancelar mi reserva</h2>` + (t.canCancel
        ? `<p class="p-intro">Escribe el correo con el que reservaste y liberaremos tu plaza para otra persona.</p>
          <form class="p-form" data-form="cancel" novalidate>
            <label class="p-field"><span>Correo con el que reservaste</span>
              <input name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required value="${esc(web.email)}" autofocus /></label>
            ${err}
            <div class="p-row"><button type="submit" class="p-btn violet">Cancelar reserva</button><a class="p-link" href="#" data-mode="">Volver</a></div>
          </form>`
        : `<p class="p-note">${t.state === 'upcoming' ? 'No hay reservas que cancelar en esta formación.' : 'La formación ya ha empezado: la reserva ya no se puede cancelar.'}</p>
          <a class="p-link" href="#" data-mode="">Volver</a>`);
    } else if (t.canRegister) {
      act = `<h2 class="p-h2">Reserva tu plaza</h2>
        <p class="p-intro">Solo necesitas tu nombre y tu correo. Si después no puedes venir, cancela aquí mismo o en la tablet de la sala.</p>
        <form class="p-form" data-form="book" novalidate>
          <label class="p-field"><span>Nombre y apellidos</span><input name="name" autocomplete="name" maxlength="80" required value="${esc(web.name)}" /></label>
          <label class="p-field"><span>Correo electrónico</span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required value="${esc(web.email)}" /></label>
          ${err}
          <div class="p-row"><button type="submit" class="p-btn lime"><svg class="p-plus"><use href="#hcp-plus"/></svg>Reservar plaza</button>
            <a class="p-link" href="#" data-ics>Añadir al calendario</a></div>
        </form>${asideCancel}`;
    } else {
      const note = t.state === 'past' ? 'Esta formación ya se realizó.' : t.state === 'live' ? 'La formación está en curso.'
        : free === 0 ? 'No quedan plazas libres. Si alguien cancela, la plaza volverá a estar disponible aquí.' : 'Las inscripciones para esta formación están cerradas.';
      act = `<p class="p-note">${note}</p>${err}${asideCancel}`;
    }

    return `<main class="p-main">
  <article class="p-card" data-tone="${tone}">
    <div class="p-media">
      ${t.cover ? `<img src="${img(t.cover)}" alt="" />` : `<svg class="p-plus big"><use href="#hcp-plus"/></svg>`}
      <div class="p-date" aria-label="${esc(Fmt.longDay(t.date))}"><span class="p-day">${day}</span><span class="p-month">${esc(month)}</span><span class="p-wd">${esc(weekday)}</span></div>
      ${plate}
    </div>
    <div class="p-body">
      <div class="p-eyebrow">Organiza · ${t.website ? ext('', esc(t.company)) : esc(t.company)}</div>
      <h1 class="p-h1">${esc(t.title)}</h1>
      <ul class="p-meta">
        <li><svg><use href="#i-cal"/></svg>${esc(Fmt.longDay(t.date))}</li>
        <li><svg><use href="#i-clock"/></svg>${t.start} – ${t.end} <span class="muted">· ${Fmt.duration(t.start, t.end)}</span></li>
        <li><svg><use href="#i-pin"/></svg>${esc(t.location)}</li>
        ${t.website ? `<li><svg><use href="#i-globe"/></svg>${ext('', `Web de ${esc(t.company)} <span class="muted">· ${esc(Fmt.host(t.website))} ↗</span>`)}</li>` : ''}
      </ul>
      <span class="p-badge ${kind}">${badge}</span>
      ${t.description ? `<p class="p-desc">${esc(t.description)}</p>` : ''}
    </div>
  </article>
  <section class="p-act" id="reserva">${act}</section>
</main>`;
  }

  function renderWeb(top) {
    if (!webWin) return;
    const doc = webWin.document, t0 = byId(web.id);
    const header = `<header class="p-top"><svg class="p-logo" role="img" aria-label="HCP"><use href="#hcp-logo"/></svg><span class="p-label">Formaciones</span></header>`;
    $('uWeb').innerHTML = `<span class="lock">🔒</span>${esc(shareUrl(web.id || ''))}${web.mode === 'cancel' ? '?accion=cancelar' : ''}`;
    webPicker();
    if (!t0 || !t0.published) {
      doc.title = 'Formación no disponible · Formaciones HCP';
      doc.body.innerHTML = sprite + header + `<main class="p-main p-missing"><svg class="p-plus"><use href="#hcp-plus"/></svg>
        <h1 class="p-h1">Esta formación no está disponible</h1>
        <p class="p-lead">Puede que se haya retirado o que el enlace no esté completo. Consulta las formaciones en la tablet de la sala.</p></main>`;
      return;
    }
    const t = dto(t0);
    doc.title = t.title + ' · Formaciones HCP';
    doc.body.innerHTML = sprite + header + webPage(t);
    if (top) webWin.scrollTo(0, 0);
    else doc.getElementById('reserva').scrollIntoView({ block: 'nearest' });
    const auto = doc.querySelector('[autofocus]'); if (auto) auto.focus();
  }

  function bindWeb(w) {
    const doc = w.document;
    doc.addEventListener('click', e => {
      const a = e.target.closest('a'); if (!a) return;
      if (a.hasAttribute('data-ext')) { e.preventDefault(); extLink(a.getAttribute('href')); return; }
      if (a.hasAttribute('data-ics')) { e.preventDefault(); const t = byId(web.id); if (t) downloadText(`formacion-${t.date}.ics`, 'text/calendar;charset=utf-8', icsFor(dto(t))); return; }
      if (a.hasAttribute('data-mode')) { e.preventDefault(); Object.assign(web, { mode: a.dataset.mode, name: '', email: '', error: null }); renderWeb(false); }
    });
    doc.addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      const name = f.elements.name ? f.elements.name.value : '', email = f.elements.email.value;
      if (f.dataset.form === 'book') {
        await sleep(250);
        const r = register(web.id, name, email, 'web');
        Object.assign(web, r.success ? { mode: 'booked', name: cleanName(name), email: '', error: null } : { mode: '', name, email, error: r.message });
      } else {
        const r = cancel(web.id, email);
        await sleep(r.success ? 250 : 600);
        Object.assign(web, r.success ? { mode: 'cancelled', name: r.message, email: '', error: null } : { mode: 'cancel', email, error: r.message });
      }
      renderWeb(false);
    });
  }

  /* =========================================================
     03 · Panel de gestión (Views/Admin/*.cshtml)
     ========================================================= */
  let adminWin = null, route = { page: 'list', past: false }, flash = null;

  function adminUrl() {
    const r = route;
    return r.page === 'list' ? `/admin${r.past ? '?show=past' : ''}` : r.page === 'detail' ? `/admin/${r.id}`
      : r.id ? `/admin/${r.id}/editar` : `/admin/nueva${r.copy ? '?copy=' + r.copy : ''}`;
  }

  function adminLayout(title, content) {
    adminWin.document.title = `${title} · Gestión · HCP Formaciones`;
    const fl = flash ? `<div class="flash ${flash.ok ? 'ok' : 'err'}">${esc(flash.text)}</div>` : '';
    flash = null;
    return sprite + `<header class="a-top">
    <a class="a-brand" href="#" data-go="list" aria-label="Inicio del panel de gestión"><svg class="a-logo" role="img" aria-label="HCP"><use href="#hcp-logo"/></svg></a>
    <div class="a-label"><span>Formaciones</span><span class="muted">Gestión</span></div>
    <nav class="a-nav"><a href="#" data-go="list">Formaciones</a><a href="#" data-act="export">Exportar inscritos</a><a href="#" data-act="tablet">Ver tablet</a>
      <span class="a-user" title="Usuario de Windows">${esc(USER)}</span></nav>
  </header>
  <main class="a-main">${fl}${content}</main>`;
  }

  function adminList(past) {
    const now = Date.now();
    let rows = ordered(db.trainings).map(t => ({ d: dto(t, now), pub: t.published })).filter(x => (x.d.state === 'past') === past);
    if (past) rows = rows.reverse();
    const body = rows.length === 0
      ? `<p class="empty">No hay formaciones ${past ? 'realizadas' : 'programadas'}. Crea la primera con «Nueva formación».</p>`
      : `<table class="list"><thead><tr><th></th><th>Día</th><th>Horario</th><th>Formación</th><th>Empresa</th><th class="num">Inscritos</th><th>Estado</th><th></th></tr></thead><tbody>
        ${rows.map(({ d: t, pub }) => `<tr>
          <td class="thumb-cell">${t.cover ? `<img class="thumb" src="${img(t.cover.startsWith('img/themes/') ? t.cover.replace('img/themes/', 'img/themes/thumbs/') : t.cover)}" alt="" />` : `<span class="thumb none"><svg class="plus"><use href="#hcp-plus"/></svg></span>`}</td>
          <td class="nowrap">${esc(Fmt.day(t.date))}</td>
          <td class="nowrap mono">${t.start}–${t.end}</td>
          <td><a class="title-link" href="#" data-go="detail" data-id="${t.id}">${esc(t.title)}</a><div class="sub">${t.location === ROOM ? '' : esc(t.location)}</div></td>
          <td><span class="company">${t.logo ? `<span class="org-logo sm"><img src="${img(t.logo)}" alt="" /></span>` : ''}<span>${esc(t.company)}</span></span></td>
          <td class="num mono">${t.taken} / ${t.capacity}</td>
          <td>${pub ? `<span class="tag">${Fmt.state(t)}</span>` : '<span class="tag off">Oculta</span>'}</td>
          <td class="actions nowrap"><a href="#" data-go="detail" data-id="${t.id}">Inscritos</a><a href="#" data-go="edit" data-id="${t.id}">Editar</a></td>
        </tr>`).join('')}</tbody></table>`;
    return adminLayout('Formaciones', `<div class="page-head"><div><div class="eyebrow">Calendario de formación</div>
      <h1 class="h1">${past ? 'Formaciones realizadas' : 'Próximas formaciones'}</h1></div>
      <a class="btn primary" href="#" data-go="new">Nueva formación <svg class="plus"><use href="#hcp-plus"/></svg></a></div>
      <nav class="tabs"><a class="${past ? '' : 'on'}" href="#" data-go="list">Próximas</a><a class="${past ? 'on' : ''}" href="#" data-go="past">Realizadas</a></nav>
      ${body}
      <p class="foot-note">Prototipo: los datos se guardan solo en este navegador. En la app real, en <code>App_Data/formaciones.json</code> (con copia <code>.bak</code> del último cambio).</p>`);
  }

  function mailtoFor(t, share) {
    const desc = t.description.length > 400 ? t.description.slice(0, 400).trimEnd() + '…' : t.description;
    const subject = `Formación: ${t.title} · ${Fmt.day(t.date)}`;
    const body = `${t.title}\nOrganiza: ${t.company}\n\n${Fmt.longDay(t.date)}, de ${t.start} a ${t.end}\n${t.location}\n\n`
      + (desc ? desc + '\n\n' : '') + `Reserva tu plaza aquí (nombre y correo):\n${share}\n`;
    return 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));
  }

  function adminDetail(id) {
    const t0 = byId(id);
    if (!t0) { route = { page: 'list', past: false }; return adminList(false); }
    const t = dto(t0), free = Math.max(0, t.capacity - t.taken), share = shareUrl(t.id);
    const regs = [...t0.regs].sort((a, b) => a.created - b.created);
    const src = s => s === 'admin' ? 'Administración' : s === 'web' ? 'Enlace' : 'Tablet';
    return adminLayout(t.title, `<div class="page-head"><div><div class="eyebrow"><a href="#" data-go="list">Formaciones</a> <span class="sep">/</span> Detalle</div>
      <h1 class="h1">${esc(t.title)}</h1></div>
      <div class="head-actions"><a class="btn" href="#" data-go="edit" data-id="${t.id}">Editar</a><a class="btn" href="#" data-go="new" data-copy="${t.id}" title="Crea una formación nueva con los mismos datos">Duplicar</a></div></div>
    <section class="summary has-media">
      <div class="sum-media">${t.cover ? `<img class="sum-cover" src="${img(t.cover)}" alt="Portada" />` : `<div class="sum-cover none"><svg class="plus"><use href="#hcp-plus"/></svg><span>Sin imagen</span></div>`}</div>
      <div class="sum-data">
        <div class="org">${t.logo ? `<span class="org-logo"><img src="${img(t.logo)}" alt="" /></span>` : ''}<div><div class="eyebrow muted">Organiza</div><div class="org-name">${esc(t.company)}</div></div></div>
        <dl>
          <div><dt>Día</dt><dd>${esc(Fmt.longDay(t.date))}</dd></div>
          <div><dt>Horario</dt><dd>${t.start} – ${t.end}</dd></div>
          <div><dt>Sala</dt><dd>${esc(t.location)}</dd></div>
          <div><dt>Web de la empresa</dt><dd>${t.website ? `<a href="${esc(t.website)}" data-ext target="_blank" rel="noopener noreferrer">${esc(Fmt.host(t.website))}</a>` : '<span>—</span>'}</dd></div>
          <div><dt>Plazas</dt><dd>${t.taken} / ${t.capacity} · ${free} libres</dd></div>
          <div><dt>Estado</dt><dd>${t0.published ? Fmt.state(t) : 'Oculta en la tablet'}</dd></div>
        </dl>
        ${t.description ? `<p class="desc">${esc(t.description)}</p>` : ''}
        <p class="hint">Último cambio: ${Fmt.stamp(t0.updated)}${t0.updatedBy ? ' · ' + esc(t0.updatedBy) : ''}</p>
      </div>
    </section>
    <section class="share"><div>
      <h2 class="h2">Compartir</h2>
      <p class="hint">Página de la formación para abrirla desde el ordenador (en la red de la oficina): se puede reservar o cancelar plaza (con nombre y correo, como en la tablet) y añadirla al calendario.
        ${t0.published ? '' : '<b>Ahora está oculta: el enlace no funcionará hasta que la marques como visible.</b>'}</p>
      <div class="share-link"><input id="shareUrl" value="${esc(share)}" readonly aria-label="Enlace de la formación" /><button type="button" class="btn" data-act="copy">Copiar enlace</button></div>
      <div class="share-actions"><a class="btn primary" href="${esc(mailtoFor(t, share))}" data-act="mail">Enviar por correo <svg class="plus"><use href="#hcp-plus"/></svg></a>
        <a class="btn" href="#" data-act="open-web" data-id="${t.id}">Abrir la página</a></div>
    </div>
    <div class="share-qr"><img src="${qr(share)}" alt="Código QR del enlace" /><a href="#" data-act="qr" data-id="${t.id}">Descargar QR</a></div></section>
    <div class="page-head small"><h2 class="h2">Inscritos <span class="count">${regs.length}</span></h2><a class="btn" href="#" data-act="export" data-id="${t.id}">Exportar CSV</a></div>
    ${regs.length === 0 ? '<p class="empty">Todavía no hay inscripciones.</p>' : `<table class="list"><thead><tr><th class="num">#</th><th>Nombre</th><th>Correo</th><th>Inscrito el</th><th>Origen</th><th></th></tr></thead><tbody>
      ${regs.map((r, i) => `<tr><td class="num mono">${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.email || '—')}</td><td class="mono nowrap">${Fmt.stamp(r.created)}</td><td>${src(r.source)}</td>
        <td class="actions"><form data-form="unreg" data-rid="${r.id}"><button type="submit" class="linklike danger">Quitar</button></form></td></tr>`).join('')}</tbody></table>`}
    <form class="inline-add" data-form="reg"><span class="eyebrow">Añadir inscripción</span>
      <input name="name" maxlength="80" placeholder="Nombre y apellidos" required /><input name="email" maxlength="120" type="email" placeholder="Correo electrónico" required />
      <button type="submit" class="btn">Añadir</button></form>
    <form class="danger-zone" data-form="delete"><button type="submit" class="btn danger">Eliminar formación</button>
      <span class="hint">Se borra con todas sus inscripciones. Para retirarla solo de la tablet, desmarca «Visible en la tablet».</span></form>`);
  }

  function companies() {
    const seen = new Map();
    for (const t of [...db.trainings].sort((a, b) => b.updated - a.updated)) {
      const k = key(t.company); if (!k) continue;
      const c = seen.get(k) || { company: t.company, logo: '', website: '' };
      if (!c.logo && t.logo) c.logo = t.logo;
      if (!c.website && t.website) c.website = t.website;
      seen.set(k, c);
    }
    return [...seen.entries()];
  }

  // Valores del formulario: nueva, duplicada, editada o devuelta con errores
  function formModel(r) {
    if (r.model) return r.model;
    if (r.id) { const t = byId(r.id); if (t) return Object.assign({}, t, { taken: t.regs.length }); }
    if (r.copy) { const t = byId(r.copy); if (t) return Object.assign({}, t, { id: '', date: '', taken: 0 }); }
    const d = new Date(); d.setDate(d.getDate() + 7);
    return { id: '', title: '', company: '', website: '', location: ROOM, date: ymd(d), start: '09:00', end: '10:00', capacity: 20, published: true, description: '', theme: '', cover: '', logo: '', taken: 0 };
  }

  function adminEdit(r) {
    const m = formModel(r), isNew = !m.id;
    const cs = companies();
    const known = JSON.stringify(Object.fromEntries(cs.filter(([, c]) => c.logo).map(([k, c]) => [k, img(c.logo)])));
    const webs = JSON.stringify(Object.fromEntries(cs.filter(([, c]) => c.website).map(([k, c]) => [k, c.website])));
    const words = JSON.stringify(Object.fromEntries(THEMES.map(t => [t.key, t.words])));
    const det = detect(m.title, m.description), theme = m.theme || '';
    const coverUrl = m.cover ? img(m.cover) : '', logoUrl = m.logo ? img(m.logo) : '';
    const errs = r.errors && r.errors.length ? `<div class="flash err"><ul>${r.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '';
    return adminLayout(isNew ? 'Nueva formación' : 'Editar formación', `<div class="page-head"><div>
      <div class="eyebrow"><a href="#" data-go="list">Formaciones</a> <span class="sep">/</span> ${isNew ? 'Nueva' : 'Editar'}</div>
      <h1 class="h1">${isNew ? 'Nueva formación' : esc(m.title)}</h1></div></div>
    <form class="form edit-form" id="editForm" novalidate>
      ${errs}
      <div class="edit-cols">
        <div class="grid">
          <label class="f span2"><span class="eyebrow">Título</span><input name="Title" maxlength="140" required placeholder="Ej. Revit avanzado: familias paramétricas" data-pv="title" value="${esc(m.title)}" /></label>
          <label class="f"><span class="eyebrow">Empresa organizadora</span><input name="Company" maxlength="80" required list="companyList" autocomplete="off" placeholder="Ej. Lumen BIM Lab" data-pv="company" value="${esc(m.company)}" />
            <datalist id="companyList">${cs.map(([, c]) => `<option value="${esc(c.company)}"></option>`).join('')}</datalist></label>
          <label class="f"><span class="eyebrow">Sala</span><input name="Location" maxlength="100" placeholder="${ROOM}" value="${esc(m.location)}" /></label>
          <label class="f span2"><span class="eyebrow">Web de la empresa (opcional)</span>
            <input name="Website" maxlength="200" inputmode="url" autocomplete="off" placeholder="https://www.empresa.com" data-pv="web" data-webs="${esc(webs)}" value="${esc(m.website)}" />
            <span class="hint">Se enlaza en la página para compartir y aparece como código QR en la tablet. Si la empresa ya tiene web guardada, se rellena sola.</span></label>
          <label class="f"><span class="eyebrow">Día</span><input name="Date" type="date" required data-pv="date" value="${esc(m.date)}" /></label>
          <div class="f two"><label><span class="eyebrow">Inicio</span><input name="Start" type="time" step="300" required data-pv="start" value="${esc(m.start)}" /></label>
            <label><span class="eyebrow">Fin</span><input name="End" type="time" step="300" required data-pv="end" value="${esc(m.end)}" /></label></div>
          <label class="f"><span class="eyebrow">Plazas</span><input name="Capacity" type="number" min="1" max="500" required value="${esc(m.capacity)}" />
            ${m.taken > 0 ? `<span class="hint">Inscritos ahora: ${m.taken}</span>` : ''}</label>
          <label class="f check self-end"><input name="Published" type="checkbox" ${m.published ? 'checked' : ''} /><span>Visible en la tablet</span></label>
          <label class="f span2"><span class="eyebrow">Descripción</span><textarea name="Description" rows="5" maxlength="1500" placeholder="Contenido, objetivos, a quién va dirigida…" data-pv="desc">${esc(m.description)}</textarea></label>
        </div>
        <aside class="images">
          <div class="eyebrow">Vista previa en la tablet</div>
          <div class="pv" id="pv" data-known="${esc(known)}" data-themes="${esc(words)}" data-theme-url="">
            <img class="pv-cover" id="pvCover" alt="" src="${coverUrl}" ${coverUrl ? '' : 'hidden'} />
            <svg class="pv-plus" aria-hidden="true"><use href="#hcp-plus"/></svg>
            <div class="pv-date" id="pvDate"></div>
            <div class="pv-body"><div class="pv-org"><span class="pv-logo" id="pvLogoBox" ${logoUrl ? '' : 'hidden'}><img id="pvLogo" alt="" src="${logoUrl}" /></span><span id="pvCompany"></span></div>
              <div class="pv-title" id="pvTitle"></div></div>
          </div>
          <fieldset class="img-field themes"><legend class="eyebrow">Portada</legend>
            <span class="hint">Se elige sola según el título y la descripción. Puedes fijar otra ilustración.</span>
            <div class="th-grid" role="radiogroup">
              <label class="th auto" title="Automática según el título"><input type="radio" name="Theme" value="" ${theme === '' ? 'checked' : ''} />
                <img id="thAutoImg" src="${img(`img/themes/thumbs/${det}.jpg`)}" alt="" /><span>Automática · <b id="thAutoName">${esc(themeLabel(det))}</b></span></label>
              ${THEMES.map(th => `<label class="th" title="${esc(th.label)}"><input type="radio" name="Theme" value="${th.key}" ${theme === th.key ? 'checked' : ''} />
                <img src="${img(`img/themes/thumbs/${th.key}.jpg`)}" alt="" /><span>${esc(th.label)}</span></label>`).join('')}
              <label class="th none" title="Sin imagen: color de la marca"><input type="radio" name="Theme" value="none" ${theme === 'none' ? 'checked' : ''} />
                <i><svg class="plus"><use href="#hcp-plus"/></svg></i><span>Sin imagen</span></label>
            </div></fieldset>
          <div class="img-field"><div class="img-head"><span class="eyebrow">Foto propia (opcional)</span>
              ${coverUrl ? '<label class="check-sm"><input name="RemoveCover" type="checkbox" data-remove="cover" /> Quitar</label>' : ''}</div>
            <input name="CoverFile" type="file" accept="image/jpeg,image/png,image/webp" data-kind="cover" />
            <span class="hint">Solo si quieres una foto concreta: sustituye a la ilustración. Horizontal, idealmente 1920 × 1200 px; se reduce sola antes de subirla.</span></div>
          <div class="img-field"><div class="img-head"><span class="eyebrow">Logo de la empresa</span>
              ${logoUrl ? '<label class="check-sm"><input name="RemoveLogo" type="checkbox" data-remove="logo" /> Quitar</label>' : ''}</div>
            <input name="LogoFile" type="file" accept="image/png,image/jpeg,image/webp" data-kind="logo" />
            <span class="hint">PNG con fondo transparente si es posible. Si la empresa ya tiene logo de otra formación, se usa ese.</span></div>
        </aside>
      </div>
      <div class="form-foot"><a class="btn" href="#" data-go="${isNew ? 'list' : 'detail'}" data-id="${esc(m.id)}">Cancelar</a>
        <button type="submit" class="btn primary">Guardar <svg class="plus"><use href="#hcp-plus"/></svg></button></div>
    </form>`);
  }

  function normalizeUrl(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (!s.includes('://')) s = 'https://' + s;
    try {
      const u = new URL(s);
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.hostname.startsWith('.') || u.hostname.endsWith('.') || u.username) return null;
      return u.href.replace(/\/$/, '');
    } catch { return null; }
  }
  const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });

  async function saveForm(form) {
    const v = n => (form.elements[n] ? String(form.elements[n].value) : '');
    const checked = n => !!(form.elements[n] && form.elements[n].checked);
    const prev = route.id ? byId(route.id) : null;
    const copy = !prev && route.copy ? byId(route.copy) : null;
    const theme = (form.querySelector('input[name="Theme"]:checked') || {}).value || '';
    const m = {
      id: prev ? prev.id : '', title: v('Title').trim(), company: cleanName(v('Company')), website: v('Website').trim(), location: v('Location').trim(),
      date: v('Date'), start: v('Start'), end: v('End'), capacity: Number(v('Capacity')), published: checked('Published'),
      description: v('Description').trim(), theme, cover: prev ? prev.cover : copy ? copy.cover : '', logo: prev ? prev.logo : copy ? copy.logo : '',
      taken: prev ? prev.regs.length : 0,
    };
    const errors = [];
    if (m.title.length < 3 || m.title.length > 140) errors.push(m.title ? 'El título debe tener entre 3 y 140 caracteres.' : 'Indica el título.');
    if (!m.company) errors.push('Indica la empresa que organiza la formación.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date)) errors.push(m.date ? 'El día no es válido.' : 'Indica el día.');
    const okS = /^\d{2}:\d{2}$/.test(m.start), okE = /^\d{2}:\d{2}$/.test(m.end);
    if (!okS) errors.push('La hora de inicio no es válida.');
    if (!okE) errors.push('La hora de fin no es válida.');
    if (okS && okE && toMin(m.end) <= toMin(m.start)) errors.push('La hora de fin debe ser posterior a la de inicio.');
    if (!(m.capacity >= 1 && m.capacity <= 500)) errors.push('Las plazas deben estar entre 1 y 500.');
    const url = normalizeUrl(m.website);
    if (url === null) errors.push('La web de la empresa no es una dirección válida (ej. https://www.empresa.com).');
    if (prev && m.capacity < prev.regs.length) errors.push(`Ya hay ${prev.regs.length} personas inscritas: las plazas no pueden ser menos.`);
    if (errors.length) { route = Object.assign({}, route, { model: m, errors }); renderAdmin(true); return; }

    const fileOf = k => { const i = form.querySelector(`input[data-kind="${k}"]`); return i && i.files && i.files[0]; };
    let newCover = null, newLogo = null;
    try {
      if (fileOf('cover')) newCover = await readFile(fileOf('cover'));
      if (fileOf('logo')) newLogo = await readFile(fileOf('logo'));
    } catch { }
    const t = prev || { id: rid(), regs: [], created: Date.now() };
    Object.assign(t, {
      title: m.title, company: m.company, description: m.description, website: url || '', location: m.location || ROOM,
      date: m.date, start: m.start, end: m.end, capacity: m.capacity, published: m.published,
      cover: newCover || (checked('RemoveCover') ? '' : m.cover), theme: validTheme(theme) ? theme : '',
      logo: newLogo || (checked('RemoveLogo') ? '' : m.logo), updated: Date.now(), updatedBy: USER,
    });
    // Empresa conocida sin logo: se usa el de otra formación suya
    if (!t.logo && !checked('RemoveLogo')) { const c = companies().find(([k]) => k === key(t.company)); if (c && c[1].logo) t.logo = c[1].logo; }
    if (!prev) db.trainings.push(t);
    commit();
    flash = { ok: true, text: 'Formación guardada.' };
    route = { page: 'detail', id: t.id };
    renderAdmin(true);
  }

  function exportCsv(id) {
    const q = s => { s = String(s); if (s && '=+-@'.includes(s[0])) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const st = ms => { const d = new Date(ms); return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const rows = ordered(db.trainings).filter(t => !id || t.id === id).flatMap(t => [...t.regs].sort((a, b) => a.created - b.created)
      .map(r => [t.date, t.start, t.end, t.title, t.company, t.location || ROOM, r.name, r.email, st(r.created), r.source]));
    const text = '\ufeff' + ['Día;Inicio;Fin;Formación;Empresa;Sala;Nombre;Correo;Inscrito el;Origen', ...rows.map(r => r.map(q).join(';'))].join('\r\n') + '\r\n';
    downloadText(`inscritos-${id || 'todas'}-${ymd(new Date())}.csv`, 'text/csv;charset=utf-8', text);
  }

  function renderAdmin(top) {
    if (!adminWin) return;
    const doc = adminWin.document, r = route;
    doc.body.innerHTML = r.page === 'detail' ? adminDetail(r.id) : r.page === 'edit' ? adminEdit(r) : adminList(!!r.past);
    $('uAdmin').innerHTML = `<span class="lock">🔒</span>${esc(ROOT + adminUrl())}`;
    if (top) adminWin.scrollTo(0, 0);
    if (route.page === 'edit') {
      adminWin.eval(D.ADMIN_JS);   // admin.js real: vista previa, tema automático, logo y web conocidos, reducción de imágenes
    }
  }

  function bindAdmin(w) {
    const doc = w.document;
    doc.addEventListener('click', e => {
      const a = e.target.closest('a, button[data-act]'); if (!a) return;
      if (a.hasAttribute('data-ext')) { e.preventDefault(); extLink(a.getAttribute('href')); return; }
      const g = a.dataset.go, act = a.dataset.act;
      if (g) {
        e.preventDefault();
        route = g === 'list' ? { page: 'list', past: false } : g === 'past' ? { page: 'list', past: true }
          : g === 'detail' ? (a.dataset.id ? { page: 'detail', id: a.dataset.id } : { page: 'list', past: false })
          : g === 'edit' ? { page: 'edit', id: a.dataset.id } : { page: 'edit', id: '', copy: a.dataset.copy || '' };
        renderAdmin(true); return;
      }
      if (!act) return;
      if (act === 'mail') { e.preventDefault(); window.location.href = a.getAttribute('href'); toast('Se abre tu programa de correo con el asunto y el texto preparados.'); return; }
      e.preventDefault();
      if (act === 'tablet') go('tablet');
      else if (act === 'open-web') go('web', { id: a.dataset.id });
      else if (act === 'export') exportCsv(a.dataset.id);
      else if (act === 'qr') download(`qr-${a.dataset.id}.png`, qr(shareUrl(a.dataset.id)));
      else if (act === 'copy') {
        const i = doc.getElementById('shareUrl');
        const done = () => { a.textContent = 'Copiado ✓'; setTimeout(() => a.textContent = 'Copiar enlace', 2000); };
        navigator.clipboard.writeText(i.value).then(done, () => { i.select(); doc.execCommand('copy'); done(); });
      }
    });
    doc.addEventListener('submit', e => {
      const f = e.target; e.preventDefault();
      if (f.id === 'editForm') { saveForm(f); return; }
      const id = route.id, t = byId(id); if (!t) return;
      if (f.dataset.form === 'reg') {
        const r = register(id, f.elements.name.value, f.elements.email.value, 'admin');
        flash = { ok: r.success, text: r.success ? 'Inscripción añadida.' : r.message };
      } else if (f.dataset.form === 'unreg') {
        if (!w.confirm('¿Quitar esta inscripción?')) return;
        t.regs = t.regs.filter(x => x.id !== f.dataset.rid); commit();
        flash = { ok: true, text: 'Inscripción eliminada.' };
      } else if (f.dataset.form === 'delete') {
        if (!w.confirm(`¿Eliminar la formación y sus ${t.regs.length} inscripciones? No se puede deshacer.`)) return;
        db.trainings = db.trainings.filter(x => x.id !== id); commit();
        flash = { ok: true, text: 'Formación eliminada.' };
        route = { page: 'list', past: false };
        renderAdmin(true); return;
      }
      renderAdmin(false);
    });
  }

  /* =========================================================
     Arranque
     ========================================================= */
  window.DEMO = { img, qr, feed, register, cancel: (id, email) => cancel(id, email) };
  load();
  document.body.insertAdjacentHTML('afterbegin', sprite);
  const st = document.createElement('style');
  st.textContent = fonts(D.CSS.admin.split('\n').filter(l => l.startsWith('@font-face')).join('\n')
    + '\n@font-face { font-family: "Inter Tight"; font-weight: 500; font-display: swap; src: url("../fonts/inter-tight-latin-500-normal.woff2") format("woff2"); }');
  document.head.appendChild(st);

  // Primera formación con plazas para la página web
  const firstOpen = () => { const now = Date.now(); const l = ordered(db.trainings.filter(t => t.published)).map(t => dto(t, now)); return (l.find(t => t.canRegister) || l[0] || {}).id; };
  web.id = firstOpen();

  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
  $('webPick').addEventListener('change', e => { Object.assign(web, { id: e.target.value, mode: '', name: '', email: '', error: null }); renderWeb(true); });
  $('btnReset').addEventListener('click', () => {
    if (!confirm('¿Volver a las formaciones de ejemplo? Se pierden los cambios hechos en el prototipo.')) return;
    seed(); web.id = firstOpen(); Object.assign(web, { mode: '', name: '', email: '', error: null }); route = { page: 'list', past: false };
    renderWeb(true); renderAdmin(true);
    toast('Formaciones de ejemplo restablecidas.');
  });

  fit();
  bootTablet();
  Promise.all([blankDoc(views.web.frame, D.CSS.public), blankDoc(views.admin.frame, D.CSS.admin)]).then(([ww, aw]) => {
    webWin = ww; adminWin = aw;
    ww.document.querySelector('head').insertAdjacentHTML('beforeend', '<meta name="viewport" content="width=1200" />');
    bindWeb(ww); bindAdmin(aw);
    renderWeb(true); renderAdmin(true);
    let first = 'tablet'; try { first = localStorage.getItem(STORE + '.tab') || 'tablet'; } catch { }
    go(views[first] ? first : 'tablet');
  });
})();
