import { makeGrid, gaussianBlur, percentileNormalize } from './grid.js';

/** RGBA (0–255) → gris en [0,1] con pesos Rec.601. */
export function toGray(rgba, w, h) {
  const g = makeGrid(w, h);
  for (let i = 0, j = 0; i < g.data.length; i++, j += 4) {
    g.data[i] = (0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]) / 255;
  }
  return g;
}

/**
 * Ecualización adaptativa con límite de contraste (equivalente a cv2.createCLAHE):
 * histograma de 256 niveles por tesela, recorte y reparto del exceso, e interpolación
 * bilineal entre las tablas de las teselas vecinas.
 */
export function clahe(g, clip = 2.2, tiles = 6) {
  const { w, h } = g;
  const tx = Math.min(tiles, w), ty = Math.min(tiles, h);
  const xb = Array.from({ length: tx + 1 }, (_, i) => Math.round((i * w) / tx));
  const yb = Array.from({ length: ty + 1 }, (_, i) => Math.round((i * h) / ty));
  const q = new Uint8Array(w * h);
  for (let i = 0; i < q.length; i++) q[i] = Math.max(0, Math.min(255, Math.round(g.data[i] * 255)));

  const luts = [];
  for (let j = 0; j < ty; j++) {
    for (let i = 0; i < tx; i++) {
      const hist = new Float64Array(256);
      let area = 0;
      for (let y = yb[j]; y < yb[j + 1]; y++) for (let x = xb[i]; x < xb[i + 1]; x++) { hist[q[y * w + x]]++; area++; }
      const limit = Math.max(1, (clip * area) / 256);
      let excess = 0;
      for (let k = 0; k < 256; k++) if (hist[k] > limit) { excess += hist[k] - limit; hist[k] = limit; }
      const add = excess / 256;
      const lut = new Float32Array(256);
      let c = 0;
      for (let k = 0; k < 256; k++) { c += hist[k] + add; lut[k] = Math.min(1, c / Math.max(area, 1)); }
      luts.push(lut);
    }
  }
  const cx = Array.from({ length: tx }, (_, i) => (xb[i] + xb[i + 1] - 1) / 2);
  const cy = Array.from({ length: ty }, (_, j) => (yb[j] + yb[j + 1] - 1) / 2);
  const locate = (c, v) => {
    if (v <= c[0]) return [0, 0, 0];
    if (v >= c[c.length - 1]) return [c.length - 1, c.length - 1, 0];
    let i = 0; while (c[i + 1] < v) i++;
    return [i, i + 1, (v - c[i]) / (c[i + 1] - c[i])];
  };
  const out = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    const [j0, j1, fy] = locate(cy, y);
    for (let x = 0; x < w; x++) {
      const [i0, i1, fx] = locate(cx, x);
      const v = q[y * w + x];
      const a = luts[j0 * tx + i0][v], b = luts[j0 * tx + i1][v];
      const c = luts[j1 * tx + i0][v], d = luts[j1 * tx + i1][v];
      out.data[y * w + x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
  }
  return out;
}

/** Realce de rasgos: g + amount·(g − blur_σ(g)), recortado a [0,1]. */
export function enhance(g, amount, sigma) {
  const b = gaussianBlur(g, sigma);
  const out = makeGrid(g.w, g.h);
  for (let i = 0; i < g.data.length; i++) {
    const v = g.data[i] + amount * (g.data[i] - b.data[i]);
    out.data[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return out;
}

/** Tono listo para puntear: CLAHE (2.2, 6×6) y normalización 1–99% dentro de la máscara. */
export function prepareTone(gray, mask) {
  return percentileNormalize(clahe(gray, 2.2, 6), mask, 1, 99);
}
