// Ilustraciones de portada «Línea HCP». Cada función de T dibuja un tema en SVG (1600×1000).
const T = {};

/* BIM: edificio despiezado por plantas, una planta en Lime */
T.bim = () => {
  const P = iso(1060, 370, 52); let o = '';
  const levels = [0, 1.7, 3.4, 5.1];
  // líneas de alineación
  for (const [x, y] of [[0, 0], [9, 0], [9, 6], [0, 6]]) o += L(P(x, y, -0.3), P(x, y, 5.6), { stroke: C.faint, strokeWidth: 1.2, strokeDasharray: '6 8' });
  levels.forEach((z, i) => {
    const hi = i === 2;
    o += box(P, 0, 0, z, 9, 6, .22, hi ? { stroke: C.lime, sw: 2.4 } : {});
    if (i < 3) {
      // muros y pilares de la planta
      const ws = [[0, 0, 9, .15], [0, 0, .15, 6], [3.5, 0, .15, 3.6], [3.5, 3.6, 2.4, .15], [6.2, 2, 2.8, .15]];
      for (const [x, y, w, d] of ws) o += box(P, x, y, z + .22, w, d, .9, { stroke: hi ? C.lime : C.mid, sw: 1.4 });
      for (const [x, y] of [[9, 6], [4.5, 6], [9, 3]]) o += L(P(x, y, z + .22), P(x, y, z + 1.1), { stroke: hi ? C.lime : C.mid, strokeWidth: 1.4 });
    }
  });
  for (const [x, y] of [[0, 0], [9, 0], [9, 6], [0, 6]]) o += CI(P(x, y, 3.62), 5, { fill: C.lime, stroke: 'none' });
  // cota
  o += L(P(0, 7.2, 0), P(9, 7.2, 0), { stroke: C.mid, strokeWidth: 1.2 }) + L(P(0, 6.9, 0), P(0, 7.5, 0), { stroke: C.mid, strokeWidth: 1.2 }) + L(P(9, 6.9, 0), P(9, 7.5, 0), { stroke: C.mid, strokeWidth: 1.2 });
  return o;
};

/* Paramétrico: lamas verticales que giran según un atractor */
T.parametrico = () => {
  const P = iso(700, 400, 48); let o = '';
  const N = 46, att = [7.5, -2.2];
  o += PL(Array.from({ length: 60 }, (_, i) => { const x = i * 15 / 59; return P(x, Math.sin(x / 2.4) * 1.4, 0); }), { stroke: C.faint, strokeWidth: 1.2 });
  for (let i = 0; i < N; i++) {
    const x = i * 15 / (N - 1), y = Math.sin(x / 2.4) * 1.4;
    const dist = Math.hypot(x - att[0], y - att[1]);
    const a = Math.PI / 2 - Math.min(1.35, 3.2 / (dist + .6));
    const dx = Math.cos(a) * .45, dy = Math.sin(a) * .45;
    const h = 7 + Math.sin(x / 3) * .4;
    const q = [P(x - dx, y - dy, 0), P(x + dx, y + dy, 0), P(x + dx, y + dy, h), P(x - dx, y - dy, h)];
    o += PG(q, { fill: i % 2 ? '#1b1b1f' : '#17171a', stroke: C.line, strokeWidth: 1.3 });
  }
  o += PL(Array.from({ length: 60 }, (_, i) => { const x = i * 15 / 59; return P(x, Math.sin(x / 2.4) * 1.4, 7.4 + Math.sin(x / 3) * .4); }), { stroke: C.line, strokeWidth: 2.2 });
  // atractor
  const ap = P(att[0], att[1], 0);
  for (const r of [16, 46, 86, 130]) o += `<ellipse cx="${f(ap[0])}" cy="${f(ap[1])}" rx="${r * 1.2}" ry="${r * .62}" ${st({ stroke: C.lime, strokeWidth: r === 16 ? 2.4 : 1.2, strokeOpacity: r === 16 ? 1 : .55 })}/>`;
  o += CI(ap, 5, { fill: C.lime, stroke: 'none' });
  return o;
};

