import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assembleMask, CAT } from '../src/core/mask.js';

// 20×20: pelo arriba (filas 2–5), cara (6–11), cuello piel de cuerpo (12–15, columnas 8–11),
// una mano de piel de cuerpo lejos (filas 16–19, columnas 0–3), ropa abajo (16–19, centro).
function scene() {
  const w = 20, h = 20, c = new Uint8Array(w * h);
  for (let y = 2; y < 6; y++) for (let x = 5; x < 15; x++) c[y * w + x] = CAT.hair;
  for (let y = 6; y < 12; y++) for (let x = 6; x < 14; x++) c[y * w + x] = CAT.faceSkin;
  for (let y = 12; y < 16; y++) for (let x = 8; x < 12; x++) c[y * w + x] = CAT.bodySkin;
  for (let y = 16; y < 20; y++) for (let x = 0; x < 4; x++) c[y * w + x] = CAT.bodySkin;
  for (let y = 16; y < 20; y++) for (let x = 6; x < 14; x++) c[y * w + x] = CAT.clothes;
  return { c, w, h };
}

test('pelo y cara entran, ropa y fondo no', () => {
  const { c, w, h } = scene();
  const m = assembleMask(c, w, h);
  assert.equal(m.data[3 * w + 10], 1);
  assert.equal(m.data[8 * w + 10], 1);
  assert.equal(m.data[18 * w + 10], 0);
  assert.equal(m.data[0], 0);
});

test('el cuello (piel de cuerpo bajo la cabeza) entra; una mano lejos no', () => {
  const { c, w, h } = scene();
  const m = assembleMask(c, w, h);
  assert.equal(m.data[13 * w + 9], 1);
  assert.equal(m.data[18 * w + 1], 0);
});

test('sin cabeza → máscara vacía', () => {
  const m = assembleMask(new Uint8Array(100).fill(CAT.clothes), 10, 10);
  assert.ok(m.data.every(v => v === 0));
});
