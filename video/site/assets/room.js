/* HCP · Sala de reuniones — cliente de la tablet.
   Vanilla JS, sin dependencias. Toda la lógica horaria usa la HORA DE LA SALA que envía el
   servidor (no la zona ni el reloj de la tablet). */
(() => {
  'use strict';

  const CFG = Object.assign(
    { mode: 'tablet', status: '', book: '', cancel: '', finish: '', watch: '', month: '', csrf: '', min: 15, max: 240, slot: 15, workStart: 420, workEnd: 1260, maxDays: 90, maxBack: 0, refreshMs: 30000, idleMs: 90000 },
    window.ROOM_CFG || {});
  // Dos pantallas, un mismo cliente: «tablet» (kiosco: teclado propio, pantalla completa, vuelve a «hoy») y «pc» (la persona de AD:
  // teclado normal, sin kiosco, y puede cancelar lo que reservó).
  const PC = CFG.mode === 'pc';
  document.documentElement.classList.add(PC ? 'is-pc' : 'is-tablet');
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const hhmm = min => pad(Math.floor(min / 60) % 24) + ':' + pad(min % 60);
  const durLabel = m => m < 60 ? m + ' min' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) : (m / 60) + ' h');
  // Sin AD (mientras el login de la web no esté encendido) la persona se elige en un selector de nombres de la barra; con AD lo pone el servidor.
  // Quién reserva: un desplegable con las personas del padrón. En el PC sin AD hay dos (la barra y la ventana de reserva) y se mantienen iguales;
  // en la tablet solo el de la ventana, con «Otra persona» para visitas (entonces se escribe el nombre). Con AD no hay desplegable: lo pone el servidor.
  const OTRA = '__otra';
  const quien = () => { const o = document.getElementById('fOtra'); if (o && o.checked) return OTRA; const f = document.getElementById('fPersona'); if (f) return f.value; const s = document.getElementById('pcPersona'); return s ? s.value : ''; };
  const persona = () => { const v = quien(); return v === OTRA ? '' : v; };
  const hayDesplegable = () => !!document.getElementById('fPersona');
  const day = d => `${CFG.status}${CFG.status.includes('?') ? '&' : '?'}date=${d}` + (CFG.selector ? '&yo=' + encodeURIComponent(persona()) : '');

  /* ---------------- Reloj (hora de la sala, anclado al servidor) ---------------- */
  const clock = { nowMs: null, offsetMin: 0, at: 0 };
  const localMs = () => clock.nowMs == null
    ? Date.now() - new Date().getTimezoneOffset() * 60000
    : clock.nowMs + (performance.now() - clock.at) + clock.offsetMin * 60000;
  function nowParts() {
    const d = new Date(localMs());
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
  }
  const nowMin = () => { const p = nowParts(); return p.hh * 60 + p.mm; };

  /* ---------------- Fechas (cadenas yyyy-MM-dd, cálculo en UTC para evitar DST) ---------------- */
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fromDate = dt => ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  const addDays = (s, n) => { const dt = toDate(s); dt.setUTCDate(dt.getUTCDate() + n); return fromDate(dt); };
  const fmt = (s, o) => new Intl.DateTimeFormat('es-ES', Object.assign({ timeZone: 'UTC' }, o)).format(toDate(s));
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const longDate = s => cap(fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  const midDate = s => cap(fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }));
  const shortDate = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
  const todayStr = () => { const p = nowParts(); return ymd(p.y, p.m, p.d); };
  const maxDateStr = () => addDays(todayStr(), CFG.maxDays);
  const minDateStr = () => addDays(todayStr(), -CFG.maxBack);          // hacia atrás solo se consulta (historial); reservar, solo de hoy en adelante

  /* ---------------- Estado ---------------- */
  let status = null;       // última respuesta de /api/status
  const meetById = {};     // reuniones mostradas (para el detalle al pulsar)
  let selected = null;     // día consultado (null = hoy)
  let version = null;
  let refreshing = false, refreshAgain = false;
  const viewDate = () => {
    const t = todayStr();
    if (!selected || selected < minDateStr()) selected = null;
    return selected || t;
  };

  /* ---------------- Utilidades de UI ---------------- */
  function setText(id, t) { $(id).textContent = t; }
  function show(id, on) { $(id).classList.toggle('d-none', !on); }
  function showError(msg) { setText('errorBar', msg || ''); show('errorBar', !!msg); }
  const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;

  function openOv(el) { el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); }
  function closeOv(el) { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); }
  const isOpen = el => el.classList.contains('open');

  /* =========================================================
     Panel principal y agenda
     ========================================================= */
  async function refresh() {
    if (refreshing) { refreshAgain = true; return; }       // llegó otro cambio mientras cargaba: se vuelve a pedir al terminar (no se pierde)
    refreshing = true;
    const wanted = viewDate();
    try {
      const r = await fetch(day(wanted), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const s = await r.json();
      if (version && s.version && s.version !== version) { location.reload(); return; } // el servidor se ha actualizado
      version = s.version;
      clock.nowMs = s.nowMs; clock.offsetMin = s.utcOffsetMinutes; clock.at = performance.now();
      if (s.date !== viewDate()) { refreshing = false; return refresh(); }  // el usuario cambió de día mientras cargaba
      status = s;
      render();
    } catch (e) {
      showError('Sin conexión con el servidor. Reintentando…');
    } finally {
      refreshing = false;
      if (refreshAgain) { refreshAgain = false; refresh(); }
    }
  }

  function render() {
    const s = status;
    if (!s) return;
    const v = viewDate(), today = todayStr(), isToday = v === today;
    const busy = s.isBusy;

    $('app').classList.remove('is-loading');
    $('app').classList.toggle('is-busy', busy);
    $('app').classList.toggle('is-free', !busy);
    setText('stateLabel', busy ? 'Ocupada' : 'Libre');
    setText('roomName', s.roomName || '');
    showError(s.error || '');

    // Subtítulo
    let sub;
    if (busy) sub = s.current.isAllDay ? 'Ocupada todo el día' : `Libre a partir de las ${s.current.endLocal}`;
    else sub = s.freeUntil ? `Libre hasta las ${s.freeUntil}` : 'Libre el resto del día';
    setText('stateSub', sub);

    // Reunión actual / siguiente
    const f = busy ? s.current : s.next;
    show('focusCard', !!f);
    $('focusCard').dataset.id = f ? f.id : '';
    if (f) {
      meetById[f.id] = f;
      setText('focusLabel', busy ? 'Reunión actual' : 'Siguiente reunión');
      setText('focusTitle', f.subject);
      setText('focusTime', f.isAllDay ? 'Todo el día' : `${f.startLocal} – ${f.endLocal}`);
      setText('focusOrg', f.organizer ? 'Organiza: ' + f.organizer : '');
    }

    // Navegación de día
    setText('dayShort', isToday ? 'Hoy' : (v === addDays(today, 1) ? 'Mañana' : cap(shortDate(v))));
    setText('dayLong', midDate(v));
    $('btnPrev').disabled = v <= minDateStr();
    $('btnNext').disabled = v >= maxDateStr();
    show('btnToday', !isToday);
    show('viewing', !isToday);
    const pasado = v < today;
    if (!isToday) setText('viewingText', (pasado ? 'Historial · ' : 'Consultando ') + longDate(v));
    setText('bookLabel', pasado ? 'Día pasado · solo consulta' : isToday ? 'Reservar sala' : 'Reservar el ' + shortDate(v));
    $('btnBook').disabled = pasado;
    // Sala ocupada: «Reservar» se hace pequeño y aparece «Fin de ocupación» (si esta pantalla puede finalizar la reunión en curso)
    const conFin = !!(busy && isToday && s.current && s.current.canFinish && !s.current.isAllDay);
    show('btnEnd', conFin); $('bookRow').classList.toggle('con-fin', conFin);
    if (!conFin) resetEnd();                       // no se reserva en el pasado: hay que volver a hoy o ir hacia delante

    // Agenda del día mostrado
    const nm = nowMin();
    let items = s.meetings || [];
    // Hoy: arriba las próximas; debajo, lo ya celebrado hoy (con su hora real de fin), para que lo que se finaliza no «desaparezca».
    let hechas = [];
    if (isToday) {
      hechas = items.filter(m => m.endMin <= nm && !(s.current && m.id === s.current.id));
      items = items.filter(m => m.endMin > nm && !(s.current && m.id === s.current.id));
    }
    setText('agendaTitle', isToday ? 'Próximas reuniones' : 'Reuniones del día');
    setText('agendaEmpty', isToday ? 'No hay más reuniones hoy' : 'Sin reuniones este día');
    show('agendaEmpty', items.length === 0 && hechas.length === 0);

    const ul = $('agenda');
    ul.textContent = '';
    if (items.length === 0 && hechas.length > 0) { const v = document.createElement('li'); v.className = 'a-vacio'; v.textContent = 'No hay más reuniones hoy'; ul.append(v); }
    const pinta = (m, i, hecha) => {
      const li = document.createElement('li');
      meetById[m.id] = m; li.dataset.id = m.id; li.tabIndex = 0; li.setAttribute('role', 'button');
      if (hecha) li.className = 'is-hecha';
      else if (isToday && i === 0) li.className = 'is-next';
      const t = document.createElement('div');
      const a = document.createElement('span'); a.className = 'a-time';
      a.textContent = m.isAllDay ? 'Todo el día' : m.startLocal;
      t.append(a);
      if (!m.isAllDay) { const e = document.createElement('span'); e.className = 'a-end'; e.textContent = '→ ' + m.endLocal; t.append(e); }
      const d = document.createElement('div');
      const ti = document.createElement('span'); ti.className = 'a-title'; ti.textContent = m.subject; d.append(ti);
      if (m.organizer) { const o = document.createElement('span'); o.className = 'a-org'; o.textContent = m.organizer + (hecha && m.endedEarly ? ` · terminó antes (previsto ${m.plannedEndLocal})` : ''); d.append(o); }
      li.append(t, d);
      ul.append(li);
    };
    items.forEach((m, i) => pinta(m, i, false));
    if (hechas.length) {
      const h = document.createElement('li'); h.className = 'a-sep'; h.textContent = 'Ya celebradas hoy'; ul.append(h);
      hechas.forEach((m, i) => pinta(m, i, true));
    }
    const p = nowParts();
    setText('updated', `${pad(p.hh)}:${pad(p.mm)}`);
  }

  /* Detalle de la reunión al pulsarla (reunión actual, siguiente o cualquiera de la agenda) */
  function openMeeting(id, fecha) {
    const m = meetById[id]; if (!m || !status) return;
    const d = fecha || status.date, hoy = todayStr(), cur = status.current && status.current.id === m.id;
    const dur = m.endMin - m.startMin, h = Math.floor(dur / 60), mi = dur % 60;
    const badge = $('mtBadge'); badge.classList.toggle('is-now', !!cur);
    badge.textContent = cur ? 'En curso' : ((d < hoy || (d === hoy && m.endMin <= nowMin())) ? (m.endedEarly ? 'Finalizada antes' : 'Finalizada') : 'Programada');
    setText('mtTitle', m.subject);
    setText('mtDate', longDate(d));
    setText('mtTime', m.isAllDay ? 'Todo el día' : `${m.startLocal} – ${m.endLocal}` + (m.endedEarly ? ` (previsto hasta las ${m.plannedEndLocal})` : ''));
    setText('mtDur', m.isAllDay ? '—' : (h ? h + ' h' : '') + (h && mi ? ' ' : '') + (mi ? mi + ' min' : ''));
    setText('mtOrg', (m.organizer || '—') + (m.source === 'tablet' ? ' · tablet' : ''));
    const terminada = d < hoy || (d === hoy && m.endMin <= nowMin());
    // La reunión en curso se FINALIZA (la sala queda libre y la reserva se queda en el historial del día); la futura se cancela.
    cancelId = m.canCancel && !terminada ? m.id : null; cancelArmed = false; finishMode = !!cur && !m.isAllDay;
    setText('mtCancel', finishMode ? 'Finalizar reserva' : 'Cancelar reserva'); show('mtCancel', !!cancelId);
    setText('mtRoom', status.roomName || '—');
    openOv($('meetOverlay'));
  }
  /* «Fin de ocupación»: dos pulsaciones (sin diálogos del navegador); la reunión queda en el historial con su hora de fin real. */
  let endArmed = false, endTimer = null;
  function resetEnd() { endArmed = false; clearTimeout(endTimer); setText('endLabel', 'Fin de ocupación'); $('btnEnd').classList.remove('armado'); }
  $('btnEnd').onclick = async () => {
    const cur = status && status.current; if (!cur || !cur.canFinish) return;
    if (!endArmed) { endArmed = true; $('btnEnd').classList.add('armado'); setText('endLabel', 'Pulsa otra vez: finalizar'); endTimer = setTimeout(resetEnd, 5000); return; }
    clearTimeout(endTimer); $('btnEnd').disabled = true;
    try {
      const r = await fetch(CFG.finish, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CFG.csrf, 'X-Sala': '1' }, body: JSON.stringify({ id: cur.id, persona: persona() }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.success) { monthCache = {}; resetEnd(); refresh(); } else { setText('endLabel', data.message || 'No se pudo finalizar'); endArmed = false; setTimeout(resetEnd, 3500); }
    } catch (e) { setText('endLabel', 'Error de conexión'); endArmed = false; setTimeout(resetEnd, 3500); }
    $('btnEnd').disabled = false;
  };

  let cancelId = null, cancelArmed = false, finishMode = false;
  const closeMeeting = () => closeOv($('meetOverlay'));
  // Cancelar o finalizar lo que reservé desde HCPTools: dos pulsaciones (no hay diálogos del navegador).
  $('mtCancel').onclick = async () => {
    if (!cancelId) return;
    if (!cancelArmed) { cancelArmed = true; setText('mtCancel', finishMode ? 'Pulsa otra vez para finalizar' : 'Pulsa otra vez para cancelar'); return; }
    $('mtCancel').disabled = true;
    try {
      const r = await fetch(finishMode ? CFG.finish : CFG.cancel, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CFG.csrf, 'X-Sala': '1' }, body: JSON.stringify({ id: cancelId, persona: persona() }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.success) { monthCache = {}; closeMeeting(); closeDia(); if (cal) renderCal(); refresh(); } else { setText('mtCancel', data.message || 'No se pudo cancelar'); cancelArmed = false; }
    } catch (e) { setText('mtCancel', 'Error de conexión'); cancelArmed = false; }
    $('mtCancel').disabled = false;
  };
  const pickMeeting = e => { const el = e.target.closest('[data-id]'); if (el && el.dataset.id) openMeeting(el.dataset.id); };
  $('focusCard').setAttribute('role', 'button'); $('focusCard').tabIndex = 0;
  $('focusCard').addEventListener('click', pickMeeting);
  $('agenda').addEventListener('click', pickMeeting);
  [$('focusCard'), $('agenda')].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickMeeting(e); } }));
  $('mtClose').onclick = $('mtOk').onclick = closeMeeting;
  $('meetOverlay').querySelector('.scrim').onclick = closeMeeting;

  /* Cambios al instante, vengan de donde vengan (otra tablet, un PC, una importación): se le pregunta al servidor «¿ha cambiado algo?» y él
     contesta CUANDO cambia (o a los ~25 s, «sin cambios», y se vuelve a preguntar). Sin cambios no hay nada más que hacer: no es un sondeo constante.
     Si el servidor no tiene hueco para esperar, se pregunta despacio (30 s) como antes. Lo que pasa solo con la hora lo resuelve tick(). */
  let watchToken = '';
  async function watch() {
    if (!CFG.watch) { setInterval(refresh, 30000); return; }
    for (;;) {
      let pausa = 0;
      try {
        const r = await fetch(CFG.watch + '&t=' + encodeURIComponent(watchToken), { cache: 'no-store', signal: AbortSignal.timeout(40000) });
        const d = await r.json();
        if (!r.ok || !d.ok) throw new Error('espera');
        if (d.cambio) { monthCache = {}; refresh(); if (cal) renderCal(); }
        watchToken = d.token || '';
        if (d.ocupado) pausa = 30000;
      } catch (e) { pausa = 5000; }          // sin conexión: se reintenta pronto
      if (pausa) await new Promise(res => setTimeout(res, pausa));
    }
  }

  /* Reloj: se repinta cada segundo; cada minuto se reevalúa la agenda */
  let lastMin = -1;
  function tick() {
    const p = nowParts();
    setText('time', `${pad(p.hh)}:${pad(p.mm)}`);
    setText('date', longDate(todayStr()));
    if (p.mm !== lastMin) {
      lastMin = p.mm;
      if (status) {
        render();
        const nm = p.hh * 60 + p.mm;
        const crossed = (status.current && nm >= status.current.endMin) || (status.next && nm >= status.next.startMin);
        if (crossed) refresh();
      }
      if (!PC && p.hh === 3 && p.mm === 0) location.reload(); // recarga diaria de mantenimiento (tablet)
    }
  }

  function goDay(date) { selected = date; refresh(); render(); bump(); }
  $('btnPrev').onclick = () => goDay(addDays(viewDate(), -1));
  $('btnNext').onclick = () => goDay(addDays(viewDate(), 1));
  $('btnToday').onclick = $('btnBackToday').onclick = () => goDay(todayStr());
  $('btnCal').onclick = () => openCalendar(viewDate(), d => goDay(d), null, true);

  /* =========================================================
     Calendario (selector de día)
     ========================================================= */
  let cal = null; // { value, month, onPick, min }
  const WEEK = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  $('calWeek').innerHTML = WEEK.map(w => `<span>${w}</span>`).join('');

  // Las reservas de cada mes se piden de una vez (una petición por mes, no una por día) y se guardan unos segundos.
  let monthCache = {};     // 'AAAA-MM' -> { t, dias: { 'AAAA-MM-DD': [reservas] } }
  async function loadMonth(m) {
    const c = monthCache[m];
    if (c && Date.now() - c.t < 20000) return false;
    try {
      const url = `${CFG.month}${CFG.month.includes('?') ? '&' : '?'}mes=${m}` + (CFG.selector ? '&yo=' + encodeURIComponent(persona()) : '');
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      monthCache[m] = { t: Date.now(), dias: d.dias || {} };
      return true;
    } catch (e) { return false; }                      // sin datos el calendario sigue sirviendo para elegir día
  }

  function openCalendar(value, onPick, min, info) {
    cal = { value, month: value.slice(0, 7) + '-01', onPick, min: min || minDateStr(), info: !!info };   // info: pulsar un día con reservas abre su pop-up   // al elegir día de reserva, min = hoy; al consultar, el historial
    renderCal();
    openOv($('calOverlay'));
  }
  function closeCal() { closeOv($('calOverlay')); cal = null; }

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  function paintCal() {
    if (!cal) return;
    const today = todayStr(), max = maxDateStr(), min = cal.min, key = cal.month.slice(0, 7);
    const dias = (monthCache[key] || {}).dias || {};
    const first = toDate(cal.month), y = first.getUTCFullYear(), mo = first.getUTCMonth();
    const lead = (first.getUTCDay() + 6) % 7, nd = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    const total = Math.ceil((lead + nd) / 7) * 7, ventana = Math.max(60, CFG.workEnd - CFG.workStart);
    const g = $('calGrid'); g.textContent = '';
    for (let i = 0; i < total; i++) {
      const dn = i - lead + 1, fuera = dn < 1 || dn > nd, s = fromDate(new Date(Date.UTC(y, mo, dn)));
      const b = el('button', 'cd'); b.type = 'button';
      if (i % 7 >= 5) b.classList.add('is-fin');
      const fila = el('div', 'fila'); fila.append(el('span', 'n', String(new Date(Date.UTC(y, mo, dn)).getUTCDate())));
      b.append(fila);
      if (fuera) { b.classList.add('is-fuera'); b.disabled = true; b.tabIndex = -1; g.append(b); continue; }
      const ev = dias[s] || [];
      if (s < today) b.classList.add('is-pasado');
      if (s === today) b.classList.add('is-hoy');
      if (s === cal.value) b.classList.add('is-sel');
      if (s < min || s > max) b.disabled = true;
      if (ev.length) {
        fila.append(el('span', 'cuenta', PC ? `${ev.length} ${ev.length === 1 ? 'reserva' : 'reservas'}` : String(ev.length)));
        if (PC) {
          ev.slice(0, 3).forEach(m => {
            const l = el('div', 'ev'); l.append(el('i'), el('b', null, m.startLocal), el('span', null, m.subject + (m.endedEarly ? ' · terminó antes' : '')));
            if (cal.info) l.onclick = e => { e.stopPropagation(); meetById[m.id] = m; openMeeting(m.id, s); };   // una reserva concreta: su ficha
            b.append(l);
          });
          if (ev.length > 3) b.append(el('div', 'nev', `+${ev.length - 3} más`));
        } else {
          const pt = el('div', 'puntos'); ev.slice(0, 6).forEach(() => pt.append(el('i'))); b.append(pt);
        }
        const oc = ev.reduce((a, m) => a + Math.max(0, Math.min(m.endMin, CFG.workEnd) - Math.max(m.startMin, CFG.workStart)), 0) / ventana;
        const bar = el('div', 'barra'), u = el('u', oc > .6 ? 'alta' : ''); u.style.width = Math.min(100, Math.round(oc * 100)) + '%'; bar.append(u); b.append(bar);
      }
      b.setAttribute('aria-label', `${longDate(s)}: ${ev.length ? ev.length + (ev.length === 1 ? ' reserva' : ' reservas') : 'sin reservas'}`);
      b.onclick = () => { if (cal.info && ev.length) { openDia(s, ev); return; } const cb = cal.onPick; closeCal(); cb(s); };
      g.append(b);
    }
    $('calPrev').disabled = cal.month <= min.slice(0, 7) + '-01';
    $('calNext').disabled = cal.month >= max.slice(0, 7) + '-01';
  }

  function renderCal() {
    setText('calTitle', cap(fmt(cal.month, { month: 'long', year: 'numeric' })));
    paintCal();
    const m = cal.month.slice(0, 7);
    loadMonth(m).then(nuevo => { if (nuevo && cal && cal.month.slice(0, 7) === m) paintCal(); });
  }
  function shiftMonth(n) {
    const d = toDate(cal.month); d.setUTCMonth(d.getUTCMonth() + n); cal.month = fromDate(d); renderCal();
  }
  /* Pop-up de un día: todas sus reservas; pulsar una abre su ficha. Desde aquí se va a la agenda del día o se reserva ese día. */
  let diaFecha = null;
  function openDia(fecha, ev) {
    diaFecha = fecha;
    const hoy = todayStr(), pasado = fecha < hoy;
    const badge = $('diaBadge'); badge.textContent = pasado ? 'Día pasado' : fecha === hoy ? 'Hoy' : 'Próximo día'; badge.classList.toggle('is-past', pasado);
    setText('diaTitle', longDate(fecha));
    const ventana = Math.max(60, CFG.workEnd - CFG.workStart);
    const oc = ev.reduce((a, m) => a + Math.max(0, Math.min(m.endMin, CFG.workEnd) - Math.max(m.startMin, CFG.workStart)), 0) / ventana;
    setText('diaSub', `${ev.length} ${ev.length === 1 ? 'reserva' : 'reservas'} · sala ocupada el ${Math.min(100, Math.round(oc * 100))} % del día`);
    const ul = $('diaLista'); ul.textContent = '';
    ev.forEach(m => {
      meetById[m.id] = m;
      const li = el('li'), b = el('button', 'pop-fila'); b.type = 'button';
      const t = el('span', 'pop-t', m.subject); t.append(el('span', 'pop-q', (m.organizer || 'Sin organizador') + (m.source === 'tablet' ? ' · tablet' : '') + (m.endedEarly ? ` · terminó antes (previsto ${m.plannedEndLocal})` : '')));
      b.append(el('span', 'pop-h', `${m.startLocal} – ${m.endLocal}`), t);
      const ic = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ic.setAttribute('class', 'pop-go'); ic.setAttribute('aria-hidden', 'true');
      const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-next'); ic.append(u); b.append(ic);
      b.onclick = () => openMeeting(m.id, fecha);
      li.append(b); ul.append(li);
    });
    $('diaReservar').disabled = pasado;
    openOv($('diaOverlay'));
  }
  function closeDia() { closeOv($('diaOverlay')); }
  $('diaX').onclick = $('diaCerrar').onclick = closeDia;
  $('diaOverlay').querySelector('.scrim').onclick = closeDia;
  $('diaAgenda').onclick = () => { const f = diaFecha; closeDia(); closeCal(); goDay(f); };
  $('diaReservar').onclick = () => { const f = diaFecha; closeDia(); closeCal(); goDay(f); openBook(); };

  $('calPrev').onclick = () => shiftMonth(-1);
  $('calNext').onclick = () => shiftMonth(1);
  $('calClose').onclick = closeCal;
  $('calOverlay').querySelector('.scrim').onclick = closeCal;
  $('calToday').onclick = () => { const cb = cal.onPick; closeCal(); cb(todayStr()); };

  /* =========================================================
     Reserva
     ========================================================= */
  const bk = { date: null, meetings: [], minutes: 30, start: null, busy: false, seq: 0 };
  const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];

  function openBook() {
    bk.date = viewDate() < todayStr() ? todayStr() : viewDate();      // desde el historial se reserva para hoy
    bk.minutes = Math.min(Math.max(30, CFG.min), CFG.max);
    bk.start = null;
    const sb0 = document.querySelector('#bookSheet .sheet-body'); if (sb0) sb0.scrollTop = 0;       // cada reserva empieza arriba del todo
    bk.meetings = status && status.date === bk.date ? status.meetings : [];
    $('fTitle').value = ''; $('fName').value = '';
    if (hayDesplegable()) { const f = $('fPersona'), o = document.getElementById('fOtra'); if (o) o.checked = false; f.value = PC ? ((document.getElementById('pcPersona') || {}).value || '') : ''; if (buscar) { buscar.value = ''; buscar.classList.remove('ok'); sug.classList.add('d-none'); } showName(); }   // en la tablet cada reserva empieza sin nadie elegido
    hideMsg(); show('done', false); $('done').classList.remove('go', 'pausa');
    openOv($('bookSheet'));
    renderBook();
    loadBookDay();
  }
  let doneTimer = null, lastBooking = null;
  function closeBook() { clearTimeout(doneTimer); VK.close(); closeOv($('bookSheet')); }
  const hideDoneMsg = () => show('doneMsg', false);
  $('btnDoneOk').onclick = closeBook;
  // «Cancelar esta reserva» nada más hacerla (por si salió mal): PC con su sesión o nombre; la tablet cancela lo hecho en la tablet.
  $('btnUndo').onclick = async () => {
    if (!lastBooking) return;
    clearTimeout(doneTimer); $('done').classList.add('pausa'); $('btnUndo').disabled = true; hideDoneMsg();
    try {
      const r = await fetch(CFG.cancel, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CFG.csrf, 'X-Sala': '1' }, body: JSON.stringify({ id: lastBooking.id, persona: persona() }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.success) {
        monthCache = {}; lastBooking = null; setText('doneTitle', 'Reserva cancelada'); setText('doneText', 'La sala vuelve a estar libre a esa hora.'); show('doneAcc', false);
        refresh(); doneTimer = setTimeout(closeBook, 2600);
      } else { $('btnUndo').disabled = false; setText('doneMsg', data.message || 'No se pudo cancelar.'); show('doneMsg', true); }
    } catch (e) { $('btnUndo').disabled = false; setText('doneMsg', 'Error de conexión. Inténtalo de nuevo.'); show('doneMsg', true); }
  };

  async function loadBookDay() {
    const mine = ++bk.seq, date = bk.date;
    try {
      const r = await fetch(day(date), { cache: 'no-store' });
      const s = await r.json();
      if (mine !== bk.seq) return;
      clock.nowMs = s.nowMs; clock.offsetMin = s.utcOffsetMinutes; clock.at = performance.now();
      bk.meetings = s.meetings || [];
      if (s.error) showMsg(s.error, true);
    } catch (e) {
      if (mine === bk.seq) showMsg('No se puede comprobar la disponibilidad. Reintenta.', true);
    }
    if (mine === bk.seq) renderBook();
  }

  const free = (s, minutes) => !bk.meetings.some(m => m.startMin < s + minutes && m.endMin > s);

  function slotList() {
    const isToday = bk.date === todayStr(), nm = nowMin(), out = [];
    if (isToday) {
      const ok = nm >= CFG.workStart && nm + bk.minutes <= CFG.workEnd && free(nm, bk.minutes);
      out.push({ key: 'now', label: 'Ahora', min: nm, ok, now: true });
    }
    for (let s = CFG.workStart; s + bk.minutes <= CFG.workEnd; s += CFG.slot)
      out.push({ key: s, label: hhmm(s), min: s, ok: !(isToday && s < nm) && free(s, bk.minutes) });
    return out;
  }

  function renderBook() {
    const today = todayStr();
    setText('bkDayText', (bk.date === today ? 'Hoy · ' : '') + midDate(bk.date));
    $('bkPrev').disabled = bk.date <= today;
    $('bkNext').disabled = bk.date >= maxDateStr();

    // Duraciones
    const dBox = $('durations'); dBox.textContent = '';
    DURATIONS.filter(m => m >= CFG.min && m <= CFG.max).forEach(m => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip' + (m === bk.minutes ? ' on' : ''); b.textContent = durLabel(m);
      b.onclick = () => { bk.minutes = m; renderBook(); };
      dBox.append(b);
    });

    // Horas (las ocupadas o pasadas salen deshabilitadas)
    const slots = slotList();
    if (!slots.some(x => x.key === bk.start && x.ok)) bk.start = (slots.find(x => x.ok) || {}).key ?? null;
    const sBox = $('slots'); sBox.textContent = '';
    slots.forEach(x => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot' + (x.now ? ' now' : '') + (x.key === bk.start ? ' on' : '');
      b.textContent = x.now ? 'Ahora (' + hhmm(x.min) + ')' : x.label;
      b.disabled = !x.ok;
      b.onclick = () => { bk.start = x.key; renderBook(); };
      sBox.append(b);
    });
    const anyOk = slots.some(x => x.ok);
    setText('slotsHint', anyOk ? '' : '— no hay huecos libres con esta duración');

    // Resumen
    const sum = $('summary'); sum.textContent = '';
    const line = (k, v) => { const d = document.createElement('div'); d.append(k + ' '); const b = document.createElement('b'); b.textContent = v; d.append(b); sum.append(d); };
    line('Día', shortDate(bk.date));
    if (bk.start != null) {
      const st = bk.start === 'now' ? nowMin() : bk.start;
      line('Hora', `${hhmm(st)} – ${hhmm(st + bk.minutes)}`);
    }
    line('Duración', durLabel(bk.minutes));
    updateConfirm();
  }

  function updateConfirm() {
    $('btnConfirm').disabled = bk.busy || $('fTitle').value.trim().length < 2 || bk.start == null || !quienOk();
  }
  $('fTitle').addEventListener('input', updateConfirm);
  // ¿Se sabe quién reserva? PC sin AD: hay que elegir a alguien. Tablet con lista: alguien o «otra persona» con su nombre escrito. Con AD o sin lista: sí.
  function quienOk() {
    if (!hayDesplegable()) return !CFG.selector || !!persona();
    const v = quien();
    return v === OTRA ? $('fName').value.trim().length >= 2 : v !== '';
  }
  function showName() {      // «Otra persona» marcada: se bloquea el desplegable y aparece el campo del nombre
    const otra = quien() === OTRA, f = document.getElementById('fNameField');
    if (f) f.classList.toggle('d-none', !otra);
    const s = document.getElementById('fPersona'); if (s) s.disabled = otra;
    if (buscar) { buscar.disabled = otra; if (otra) { sug.classList.add('d-none'); VK.close(); } }
  }
  $('fName').addEventListener('input', updateConfirm);
  /* Tablet: «Quién reserva» es un buscador. Al tocarlo sale el teclado; según se escribe se filtra la lista y se toca el nombre. */
  const buscar = document.getElementById('fBuscar'), sug = document.getElementById('fSug');
  const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function pintaSug() {
    if (!buscar) return;
    const q = plano(buscar.value).trim().split(/\s+/).filter(Boolean), sel = $('fPersona');
    sug.textContent = '';
    if (!q.length || buscar.classList.contains('ok')) { sug.classList.add('d-none'); buscar.setAttribute('aria-expanded', 'false'); return; }
    const res = [...sel.options].filter(o => o.value && q.every(t => plano(o.textContent).includes(t))).slice(0, 30);
    if (!res.length) { const li = el('li', 'vacio', 'Nadie con ese nombre. ¿Es una visita? Marca «Otra persona».'); sug.append(li); }
    res.forEach(o => { const li = el('li'), b = el('button', null, o.textContent); b.type = 'button'; b.onpointerdown = e => e.preventDefault(); b.onclick = () => eligePersona(o.value, o.textContent); li.append(b); sug.append(li); });
    sug.classList.remove('d-none'); buscar.setAttribute('aria-expanded', 'true');
  }
  function eligePersona(login, nombre) {
    $('fPersona').value = login; buscar.value = nombre; buscar.classList.add('ok');
    sug.classList.add('d-none'); buscar.setAttribute('aria-expanded', 'false'); VK.close(); buscar.blur(); updateConfirm();
  }
  if (buscar) {
    buscar.addEventListener('input', () => { buscar.classList.remove('ok'); $('fPersona').value = ''; pintaSug(); updateConfirm(); });
    buscar.addEventListener('focus', () => setTimeout(() => { const f = buscar.closest('.field'); if (f) f.scrollIntoView({ block: 'start' }); pintaSug(); }, 120));   // sube el campo para que la lista quede por encima del teclado
  }
  const chkOtra = document.getElementById('fOtra');
  if (chkOtra) chkOtra.addEventListener('change', () => { showName(); updateConfirm(); if (chkOtra.checked) $('fName').focus(); });
  if (hayDesplegable()) $('fPersona').addEventListener('change', () => {
    showName(); updateConfirm();
    const b = document.getElementById('pcPersona');                    // PC: la barra y la ventana van a la par
    if (b && $('fPersona').value !== OTRA) { b.value = $('fPersona').value; b.dispatchEvent(new Event('change')); }
  });

  function showMsg(t, warn) { const m = $('bookMsg'); m.textContent = t; m.classList.toggle('warn', !!warn); m.classList.remove('d-none'); }
  function hideMsg() { $('bookMsg').classList.add('d-none'); }

  async function confirmBooking() {
    if (bk.busy) return;
    if (!quienOk()) { showMsg(hayDesplegable() && quien() === OTRA ? 'Escribe el nombre de la persona.' : 'Elige quién reserva.', true); return; }
    bk.busy = true; hideMsg();
    $('btnConfirm').textContent = 'Reservando…'; updateConfirm();
    try {
      const r = await fetch(CFG.book, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF': CFG.csrf, 'X-Sala': '1' },
        body: JSON.stringify({
          title: $('fTitle').value.trim(),
          organizer: PC ? '' : (quien() === OTRA || !hayDesplegable() ? $('fName').value.trim() : ''),
          persona: persona(),
          date: bk.date,
          start: bk.start === 'now' ? 'now' : hhmm(bk.start),
          minutes: bk.minutes
        })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.success) {
        VK.close(); monthCache = {};
        const m = data.meeting;
        lastBooking = m ? { id: m.id } : null;
        setText('doneTitle', 'Reserva confirmada');
        setText('doneText', `${$('fTitle').value.trim()} · ${midDate(bk.date)} · ${m ? m.startLocal + ' – ' + m.endLocal : ''}`);
        hideDoneMsg(); show('doneAcc', true); $('btnUndo').disabled = false; $('btnUndo').hidden = !lastBooking;
        const dn = $('done'); dn.classList.remove('go', 'pausa'); show('done', true); void dn.offsetWidth; dn.classList.add('go');   // la animación empieza aquí
        refresh();
        clearTimeout(doneTimer); doneTimer = setTimeout(closeBook, 7800);
      } else {
        showMsg(data.message || 'No se pudo completar la reserva.');
        if (r.status === 409) loadBookDay();
      }
    } catch (e) {
      showMsg('Error de conexión. Inténtalo de nuevo.');
    } finally {
      bk.busy = false;
      $('btnConfirm').textContent = 'Confirmar reserva';
      updateConfirm();
    }
  }

  function setBookDate(d) { bk.date = d; bk.start = null; hideMsg(); bk.meetings = []; renderBook(); loadBookDay(); }
  $('btnBook').onclick = openBook;
  $('btnSheetClose').onclick = $('btnCancel').onclick = closeBook;
  $('btnConfirm').onclick = confirmBooking;
  $('bkPrev').onclick = () => setBookDate(addDays(bk.date, -1));
  $('bkNext').onclick = () => setBookDate(addDays(bk.date, 1));
  $('bkDay').onclick = () => openCalendar(bk.date, setBookDate, todayStr());   // al reservar, nunca antes de hoy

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
      [{ k: 'dead' }, '@', { k: 'space' }, '?', '!', { k: 'done' }]
    ];
    let target = null, shift = false, dead = 0; // dead: 0 ninguno, 1 acento, 2 diéresis

    function build() {
      el.textContent = '';
      ROWS.forEach(row => {
        const r = document.createElement('div'); r.className = 'vk-row';
        row.forEach(key => {
          const b = document.createElement('button');
          b.type = 'button'; b.tabIndex = -1;
          if (typeof key === 'string') { b.dataset.ch = key; b.textContent = key; }
          else {
            b.dataset.k = key.k;
            if (key.k === 'back') { b.className = 'wide'; b.innerHTML = icon('i-back'); b.setAttribute('aria-label', 'Borrar'); }
            if (key.k === 'shift') { b.className = 'wide'; b.innerHTML = icon('i-shift'); b.setAttribute('aria-label', 'Mayúsculas'); }
            if (key.k === 'dead') { b.className = 'wide'; b.textContent = '´'; b.setAttribute('aria-label', 'Acento'); }
            if (key.k === 'space') { b.className = 'space'; b.textContent = 'espacio'; b.style.fontSize = '1rem'; }
            if (key.k === 'done') { b.className = 'done-key'; b.textContent = 'Hecho'; }
          }
          r.append(b);
        });
        el.append(r);
      });
      el.addEventListener('mousedown', e => e.preventDefault());      // no robar el foco al input
      el.addEventListener('pointerdown', e => {
        const b = e.target.closest('button'); if (!b) return;
        e.preventDefault();
        if (b.dataset.k === 'done') return;   // «Hecho» cierra el teclado al SOLTAR, no al tocar: si no, el clic cae en lo que hay debajo («Confirmar reserva») y reserva sola
        press(b);
      });
      // «Hecho» cierra con pointerup (siempre llega, también en Firefox con pantalla táctil, donde el click tras un pointerdown cancelado no está garantizado:
      // si no llegaba, el teclado no se cerraba nunca y tapaba «Cancelar» y «Confirmar»). El clic que pueda venir detrás se descarta, para que no pulse lo de debajo.
      el.addEventListener('pointerup', e => {
        const b = e.target.closest('button');
        if (b && b.dataset.k === 'done') { e.preventDefault(); sinClicHasta = Date.now() + 350; press(b); }
      });
      el.addEventListener('click', e => {        // sin puntero (accesibilidad): el click solo
        const b = e.target.closest('button');
        if (b && b.dataset.k === 'done') { e.preventDefault(); press(b); }
      });
    }
    let sinClicHasta = 0;
    // Solo UN clic y solo justo después de soltar «Hecho» (el fantasma llega en milisegundos): un toque deliberado después nunca se pierde.
    document.addEventListener('click', e => { if (Date.now() < sinClicHasta) { sinClicHasta = 0; e.preventDefault(); e.stopPropagation(); } }, true);

    const needCap = () => {
      if (!target) return false;
      const s = target.selectionStart ?? target.value.length, before = target.value.slice(0, s);
      return before.length === 0 || /[.!?]\s$/.test(before);
    };
    const upper = () => shift || needCap();

    function paint() {
      const up = upper();
      el.querySelectorAll('button[data-ch]').forEach(b => {
        const c = b.dataset.ch; if (/[a-zñ]/.test(c)) b.textContent = up ? c.toUpperCase() : c;
      });
      const sh = el.querySelector('[data-k="shift"]'); if (sh) sh.classList.toggle('on', shift);
      const de = el.querySelector('[data-k="dead"]'); if (de) { de.classList.toggle('on', dead > 0); de.textContent = dead === 2 ? '¨' : '´'; }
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
      else if (k === 'space') { insert(' '); }
      else if (k === 'done') { close(); if (target) target.blur(); return; }
      else if (b.dataset.ch != null) {
        let c = b.dataset.ch;
        if (/[a-zñ]/.test(c) && upper()) c = c.toUpperCase();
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
      setTimeout(() => t.scrollIntoView({ block: 'nearest' }), 50);
    }
    function close() {
      el.classList.remove('open'); el.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('kb-open');
      // Al tocar el buscador de personas la hoja se desplaza para dejar sitio a las sugerencias; al cerrar el teclado ese desplazamiento
      // se quedaba y el campo del título quedaba escondido arriba (sin título, «Confirmar» en gris). Se vuelve siempre arriba.
      const sb = document.querySelector('#bookSheet .sheet-body'); if (sb) sb.scrollTop = 0;
    }

    document.addEventListener('focusin', e => { if (!PC && e.target.classList && e.target.classList.contains('vk-input')) open(e.target); });
    document.addEventListener('input', e => { if (e.target === target) paint(); });
    document.addEventListener('pointerdown', e => {
      if (!el.classList.contains('open')) return;
      if (el.contains(e.target) || (e.target.closest && e.target.closest('#fSug')) || (e.target.classList && e.target.classList.contains('vk-input'))) return;   // tocar un nombre de la lista no cierra el teclado antes de tiempo
      close();
    }, true);
    document.addEventListener('keyup', () => paint());
    return { close };
  })();

  /* =========================================================
     Modo kiosco: pantalla completa, sin zoom, sin reposo, vuelta a «hoy»
     ========================================================= */
  let fsAuto = true;
  try {
    const q = new URLSearchParams(location.search).get('fs');
    if (q === '0') localStorage.setItem('sala.fs', '0');
    if (q === '1') localStorage.setItem('sala.fs', '1');
    fsAuto = localStorage.getItem('sala.fs') !== '0';
  } catch (e) { /* sin almacenamiento: seguimos con el valor por defecto */ }

  const inFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function enterFs() {
    const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!f) return;
    try { const p = f.call(el); if (p && p.catch) p.catch(() => {}); } catch (e) { /* lo intentamos en el siguiente toque */ }
  }
  function exitFs() {
    const f = document.exitFullscreen || document.webkitExitFullscreen;
    if (f) { try { f.call(document); } catch (e) { } }
  }
  // El navegador solo permite pantalla completa tras un gesto del usuario: se pide en cada toque si no lo está.
  if (!PC) document.addEventListener('pointerdown', () => { if (fsAuto && !inFs()) enterFs(); }, true);
  $('btnFs').onclick = () => { if (inFs()) { fsAuto = false; exitFs(); } else { fsAuto = true; enterFs(); } };

  let wake = null;
  async function keepAwake() {
    if (PC) return;
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wake) {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      }
    } catch (e) { /* no soportado: configurar el reposo en el sistema (ver README) */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); refresh(); } });

  // Sin zoom por gestos, sin menú contextual, sin arrastrar
  if (!PC) {
    ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dragstart'].forEach(ev =>
      document.addEventListener(ev, e => e.preventDefault()));
    document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });
  }

  // Si nadie toca la pantalla durante un rato, vuelve a «hoy» y cierra cualquier ventana
  let idleTimer = null;
  function idleReset() {
    const dirty = isOpen($('bookSheet')) || isOpen($('calOverlay')) || isOpen($('diaOverlay')) || isOpen($('meetOverlay')) || selected;
    if (!dirty) return;
    closeMeeting(); closeDia(); closeCal(); closeBook(); selected = null; refresh(); render();
  }
  function bump() { if (PC) return; clearTimeout(idleTimer); idleTimer = setTimeout(idleReset, CFG.idleMs); }   // solo la tablet vuelve sola a «hoy»
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, bump, { passive: true, capture: true }));

  /* Selector de nombres (solo sin AD): se recuerda la elección en este navegador y, al cambiarla, se repinta lo que es «mío» */
  const sel = CFG.selector && document.getElementById('pcPersona');
  if (sel) {
    try { const v = localStorage.getItem('sala.persona'); if (v && [...sel.options].some(o => o.value === v)) sel.value = v; } catch (e) { /* sin almacenamiento */ }
    sel.addEventListener('change', () => { try { localStorage.setItem('sala.persona', sel.value); } catch (e) { } const f = document.getElementById('fPersona'); if (f && f.value !== sel.value && !isOpen($('bookSheet'))) f.value = sel.value; refresh(); updateConfirm(); });
  }

  /* ---------------- Arranque ---------------- */
  tick();
  setInterval(tick, 1000);
  refresh();
  setInterval(refresh, CFG.refreshMs);     // refresco de seguridad (5 min): por si el aviso falla o el servidor se actualiza
  watch();
  keepAwake();
  bump();
})();
