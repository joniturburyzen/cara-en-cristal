import { makeGrid, resizeBox, gaussianBlur } from './grid.js';
import { enhance } from './tone.js';
import { atkinson } from './dither.js';
import { dotsPath } from './svg.js';

const BLANK = '⠀';
// (fila, columna) → bit del carácter braille Unicode
const BITS = [[0, 0, 0x01], [1, 0, 0x02], [2, 0, 0x04], [0, 1, 0x08], [1, 1, 0x10], [2, 1, 0x20], [3, 0, 0x40], [3, 1, 0x80]];

/** Caracteres braille que caben en `px` píxeles si cada uno mide `charPx` (entre 20 y 40). */
export function colsForWidth(px, charPx, min = 20, max = 40) {
  return Math.max(min, Math.min(max, Math.floor(px / charPx)));
}

/**
 * Rejilla de puntos del braille. Modo oscuro: los puntos son las luces.
 * ink=true (fondo claro): los puntos son las sombras, como un dibujo a lápiz.
 */
export function brailleBits(tone, mask, { cols = 60, aspect = 0.92, gamma = 1.4, unsharp = 2.0, sigma = 8, ink = false } = {}) {
  const src = unsharp ? enhance(tone, unsharp, sigma) : tone;
  const t = makeGrid(tone.w, tone.h);
  for (let i = 0; i < t.data.length; i++) {
    const m = mask.data[i];
    const v = ink ? Math.pow(1 - src.data[i], 0.9) : Math.pow(src.data[i], gamma);
    t.data[i] = v * (m < 0 ? 0 : m > 1 ? 1 : m);
  }
  const pw = cols * 2;
  if (ink) {
    // Contorno de la silueta, de un punto de grosor: sin él, una cara clara se pierde sobre el fondo blanco.
    const b = gaussianBlur(mask, Math.max(1, tone.w / pw));
    for (let i = 0; i < t.data.length; i++) {
      const c = Math.min(1, Math.abs(mask.data[i] - b.data[i]) * 4);
      if (c > t.data[i]) t.data[i] = c;
    }
  }
  const rows = Math.max(1, Math.round((tone.h / tone.w) * (pw / 4) * aspect));
  const ph = rows * 4;
  return { bits: atkinson(resizeBox(t, pw, ph)), pw, ph, rows, cols };
}

/** Texto braille: U+2800 de relleno para no descuadrar, sin relleno final ni líneas vacías en los extremos. */
export function brailleText({ bits, pw, rows, cols }) {
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      let v = 0;
      for (const [dy, dx, bit] of BITS) if (bits[(r * 4 + dy) * pw + c * 2 + dx]) v |= bit;
      line += String.fromCharCode(0x2800 + v);
    }
    line = line.replace(/⠀+$/, '');
    lines.push(line || BLANK);
  }
  while (lines.length && lines[0] === BLANK) lines.shift();
  while (lines.length && lines[lines.length - 1] === BLANK) lines.pop();
  return lines.join('\n');
}

/** Braille dibujado como círculos: se ve igual en cualquier dispositivo, sin depender de fuentes. */
export function brailleSvg({ bits, pw, ph }, { dot = 2.2, gap = 4.4, pad = 24, title = 'cara en braille', light = false } = {}) {
  const xs = [], ys = [];
  const gy = gap * 1.05;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (bits[y * pw + x]) { xs.push(pad + x * gap); ys.push(pad + y * gy); }
  const W = Math.round(pad * 2 + (pw - 1) * gap), H = Math.round(pad * 2 + (ph - 1) * gy);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    `<title>${title}</title>`,
    light
      ? `<rect width="${W}" height="${H}" fill="#f4f7fa"/>`
      : '<defs><radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#18212e"/><stop offset="1" stop-color="#05070a"/></radialGradient></defs>' +
        `<rect width="${W}" height="${H}" fill="url(#bg)"/>`,
    `<path transform="scale(.5)" d="${dotsPath(xs, ys, 2)}" stroke="${light ? '#0d1620' : '#dff3ff'}" stroke-width="${(dot * 2).toFixed(1)}" stroke-linecap="round" fill="none"/>`,
    '</svg>',
  ].join('\n');
}
