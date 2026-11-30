/* HCP · Sala de reuniones — MAQUETA para grabar vídeo.
   Servidor falso dentro del navegador: la pantalla es la real (assets/room.js + site.css), pero los datos son de ejemplo y no se guarda nada
   (al recargar la página vuelve todo al principio). Se carga ANTES de room.js.

   Parámetros de la dirección (se pueden combinar):
     ?hora=11:20      la hora «de mentira» con la que arranca (por defecto 11:20). Cambia lo que se ve: ocupada, libre, etc.
     &parar           congela el reloj (el minuto no avanza): útil para tomas largas con la misma pantalla
     &libre           atajo: arranca a las 12:20, con la sala libre entre dos reuniones
*/
(function () {
  'use strict';
  const CFG = window.ROOM_CFG = window.ROOM_CFG || {};
  const PC = CFG.mode === 'pc';
  const P = new URLSearchParams(location.search);
  CFG.idleMs = 1e9;            // en el vídeo la tablet no vuelve sola a «hoy»
  CFG.refreshMs = 1e9;

  /* ---------- Reloj de mentira ---------- */
  let hh = 11, mm = 20;
  const q = P.get('hora') || (P.has('libre') ? '12:20' : '');
  const m = /^(\d{1,2}):(\d{2})$/.exec(q);
  if (m) { hh = Math.min(23, +m[1]); mm = Math.min(59, +m[2]); }
  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
  const t0 = performance.now(), base = hoy0.getTime() + (hh * 60 + mm) * 60000;
  const congelado = P.has('parar');
  const nowMs = () => base + (congelado ? 0 : Math.round(performance.now() - t0));
  const OFFSET = -new Date().getTimezoneOffset();                  // la «hora de la sala» es la del navegador
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const TODAY = ymd(hoy0);
  const nowMin = () => { const d = new Date(nowMs()); return d.getHours() * 60 + d.getMinutes(); };

  /* ---------- Datos de ejemplo (personas, títulos, reuniones) ---------- */
  const YO = { login: 'ana.perez', nombre: 'Ana Pérez Sánchez' };          // quien mira en la versión PC
  const GENTE = [
    ['marta.gil', 'Marta Gil Romero'], ['luis.perez', 'Luis Pérez Navarro'], ['carlos.ruiz', 'Carlos Ruiz Almagro'], ['ana.perez', 'Ana Pérez Sánchez'],
    ['elena.mora', 'Elena Mora Quintana'], ['javier.lopez', 'Javier López Cano'], ['lucia.vega', 'Lucía Vega Pastor'], ['pablo.diaz', 'Pablo Díaz Montes'],
    ['sara.ortiz', 'Sara Ortiz Beltrán'], ['david.fuentes', 'David Fuentes Gallardo']];
  const TITULOS = ['Revisión de planos · Marbella', 'Llamada con cliente · Torre Norte', 'Comité de obra', 'Coordinación BIM', 'Entrevista candidato/a', 'Seguimiento de licencias',
    'Presentación a propiedad', 'Reunión de equipo · Arquitectura', 'Cierre de memoria de calidades', 'Visita de proveedor', 'Planificación semanal', 'Revisión de presupuesto',
    'Coordinación con ingeniería', 'Sesión de diseño · Fachada', 'Control de cambios', 'Formación Revit'];
  let seq = 0;
  const events = [];
  const add = (fecha, ini, fin, titulo, quien, origen, prevista) => events.push({ id: 'm' + (++seq), fecha, ini, fin, prevista: prevista ?? null, titulo, quien, origen, cancelada: false });

  // Hoy: pasadas (una terminó antes de tiempo), en curso (a las 11:20), y próximas
  add(TODAY, 8 * 60 + 30, 9 * 60 + 15, 'Reunión de equipo · Arquitectura', GENTE[0], 'pc');
  add(TODAY, 9 * 60 + 30, 10 * 60 + 20, 'Revisión de planos · Marbella', GENTE[2], 'pc', 11 * 60);      // previsto hasta las 11:00, terminó 10:20
  add(TODAY, 11 * 60, 12 * 60, 'Llamada con cliente · Torre Norte', GENTE[3], 'pc');
  add(TODAY, 12 * 60 + 30, 13 * 60 + 30, 'Comité de obra', GENTE[1], 'tablet');
  add(TODAY, 16 * 60, 17 * 60, 'Entrevista candidato/a · BIM', GENTE[4], 'pc');
  add(TODAY, 17 * 60 + 30, 18 * 60, 'Seguimiento de licencias', GENTE[7], 'tablet');

  // Historial (últimas 6 semanas) y agenda de los próximos días: generado con una semilla fija, así el vídeo es repetible
  let s = 20261130; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pick = a => a[Math.floor(rnd() * a.length)];
  for (let d = -42; d <= 21; d++) {
    if (d === 0) continue;
    const dia = addDays(hoy0, d); const wd = dia.getDay(); if (wd === 0 || wd === 6) continue;
    const n = d < 0 ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 3);       // 2-4 en el pasado, 1-3 en el futuro
    let cursor = 8 * 60 + 30 + Math.floor(rnd() * 4) * 15;
    const usados = new Set();
    for (let i = 0; i < n && cursor < 18 * 60; i++) {
      const dur = pick([30, 45, 60, 60, 90]);
      const ini = cursor, fin = Math.min(ini + dur, 20 * 60 + 30);
      const quien = pick(GENTE), temprano = d < 0 && rnd() < 0.3;                  // el 30 % del historial terminó antes de tiempo
      const realFin = temprano ? ini + Math.max(15, Math.floor(dur * (0.4 + rnd() * 0.4) / 15) * 15) : fin;
      add(ymd(dia), ini, realFin, (() => { let t; do { t = pick(TITULOS); } while (usados.has(t)); usados.add(t); return t; })(), quien, rnd() < 0.35 ? 'tablet' : 'pc', temprano ? fin : null);
      cursor = fin + pick([30, 45, 60, 90, 120]);
    }
  }

  /* ---------- Lo que el servidor real devuelve ---------- */
  const esMia = e => PC && e.quien[0] === YO.login;
  function dto(e, ref) {
    const finMin = e.fecha > ref ? 1440 : e.fecha < ref ? 0 : e.fin;       // (todo cae en su día, por simplicidad)
    const termino = e.fecha < TODAY || (e.fecha === TODAY && e.fin <= nowMin());
    const empezo = e.fecha < TODAY || (e.fecha === TODAY && e.ini <= nowMin());
    const mia = esMia(e);
    return { id: e.id, subject: e.titulo, organizer: e.quien[1], startLocal: hm(e.ini), endLocal: hm(e.fin), startMin: e.ini, endMin: finMin === 1440 ? 1440 : e.fin,
      isTeams: false, isAllDay: false, source: e.origen, mine: mia,
      canCancel: !termino && (mia || (!PC && e.origen === 'tablet')),
      canFinish: !termino && empezo && (mia || !PC),
      endedEarly: e.prevista !== null, plannedEndLocal: e.prevista !== null ? hm(e.prevista) : null };
  }
  const vivas = f => events.filter(e => !e.cancelada && e.fecha === f).sort((a, b) => a.ini - b.ini);

  function estado(fecha) {
    const sel = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : TODAY;
    const nm = nowMin();
    const de = vivas(TODAY), cur = de.find(e => e.ini <= nm && e.fin > nm) || null, sig = de.find(e => e.ini > nm) || null;
    return { roomName: 'Sala de Reuniones', version: 'maqueta', nowMs: nowMs(), utcOffsetMinutes: OFFSET, today: TODAY, date: sel, isToday: sel === TODAY, isBusy: !!cur,
      current: cur ? dto(cur, TODAY) : null, next: sig ? dto(sig, TODAY) : null, freeUntil: !cur && sig ? hm(sig.ini) : null,
      meetings: vivas(sel).map(e => dto(e, sel)), error: null };
  }
  function mes(mesStr) {
    const dias = {}; const [y, mo] = mesStr.split('-').map(Number);
    for (let d = 1; d <= 31; d++) {
      const f = `${y}-${pad(mo)}-${pad(d)}`; if (new Date(f + 'T00:00:00').getMonth() + 1 !== mo) break;
      const l = vivas(f); if (l.length) dias[f] = l.map(e => dto(e, f));
    }
    return { ok: true, mes: mesStr, dias, error: null };
  }
  const nombreDe = login => { const g = GENTE.find(x => x[0] === login); return g ? g : null; };
  function reservar(b) {
    const titulo = String(b.title || '').trim(); if (titulo.length < 2) return [422, { success: false, message: 'Escribe un título para la reunión.' }];
    const fecha = String(b.date || TODAY), nm = nowMin(), mins = +b.minutes || 30;
    if (fecha < TODAY) return [422, { success: false, message: 'No se puede reservar en una fecha pasada.' }];
    const ini = b.start === 'now' || !b.start ? nm : (([h, mi]) => h * 60 + mi)(String(b.start).split(':').map(Number));
    if (fecha === TODAY && ini < nm - 1) return [422, { success: false, message: 'La hora de inicio ya ha pasado.' }];
    const fin = ini + mins;
    const choque = vivas(fecha).find(e => e.ini < fin && e.fin > ini);
    if (choque) return [409, { success: false, conflict: true, message: `La sala ya está reservada de ${hm(choque.ini)} a ${hm(choque.fin)}.` }];
    const quien = PC ? [YO.login, YO.nombre] : (nombreDe(b.persona) || ['', String(b.organizer || 'Tablet de la sala')]);
    add(fecha, ini, fin, titulo, quien, PC ? 'pc' : 'tablet');
    return [200, { success: true, message: 'Reserva confirmada.', meeting: dto(events[events.length - 1], fecha) }];
  }
  function cancelar(b) {
    const e = events.find(x => x.id === b.id && !x.cancelada); if (!e) return [403, { success: false, message: 'Esa reserva ya no existe.' }];
    if (e.fecha === TODAY && e.ini <= nowMin()) return finalizar(b);              // ya empezó: se celebró, queda en el historial
    e.cancelada = true; return [200, { success: true, message: 'Reserva cancelada.' }];
  }
  function finalizar(b) {
    const e = events.find(x => x.id === b.id && !x.cancelada); if (!e) return [403, { success: false, message: 'Esa reserva ya no existe.' }];
    const nm = nowMin(); if (e.fecha !== TODAY || e.ini > nm) return [403, { success: false, message: 'Aún no ha empezado: se cancela, no se finaliza.' }];
    if (nm <= e.ini) { e.cancelada = true; return [200, { success: true, message: 'Reserva cancelada.' }]; }
    if (e.prevista === null) e.prevista = e.fin;
    e.fin = nm; return [200, { success: true, message: 'Reserva finalizada. La sala queda libre.' }];
  }

  /* ---------- Intercepta las llamadas de la pantalla ---------- */
  const realFetch = window.fetch.bind(window);
  const json = (code, data, ms) => new Promise(res => setTimeout(() => res(new Response(JSON.stringify(data), { status: code, headers: { 'Content-Type': 'application/json' } })), ms));
  window.fetch = (url, opt) => {
    const u = String(url), a = /accion=(\w+)/.exec(u); if (!a) return realFetch(url, opt);
    let body = {}; try { body = opt && opt.body ? JSON.parse(opt.body) : {}; } catch (e) { /* sin cuerpo */ }
    const qs = new URLSearchParams(u.split('?')[1] || '');
    switch (a[1]) {
      case 'estado': return json(200, estado(qs.get('date')), 90);
      case 'mes': return json(200, mes(qs.get('mes') || TODAY.slice(0, 7)), 110);
      case 'esperar': return json(200, { ok: true, token: 'maqueta', cambio: false }, 25000);
      case 'reservar': { const [c, d] = reservar(body); return json(c, d, 450); }
      case 'cancelar': { const [c, d] = cancelar(body); return json(c, d, 300); }
      case 'finalizar': { const [c, d] = finalizar(body); return json(c, d, 300); }
    }
    return json(400, { ok: false, error: 'Acción desconocida' }, 50);
  };
})();
