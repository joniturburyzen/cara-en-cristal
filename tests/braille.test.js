import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../src/core/grid.js';
import { brailleBits, brailleText, brailleSvg } from '../src/core/braille.js';

const bitsOf = (cols, rows, on) => ({ bits: Uint8Array.from(on), pw: cols * 2, ph: rows * 4, rows, cols });

test('brailleText: 2×4 todo encendido = "⣿"', () => {
  assert.equal(brailleText(bitsOf(1, 1, Array(8).fill(1))), '⣿');
});

test('brailleText: punto (0,0) solo = "⠁"', () => {
  const on = Array(8).fill(0); on[0] = 1;
  assert.equal(brailleText(bitsOf(1, 1, on)), '⠁');
});

test('brailleText: punto fila 3 columna 1 = 0x80', () => {
  const on = Array(8).fill(0); on[3 * 2 + 1] = 1;
  assert.equal(brailleText(bitsOf(1, 1, on)), String.fromCharCode(0x2880));
});

test('brailleText quita el relleno final y las líneas vacías de los extremos', () => {
  // 2 columnas × 3 filas de caracteres; solo el carácter (fila 1, col 0) tiene el punto (0,0)
  const on = Array(4 * 12).fill(0); on[4 * 4 + 0] = 1;
  assert.equal(brailleText(bitsOf(2, 3, on)), '⠁');
});

test('cada línea tiene ≤ 60 caracteres y hay cara', () => {
  const tone = makeGrid(300, 420, 0.7), mask = makeGrid(300, 420);
  for (let y = 0; y < 420; y++) for (let x = 0; x < 300; x++) mask.data[y * 300 + x] = ((x - 150) / 140) ** 2 + ((y - 210) / 200) ** 2 < 1 ? 1 : 0;
  const b = brailleBits(tone, mask, {});
  assert.equal(b.cols, 60);
  const lines = brailleText(b).split('\n');
  assert.ok(lines.length > 10);
  assert.ok(lines.every(l => [...l].length <= 60));
});

test('brailleSvg tiene tantos subtrayectos h0 como bits encendidos', () => {
  const on = [1, 0, 1, 1, 0, 0, 0, 1];
  const svg = brailleSvg(bitsOf(1, 1, on));
  assert.equal((svg.match(/h0/g) || []).length, 4);
  assert.ok(svg.includes('#dff3ff'));
});