/* Visualización: galería en perspectiva, mitad alambre y mitad «render» */
T.visualizacion = () => {
  const vp = [1060, 400]; let o = '';
  const R = k => { const s = Math.pow(.78, k); return { x0: vp[0] - 520 * s, x1: vp[0] + 520 * s, y0: vp[1] - 330 * s, y1: vp[1] + 380 * s }; };
  // pared derecha «renderizada»
  for (let k = 0; k < 9; k++) {
    const a = R(k), b = R(k + 1);
    o += PG([[a.x1, a.y0], [b.x1, b.y0], [b.x1, b.y1], [a.x1, a.y1]], { fill: 'url(#vio)', fillOpacity: k % 2 ? .55 : .9, stroke: 'none' });
  }
  for (let k = 0; k < 10; k++) {
    const r = R(k);
    o += PG([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]], { stroke: k === 3 ? C.lime : C.line, strokeWidth: k === 3 ? 2.6 : 1.6 - k * .08 });
  }
  const r0 = R(0), rn = R(10);
  for (const [a, b] of [[[r0.x0, r0.y0], [rn.x0, rn.y0]], [[r0.x1, r0.y0], [rn.x1, rn.y0]], [[r0.x0, r0.y1], [rn.x0, rn.y1]], [[r0.x1, r0.y1], [rn.x1, rn.y1]]]) o += L(a, b, { strokeWidth: 1.6 });
  // suelo en retícula
  for (let i = 1; i < 8; i++) { const x = r0.x0 + (r0.x1 - r0.x0) * i / 8; o += L([x, r0.y1], [vp[0] + (x - vp[0]) * Math.pow(.78, 10), rn.y1], { stroke: C.faint, strokeWidth: 1 }); }
  // cámara
  const cam = [640, 800];
  o += L(cam, [r0.x0 + 300, R(3).y0 + 40], { stroke: C.lime, strokeWidth: 1.4, strokeDasharray: '5 7' }) + L(cam, [R(3).x1, R(3).y1 - 60], { stroke: C.lime, strokeWidth: 1.4, strokeDasharray: '5 7' });
  o += PG([[cam[0] - 22, cam[1] - 14], [cam[0] + 22, cam[1] - 14], [cam[0] + 22, cam[1] + 14], [cam[0] - 22, cam[1] + 14]], { stroke: C.lime, fill: '#141416', strokeWidth: 2 });
  o += plus(vp, 12, { stroke: C.lime, strokeWidth: 2 });
  return o;
};

/* Fachadas: torre con muro cortina, una crujía en Lime */
T.fachadas = () => {
  const P = iso(1060, 450, 40); let o = '';
  const w = 7, d = 4.5, h = 9.5;
  o += box(P, 0, 0, 0, w, d, h);
  for (let i = 1; i < w; i++) o += L(P(i, d, 0), P(i, d, h), { strokeWidth: 1.3 });
  for (let j = 1; j < h; j++) o += L(P(0, d, j), P(w, d, j), { strokeWidth: 1.1 });
  for (let i = 1; i < d * 2; i++) o += L(P(w, i / 2, 0), P(w, i / 2, h), { stroke: C.mid, strokeWidth: 1 });
  for (let j = 1; j < h; j++) o += L(P(w, 0, j), P(w, d, j), { stroke: C.mid, strokeWidth: 1 });
  // reflejos (líneas diagonales)
  for (let k = 0; k < 9; k++) o += L(P(.2 + k * .7, d, .2), P(Math.min(w, 1.6 + k * .7), d, 3.6 + k * .2), { stroke: C.ghost, strokeWidth: 1 });
  // crujía en Lime
  o += PG([P(4, d, 0), P(5, d, 0), P(5, d, h), P(4, d, h)], { stroke: C.lime, strokeWidth: 2.6, fill: 'rgba(216,255,0,.06)' });
  // detalle de anclaje
  const c = P(5, d, 6); o += CI(c, 34, { stroke: C.lime, strokeWidth: 1.4 }) + L([c[0] + 34, c[1]], [c[0] + 150, c[1] - 60], { stroke: C.lime, strokeWidth: 1.2 }) + CI([c[0] + 150, c[1] - 60], 4, { fill: C.lime, stroke: 'none' });
  o += box(P, -1.5, -1, 0, w + 3, d + 2.5, .01, { stroke: C.faint, sw: 1, ft: 'none', fr: 'none', fl: 'none' });
  return o;
};

