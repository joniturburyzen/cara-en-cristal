import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../src/core/grid.js';
import { brailleBits, brailleText, brailleSvg, colsForWidth } from '../src/core/braille.js';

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

function faceTone() {
  const tone = makeGrid(300, 420, 0.8), mask = makeGrid(300, 420);
  for (let y = 0; y < 420; y++) for (let x = 0; x < 300; x++) mask.data[y * 300 + x] = ((x - 150) / 140) ** 2 + ((y - 210) / 200) ** 2 < 1 ? 1 : 0;
  return { tone, mask };
}
const ones = b => b.bits.reduce((s, v) => s + v, 0);

test('modo claro (ink): una cara clara da muchos menos puntos que en modo oscuro', () => {
  const { tone, mask } = faceTone();
  assert.ok(ones(brailleBits(tone, mask, { ink: true })) < ones(brailleBits(tone, mask, {})) / 2);
});

test('modo claro: fuera de la máscara sigue sin puntos', () => {
  const { tone, mask } = faceTone();
  const b = brailleBits(tone, mask, { ink: true, cols: 30 });
  assert.equal(b.bits[0], 0);
});

test('brailleSvg claro: fondo claro y puntos oscuros', () => {
  const svg = brailleSvg(bitsOf(1, 1, [1, 1, 1, 1, 1, 1, 1, 1]), { light: true });
  assert.ok(svg.includes('#0d1620'));
  assert.ok(!svg.includes('#dff3ff'));
});

test('colsForWidth: cuántos caracteres caben, entre 20 y 40', () => {
  assert.equal(colsForWidth(300, 10), 30);
  assert.equal(colsForWidth(1000, 10), 40);
  assert.equal(colsForWidth(100, 10), 20);
});

test('modo claro: la silueta se dibuja aunque la cara sea muy clara', () => {
  const tone = makeGrid(300, 420, 1), mask = makeGrid(300, 420);
  for (let y = 0; y < 420; y++) for (let x = 0; x < 300; x++) mask.data[y * 300 + x] = ((x - 150) / 140) ** 2 + ((y - 210) / 200) ** 2 < 1 ? 1 : 0;
  const b = brailleBits(tone, mask, { ink: true, cols: 30 });
  // fila central de puntos: debe haber puntos cerca de los dos bordes de la silueta
  const y = Math.floor(b.ph / 2), row = Array.from({ length: b.pw }, (_, x) => b.bits[y * b.pw + x]);
  const first = row.indexOf(1), last = row.lastIndexOf(1);
  assert.ok(first >= 0 && first < b.pw * 0.15, `primero=${first}`);
  assert.ok(last > b.pw * 0.85, `último=${last}`);
});
