/**
 * Grid: imagen de un canal en coma flotante, fila a fila (data[y*w + x]).
 * @typedef {{ w: number, h: number, data: Float32Array }} Grid
 */

/** @returns {Grid} */
export function makeGrid(w, h, fill = 0) {
  const data = new Float32Array(w * h);
  if (fill) data.fill(fill);
  return { w, h, data };
}

/** Pesos de reducción por área de n entradas a m salidas (como el filtro BOX de PIL). */
function boxWeights(n, m) {
  const scale = n / m;
  const out = [];
  for (let i = 0; i < m; i++) {
    const a = i * scale, b = (i + 1) * scale;
    const taps = [];
    for (let j = Math.floor(a); j < Math.min(n, Math.ceil(b)); j++) {
      const ov = Math.min(b, j + 1) - Math.max(a, j);
      if (ov > 0) taps.push([j, ov / scale]);
    }
    out.push(taps);
  }
  return out;
}

/** Pesos bilineales con centros de píxel y bordes replicados. */
function bilinearWeights(n, m) {
  const scale = n / m;
  const out = [];
  for (let i = 0; i < m; i++) {
    const s = Math.min(n - 1, Math.max(0, (i + 0.5) * scale - 0.5));
    const j = Math.floor(s), f = s - j;
    out.push(j + 1 < n && f > 0 ? [[j, 1 - f], [j + 1, f]] : [[j, 1]]);
  }
  return out;
}

function separable(g, w, h, weightsFn) {
  const wx = weightsFn(g.w, w), wy = weightsFn(g.h, h);
  const tmp = new Float32Array(w * g.h);
  for (let y = 0; y < g.h; y++) {
    const row = y * g.w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (const [j, k] of wx[x]) s += g.data[row + j] * k;
      tmp[y * w + x] = s;
    }
  }
  const out = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (const [j, k] of wy[y]) {
      const src = j * w, dst = y * w;
      for (let x = 0; x < w; x++) out.data[dst + x] += tmp[src + x] * k;
    }
  }
  return out;
}

/** Reescala por media de área (para reducir). */
export function resizeBox(g, w, h) {
  return separable(g, w, h, boxWeights);
}

/** Reescala bilineal (para ampliar máscaras o mapas suaves). */
export function resizeBilinear(g, w, h) {
  return separable(g, w, h, bilinearWeights);
}

function kernel(sigma) {
  const r = Math.max(1, Math.ceil(3 * sigma));
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); s += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return { k, r };
}

/** Desenfoque gaussiano separable con borde replicado. */
export function gaussianBlur(g, sigma) {
  if (sigma <= 0) return { w: g.w, h: g.h, data: g.data.slice() };
  const { k, r } = kernel(sigma);
  const { w, h } = g;
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i;
        s += g.data[row + xx] * k[i + r];
      }
      tmp[row + x] = s;
    }
  }
  const out = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (let i = -r; i <= r; i++) {
      const yy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i;
      const kv = k[i + r], src = yy * w, dst = y * w;
      for (let x = 0; x < w; x++) out.data[dst + x] += tmp[src + x] * kv;
    }
  }
  return out;
}

/** Percentil p (0–100) con interpolación lineal, como numpy. */
export function percentile(values, p) {
  const v = Float32Array.from(values).sort();
  if (!v.length) return 0;
  const pos = (p / 100) * (v.length - 1);
  const i = Math.floor(pos), f = pos - i;
  return i + 1 < v.length ? v[i] * (1 - f) + v[i + 1] * f : v[i];
}

/** Normaliza a [0,1] entre los percentiles lo y hi (calculados solo donde mask > 0.5). */
export function percentileNormalize(g, mask, lo, hi) {
  let vals = g.data;
  if (mask) {
    const sel = [];
    for (let i = 0; i < g.data.length; i++) if (mask.data[i] > 0.5) sel.push(g.data[i]);
    if (sel.length) vals = sel;
  }
  const p0 = percentile(vals, lo), p1 = percentile(vals, hi);
  const d = Math.max(p1 - p0, 1e-6);
  const out = makeGrid(g.w, g.h);
  for (let i = 0; i < g.data.length; i++) {
    const v = (g.data[i] - p0) / d;
    out.data[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return out;
}

/** Recorte [x0,x1) × [y0,y1). */
export function crop(g, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0;
  const out = makeGrid(w, h);
  for (let y = 0; y < h; y++) out.data.set(g.data.subarray((y + y0) * g.w + x0, (y + y0) * g.w + x1), y * w);
  return out;
}

/** Rectángulo semiabierto que contiene los valores > 0.5, o null si no hay ninguno. */
export function maskBBox(mask) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < mask.h; y++) {
    for (let x = 0; x < mask.w; x++) {
      if (mask.data[y * mask.w + x] > 0.5) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}