/* Energía: sección de vivienda con recorrido solar */
T.energia = () => {
  let o = ''; const g = 720, x0 = 820, x1 = 1320;
  o += L([620, g], [1520, g], { strokeWidth: 2.2 });
  for (let x = 630; x < 1520; x += 18) o += L([x, g + 4], [x - 12, g + 16], { stroke: C.faint, strokeWidth: 1 });
  // muros y cubierta con aislamiento
  const house = [[x0, g], [x0, 470], [1070, 330], [x1, 470], [x1, g]];
  o += PL(house, { strokeWidth: 2.6 });
  o += PL([[x0 + 22, g], [x0 + 22, 482], [1070, 356], [x1 - 22, 482], [x1 - 22, g]], { strokeWidth: 1.2, stroke: C.mid });
  let z = ''; for (let y = 490; y < g - 10; y += 16) z += `${x0 + 4},${y} ${x0 + 18},${y + 8} `; o += `<polyline points="${z}" ${st({ stroke: C.faint, strokeWidth: 1 })}/>`;
  o += L([x0, 600], [x1, 600], { stroke: C.mid, strokeWidth: 1.4 });
  // ventana y paneles solares
  o += PG([[x1 - 4, 520], [x1 + 4, 520], [x1 + 4, 590], [x1 - 4, 590]], { stroke: C.lime, strokeWidth: 2 });
  for (let i = 0; i < 4; i++) { const t0 = .2 + i * .18, t1 = t0 + .15; const p = t => [1070 + (x1 - 1070) * t, 330 + 140 * t - 16]; o += L(p(t0), p(t1), { stroke: C.lime, strokeWidth: 5, strokeLinecap: 'butt' }); }
  // recorrido solar
  o += PA(`M 560 ${g - 40} A 520 420 0 0 1 1580 ${g - 40}`, { stroke: C.faint, strokeWidth: 1.4, strokeDasharray: '4 9' });
  const sun = [1400, 260];
  o += CI(sun, 34, { stroke: C.lime, strokeWidth: 2.4 }) + CI(sun, 6, { fill: C.lime, stroke: 'none' });
  for (let a = 0; a < 12; a++) { const t = a * Math.PI / 6; o += L([sun[0] + Math.cos(t) * 46, sun[1] + Math.sin(t) * 46], [sun[0] + Math.cos(t) * 62, sun[1] + Math.sin(t) * 62], { stroke: C.lime, strokeWidth: 1.6 }); }
  for (const tgt of [[x1, 555], [1240, 410], [1150, 362]]) o += L([sun[0] - 30, sun[1] + 24], tgt, { stroke: C.lime, strokeWidth: 1.1, strokeDasharray: '2 7', strokeOpacity: .8 });
  // flujo de aire
  o += PA(`M ${x0 + 60} 690 C 950 640, 1000 560, 1070 470 S 1200 420, 1260 430`, { stroke: C.mid, strokeWidth: 1.4, strokeDasharray: '10 8' });
  return o;
};

