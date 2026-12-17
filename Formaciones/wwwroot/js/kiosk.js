/* HCP · Formaciones — cliente de la tablet (horizontal, pantalla completa).
   Vanilla JS, sin dependencias. Las fechas y la hora son las de la OFICINA que envía el servidor
   (no dependen del reloj ni de la zona horaria de la tablet). */
(() => {
  'use strict';

  const CFG = Object.assign(
    { base: '/', title: 'Formaciones', refreshMs: 60000, idleMs: 60000, autoplayMs: 12000, requireEmail: false },
    window.FORM_CFG || {});
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const api = p => CFG.base + p;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (id, cls) => `<svg class="${cls || ''}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const DEPT = { architecture: 'Architecture', landscape: 'Landscape', engineering: 'Engineering', general: 'General' };
  const DEPT_ORDER = ['architecture', 'landscape', 'engineering', 'general'];

  /* ---------------- Reloj (hora de la oficina, anclado al servidor) ---------------- */
  const clock = { nowMs: null, offsetMin: 0, at: 0 };
  const localMs = () => clock.nowMs == null
    ? Date.now() - new Date().getTimezoneOffset() * 60000
    : clock.nowMs + (performance.now() - clock.at) + clock.offsetMin * 60000;
  function nowParts() {
    const d = new Date(localMs());
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
  }
  const nowMin = () => { const p = nowParts(); return p.hh * 60 + p.mm; };

  /* ---------------- Fechas (cadenas yyyy-MM-dd, cálculo en UTC para evitar el cambio de hora) ---------------- */
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmt = (s, o) => new Intl.DateTimeFormat('es-ES', Object.assign({ timeZone: 'UTC' }, o)).format(toDate(s));
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const todayStr = () => { const p = nowParts(); return ymd(p.y, p.m, p.d); };
  const daysTo = s => Math.round((toDate(s) - toDate(todayStr())) / 86400000);
  const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const durLabel = m => m < 60 ? m + ' min' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : (m / 60) + ' h');
  const longDate = s => cap(fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }));
  const shortDate = s => fmt(s, { day: 'numeric', month: 'short' }).replace('.', '');

  function relative(t) {
    if (t.state === 'live') return 'En curso ahora';
    if (t.state === 'past') return 'Finalizada';
    const d = daysTo(t.date);
    if (d <= 0) {
      const m = toMin(t.start) - nowMin();
      if (m <= 0) return 'Empieza ahora';
      return m < 60 ? `Hoy · en ${m} min` : `Hoy · en ${Math.floor(m / 60)} h`;
    }
    if (d === 1) return 'Mañana';
    if (d < 7) return `En ${d} días`;
    if (d < 14) return 'En 1 semana';
    if (d < 60) return `En ${Math.floor(d / 7)} semanas`;
    return `En ${Math.round(d / 30)} meses`;
  }

  /* ---------------- Estado ---------------- */
  let feed = null;          // última respuesta de /api/trainings
  let all = [];             // todas las formaciones visibles
  let items = [];           // las del filtro actual (lo que se desliza)
  let filter = 'all';
  let idx = 0;
  let sig = '';
  let bootVersion = null;
  let jumping = null;       // destino de un desplazamiento programado (se ignoran los eventos intermedios)
  let pointerDown = false;
  let pendingRebuild = false;

  const app = $('app'), track = $('track'), tl = $('tl');

  function openOv(el) { el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); }
  function closeOv(el) { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); }
  const isOpen = el => el.classList.contains('open');
  const show = (el, on) => el.classList.toggle('d-none', !on);
  function showError(msg) { $('errorBar').textContent = msg || ''; show($('errorBar'), !!msg); }

  /* =========================================================
     Datos
     ========================================================= */
  let refreshing = false;
  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
      const r = await fetch(api('api/trainings'), { cache: 'no-store', credentials: 'same-origin' });
      if (r.status === 401) { showError('Tablet no autorizada: abre la dirección con ?key=… (ver README).'); return; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      clock.nowMs = data.nowMs; clock.offsetMin = data.utcOffsetMinutes; clock.at = performance.now();

      // Nueva versión publicada en el servidor: recarga (si nadie está reservando)
      if (bootVersion && data.version !== bootVersion && !isOpen($('sheet'))) { location.reload(); return; }
      bootVersion = bootVersion || data.version;

      feed = data;
      all = data.items;
      showError('');
      const s = data.dataVersion + '|' + all.map(t => [t.id, t.state, t.taken, t.canRegister ? 1 : 0].join(':')).join(',');
      if (s !== sig) {
        sig = s;
        if (pointerDown) pendingRebuild = true; else rebuild(items[idx] && items[idx].id);
      }
      app.classList.remove('is-loading');
    } catch (e) {
      showError('Sin conexión con el servidor. Reintentando…');
    } finally {
      refreshing = false;
    }
  }

  /* =========================================================
     Diapositivas y línea de tiempo
     ========================================================= */
  const firstUpcoming = () => {
    const i = items.findIndex(t => t.state !== 'past');
    return i >= 0 ? i : Math.max(0, items.length - 1);
  };

  function seatsHtml(t) {
    const free = Math.max(0, t.capacity - t.taken);
    let label;
    if (t.state === 'past') label = `<strong>${t.taken}</strong><span>${t.taken === 1 ? 'asistente' : 'asistentes'}</span>`;
    else if (free === 0) label = `<strong>Completa</strong><span>${t.capacity} plazas</span>`;
    else label = `<strong>${free}</strong><span>${free === 1 ? 'plaza libre' : 'plazas libres'} de ${t.capacity}</span>`;

    let viz;
    if (t.capacity <= 60) {
      let cells = '';
      for (let i = 0; i < t.capacity; i++) cells += `<i class="${i < t.taken ? 'on' : ''}"></i>`;
      viz = `<div class="cells" aria-hidden="true">${cells}</div>`;
    } else {
      viz = `<div class="bar" aria-hidden="true"><i style="width:${Math.min(100, t.taken / t.capacity * 100).toFixed(1)}%"></i></div>`;
    }
    return `<div class="seats-num">${label}</div>${viz}`;
  }

  function ctaHtml(t) {
    if (t.canRegister) return `<button type="button" class="cta" data-reg="${esc(t.id)}"><span>Reservar plaza</span>${icon('hcp-plus', 'plus')}</button>`;
    const why = t.state === 'past' ? 'Formación finalizada'
      : t.taken >= t.capacity ? 'Sin plazas libres'
      : t.state === 'live' ? 'En curso' : 'Inscripción cerrada';
    return `<div class="cta is-off">${why}</div>`;
  }

  function slideHtml(t, i) {
    const dur = toMin(t.end) - toMin(t.start);
    const meta = [
      t.trainer && ['Imparte', t.trainer],
      t.location && ['Lugar', t.location],
      ['Modalidad', t.modality],
      ['Duración', durLabel(dur)],
    ].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');

    return `<article class="slide" data-theme="${t.department}" data-state="${t.state}" data-i="${i}"
        role="group" aria-roledescription="formación" aria-label="${i + 1} de ${items.length}">
      <div class="s-head">
        <div class="s-a eyebrow">${pad(i + 1)} <span class="sep">/</span> ${pad(items.length)}</div>
        <div class="s-b eyebrow">${icon('hcp-plus', 'plus')}${DEPT[t.department]}<span class="sep">/</span>${esc(t.modality)}</div>
        <div class="s-badge" data-rel>${esc(relative(t))}</div>
      </div>
      <div class="s-body">
        <div class="s-date">
          <div class="s-wd">${cap(fmt(t.date, { weekday: 'long' }))}</div>
          <div class="s-day">${toDate(t.date).getUTCDate()}</div>
          <div class="s-month">${cap(fmt(t.date, { month: 'long', year: 'numeric' }))}</div>
          <div class="s-time">${t.start}<span>—</span>${t.end}</div>
        </div>
        <div class="s-main">
          <h2 class="s-title">${esc(t.title)}</h2>
          ${t.description ? `<p class="s-desc">${esc(t.description)}</p>` : ''}
          <dl class="s-meta">${meta}</dl>
        </div>
      </div>
      <div class="s-foot">
        <div class="s-seats">${seatsHtml(t)}</div>
        ${ctaHtml(t)}
      </div>
    </article>`;
  }

  function timelineHtml() {
    const today = todayStr();
    let html = '', month = '', todayPut = false;
    items.forEach((t, i) => {
      const m = t.date.slice(0, 7);
      if (!todayPut && t.date >= today) {
        html += `<div class="tl-today" aria-hidden="true"><span>Hoy</span></div>`;
        todayPut = true;
      }
      if (m !== month) {
        month = m;
        html += `<div class="tl-month" aria-hidden="true">${cap(fmt(t.date, { month: 'short' }).replace('.', ''))}<br>${t.date.slice(0, 4)}</div>`;
      }
      html += `<button type="button" class="tl-item${t.state === 'past' ? ' is-past' : ''}" data-i="${i}" data-theme="${t.department}">
          <span class="tl-top">${icon('hcp-plus', 'plus')}<span class="tl-date">${shortDate(t.date)}</span><span class="tl-hour">${t.start}</span></span>
          <span class="tl-name">${esc(t.title)}</span>
        </button>`;
    });
    if (!todayPut && items.length) html += `<div class="tl-today" aria-hidden="true"><span>Hoy</span></div>`;
    return html;
  }

  function filtersHtml() {
    const present = DEPT_ORDER.filter(d => all.some(t => t.department === d));
    if (present.length < 2) return '';
    return ['all'].concat(present).map(d =>
      `<button type="button" class="chip${filter === d ? ' on' : ''}" data-f="${d}">${d === 'all' ? 'Todas' : icon('hcp-plus', 'plus') + DEPT[d]}</button>`).join('');
  }

  function rebuild(keepId) {
    pendingRebuild = false;
    if (filter !== 'all' && !all.some(t => t.department === filter)) filter = 'all';
    items = all.filter(t => filter === 'all' || t.department === filter);
    $('filters').innerHTML = filtersHtml();
    track.innerHTML = items.map(slideHtml).join('');
    tl.innerHTML = timelineHtml();
    show($('empty'), items.length === 0);
    $('total').textContent = pad(items.length);
    let i = keepId ? items.findIndex(t => t.id === keepId) : -1;
    if (i < 0) i = firstUpcoming();
    go(i, false);
  }

  function go(i, smooth = true) {
    if (!items.length) { setActive(0); return; }
    i = Math.max(0, Math.min(items.length - 1, i));
    const left = i * track.clientWidth;
    if (smooth && Math.abs(track.scrollLeft - left) > 2) {
      jumping = i;
      clearTimeout(go.t); go.t = setTimeout(() => { jumping = null; }, 900);
    }
    track.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
    setActive(i);
  }

  function setActive(i) {
    idx = i;
    const t = items[i];
    app.dataset.theme = t ? t.department : 'general';
    $('pos').textContent = items.length ? pad(i + 1) : '--';
    $('btnPrev').disabled = i <= 0;
    $('btnNext').disabled = i >= items.length - 1;
    track.querySelectorAll('.slide').forEach(s => s.setAttribute('aria-hidden', s.dataset.i == i ? 'false' : 'true'));
    tl.querySelectorAll('.tl-item').forEach(b => b.classList.toggle('on', b.dataset.i == i));
    const b = tl.querySelector(`.tl-item[data-i="${i}"]`);
    if (b) tl.scrollTo({ left: b.offsetLeft - (tl.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
    const up = firstUpcoming();
    $('btnUpcoming').classList.toggle('dim', i === up);
  }

  // Desplazamiento táctil nativo (scroll-snap): se detecta la formación visible
  let rafPending = false;
  track.addEventListener('scroll', () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      const w = track.clientWidth || 1;
      const i = Math.round(track.scrollLeft / w);
      if (jumping != null) { if (i === jumping) jumping = null; return; }
      if (i !== idx && items[i]) setActive(i);
    });
  }, { passive: true });

  // Con ratón (o si el sistema entrega el dedo como ratón): arrastrar también desliza
  (() => {
    let x0 = 0, s0 = 0, drag = false, moved = 0;
    track.addEventListener('pointerdown', e => {
      pointerDown = true;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = true; moved = 0; x0 = e.clientX; s0 = track.scrollLeft;
      track.classList.add('dragging');
    });
    window.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - x0; moved = Math.max(moved, Math.abs(dx));
      track.scrollLeft = s0 - dx;
    });
    const end = e => {
      pointerDown = false;
      if (drag) {
        drag = false;
        track.classList.remove('dragging');
        const dx = e.clientX - x0, w = track.clientWidth;
        const base = Math.round(s0 / w);
        go(Math.abs(dx) > w * 0.12 ? base + (dx < 0 ? 1 : -1) : base);
      }
      if (pendingRebuild) setTimeout(() => rebuild(items[idx] && items[idx].id), 400);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    // Tras arrastrar no se dispara el botón «Reservar» que quedó debajo
    track.addEventListener('click', e => { if (moved > 8) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true);
  })();

  // Al cambiar el tamaño o entrar en pantalla completa se cancela cualquier animación: se vuelve a encajar
  window.addEventListener('resize', () => go(idx, false));
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev =>
    document.addEventListener(ev, () => setTimeout(() => go(jumping != null ? jumping : idx, false), 60)));

  $('btnPrev').onclick = () => go(idx - 1);
  $('btnNext').onclick = () => go(idx + 1);
  $('btnUpcoming').onclick = () => go(firstUpcoming());
  tl.addEventListener('click', e => { const b = e.target.closest('.tl-item'); if (b) go(+b.dataset.i); });
  $('filters').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b || b.dataset.f === filter) return;
    filter = b.dataset.f; rebuild(null);
  });
  track.addEventListener('click', e => {
    const b = e.target.closest('[data-reg]');
    if (b) openSheet(items.find(t => t.id === b.dataset.reg));
  });
  document.addEventListener('keydown', e => {
    if (isOpen($('sheet'))) { if (e.key === 'Escape') closeSheet(); return; }
    if (e.key === 'ArrowRight') go(idx + 1);
    if (e.key === 'ArrowLeft') go(idx - 1);
  });

  /* ---------------- Reloj y textos relativos ---------------- */
  function tick() {
    const p = nowParts();
    $('time').textContent = pad(p.hh) + ':' + pad(p.mm);
    const t = todayStr();
    $('date').textContent = cap(fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }));
    if (p.mm !== tick.m) {   // cada minuto: «Hoy · en 20 min», «Mañana»…
      tick.m = p.mm;
      track.querySelectorAll('.slide').forEach(s => {
        const it = items[+s.dataset.i];
        if (it) s.querySelector('[data-rel]').textContent = relative(it);
      });
    }
  }

  /* =========================================================
     Reserva de plaza
     ========================================================= */
  let current = null;
  let doneTimer = null;

  function openSheet(t) {
    if (!t || !t.canRegister) return;
    current = t;
    $('sheetBox').dataset.theme = t.department;
    $('shDept').textContent = DEPT[t.department];
    $('shTitle').textContent = t.title;
    $('shDate').textContent = longDate(t.date);
    $('shTime').textContent = `${t.start} – ${t.end}`;
    $('shPlace').textContent = t.location || t.modality;
    $('shTrainer').textContent = t.trainer || '—';
    $('shSeats').innerHTML = seatsHtml(t);
    $('fName').value = ''; $('fEmail').value = '';
    $('emailOpt').textContent = CFG.requireEmail ? '' : '(opcional)';
    hideMsg();
    show($('done'), false);
    $('sheetBox').classList.remove('is-done');
    updateConfirm();
    openOv($('sheet'));
    setTimeout(() => $('fName').focus(), 60);
  }
  function closeSheet() {
    clearTimeout(doneTimer);
    VK.close();
    closeOv($('sheet'));
    current = null;
  }

  const nameOk = v => v.trim().length >= 3 && /\p{L}/u.test(v);
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
  function updateConfirm() {
    const n = $('fName').value, m = $('fEmail').value.trim();
    $('btnConfirm').disabled = !nameOk(n) || (CFG.requireEmail ? !emailOk(m) : (m.length > 0 && !emailOk(m)));
  }
  function showMsg(t) { const m = $('shMsg'); m.textContent = t; m.classList.remove('d-none'); }
  function hideMsg() { $('shMsg').classList.add('d-none'); }

  async function confirm() {
    if (!current) return;
    const btn = $('btnConfirm');
    btn.disabled = true; hideMsg();
    const name = $('fName').value.trim().replace(/\s+/g, ' ');
    const email = $('fEmail').value.trim().toLowerCase();
    try {
      const tk = await fetch(api('api/token'), { cache: 'no-store', credentials: 'same-origin' }).then(r => r.json());
      const r = await fetch(api(`api/trainings/${encodeURIComponent(current.id)}/register`), {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': tk.token },
        body: JSON.stringify({ name, email: email || null }),
      });
      const res = await r.json().catch(() => ({ success: false, message: 'Respuesta no válida del servidor.' }));
      if (res.training) patch(res.training);
      if (!res.success) { showMsg(res.message || 'No se ha podido reservar.'); updateConfirm(); return; }

      VK.close();
      const t = res.training || current;
      $('doneText').textContent = `${name.split(' ')[0]}, te esperamos el ${longDate(t.date).toLowerCase().replace(',', '')} a las ${t.start}` +
        (t.location ? ` · ${t.location}.` : '.');
      $('sheetBox').classList.add('is-done');
      show($('done'), true);
      doneTimer = setTimeout(closeSheet, 7000);
      refresh();
    } catch (e) {
      showMsg('Sin conexión con el servidor. Inténtalo de nuevo.');
      updateConfirm();
    }
  }

  // Actualiza una formación tras reservar sin esperar al siguiente refresco
  function patch(t) {
    const i = items.findIndex(x => x.id === t.id);
    const j = all.findIndex(x => x.id === t.id);
    if (j >= 0) all[j] = t;
    if (i < 0) return;
    items[i] = t;
    const old = track.querySelector(`.slide[data-i="${i}"]`);
    if (old) { old.insertAdjacentHTML('afterend', slideHtml(t, i)); old.remove(); }
    if (current && current.id === t.id) { current = t; $('shSeats').innerHTML = seatsHtml(t); }
    setActive(idx);
  }

  $('fName').addEventListener('input', () => { hideMsg(); updateConfirm(); });
  $('fEmail').addEventListener('input', () => { hideMsg(); updateConfirm(); });
  $('btnConfirm').onclick = confirm;
  $('btnCancel').onclick = closeSheet;
  $('btnClose').onclick = closeSheet;
  $('btnDone').onclick = closeSheet;

  /* =========================================================
     Teclado táctil integrado (no depende del teclado del sistema)
     ========================================================= */
  const VK = (() => {
    const el = $('vk');
    const ACUTE = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };
    const DIAER = { u: 'ü', U: 'Ü' };
    const ROWS = [
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', { k: 'back' }],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'],
      [{ k: 'shift' }, 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-'],
      [{ k: 'dead' }, '@', '_', { k: 'space' }, '.com', { k: 'next' }, { k: 'done' }]
    ];
    let target = null, shift = false, dead = 0; // dead: 0 ninguno, 1 acento, 2 diéresis

    function build() {
      el.textContent = '';
      ROWS.forEach(row => {
        const r = document.createElement('div'); r.className = 'vk-row';
        row.forEach(key => {
          const b = document.createElement('button');
          b.type = 'button'; b.tabIndex = -1;
          if (typeof key === 'string') { b.dataset.ch = key; b.textContent = key; if (key.length > 1) b.className = 'wide small'; }
          else {
            b.dataset.k = key.k;
            if (key.k === 'back') { b.className = 'wide'; b.innerHTML = icon('i-back'); b.setAttribute('aria-label', 'Borrar'); }
            if (key.k === 'shift') { b.className = 'wide'; b.innerHTML = icon('i-shift'); b.setAttribute('aria-label', 'Mayúsculas'); }
            if (key.k === 'dead') { b.className = 'wide'; b.textContent = '´'; b.setAttribute('aria-label', 'Acento'); }
            if (key.k === 'space') { b.className = 'space small'; b.textContent = 'espacio'; }
            if (key.k === 'next') { b.className = 'wide small'; b.textContent = 'Siguiente'; }
            if (key.k === 'done') { b.className = 'done-key'; b.textContent = 'Hecho'; }
          }
          r.append(b);
        });
        el.append(r);
      });
      el.addEventListener('mousedown', e => e.preventDefault());      // no robar el foco al campo
      el.addEventListener('pointerdown', e => {
        const b = e.target.closest('button'); if (!b) return;
        e.preventDefault(); press(b);
      });
    }

    const lowerField = () => target && target.dataset.lower === '1';
    const needCap = () => {
      if (!target || lowerField()) return false;
      const s = target.selectionStart ?? target.value.length, before = target.value.slice(0, s);
      return before.length === 0 || /\s$/.test(before);   // nombres propios: mayúscula al empezar cada palabra
    };
    const upper = () => shift || needCap();

    function paint() {
      const up = upper();
      el.querySelectorAll('button[data-ch]').forEach(b => {
        const c = b.dataset.ch; if (/^[a-zñ]$/.test(c)) b.textContent = up ? c.toUpperCase() : c;
      });
      const sh = el.querySelector('[data-k="shift"]'); if (sh) sh.classList.toggle('on', shift);
      const de = el.querySelector('[data-k="dead"]'); if (de) { de.classList.toggle('on', dead > 0); de.textContent = dead === 2 ? '¨' : '´'; }
      const nx = el.querySelector('[data-k="next"]'); if (nx) nx.style.visibility = target === $('fName') ? 'visible' : 'hidden';
    }

    function insert(ch) {
      if (!target) return;
      const s = target.selectionStart ?? target.value.length, e = target.selectionEnd ?? s;
      if (target.maxLength > 0 && target.value.length - (e - s) + ch.length > target.maxLength) return;
      target.value = target.value.slice(0, s) + ch + target.value.slice(e);
      target.setSelectionRange(s + ch.length, s + ch.length);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function backspace() {
      if (!target) return;
      let s = target.selectionStart ?? target.value.length; const e = target.selectionEnd ?? s;
      if (s === e) { if (s === 0) return; s -= 1; }
      target.value = target.value.slice(0, s) + target.value.slice(e);
      target.setSelectionRange(s, s);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function press(b) {
      const k = b.dataset.k;
      if (k === 'back') backspace();
      else if (k === 'shift') shift = !shift;
      else if (k === 'dead') dead = (dead + 1) % 3;
      else if (k === 'space') insert(' ');
      else if (k === 'next') { $('fEmail').focus(); return; }
      else if (k === 'done') { close(); if (target) target.blur(); return; }
      else if (b.dataset.ch != null) {
        let c = b.dataset.ch;
        if (/^[a-zñ]$/.test(c) && upper()) c = c.toUpperCase();
        if (dead === 1 && ACUTE[c]) c = ACUTE[c];
        else if (dead === 2 && DIAER[c]) c = DIAER[c];
        insert(c);
        dead = 0; shift = false;
      }
      paint();
    }

    function open(t) {
      target = t; shift = false; dead = 0;
      if (!el.firstChild) build();
      el.classList.add('open'); el.setAttribute('aria-hidden', 'false');
      document.body.classList.add('kb-open');
      paint();
    }
    function close() {
      el.classList.remove('open'); el.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('kb-open');
    }

    document.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('vk-input')) open(e.target); });
    document.addEventListener('pointerdown', e => {
      if (!el.classList.contains('open')) return;
      if (el.contains(e.target) || (e.target.classList && e.target.classList.contains('vk-input'))) return;
      close();
    }, true);
    document.addEventListener('keyup', () => { if (el.classList.contains('open')) paint(); });
    return { close };
  })();

  /* =========================================================
     Modo kiosco: pantalla completa, sin zoom, sin reposo, reposo con pase automático
     ========================================================= */
  let fsAuto = true;
  try {
    const q = new URLSearchParams(location.search).get('fs');
    if (q === '0') localStorage.setItem('formaciones.fs', '0');
    if (q === '1') localStorage.setItem('formaciones.fs', '1');
    fsAuto = localStorage.getItem('formaciones.fs') !== '0';
  } catch (e) { /* sin almacenamiento: valor por defecto */ }

  const inFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function enterFs() {
    const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!f) return;
    try { const p = f.call(el); if (p && p.catch) p.catch(() => {}); } catch (e) { /* se reintenta en el siguiente toque */ }
  }
  function exitFs() {
    const f = document.exitFullscreen || document.webkitExitFullscreen;
    if (f) { try { f.call(document); } catch (e) { } }
  }
  // El navegador solo permite pantalla completa tras un gesto del usuario: se pide en cada toque si no lo está.
  document.addEventListener('pointerdown', () => { if (fsAuto && !inFs()) enterFs(); }, true);
  $('btnFs').onclick = () => { if (inFs()) { fsAuto = false; exitFs(); } else { fsAuto = true; enterFs(); } };

  let wake = null;
  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wake) {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      }
    } catch (e) { /* no soportado: configurar el reposo en el sistema (ver README) */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); refresh(); } });

  ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dragstart'].forEach(ev =>
    document.addEventListener(ev, e => e.preventDefault()));
  document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });

  // Reposo: sin tocar la pantalla, se cierra todo, vuelve a la próxima formación y después las va pasando solas.
  let lastTouch = Date.now(), idleDone = false, autoAt = 0;
  const bump = () => { lastTouch = Date.now(); idleDone = false; };
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => document.addEventListener(ev, bump, { passive: true, capture: true }));
  setInterval(() => {
    if (Date.now() - lastTouch < CFG.idleMs || !feed) return;
    if (!idleDone) {
      idleDone = true; autoAt = Date.now();
      if (isOpen($('sheet'))) closeSheet();
      if (filter !== 'all') { filter = 'all'; rebuild(null); } else go(firstUpcoming());
      return;
    }
    if (CFG.autoplayMs > 0 && items.length > 1 && Date.now() - autoAt >= CFG.autoplayMs) {
      autoAt = Date.now();
      const f = firstUpcoming();
      go(idx + 1 >= items.length || idx < f ? f : idx + 1);
    }
  }, 1000);

  // Recarga de mantenimiento diaria (03:00) para liberar memoria en tablets que nunca se apagan
  setInterval(() => { const p = nowParts(); if (p.hh === 3 && p.mm === 0 && !isOpen($('sheet'))) location.reload(); }, 60000);

  /* ---------------- Arranque ---------------- */
  tick();
  setInterval(tick, 1000);
  refresh();
  setInterval(refresh, CFG.refreshMs);
  keepAwake();
})();
