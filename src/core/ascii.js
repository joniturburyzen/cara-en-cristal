import { resizeBox } from './grid.js';
import { enhance } from './tone.js';

// 7 niveles, mínimo '.' — el espacio sólo aparece FUERA de la máscara.
const CHARS = ".:=+*#@";

/**
 * ASCII de densidad: promediado al tamaño del grid, normalización de rango
 * (usa el rango completo de chars independientemente de la iluminación original),
 * sin dithering.
 */
export function asciiText(tone, mask, { cols = 60, light = false, gamma = 1.0, unsharp = 2.0, sigma = 8 } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const { w, h } = tone;

  const rows = Math.max(1, Math.round(h * cols / (w * 2.0)));
  const tSmall = resizeBox(src, cols, rows);
  const mSmall = resizeBox(mask, cols, rows);

  const n = CHARS.length;

  // Primera pasada: rango de tono dentro de la cara.
  let tMin = 1, tMax = 0;
  for (let i = 0; i < cols * rows; i++) {
    if (mSmall.data[i] >= 0.08) {
      const t = tSmall.data[i];
      if (t < tMin) tMin = t;
      if (t > tMax) tMax = t;
    }
  }
  const tRange = Math.max(0.01, tMax - tMin);

  // Segunda pasada: renderizar.
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    let trailing = 0;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const avgM = Math.min(1, Math.max(0, mSmall.data[i]));
      if (avgM < 0.08) {
        trailing++;
      } else {
        if (trailing) { line += ' '.repeat(trailing); trailing = 0; }
        const t = Math.min(1, Math.max(0, tSmall.data[i]));
        const tNorm = (t - tMin) / tRange;          // 0..1 dentro del rango real
        const v = light ? Math.pow(1 - tNorm, 0.9) : Math.pow(tNorm, gamma);
        line += CHARS[Math.min(n - 1, Math.floor(v * n))];
      }
    }
    lines.push(line);
  }

  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join('\n');
}