/* Sostenibilidad: terrazas escalonadas con cubierta vegetal */
T.sostenibilidad = () => {
  const P = iso(980, 400, 44); let o = '';
  const steps = [[0, 6.5], [2.6, 5], [5.2, 3.5], [7.8, 2]];
  steps.forEach(([x, h]) => { o += box(P, x, 0, 0, 2.6, 7, h); });
  steps.forEach(([x, h], i) => {
    for (let k = 1; k < 7; k++) o += L(P(x + .15, k, h), P(x + 2.45, k, h), { stroke: C.ghost, strokeWidth: 1 });
    const trees = [[x + .8, 1.4], [x + 1.7, 3.2], [x + .9, 5.1], [x + 1.9, 6]].slice(0, 3 + (i % 2));
    for (const [tx, ty] of trees) {
      const b = P(tx, ty, h), tp = P(tx, ty, h + .9);
      o += L(b, tp, { strokeWidth: 1.4 });
      o += `<ellipse cx="${f(tp[0])}" cy="${f(tp[1] - 8)}" rx="26" ry="20" ${st({ stroke: C.lime, strokeWidth: 1.8, fill: 'rgba(216,255,0,.07)' })}/>`;
    }
    // ventanas en la fachada frontal
    for (let z = .6; z < h - .5; z += 1.2) o += L(P(x + .3, 7, z), P(x + 2.3, 7, z), { stroke: C.mid, strokeWidth: 1.1 });
  });
  // ciclo
  const c = [1420, 230];
  o += PA(`M ${c[0] - 60} ${c[1]} A 60 60 0 1 1 ${c[0]} ${c[1] + 60}`, { stroke: C.lime, strokeWidth: 2.2 });
  o += PL([[c[0] - 14, c[1] + 48], [c[0], c[1] + 60], [c[0] - 14, c[1] + 72]], { stroke: C.lime, strokeWidth: 2.2 });
  return o;
};

/* Madera: panel CLT despiezado por capas cruzadas */
T.madera = () => {
  const P = iso(1040, 300, 58); let o = ''; const w = 9, d = 5.5, t = .32, gap = 1.05;
  for (let i = 4; i >= 0; i--) {
    const z = i * gap, hi = i === 2, s = hi ? C.lime : C.line;
    o += box(P, 0, 0, z, w, d, t, { stroke: s, sw: hi ? 2.4 : 1.8 });
    if (i % 2 === 0) for (let y = .45; y < d; y += .45) o += L(P(0, y, z + t), P(w, y, z + t), { stroke: hi ? C.lime : C.mid, strokeWidth: 1, strokeOpacity: hi ? .8 : 1 });
    else for (let x = .45; x < w; x += .45) o += L(P(x, 0, z + t), P(x, d, z + t), { stroke: C.mid, strokeWidth: 1 });
    // testas de las lamas en la cara frontal
    if (i % 2 === 1) for (let x = .45; x < w; x += .45) o += L(P(x, d, z), P(x, d, z + t), { stroke: C.faint, strokeWidth: 1 });
  }
  for (const [x, y] of [[0, 0], [w, 0], [w, d], [0, d]]) o += L(P(x, y, .32), P(x, y, 4 * gap), { stroke: C.faint, strokeWidth: 1.1, strokeDasharray: '5 7' });
  // tornillos
  for (const [x, y] of [[1.5, 1.2], [4.5, 2.7], [7.5, 4.2]]) { o += L(P(x, y, 5.2), P(x, y, 4.3), { stroke: C.lime, strokeWidth: 2 }); o += CI(P(x, y, 5.25), 5, { stroke: C.lime, strokeWidth: 2 }); }
  return o;
};

