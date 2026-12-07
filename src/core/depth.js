import { makeGrid, gaussianBlur, percentileNormalize } from './grid.js';

const INF = 1e20;

/** Transformada de distancia 1D al cuadrado (Felzenszwalb & Huttenlocher). */
function edt1d(f, n) {
  const d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    while (true) {
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      if (s <= z[k] && k > 0) k--; else break;
    }
    if (s <= z[k]) { v[0] = q; z[0] = -INF; z[1] = INF; k = 0; continue; }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
  return d;
}

/** Distancia euclídea de cada píxel de la máscara al fondo más cercano. */
function distanceTransform(mask) {
  const { w, h } = mask;
  const g = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = mask.data[i] > 0.5 ? INF : 0;
  const col = new Float64Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) col[y] = g[y * w + x];
    const d = edt1d(col, h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  const row = new Float64Array(w);
  const out = makeGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) row[x] = g[y * w + x];
    const d = edt1d(row, w);
    for (let x = 0; x < w; x++) out.data[y * w + x] = d[x] >= INF / 2 ? 0 : Math.sqrt(d[x]);
  }
  return out;
}

/** Cúpula a partir de la silueta: perfil redondeado sqrt(1 − (1 − d)²) y suavizado σ 4. */
export function domeFromMask(mask) {
  const dt = distanceTransform(mask);
  let max = 0;
  for (const v of dt.data) if (v > max) max = v;
  const out = makeGrid(mask.w, mask.h);
  if (max === 0) return out;
  for (let i = 0; i < out.data.length; i++) {
    const d = dt.data[i] / max;
    out.data[i] = d > 0 ? Math.sqrt(Math.max(0, 1 - (1 - d) ** 2)) : 0;
  }
  return gaussianBlur(out, 4);
}

/**
 * Relieve de la cara a partir de los landmarks de MediaPipe (x, y normalizados; z más negativo = más cerca),
 * por convolución normalizada. near está en píxeles.
 */
export function faceNearFromLandmarks(landmarks, w, h, sigma = 6) {
  const num = makeGrid(w, h), den = makeGrid(w, h);
  for (const p of landmarks) {
    const x = Math.min(w - 1, Math.max(0, Math.round(p.x * w)));
    const y = Math.min(h - 1, Math.max(0, Math.round(p.y * h)));
    num.data[y * w + x] += -p.z * w;
    den.data[y * w + x] += 1;
  }
  const bn = gaussianBlur(num, sigma), bd = gaussianBlur(den, sigma);
  let max = 0;
  for (const v of bd.data) if (v > max) max = v;
  const near = makeGrid(w, h), weight = makeGrid(w, h);
  for (let i = 0; i < near.data.length; i++) {
    near.data[i] = bd.data[i] > 1e-9 ? bn.data[i] / bd.data[i] : 0;
    weight.data[i] = max > 0 ? Math.min(1, Math.max(0, (bd.data[i] / max) * 4)) : 0;
  }
  return { near, weight };
}

/** Profundidad final en [0,1]: cúpula escalada + relieve facial alrededor de su mediana. */
export function combineDepth(dome, face, cropW) {
  const out = makeGrid(dome.w, dome.h);
  for (let i = 0; i < out.data.length; i++) out.data[i] = 0.35 * cropW * dome.data[i];
  if (face) {
    const sel = [];
    for (let i = 0; i < out.data.length; i++) if (face.weight.data[i] > 0.5) sel.push(face.near.data[i]);
    sel.sort((a, b) => a - b);
    const med = sel.length ? sel[sel.length >> 1] : 0;
    for (let i = 0; i < out.data.length; i++) out.data[i] += face.weight.data[i] * (face.near.data[i] - med);
  }
  return percentileNormalize(out, null, 1, 99.5);
}
