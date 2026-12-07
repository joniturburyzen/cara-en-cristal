import { makeCamera, project, projectBox, BOX_FACES } from './camera.js';

/**
 * Puntos como subtrayectos de longitud cero (se ven redondos con stroke-linecap round),
 * en coordenadas enteras relativas: el formato más compacto que se ve igual en todos los visores.
 */
export function dotsPath(xs, ys, q) {
  const n = xs.length;
  if (!n) return '';
  const X = new Int32Array(n), Y = new Int32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) { X[i] = Math.round(xs[i] * q); Y[i] = Math.round(ys[i] * q); order[i] = i; }
  order.sort((a, b) => (Math.floor(Y[a] / 8) - Math.floor(Y[b] / 8)) || (X[a] - X[b]));
  let s = '', px = 0, py = 0;
  for (let k = 0; k < n; k++) {
    const i = order[k];
    if (k === 0) s += `M${X[i]} ${Y[i]}h0`;
    else { const dy = Y[i] - py; s += `m${X[i] - px}${dy < 0 ? '' : ' '}${dy}h0`; }
    px = X[i]; py = Y[i];
  }
  return s;
}

const r0 = v => String(Math.round(v));

const DEFS =
  '<defs>' +
  '<radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#18212e"/><stop offset="1" stop-color="#05070a"/></radialGradient>' +
  '<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7cc8ff" stop-opacity=".45"/><stop offset="1" stop-color="#7cc8ff" stop-opacity="0"/></radialGradient>' +
  '<linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset=".18" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".09"/><stop offset=".36" stop-color="#fff" stop-opacity="0"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset=".66" stop-color="#fff" stop-opacity=".05"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
  '<linearGradient id="slab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2836"/><stop offset="1" stop-color="#07090c"/></linearGradient>';

/**
 * SVG estático del cristal: base iluminada, bloque de vidrio y la nube de puntos en 6 capas de profundidad.
 * @param {{xs: ArrayLike<number>, ys: ArrayLike<number>, zs: ArrayLike<number>}} pts coordenadas de objeto (px de trabajo, y hacia abajo, z hacia el espectador)
 */