/* Estructuras: pórticos con deformada y cargas */
T.estructuras = () => {
  const P = iso(1040, 470, 42); let o = '';
  const xs = [0, 4, 8], ys = [0, 3.5, 7], zs = [0, 3, 6, 9];
  for (const x of xs) for (const y of ys) o += box(P, x - .5, y - .5, -.4, 1, 1, .4, { stroke: C.faint, sw: 1 });
  for (const z of zs.slice(1)) {
    for (const y of ys) o += L(P(0, y, z), P(8, y, z), { strokeWidth: 1.6 });
    for (const x of xs) o += L(P(x, 0, z), P(x, 7, z), { strokeWidth: 1.6 });
  }
  for (const x of xs) for (const y of ys) o += L(P(x, y, 0), P(x, y, 9), { strokeWidth: 2.4 });
  for (const x of xs) for (const y of ys) for (const z of zs.slice(1)) o += CI(P(x, y, z), 3.4, { fill: '#fff', stroke: 'none' });
  // arriostramiento
  o += L(P(8, 0, 0), P(8, 3.5, 3), { stroke: C.mid, strokeWidth: 1.2 }) + L(P(8, 3.5, 0), P(8, 0, 3), { stroke: C.mid, strokeWidth: 1.2 });
  // deformada de una viga y cargas
  const beam = Array.from({ length: 30 }, (_, i) => { const t = i / 29; return P(t * 8, 7, 6 - Math.sin(t * Math.PI) * .7); });
  o += PL(beam, { stroke: C.lime, strokeWidth: 2.4 });
  for (let k = 1; k < 8; k++) { const a = P(k, 7, 7.9), b = P(k, 7, 6.15 - Math.sin(k / 8 * Math.PI) * .7 + .25); o += L(a, b, { stroke: C.lime, strokeWidth: 1.4 }); o += PL([[b[0] - 5, b[1] - 9], b, [b[0] + 5, b[1] - 9]], { stroke: C.lime, strokeWidth: 1.4 }); }
  o += L(P(0, 7, 7.9), P(8, 7, 7.9), { stroke: C.lime, strokeWidth: 1.4 });
  return o;
};

/* Obra: grúa torre y estructura en construcción */
T.obra = () => {
  let o = ''; const g = 780;
  o += L([520, g], [1560, g], { strokeWidth: 2.2 });
  // estructura en construcción
  const bx = 640, bw = 420, fl = 70;
  for (let k = 0; k <= 6; k++) o += L([bx, g - k * fl], [bx + bw, g - k * fl], { strokeWidth: k < 5 ? 2.2 : 1.2, stroke: k < 5 ? C.line : C.mid });
  for (let i = 0; i <= 6; i++) o += L([bx + i * bw / 6, g], [bx + i * bw / 6, g - (i < 4 ? 6 : 4) * fl], { strokeWidth: 1.8 });
  // andamio
  for (let k = 0; k < 5; k++) { o += L([bx - 30, g - k * fl], [bx - 30, g - (k + 1) * fl], { stroke: C.mid, strokeWidth: 1.2 }); o += L([bx - 30, g - k * fl], [bx, g - (k + 1) * fl], { stroke: C.mid, strokeWidth: 1 }); }
  // grúa: mástil en celosía
  const mx = 1220, mw = 34, top = 190;
  o += L([mx, g], [mx, top], { strokeWidth: 2 }) + L([mx + mw, g], [mx + mw, top], { strokeWidth: 2 });
  let z = []; for (let y = g, i = 0; y > top; y -= 34, i++) z.push([i % 2 ? mx + mw : mx, y]); o += PL(z, { strokeWidth: 1.2, stroke: C.mid });
  // pluma y contrapluma
  const jy = top, jl = 540, cl = 1460;
  o += L([cl - 1180, jy], [mx + mw + 300, jy], { strokeWidth: 0 });
  o += L([mx + mw / 2 - jl, jy], [mx + mw + 260, jy], { strokeWidth: 2 }) + L([mx + mw / 2 - jl, jy + 26], [mx + mw + 260, jy + 26], { strokeWidth: 1.6 });
  z = []; for (let x = mx + mw / 2 - jl, i = 0; x < mx + mw + 260; x += 26, i++) z.push([x, i % 2 ? jy : jy + 26]); o += PL(z, { strokeWidth: 1, stroke: C.mid });
  o += PG([[mx + mw + 170, jy + 26], [mx + mw + 250, jy + 26], [mx + mw + 250, jy + 70], [mx + mw + 170, jy + 70]], { fill: '#1d1d21', strokeWidth: 1.6 });
  o += PL([[mx + mw / 2, jy - 80], [mx + mw / 2 - jl + 40, jy]], { strokeWidth: 1.2 }) + L([mx + mw / 2, jy - 80], [mx + mw + 250, jy], { strokeWidth: 1.2 });
  o += L([mx + mw / 2, jy - 80], [mx + mw / 2, jy], { strokeWidth: 2 });
  // carro, cable y gancho en Lime
  const hx = mx - 330; o += PG([[hx - 14, jy + 26], [hx + 14, jy + 26], [hx + 14, jy + 38], [hx - 14, jy + 38]], { stroke: C.lime, strokeWidth: 2 });
  o += L([hx, jy + 38], [hx, 470], { stroke: C.lime, strokeWidth: 1.8 });
  o += PA(`M ${hx} 470 l 0 14 a 12 12 0 1 1 -12 12`, { stroke: C.lime, strokeWidth: 2.4 });
  o += PG([[hx - 60, 520], [hx + 60, 520], [hx + 60, 540], [hx - 60, 540]], { stroke: C.lime, strokeWidth: 2, fill: 'rgba(216,255,0,.08)' });
  o += L([hx - 12, 496], [hx - 60, 520], { stroke: C.lime, strokeWidth: 1 }) + L([hx - 12, 496], [hx + 60, 520], { stroke: C.lime, strokeWidth: 1 });
  return o;
};

