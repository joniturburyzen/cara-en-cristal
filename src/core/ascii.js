import { resizeBox } from './grid.js';
import { enhance } from './tone.js';

// 7 niveles, mínimo '.' (no espacio): el interior de la cara siempre muestra algo,
// aunque el tono sea bajo. El espacio sólo aparece FUERA de la máscara.
const CHARS = ".:=+*#@";

/**
 * ASCII art de densidad: promediado bilineal al tamaño del grid de caracteres,
 * luego cada píxel de ese grid → un carácter según su tono.
 * No usa dithering: a 20 columnas el dithering propaga error entre celdas
 * y el resultado es más caótico que el promedio directo.
 */
export function asciiText(tone, mask, { cols = 60, light = false, gamma = 1.4, unsharp = 2.0, sigma = 8 } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const { w, h } = tone;

  const rows = Math.max(1, Math.round(h * cols / (w * 2.0)));
  const tSmall = resizeBox(src, cols, rows);
  const mSmall = resizeBox(mask, cols, rows);

  const n = CHARS.length;
  const lines = [];

  for (let r = 0; r < rows; r++) {
    let line = '';
    let trailing = 0;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const avgM = Math.min(1, Math.max(0, mSmall.data[i]));
      if (avgM < 0.10) {
        trailing++;
      } else {
        if (trailing) { line += ' '.repeat(trailing); trailing = 0; }
        const t = Math.min(1, Math.max(0, tSmall.data[i]));
        const v = light ? Math.pow(1 - t, 0.9) : Math.pow(t, gamma);
        line += CHARS[Math.min(n - 1, Math.floor(v * n))];
      }
    }
    lines.push(line);
  }

  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join('\n');
}
