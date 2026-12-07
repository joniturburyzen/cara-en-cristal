import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../src/core/grid.js';
import { toGray, clahe, enhance, prepareTone } from '../src/core/tone.js';

const range = g => { let lo = Infinity, hi = -Infinity; for (const v of g.data) { if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };

test('toGray: blanco=1, negro=0', () => {
  const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  const g = toGray(rgba, 2, 1);
  assert.ok(Math.abs(g.data[0] - 1) < 1e-6);
  assert.equal(g.data[1], 0);
});

test('toGray usa pesos Rec.601 (el verde pesa más que el azul)', () => {
  const rgba = new Uint8ClampedArray([0, 255, 0, 255, 0, 0, 255, 255]);
  const g = toGray(rgba, 2, 1);
  assert.ok(Math.abs(g.data[0] - 0.587) < 0.01);
  assert.ok(Math.abs(g.data[1] - 0.114) < 0.01);
});

test('clahe coincide con cv2.createCLAHE(2.2, 6×6) en una rampa suave', () => {
  // Referencia OpenCV para esta rampa: mínimo 0.396, máximo 0.643
  const g = makeGrid(120, 120);
  for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) g.data[y * 120 + x] = 0.4 + 0.2 * x / 119;
  const c = clahe(g, 2.2, 6);
  const lo = Math.min(...c.data), hi = Math.max(...c.data);
  assert.ok(Math.abs(lo - 0.396) < 0.03, `lo=${lo}`);
  assert.ok(Math.abs(hi - 0.643) < 0.03, `hi=${hi}`);
});

test('clahe deja una imagen plana casi plana', () => {
  const g = makeGrid(60, 60, 0.5);
  assert.ok(range(clahe(g, 2.2, 6)) < 0.02);
});

test('enhance no cambia una imagen plana', () => {
  const g = makeGrid(30, 30, 0.6);
  assert.ok(enhance(g, 2, 6).data.every(v => Math.abs(v - 0.6) < 1e-5));
});

test('enhance oscurece un punto oscuro sobre fondo claro', () => {
  const g = makeGrid(41, 41, 0.8);
  g.data[20 * 41 + 20] = 0.5;
  assert.ok(enhance(g, 2, 6).data[20 * 41 + 20] < 0.5);
});

test('prepareTone deja el 1–99% dentro de la máscara en [0,1] y usa todo el rango', () => {
  const g = makeGrid(80, 80, 0.9), m = makeGrid(80, 80);
  for (let y = 10; y < 70; y++) for (let x = 10; x < 70; x++) { m.data[y * 80 + x] = 1; g.data[y * 80 + x] = 0.3 + 0.2 * ((x + y) % 7) / 6; }
  const t = prepareTone(g, m);
  assert.ok(t.data.every(v => v >= 0 && v <= 1));
  assert.ok(range(t) > 0.9);
});