/* Interiorismo: espacio interior en perspectiva cónica */
T.interiorismo = () => {
  const vp = [1040, 430]; let o = '';
  const back = { x0: 820, x1: 1300, y0: 280, y1: 600 };
  const near = { x0: 420, x1: 1700, y0: -60, y1: 1040 };
  const toNear = p => [vp[0] + (p[0] - vp[0]) * 3.1, vp[1] + (p[1] - vp[1]) * 3.1];
  o += PG([[back.x0, back.y0], [back.x1, back.y0], [back.x1, back.y1], [back.x0, back.y1]], { strokeWidth: 2.2, fill: '#19191c' });
  for (const c of [[back.x0, back.y0], [back.x1, back.y0], [back.x0, back.y1], [back.x1, back.y1]]) o += L(c, toNear(c), { strokeWidth: 2 });
  // suelo: juntas
  for (let i = 1; i < 8; i++) { const x = back.x0 + (back.x1 - back.x0) * i / 8; o += L([x, back.y1], toNear([x, back.y1]), { stroke: C.faint, strokeWidth: 1 }); }
  for (const t of [1.25, 1.6, 2.1, 2.8]) o += L([vp[0] + (back.x0 - vp[0]) * t, vp[1] + (back.y1 - vp[1]) * t], [vp[0] + (back.x1 - vp[0]) * t, vp[1] + (back.y1 - vp[1]) * t], { stroke: C.faint, strokeWidth: 1 });
  // ventanal en la pared del fondo
  o += PG([[900, 320], [1220, 320], [1220, 560], [900, 560]], { stroke: C.mid, strokeWidth: 1.4 });
  for (const x of [980, 1060, 1140]) o += L([x, 320], [x, 560], { stroke: C.mid, strokeWidth: 1.2 });
  // mesa
  const tb = (x, y) => [vp[0] + (x - vp[0]) * 1.7, vp[1] + (y - vp[1]) * 1.7];
  const t1 = [[900, 590], [1180, 590]], t2 = t1.map(p => tb(...p));
  o += PG([t1[0], t1[1], t2[1], t2[0]], { fill: '#1d1d21', strokeWidth: 2 });
  o += L(t2[0], [t2[0][0], t2[0][1] + 120], { strokeWidth: 2 }) + L(t2[1], [t2[1][0], t2[1][1] + 120], { strokeWidth: 2 }) + L(t1[0], [t1[0][0], t1[0][1] + 55], { strokeWidth: 1.6 }) + L(t1[1], [t1[1][0], t1[1][1] + 55], { strokeWidth: 1.6 });
  o += L([t2[0][0], t2[0][1] + 14], [t2[1][0], t2[1][1] + 14], { strokeWidth: 1.6 });
  // lámparas colgantes en Lime
  for (const [x, len] of [[930, 140], [1040, 150], [1150, 140]]) {
    const top = tb(x, 280)[1] + 20; const xx = tb(x, 280)[0];
    o += L([xx, top - 200], [xx, top + len], { stroke: C.mid, strokeWidth: 1.2 });
    o += PA(`M ${xx - 34} ${top + len + 26} A 34 26 0 0 1 ${xx + 34} ${top + len + 26} Z`, { stroke: C.lime, strokeWidth: 2.2, fill: 'rgba(216,255,0,.1)' });
    o += L([xx - 50, top + len + 40], [xx + 50, top + len + 40], { stroke: C.lime, strokeWidth: 1, strokeOpacity: .4 });
  }
  // sillas (respaldo)
  for (const x of [960, 1060, 1160]) { const b = tb(x, 520); o += L([b[0], b[1]], [b[0], b[1] + 130], { stroke: C.mid, strokeWidth: 1.6 }); o += L([b[0] - 30, b[1]], [b[0] + 30, b[1]], { stroke: C.mid, strokeWidth: 1.6 }); }
  return o;
};

