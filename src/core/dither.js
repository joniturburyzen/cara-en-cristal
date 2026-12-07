import { makeGrid, resizeBox } from './grid.js';
import { enhance } from './tone.js';

/** Floyd–Steinberg con umbral 0.5, de izquierda a derecha. No modifica la entrada. */
export function floydSteinberg(t) {
  const { w, h } = t;
  const d = t.data.slice();
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, v = d[i], o = v >= 0.5 ? 1 : 0;
      out[i] = o;
      const e = v - o;
      if (x + 1 < w) d[i + 1] += (e * 7) / 16;
      if (y + 1 < h) {
        if (x > 0) d[i + w - 1] += (e * 3) / 16;
        d[i + w] += (e * 5) / 16;
        if (x + 1 < w) d[i + w + 1] += e / 16;
      }
    }
  }
  return out;
}

const ATK = [[0, 1], [0, 2], [1, -1], [1, 0], [1, 1], [2, 0]];

/** Atkinson: reparte 6/8 del error; a baja resolución deja los claros limpios. */
export function atkinson(t) {
  const { w, h } = t;
  const d = t.data.slice();
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, v = d[i], o = v >= 0.5 ? 1 : 0;
      out[i] = o;
      const e = (v - o) / 8;
      for (const [dy, dx] of ATK) {
        const yy = y + dy, xx = x + dx;
        if (yy < h && xx >= 0 && xx < w) d[yy * w + xx] += e;
      }
    }
  }
  return out;
}

/**
 * Puntos del grabado: densidad ∝ enhance(tono)^gamma dentro de la máscara.
 * @returns {{xs: Float32Array, ys: Float32Array}} en píxeles del tono
 */
export function stipple(tone, mask, { spacing = 1.6, gamma = 1.4, unsharp = 2.0, sigma = 6, jitter = 0.3, rng } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const target = makeGrid(tone.w, tone.h);
  for (let i = 0; i < target.data.length; i++) {
    const m = mask.data[i];
    target.data[i] = Math.pow(src.data[i], gamma) * (m < 0 ? 0 : m > 1 ? 1 : m);
  }
  const gw = Math.max(1, Math.floor(tone.w / spacing)), gh = Math.max(1, Math.floor(tone.h / spacing));
  const on = floydSteinberg(resizeBox(target, gw, gh));
  let n = 0;
  for (const v of on) n += v;
  const xs = new Float32Array(n), ys = new Float32Array(n);
  const sx = tone.w / gw, sy = tone.h / gh;
  let k = 0;
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (!on[y * gw + x]) continue;
      xs[k] = (x + 0.5 + (rng() * 2 - 1) * jitter) * sx;
      ys[k] = (y + 0.5 + (rng() * 2 - 1) * jitter) * sy;
      k++;
    }
  }
  return { xs, ys };
}
