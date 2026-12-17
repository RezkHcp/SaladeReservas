// Ilustraciones «Línea HCP»: dibujo de arquitectura a línea fina sobre grafito, acentos Lime.
const W = 1600, H = 1000;
const C = { line: 'rgba(255,255,255,.86)', mid: 'rgba(255,255,255,.5)', faint: 'rgba(255,255,255,.2)', ghost: 'rgba(255,255,255,.08)',
  lime: '#D8FF00', violet: '#6B35FF', pink: '#FF006E', top: '#1d1d21', right: '#17171a', left: '#121215' };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const f = n => Math.round(n * 10) / 10;
const pts = a => a.map(p => f(p[0]) + ',' + f(p[1])).join(' ');
const attrs = o => Object.entries(o || {}).map(([k, v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${v}"`).join(' ');
const S = { stroke: C.line, strokeWidth: 2, fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round' };
const st = o => { const r = { ...S, ...o }; if (typeof r.strokeWidth === 'number') r.strokeWidth = f(r.strokeWidth * 1.35); return attrs(r); };
const L = (a, b, o) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" ${st(o)}/>`;
const PL = (a, o) => `<polyline points="${pts(a)}" ${st(o)}/>`;
const PG = (a, o) => `<polygon points="${pts(a)}" ${st(o)}/>`;
const CI = (c, r, o) => `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}" ${st(o)}/>`;
const PA = (d, o) => `<path d="${d}" ${st(o)}/>`;
const plus = (c, r, o) => L([c[0] - r, c[1]], [c[0] + r, c[1]], o) + L([c[0], c[1] - r], [c[0], c[1] + r], o);
function iso(ox, oy, s) { const k = Math.cos(Math.PI / 6); return (x, y, z = 0) => [ox + (x - y) * k * s, oy + (x + y) * .5 * s - z * s]; }
// Caja con caras visibles (rellenas para ocultar lo de detrás)
function box(P, x, y, z, w, d, h, o = {}) {
  const s = o.stroke || C.line, sw = o.sw || 2;
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  const rf = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
  const lf = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  return PG(rf, { fill: o.fr || C.right, stroke: s, strokeWidth: sw }) + PG(lf, { fill: o.fl || C.left, stroke: s, strokeWidth: sw })
       + PG(top, { fill: o.ft || C.top, stroke: s, strokeWidth: sw });
}
function frame(inner) {
  let grid = '';
  for (let x = 0; x <= W; x += 50) grid += L([x, 0], [x, H], { stroke: 'rgba(255,255,255,.028)', strokeWidth: 1 });
  for (let y = 0; y <= H; y += 50) grid += L([0, y], [W, y], { stroke: 'rgba(255,255,255,.028)', strokeWidth: 1 });
  let marks = '';
  for (let x = 100; x < W; x += 200) for (let y = 100; y < H; y += 200) marks += plus([x, y], 5, { stroke: 'rgba(255,255,255,.12)', strokeWidth: 1 });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs><radialGradient id="glow" cx="66%" cy="40%" r="60%"><stop offset="0" stop-color="#2a2a2f"/><stop offset="1" stop-color="#0f0f11"/></radialGradient>
  <linearGradient id="vio" x1="0" x2="1"><stop offset="0" stop-color="#6B35FF" stop-opacity=".55"/><stop offset="1" stop-color="#6B35FF" stop-opacity=".08"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>${grid}${marks}${inner}</svg>`;
}