export function crystalSvg(pts, {
  width = 720, yawDeg = 0, pitchDeg = 7, camDist = 3.2, fillW = 0.85, fillH = 0.9, minAspect = 0.72,
  depthRatio = 0.4, reliefPx = 0, bins = 6, dot = 1.7, opFar = 0.7, quant = 2, dust = 40, rng = Math.random,
  title = 'cara en cristal', extent = null,
} = {}) {
  const n = pts.xs.length;
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < n; i++) {
    xmin = Math.min(xmin, pts.xs[i]); xmax = Math.max(xmax, pts.xs[i]);
    ymin = Math.min(ymin, pts.ys[i]); ymax = Math.max(ymax, pts.ys[i]);
  }
  if (extent) { xmin = ymin = 0; xmax = extent.w; ymax = extent.h; } // encuadre fijo (p. ej. el cristal vacío)
  else if (!n) { xmin = ymin = 0; xmax = ymax = 1; }
  const cxo = (xmax + xmin) / 2, cyo = (ymax + ymin) / 2;
  let hw = Math.max(1, xmax - xmin) / 2 / fillW;
  const hh = Math.max(1, ymax - ymin) / 2 / fillH;
  hw = Math.max(hw, hh * minAspect);
  const hd = Math.max(reliefPx * 0.9, hw * depthRatio);
  const cyFace = -hh * 0.04;
  const cam = makeCamera({ yawDeg, pitchDeg, dist: camDist * 2 * hw });

  const sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = project(cam, pts.xs[i] - cxo, pts.ys[i] - cyo + cyFace, pts.zs[i]);
    sx[i] = p[0]; sy[i] = p[1]; sz[i] = p[2];
  }

  const m = hw * 0.08, bhBase = hh * 0.16;
  const base = projectBox(cam, { cx: 0, cy: hh + bhBase / 2 + 0.5, cz: 0, hw: hw + m, hh: bhBase / 2, hd: hd + m });
  const blk = projectBox(cam, { cx: 0, cy: 0, cz: 0, hw, hh, hd });
  const all = base.pts.concat(blk.pts);
  const ax = all.map(p => p[0]), ay = all.map(p => p[1]);
  const pad = 0.07 * (Math.max(...ax) - Math.min(...ax));
  const vx0 = Math.min(...ax) - pad, vx1 = Math.max(...ax) + pad;
  const vy0 = Math.min(...ay) - pad * 1.2, vy1 = Math.max(...ay) + pad * 1.3;
  const S = width / (vx1 - vx0);
  const W = width, H = Math.round((vy1 - vy0) * S);
  const T = (x, y) => [(x - vx0) * S, (y - vy0) * S];
  const poly = (box, idx) => idx.map(i => T(box.pts[i][0], box.pts[i][1]).map(r0).join(',')).join(' ');
  const edgePath = (box, list) => list.map(e => {
    const [ax2, ay2] = T(box.pts[e.a][0], box.pts[e.a][1]), [bx2, by2] = T(box.pts[e.b][0], box.pts[e.b][1]);
    return `M${r0(ax2)} ${r0(ay2)}L${r0(bx2)} ${r0(by2)}`;
  }).join('');

  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`);
  o.push(`<title>${title}</title>`);
  const [, byBottom] = T(...project(cam, 0, hh, 0).slice(0, 2));
  const [, byTop] = T(...project(cam, 0, -hh, 0).slice(0, 2));
  o.push(DEFS +
    `<linearGradient id="up" gradientUnits="userSpaceOnUse" x1="0" y1="${r0(byBottom)}" x2="0" y2="${r0(byTop)}">` +
    '<stop offset="0" stop-color="#8fd2ff" stop-opacity=".22"/><stop offset=".55" stop-color="#8fd2ff" stop-opacity=".03"/><stop offset="1" stop-color="#8fd2ff" stop-opacity="0"/></linearGradient></defs>');
  o.push(`<rect width="${W}" height="${H}" fill="url(#bg)"/>`);

  const [gx, gy] = T(...project(cam, 0, hh + bhBase, 0).slice(0, 2));
  const rw = (hw + m) * 2.2 * S;
  o.push(`<ellipse cx="${r0(gx)}" cy="${r0(gy)}" rx="${r0(rw)}" ry="${r0(rw * 0.28)}" fill="url(#halo)"/>`);

  const shade = { '-y': '#9fd8ff', '+z': 'url(#slab)', '-z': 'url(#slab)', '+x': '#0c1118', '-x': '#0c1118' };
  for (const [name, { idx }] of Object.entries(BOX_FACES)) {
    if (!base.front[name] || !shade[name]) continue;
    const extra = name === '-y' ? ' fill-opacity=".10"' : '';
    o.push(`<polygon points="${poly(base, idx)}" fill="${shade[name]}"${extra} stroke="#2a3a4c" stroke-width="1"/>`);
  }
  for (const [name, { idx }] of Object.entries(BOX_FACES)) {
    if (!blk.front[name]) o.push(`<polygon points="${poly(blk, idx)}" fill="#9fd8ff" fill-opacity=".035"/>`);
  }
  const back = blk.edges.filter(e => !e.front);
  if (back.length) o.push(`<path d="${edgePath(blk, back)}" fill="none" stroke="#9fd8ff" stroke-opacity=".22" stroke-width="1"/>`);

  const dxs = [], dys = [];
  for (let i = 0; i < dust; i++) {
    const p = project(cam, (rng() * 2 - 1) * hw * 0.95, (rng() * 2 - 1) * hh * 0.95, (rng() * 2 - 1) * hd * 0.95);
    const [tx, ty] = T(p[0], p[1]); dxs.push(tx); dys.push(ty);
  }
  if (dust) o.push(`<path d="${dotsPath(dxs, dys, 1)}" stroke="#dff3ff" stroke-opacity=".3" stroke-width="1.1" stroke-linecap="round" fill="none"/>`);

  let zmin = Infinity, zmax = -Infinity;
  for (let i = 0; i < n; i++) { zmin = Math.min(zmin, sz[i]); zmax = Math.max(zmax, sz[i]); }
  const zr = Math.max(zmax - zmin, 1e-6);
  const buckets = Array.from({ length: bins }, () => ({ x: [], y: [] }));
  for (let i = 0; i < n; i++) {
    const b = Math.min(bins - 1, Math.floor(((sz[i] - zmin) / zr) * bins));
    const [tx, ty] = T(sx[i], sy[i]);
    buckets[b].x.push(tx); buckets[b].y.push(ty);
  }
  buckets.forEach((bk, i) => {
    const t = (i + 0.5) / bins;
    const op = opFar + (1 - opFar) * Math.pow(t, 1.3);
    const r = dot * (0.62 + 0.5 * t);
    const col = t > 0.5 ? '#eef9ff' : '#cde9ff';
    o.push(`<path data-capa="${i}" transform="scale(${1 / quant})" d="${dotsPath(bk.x, bk.y, quant)}" stroke="${col}" ` +
      `stroke-opacity="${op.toFixed(2)}" stroke-width="${(r * quant).toFixed(1)}" stroke-linecap="round" fill="none"/>`);
  });

  for (const [name, { idx }] of Object.entries(BOX_FACES)) {
    if (!blk.front[name]) continue;
    o.push(`<polygon points="${poly(blk, idx)}" fill="url(#up)"/>`);
    if (name === '+z') o.push(`<polygon points="${poly(blk, idx)}" fill="url(#shine)"/>`);
  }
  const d = edgePath(blk, blk.edges.filter(e => e.front));
  o.push(`<path d="${d}" fill="none" stroke="#bfe6ff" stroke-opacity=".18" stroke-width="3" stroke-linejoin="round"/>`);
  o.push(`<path d="${d}" fill="none" stroke="#e6f6ff" stroke-opacity=".75" stroke-width="1" stroke-linejoin="round"/>`);
  o.push('</svg>');
  return o.join('\n');
}