/* Paisaje: curvas de nivel, cauce y arbolado */
T.paisaje = () => {
  seed = 11; let o = '';
  const cx = 1080, cy = 430;
  const ph = Array.from({ length: 5 }, () => rnd() * 6.28);
  for (let k = 1; k <= 13; k++) {
    const r = k * 42; const p = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120 * Math.PI * 2; const n = 1 + .16 * Math.sin(3 * t + ph[0]) + .09 * Math.sin(5 * t + ph[1] + k * .2) + .05 * Math.sin(9 * t + ph[2]); p.push([cx + Math.cos(t) * r * n * 1.35, cy + Math.sin(t) * r * n * .82]); }
    o += PL(p, { stroke: k % 4 === 0 ? C.mid : C.faint, strokeWidth: k % 4 === 0 ? 1.6 : 1.1 });
  }
  // cauce
  const river = 'M 420 820 C 640 760, 700 620, 860 600 S 1080 690, 1240 560 S 1420 330, 1640 300';
  o += PA(river, { stroke: C.lime, strokeWidth: 9, strokeOpacity: .18 }) + PA(river, { stroke: C.lime, strokeWidth: 2.6 });
  o += PA('M 520 870 C 700 820, 760 680, 900 660', { stroke: C.lime, strokeWidth: 1.2, strokeDasharray: '3 9' });
  // árboles
  for (let i = 0; i < 26; i++) {
    const x = 760 + rnd() * 760, y = 140 + rnd() * 640, r = 12 + rnd() * 16;
    o += CI([x, y], r, { stroke: C.line, strokeWidth: 1.4, fill: '#18181b' }) + plus([x, y], r * .45, { stroke: C.mid, strokeWidth: 1 });
  }
  // senda
  o += PA('M 700 240 C 860 300, 940 420, 1000 520 S 1180 780, 1300 860', { stroke: C.line, strokeWidth: 1.4, strokeDasharray: '12 10' });
  return o;
};

