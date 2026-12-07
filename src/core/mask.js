import { makeGrid } from './grid.js';

/** Categorías del modelo selfie_multiclass_256x256 de MediaPipe. */
export const CAT = { background: 0, hair: 1, bodySkin: 2, faceSkin: 3, clothes: 4, others: 5 };

/**
 * Máscara del busto: pelo y piel de la cara; accesorios dentro de la cabeza; y piel del cuerpo solo
 * justo debajo de la cabeza (el cuello), para que una mano o un brazo en la foto no entren.
 */
export function assembleMask(cats, w, h) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cats[y * w + x];
    if (c === CAT.hair || c === CAT.faceSkin) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const m = makeGrid(w, h);
  if (x1 < 0) return m;
  x1++; y1++;
  const hw = x1 - x0, hh = y1 - y0;
  const nx0 = x0 - 0.1 * hw, nx1 = x1 + 0.1 * hw, ny1 = y1 + 0.35 * hh;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cats[y * w + x];
    const inHead = x >= x0 && x < x1 && y >= y0 && y < y1;
    if (c === CAT.hair || c === CAT.faceSkin ||
        (c === CAT.others && inHead) ||
        (c === CAT.bodySkin && x >= nx0 && x < nx1 && y >= y0 && y < ny1)) m.data[y * w + x] = 1;
  }
  return m;
}
