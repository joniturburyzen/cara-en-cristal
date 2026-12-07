import { makeGrid } from '../../src/core/grid.js';

/**
 * Cara sintética (nunca una foto real): fondo azul, cabeza clara elíptica, ojos y boca oscuros,
 * máscara de persona y 478 landmarks con la nariz más cerca (z negativo).
 */
export function syntheticFace(w = 360, h = 480) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const mask = makeGrid(w, h);
  const cx = w / 2, cy = h * 0.48, rx = w * 0.3, ry = h * 0.36;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const inside = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
    let v = 0;
    if (inside) {
      mask.data[y * w + x] = 1;
      v = 200 - 40 * Math.abs(x - cx) / rx;
      const eye = (x - (cx - rx * 0.4)) ** 2 + (y - (cy - ry * 0.15)) ** 2 < (rx * 0.12) ** 2 ||
                  (x - (cx + rx * 0.4)) ** 2 + (y - (cy - ry * 0.15)) ** 2 < (rx * 0.12) ** 2;
      const mouth = Math.abs(y - (cy + ry * 0.45)) < ry * 0.04 && Math.abs(x - cx) < rx * 0.35;
      if (eye || mouth) v = 40;
      rgba[i] = v; rgba[i + 1] = v * 0.9; rgba[i + 2] = v * 0.8;
    } else { rgba[i] = 90; rgba[i + 1] = 160; rgba[i + 2] = 235; }
    rgba[i + 3] = 255;
  }
  const landmarks = [];
  for (let k = 0; k < 478; k++) {
    const a = (k / 478) * Math.PI * 2 * 13, r = Math.sqrt(k / 478) * 0.85;
    const x = cx + Math.cos(a) * r * rx, y = cy + Math.sin(a) * r * ry;
    const d2 = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    landmarks.push({ x: x / w, y: y / h, z: -0.06 * Math.exp(-d2 * 6) });
  }
  return { rgba, w, h, personMask: mask, landmarks };
}
