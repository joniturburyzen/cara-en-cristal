import { resizeBox } from './grid.js';
import { enhance } from './tone.js';
import { atkinson } from './dither.js';

// Simulación de braille con chars de texto: mismo dithering Atkinson,
// misma agrupación 1×2 bits, sin el espaciado extra del font braille.
//   top=0 bot=0 → ' '  (nada)
//   top=0 bot=1 → '.'  (punto abajo)
//   top=1 bot=0 → "'"  (punto arriba)
//   top=1 bot=1 → ':'  (dos puntos)
const DOT_MAP = [' ', '.', '·', ':'];  // ' ' · . :

export function asciiText(tone, mask, { cols = 60, light = false, aspect = 2.17, unsharp = 2.0, sigma = 8 } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const { w, h } = tone;

  // Mismo aspect que braille → mismas proporciones de cara
  const textRows = Math.max(1, Math.round(h * cols / (w * aspect)));
  const bw = cols;
  const bh = textRows * 2; // doble resolución vertical para los 2 bits

  const tDown = resizeBox(src, bw, bh);
  const mDown = resizeBox(mask, bw, bh);

  // Tono con máscara: fuera de la cara → 0 → no produce puntos
  const tData = new Float32Array(bw * bh);
  for (let i = 0; i < bw * bh; i++) {
    const m = Math.min(1, Math.max(0, mDown.data[i]));
    const t = Math.min(1, Math.max(0, tDown.data[i]));
    tData[i] = light ? (1 - t) * m : t * m;
  }

  // Atkinson dithering → bits 0/1 (igual que braille)
  const bits = atkinson({ data: tData, w: bw, h: bh });

  // Agrupar: 1 bit top + 1 bit bottom → 1 char de texto
  const lines = [];
  for (let tr = 0; tr < textRows; tr++) {
    let line = '';
    let trailing = 0;
    for (let c = 0; c < cols; c++) {
      const topBit = bits[tr * 2 * bw + c];
      const botBit = bits[(tr * 2 + 1) * bw + c];
      const mAvg = (mDown.data[tr * 2 * bw + c] + mDown.data[(tr * 2 + 1) * bw + c]) / 2;
      const idx = (topBit ? 2 : 0) | (botBit ? 1 : 0);
      if (mAvg < 0.08 && idx === 0) {
        trailing++;
      } else {
        if (trailing) { line += ' '.repeat(trailing); trailing = 0; }
        line += DOT_MAP[idx];
      }
    }
    lines.push(line);
  }

  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join('\n');
}
