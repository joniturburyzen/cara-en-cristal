import { enhance } from './tone.js';

// Caracteres ordenados de menos a más denso visualmente.
// Fondo oscuro: cara brillante → char denso. Fondo claro: sombras → char denso.
const CHARS = ".,;+*#@█";

/** ASCII art de densidad: cada carácter representa el tono medio de su celda en la imagen. */
export function asciiText(tone, mask, { cols = 60, light = false, gamma = 1.4, unsharp = 2.0, sigma = 8 } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const n = CHARS.length;
  const { w, h } = tone;
  const cellW = w / cols;
  const cellH = cellW * 2.1; // proporción altura:ancho típica de fuente monoespaciada
  const rows = Math.max(1, Math.round(h / cellH));

  const lines = [];
  for (let r = 0; r < rows; r++) {
    const y0 = Math.round(r * cellH);
    const y1 = Math.min(h, Math.round((r + 1) * cellH));
    let line = '';
    let trailing = 0;

    for (let c = 0; c < cols; c++) {
      const x0 = Math.round(c * cellW);
      const x1 = Math.min(w, Math.round((c + 1) * cellW));
      let sumT = 0, sumM = 0, count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          sumT += src.data[i];
          sumM += mask.data[i];
          count++;
        }
      }
      const avgM = count ? Math.min(1, Math.max(0, sumM / count)) : 0;
      if (avgM < 0.25) {
        trailing++;
      } else {
        if (trailing) { line += ' '.repeat(trailing); trailing = 0; }
        const avgT = count ? sumT / count : 0;
        const v = light ? Math.pow(1 - avgT, 0.9) : Math.pow(avgT, gamma);
        line += CHARS[Math.min(n - 1, Math.floor(v * avgM * n))];
      }
    }
    lines.push(line);
  }

  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join('\n');
}
