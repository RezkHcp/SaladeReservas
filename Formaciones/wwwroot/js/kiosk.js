/* HCP · Formaciones — cliente de la tablet (horizontal, pantalla completa).
   Vanilla JS, sin dependencias. Las fechas y la hora son las de la OFICINA que envía el servidor
   (no dependen del reloj ni de la zona horaria de la tablet). */
(() => {
  'use strict';

  const CFG = Object.assign(
    { base: '/', title: 'Formaciones', room: 'Sala de formación', refreshMs: 60000, idleMs: 60000, autoplayMs: 10000 },
    window.FORM_CFG || {});
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const api = p => CFG.base + p;
  // Portadas y logos llegan como ruta relativa a la aplicación (media/…, img/themes/…)
  const media = p => p ? CFG.base + p : '';
  const hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (id, cls) => `<svg class="${cls || ''}" aria-hidden="true"><use href="#${id}"/></svg>`;

  /* Sin foto: fondo de color de la marca, siempre el mismo para cada formación */
  const TONES = ['violet', 'pink', 'graphite'];
  const toneOf = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TONES[h % TONES.length]; };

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
  const short = (s, o) => fmt(s, o).replace('.', '');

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
  function badgeKind(t) {
    if (t.state === 'live') return 'live';
    if (t.state === 'past') return 'past';
    if (t.taken >= t.capacity) return 'full';
    return daysTo(t.date) <= 1 ? 'soon' : '';
  }

  /* ---------------- Estado ---------------- */
  let feed = null;          // última respuesta de /api/trainings
  let items = [];           // formaciones visibles (lo que se desliza)
  let idx = 0;
  let sig = '';
  let bootVersion = null;
  let jumping = null;       // destino de un desplazamiento programado (se ignoran los eventos intermedios)
  let pointerDown = false;
  let pendingRebuild = false;

  const app = $('app'), track = $('track'), dots = $('dots');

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
      showError('');
      const s = data.dataVersion + '|' + data.items.map(t => [t.id, t.state, t.taken, t.canRegister ? 1 : 0, t.canCancel ? 1 : 0].join(':')).join(',');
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
     Tarjetas
     ========================================================= */
  const firstUpcoming = () => {
    const i = items.findIndex(t => t.state !== 'past');
    return i >= 0 ? i : Math.max(0, items.length - 1);
  };

  function seatsHtml(t) {
    const free = Math.max(0, t.capacity - t.taken);
    let num, label;
    if (t.state === 'past') { num = t.taken; label = t.taken === 1 ? 'asistente' : 'asistentes'; }
    else if (free === 0) { num = 'Completa'; label = `${t.capacity} plazas`; }
    else { num = free; label = `${free === 1 ? 'plaza libre' : 'plazas libres'} de ${t.capacity}`; }
    const pct = Math.min(100, t.taken / Math.max(1, t.capacity) * 100).toFixed(1);
    return `<div class="seats-num"><strong>${num}</strong><span>${label}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
  }

  function ctaHtml(t) {
    if (t.canRegister) return `<button type="button" class="cta" data-act="book" data-id="${esc(t.id)}"><span>Reservar plaza</span>${icon('hcp-plus', 'plus')}</button>`;
    const why = t.state === 'past' ? 'Formación finalizada'
      : t.state === 'live' ? 'En curso'
      : t.taken >= t.capacity ? 'Sin plazas libres' : 'Inscripción cerrada';
    return `<div class="cta is-off">${why}</div>`;
  }

  function orgHtml(t, cls) {
    return `<div class="org ${cls || ''}">
        ${t.logo ? `<span class="plate"><img src="${media(t.logo)}" alt="" decoding="async"></span>` : ''}
        <span class="org-txt"><small>Organiza</small><b>${esc(t.company)}</b></span>
      </div>`;
  }

  function cardHtml(t, i) {
    const dur = toMin(t.end) - toMin(t.start);
    const meta = [
      `<span>${icon('i-pin')}${esc(t.location || CFG.room)}</span>`,
      `<span>${icon('i-clock')}${durLabel(dur)}</span>`,
    ].filter(Boolean).join('');
    const kind = badgeKind(t);
    return `<article class="card${t.cover ? '' : ' no-cover'}" data-i="${i}" data-state="${t.state}" data-tone="${toneOf(t.id)}"
        role="group" aria-roledescription="formación" aria-label="${i + 1} de ${items.length}: ${esc(t.title)}">
      <div class="c-media">${t.cover
        ? `<img src="${media(t.cover)}" alt="" decoding="async"${Math.abs(i - idx) > 2 ? ' loading="lazy"' : ''}>`
        : icon('hcp-plus', 'c-plus')}</div>
      <div class="c-shade"></div>
      <div class="c-date">
        <span class="c-wd">${short(t.date, { weekday: 'long' })}</span>
        <span class="c-day">${toDate(t.date).getUTCDate()}</span>
        <span class="c-mon">${short(t.date, { month: 'long' })}</span>
        <span class="c-time">${t.start}<i>–</i>${t.end}</span>
      </div>
      <div class="c-badge" data-kind="${kind}" data-rel>${esc(relative(t))}</div>
      <div class="c-body">
        ${orgHtml(t)}
        <h2 class="c-title">${esc(t.title)}</h2>
        ${t.description ? `<p class="c-desc">${esc(t.description)}</p>` : ''}
        <div class="c-meta">${meta}</div>
      </div>
      <div class="c-side">
        <div class="c-seats">${seatsHtml(t)}</div>
        ${ctaHtml(t)}
        ${t.canCancel ? `<button type="button" class="c-cancel" data-act="cancel" data-id="${esc(t.id)}">¿No puedes ir? <u>Cancelar mi plaza</u></button>` : ''}
      </div>
      <div class="c-veil"></div>
    </article>`;
  }

  function dotsHtml() {
    let html = '', month = '';
    items.forEach((t, i) => {
      const m = t.date.slice(0, 7);
      if (month && m !== month) html += '<span class="dot-gap" aria-hidden="true"></span>';
      month = m;
      html += `<button type="button" class="dot${t.state === 'past' ? ' is-past' : ''}" data-i="${i}" aria-label="${esc(short(t.date, { day: 'numeric', month: 'long' }) + ': ' + t.title)}"></button>`;
    });
    return html;
  }

  const cards = () => track.querySelectorAll('.card');

  function rebuild(keepId) {
    pendingRebuild = false;
    items = feed ? feed.items : [];
    let i = keepId ? items.findIndex(t => t.id === keepId) : -1;
    if (i < 0) i = firstUpcoming();
    idx = i;
    track.innerHTML = items.map(cardHtml).join('');
    dots.innerHTML = dotsHtml();
    show($('empty'), items.length === 0);
    $('total').textContent = pad(items.length);
    go(i, false);
  }

  /* ---------------- Desplazamiento ---------------- */
  function leftOf(i) {
    const c = cards()[i];
    return c ? c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2 : 0;
  }
  function indexAtScroll() {
    const cs = cards(); if (cs.length < 2) return 0;
    const step = cs[1].offsetLeft - cs[0].offsetLeft;
    return Math.max(0, Math.min(cs.length - 1, Math.round((track.scrollLeft - leftOf(0)) / step)));
  }

  function go(i, smooth = true) {
    if (!items.length) { setActive(0); return; }
    i = Math.max(0, Math.min(items.length - 1, i));
    const left = leftOf(i);
    if (smooth && Math.abs(track.scrollLeft - left) > 2) {
      jumping = i;
      clearTimeout(go.t); go.t = setTimeout(() => { jumping = null; }, 900);
    }
    track.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
    setActive(i);
    paintDepth();
  }

  function setActive(i) {
    idx = i;
    const t = items[i];
    $('pos').textContent = items.length ? pad(i + 1) : '--';
    $('btnPrev').disabled = i <= 0;
    $('btnNext').disabled = i >= items.length - 1;
    $('month').textContent = t ? cap(fmt(t.date, { month: 'long', year: 'numeric' })) : '\u00a0';
    cards().forEach(c => { const on = +c.dataset.i === i; c.classList.toggle('on', on); c.setAttribute('aria-hidden', on ? 'false' : 'true'); });
    dots.querySelectorAll('.dot').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
    const d = dots.querySelector(`.dot[data-i="${i}"]`);
    if (d && dots.scrollWidth > dots.clientWidth) dots.scrollTo({ left: d.offsetLeft - dots.clientWidth / 2, behavior: 'smooth' });
    $('btnUpcoming').classList.toggle('dim', i === firstUpcoming());
    ambient(t);
  }

  /* Profundidad: las tarjetas vecinas se ven más pequeñas y oscuras (se calcula al desplazar) */
  function paintDepth() {
    const mid = track.scrollLeft + track.clientWidth / 2;
    cards().forEach(c => {
      const d = Math.min(1, Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) / (c.offsetWidth + 1));
      c.style.setProperty('--d', d.toFixed(3));
    });
  }

  /* Fondo desenfocado con la portada de la formación activa (fundido entre dos capas) */
  let ambOn = 0, ambSrc = '';
  function ambient(t) {
    const src = t && t.cover ? media(t.cover) : '';
    if (src === ambSrc) return;
    ambSrc = src;
    const next = $('amb' + (1 - ambOn)), cur = $('amb' + ambOn);
    cur.classList.remove('on');
    if (!src) { app.dataset.tone = t ? toneOf(t.id) : ''; return; }
    app.dataset.tone = '';
    next.onload = () => { if (ambSrc === src) next.classList.add('on'); };
    next.src = src;
    ambOn = 1 - ambOn;
  }

  // Desplazamiento táctil nativo (scroll-snap): se detecta la tarjeta centrada
  let rafPending = false;
  track.addEventListener('scroll', () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      paintDepth();
      const i = indexAtScroll();
      if (jumping != null) { if (i === jumping) jumping = null; return; }
      if (i !== idx && items[i]) setActive(i);
    });
  }, { passive: true });

  // Con ratón (o si el sistema entrega el dedo como ratón): arrastrar también desliza
  let moved = 0;
  (() => {
    let x0 = 0, s0 = 0, drag = false;
    track.addEventListener('pointerdown', e => {
      pointerDown = true; moved = 0;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = true; x0 = e.clientX; s0 = track.scrollLeft;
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
        const dx = e.clientX - x0, c = cards()[0], w = c ? c.offsetWidth : track.clientWidth;
        go(Math.abs(dx) > w * 0.12 ? idx + (dx < 0 ? 1 : -1) : idx);
      }
      if (pendingRebuild) setTimeout(() => rebuild(items[idx] && items[idx].id), 400);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  })();

  // Al cambiar el tamaño o entrar en pantalla completa se cancela cualquier animación: se vuelve a encajar
  window.addEventListener('resize', () => go(idx, false));
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev =>
    document.addEventListener(ev, () => setTimeout(() => go(jumping != null ? jumping : idx, false), 60)));

  $('btnPrev').onclick = () => go(idx - 1);
  $('btnNext').onclick = () => go(idx + 1);
  $('btnUpcoming').onclick = () => go(firstUpcoming());
  dots.addEventListener('click', e => { const b = e.target.closest('.dot'); if (b) go(+b.dataset.i); });
  track.addEventListener('click', e => {
    if (moved > 8) { moved = 0; return; }   // fue un arrastre, no un toque
    const card = e.target.closest('.card'); if (!card) return;
    const i = +card.dataset.i;
    if (i !== idx) { go(i); return; }       // tocar una tarjeta vecina la trae al centro
    const b = e.target.closest('[data-act]');
    if (b) openSheet(items.find(t => t.id === b.dataset.id), b.dataset.act);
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
    $('date').textContent = cap(fmt(todayStr(), { weekday: 'long', day: 'numeric', month: 'long' }));
    if (p.mm !== tick.m) {   // cada minuto: «Hoy · en 20 min», «Mañana»…
      tick.m = p.mm;
      cards().forEach(c => {
        const it = items[+c.dataset.i]; if (!it) return;
        const b = c.querySelector('[data-rel]'); b.textContent = relative(it); b.dataset.kind = badgeKind(it);
      });
    }
  }

  /* =========================================================
     Reservar o cancelar plaza
     ========================================================= */
  let current = null;
  let mode = 'book';
  let doneTimer = null;

  function fillSide(t) {
    const side = $('shSide');
    side.dataset.tone = toneOf(t.id);
    side.classList.toggle('no-cover', !t.cover);
    const img = $('shCover');
    if (t.cover) img.src = media(t.cover); else img.removeAttribute('src');
    $('shLogoBox').hidden = !t.logo;
    if (t.logo) $('shLogo').src = media(t.logo);
    $('shCompany').textContent = t.company;
    // Web de la empresa: la tablet no navega fuera de la app, así que se ofrece como QR para el móvil
    $('shWeb').hidden = !t.website;
    if (t.website) {
      $('shWebQr').src = `${CFG.base}api/trainings/${encodeURIComponent(t.id)}/web-qr.png?u=${encodeURIComponent(t.website)}`;
      $('shWebHost').textContent = hostOf(t.website);
    }
    $('shTitle').textContent = t.title;
    $('shDate').textContent = longDate(t.date);
    $('shTime').textContent = `${t.start} – ${t.end}`;
    $('shPlace').textContent = t.location || CFG.room;
    $('shDur').textContent = durLabel(toMin(t.end) - toMin(t.start));
  }

  function openSheet(t, m) {
    if (!t) return;
    if (m === 'cancel' ? !t.canCancel : !t.canRegister) return;
    current = t; mode = m === 'cancel' ? 'cancel' : 'book';
    const box = $('sheetBox');
    box.dataset.mode = mode;
    fillSide(t);
    const book = mode === 'book';
    $('shKicker').textContent = book ? 'Reserva de plaza' : 'Cancelar reserva';
    $('shH').textContent = book ? 'Tus datos' : 'Libera tu plaza';
    $('shNote').textContent = book
      ? 'Usa tu correo de trabajo: te lo pediremos si luego necesitas cancelar la plaza.'
      : 'Escribe el mismo correo con el que reservaste. La plaza quedará libre para otra persona.';
    $('btnConfirmTxt').textContent = book ? 'Confirmar reserva' : 'Cancelar mi plaza';
    show($('nameField'), book);
    $('fName').value = ''; $('fEmail').value = '';
    hideMsg();
    show($('done'), false);
    box.classList.remove('is-done');
    updateConfirm();
    openOv($('sheet'));
    setTimeout(() => (book ? $('fName') : $('fEmail')).focus(), 60);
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
    const okName = mode === 'cancel' || nameOk($('fName').value);
    $('btnConfirm').disabled = !okName || !emailOk($('fEmail').value);
  }
  function showMsg(t) { const m = $('shMsg'); m.textContent = t; m.classList.remove('d-none'); }
  function hideMsg() { $('shMsg').classList.add('d-none'); }

  async function post(path, body) {
    const tk = await fetch(api('api/token'), { cache: 'no-store', credentials: 'same-origin' }).then(r => r.json());
    const r = await fetch(api(path), {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': tk.token },
      body: JSON.stringify(body),
    });
    return r.json().catch(() => ({ success: false, message: 'Respuesta no válida del servidor.' }));
  }

  async function confirm() {
    if (!current) return;
    const btn = $('btnConfirm');
    btn.disabled = true; hideMsg();
    const name = $('fName').value.trim().replace(/\s+/g, ' ');
    const email = $('fEmail').value.trim().toLowerCase();
    const id = encodeURIComponent(current.id);
    try {
      const res = mode === 'book'
        ? await post(`api/trainings/${id}/register`, { name, email })
        : await post(`api/trainings/${id}/cancel`, { email });
      if (res.training) patch(res.training);
      if (!res.success) { showMsg(res.message || 'No se ha podido completar.'); updateConfirm(); return; }

      VK.close();
      const t = res.training || current;
      if (mode === 'book') {
        $('doneTitle').textContent = 'Plaza reservada';
        $('doneText').textContent = `${name.split(' ')[0]}, te esperamos el ${longDate(t.date).toLowerCase().replace(',', '')} a las ${t.start} · ${t.location || CFG.room}.`;
      } else {
        $('doneTitle').textContent = 'Reserva cancelada';
        $('doneText').textContent = `Hemos liberado la plaza de ${res.message} en «${t.title}».`;
      }
      $('sheetBox').classList.add('is-done');
      show($('done'), true);
      doneTimer = setTimeout(closeSheet, 7000);
      refresh();
    } catch (e) {
      showMsg('Sin conexión con el servidor. Inténtalo de nuevo.');
      updateConfirm();
    }
  }

  // Actualiza una formación tras reservar/cancelar sin esperar al siguiente refresco
  function patch(t) {
    const i = items.findIndex(x => x.id === t.id);
    if (i < 0) return;
    items[i] = t;
    const old = track.querySelector(`.card[data-i="${i}"]`);
    if (old) { old.insertAdjacentHTML('afterend', cardHtml(t, i)); old.remove(); }
    if (current && current.id === t.id) current = t;
    setActive(idx); paintDepth();
  }

  $('fName').addEventListener('input', () => { hideMsg(); updateConfirm(); });
  $('fEmail').addEventListener('input', () => { hideMsg(); updateConfirm(); });
  $('btnConfirm').onclick = confirm;
  $('btnBack').onclick = closeSheet;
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
      go(firstUpcoming());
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