/* Urbanismo: plano de manzanas con plaza */
T.urbanismo = () => {
  let o = ''; seed = 5;
  const ox = 1080, oy = 400, a = -.32, ca = Math.cos(a), sa = Math.sin(a);
  const R = (x, y) => [ox + x * ca - y * sa, oy + x * sa + y * ca];
  const rect = (x, y, w, h, s) => PG([R(x, y), R(x + w, y), R(x + w, y + h), R(x, y + h)], s);
  const bs = 150, gap = 42;
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
    const x = i * (bs + gap), y = j * (bs + gap);
    if (i === 0 && j === 0) continue;
    if (i === -1 && j === 1) continue;
    const dist = Math.hypot(i + .5, (j + .5) * 1.3); if (dist > 3.6) continue;
    const op = Math.max(.15, 1 - dist / 3.8);
    o += `<g opacity="${op.toFixed(2)}">`;
    o += rect(x, y, bs, bs, { fill: '#1b1b1e', strokeWidth: 1.6 });
    const m = 30 + rnd() * 14; o += rect(x + m, y + m, bs - 2 * m, bs - 2 * m, { stroke: C.faint, strokeWidth: 1.1, fill: '#151517' });
    for (let k = 1; k < 3; k++) o += PL([R(x + bs * k / 3, y), R(x + bs * k / 3, y + m)], { stroke: C.faint, strokeWidth: 1 });
    o += '</g>';
  }
  // plaza
  o += rect(0, 0, bs, bs, { stroke: C.lime, strokeWidth: 2.6, fill: 'rgba(216,255,0,.06)' });
  for (let i = 1; i < 6; i++) o += PL([R(bs * i / 6, 0), R(bs * i / 6, bs)], { stroke: C.lime, strokeWidth: .8, strokeOpacity: .35 });
  for (const [x, y] of [[30, 30], [120, 30], [30, 120], [120, 120], [75, 75]]) o += CI(R(x, y), 11, { stroke: C.lime, strokeWidth: 1.6 });
  // parque
  o += rect(-bs - gap, bs + gap, bs, bs, { stroke: C.mid, strokeWidth: 1.4 });
  for (let k = 0; k < 9; k++) o += CI(R(-bs - gap + 20 + rnd() * 110, bs + gap + 20 + rnd() * 110), 8 + rnd() * 8, { stroke: C.mid, strokeWidth: 1.2 });
  // avenida diagonal y carril
  o += PL([R(-560, 520), R(700, -360)], { stroke: '#141416', strokeWidth: 44 }) + PL([R(-560, 520), R(700, -360)], { stroke: C.line, strokeWidth: 1.4, strokeDasharray: '20 14' });
  o += PL([R(-560, 548), R(700, -332)], { stroke: C.violet, strokeWidth: 2.2 });
  return o;
};

/* General: arquería en perspectiva */
T.general = () => {
  const vp = [1120, 470]; let o = '';
  const arch = (k, hi) => {
    const s = Math.pow(.8, k), cx = vp[0] - 40 * s, w = 340 * s, hgt = 330 * s, base = vp[1] + 380 * s, top = base - hgt;
    const x0 = cx - w / 2 - 160 * s, x1 = cx + w / 2 + 160 * s;
    const outer = [[x0, base], [x0, top - w / 2 - 70 * s], [x1, top - w / 2 - 70 * s], [x1, base]];
    const hole = `M ${cx - w / 2} ${base} L ${cx - w / 2} ${top} A ${w / 2} ${w / 2} 0 0 1 ${cx + w / 2} ${top} L ${cx + w / 2} ${base} Z`;
    const rect = `M ${x0} ${base} L ${x0} ${outer[1][1]} L ${x1} ${outer[1][1]} L ${x1} ${base} Z`;
    let r = `<path d="${rect} ${hole}" fill-rule="evenodd" fill="#1a1a1d" fill-opacity="${(.96).toFixed(2)}" stroke="none"/>`;
    r += PA(`M ${cx - w / 2} ${base} L ${cx - w / 2} ${top} A ${w / 2} ${w / 2} 0 0 1 ${cx + w / 2} ${top} L ${cx + w / 2} ${base}`, { stroke: hi ? C.lime : C.line, strokeWidth: hi ? 2.6 : Math.max(.8, 1.8 - k * .12) });
    r += PL([[x0, base], [x0, outer[1][1]], [x1, outer[1][1]], [x1, base]], { stroke: C.faint, strokeWidth: Math.max(.6, 1.2 - k * .08) });
    return r;
  };
  for (let k = 9; k >= 0; k--) o += arch(k, k === 2);
  o += L([300, vp[1] + 380], [1600, vp[1] + 380], { strokeWidth: 2 });
  for (let k = 0; k < 10; k++) { const s = Math.pow(.8, k); o += L([vp[0] - 40 * s - 330 * s, vp[1] + 380 * s], [vp[0] - 40 * s + 330 * s, vp[1] + 380 * s], { stroke: C.faint, strokeWidth: 1 }); }
  o += plus(vp, 10, { stroke: C.lime, strokeWidth: 2 });
  return o;
};
