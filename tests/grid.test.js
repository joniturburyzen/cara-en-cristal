import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, resizeBox, resizeBilinear, gaussianBlur, percentileNormalize, crop, maskBBox } from '../src/core/grid.js';
import { mulberry32 } from '../src/core/rng.js';

test('resizeBox conserva la media', () => {
  const g = makeGrid(4, 4);
  g.data.set([...Array(16).keys()]);
  const r = resizeBox(g, 2, 2);
  assert.deepEqual([...r.data], [2.5, 4.5, 10.5, 12.5]);
});

test('resizeBox con factor no entero conserva la media global', () => {
  const g = makeGrid(7, 5);
  for (let i = 0; i < g.data.length; i++) g.data[i] = (i * 37) % 11;
  const r = resizeBox(g, 3, 2);
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  assert.ok(Math.abs(mean([...g.data]) - mean([...r.data])) < 1e-4);
});

test('resizeBilinear conserva una rampa lineal en los extremos', () => {
  const g = makeGrid(10, 1);
  for (let x = 0; x < 10; x++) g.data[x] = x;
  const r = resizeBilinear(g, 20, 1);
  assert.ok(r.data[0] <= 0.5 && r.data[19] >= 8.5);
  for (let x = 1; x < 20; x++) assert.ok(r.data[x] >= r.data[x - 1]);
});

test('gaussianBlur conserva una constante', () => {
  const g = makeGrid(10, 10, 0.7);
  assert.ok(gaussianBlur(g, 3).data.every(v => Math.abs(v - 0.7) < 1e-6));
});

test('gaussianBlur suaviza un impulso conservando la suma', () => {
  const g = makeGrid(31, 31);
  g.data[15 * 31 + 15] = 1;
  const b = gaussianBlur(g, 3);
  const sum = b.data.reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(sum - 1) < 1e-3);
  assert.ok(b.data[15 * 31 + 15] < 0.1);
});

test('percentileNormalize usa solo la máscara', () => {
  const g = makeGrid(10, 10, 1000);
  const m = makeGrid(10, 10);
  for (let i = 0; i < 50; i++) { g.data[i] = i / 49; m.data[i] = 1; }
  const n = percentileNormalize(g, m, 0, 100);
  assert.ok(Math.abs(n.data[25] - 25 / 49) < 0.02);
  assert.equal(n.data[99], 1);
});

test('crop extrae la región', () => {
  const g = makeGrid(4, 3);
  g.data.set([...Array(12).keys()]);
  const c = crop(g, 1, 1, 3, 3);
  assert.equal(c.w, 2); assert.equal(c.h, 2);
  assert.deepEqual([...c.data], [5, 6, 9, 10]);
});

test('maskBBox null con máscara vacía', () => assert.equal(maskBBox(makeGrid(5, 5)), null));

test('maskBBox devuelve el rectángulo semiabierto', () => {
  const m = makeGrid(6, 6);
  m.data[2 * 6 + 1] = 1; m.data[4 * 6 + 3] = 1;
  assert.deepEqual(maskBBox(m), { x0: 1, y0: 2, x1: 4, y1: 5 });
});

test('mulberry32 es determinista y en [0,1)', () => {
  const a = mulberry32(7), b = mulberry32(7);
  for (let i = 0; i < 100; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
});
