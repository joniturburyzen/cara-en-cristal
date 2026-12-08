import { makeGrid, resizeBox } from './grid.js';
import { enhance } from './tone.js';
import { atkinson } from './dither.js';

// 10 niveles: índice 0 (vacío) a 9 (sólido). K=3 → densidades 0..9, coincide exacto.
const CHARS = " .:+*#░▒▓█";

/**
 * ASCII art de densidad. Aplica dithering Atkinson a K× resolución y cuenta
 * los píxeles encendidos en cada celda K×K para elegir el carácter.
 * Mismo pipeline de tono/máscara que brailleBits para coherencia visual.
 */
export function asciiText(tone, mask, { cols = 60, light = false, gamma = 1.4, unsharp = 2.0, sigma = 8 } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const { w, h } = tone;

  const t = makeGrid(w, h);
  for (let i = 0; i < t.data.length; i++) {
    const m = Math.min(1, Math.max(0, mask.data[i]));
    const v = light ? Math.pow(1 - src.data[i], 0.9) : Math.pow(src.data[i], gamma);
    t.data[i] = v * m;
  }

  const K = 3; // K×K = 9 bits por celda → densidades 1..9 → CHARS[1..9]
  const rows = Math.max(1, Math.round(h * cols / (w * 2.0)));
  const pw = cols * K;
  const ph = rows * K;
  const bits = atkinson(resizeBox(t, pw, ph));

  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    let trailing = 0;
    for (let c = 0; c < cols; c++) {
      let density = 0;
      for (let dy = 0; dy < K; dy++)
        for (let dx = 0; dx < K; dx++)
          density += bits[(r * K + dy) * pw + c * K + dx];
      if (density === 0) {
        trailing++;
      } else {
        if (trailing) { line += ' '.repeat(trailing); trailing = 0; }
        line += CHARS[Math.min(CHARS.length - 1, density)];
      }
    }
    lines.push(line);
  }

  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join('\n');
}
