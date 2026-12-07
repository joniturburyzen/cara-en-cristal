import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../src/core/grid.js';
import { prepareTone } from '../src/core/tone.js';
import { floydSteinberg, atkinson, stipple } from '../src/core/dither.js';
import { mulberry32 } from '../src/core/rng.js';

const sum = a => a.reduce((s, v) => s + v, 0);

test('FS: gris 0.25 enciende ~25%', () => {
  const n = sum(floydSteinberg(makeGrid(100, 100, 0.25)));
  assert.ok(Math.abs(n / 1e4 - 0.25) < 0.02, `${n}`);
});

test('FS no modifica la entrada', () => {
  const g = makeGrid(10, 10, 0.3);
  floydSteinberg(g);
  assert.ok(g.data.every(v => Math.abs(v - 0.3) < 1e-6));
});

test('Atkinson: blanco todo encendido, negro nada', () => {
  assert.equal(sum(atkinson(makeGrid(20, 20, 1))), 400);
  assert.equal(sum(atkinson(makeGrid(20, 20, 0))), 0);
});

test('Atkinson: gris medio enciende entre el 35% y el 65%', () => {
  const n = sum(atkinson(makeGrid(60, 60, 0.5))) / 3600;
  assert.ok(n > 0.35 && n < 0.65, `${n}`);
});

test('stipple respeta la máscara', () => {
  const tone = makeGrid(100, 100, 0.8), mask = makeGrid(100, 100);
  for (let y = 0; y < 100; y++) for (let x = 0; x < 50; x++) mask.data[y * 100 + x] = 1;
  const { xs } = stipple(tone, mask, { rng: mulberry32(1) });
  assert.ok(xs.length > 500);
  assert.ok(xs.every(x => x < 50 + 1.6));
});

test('stipple: más luz, más puntos', () => {
  const m = makeGrid(80, 80, 1);
  const a = stipple(makeGrid(80, 80, 0.3), m, { rng: mulberry32(1), unsharp: 0 }).xs.length;
  const b = stipple(makeGrid(80, 80, 0.8), m, { rng: mulberry32(1), unsharp: 0 }).xs.length;
  assert.ok(b > a * 2);
});

test('stipple con semilla es determinista', () => {
  const t = makeGrid(50, 50, 0.6), m = makeGrid(50, 50, 1);
  const a = stipple(t, m, { rng: mulberry32(3) }), b = stipple(t, m, { rng: mulberry32(3) });
  assert.deepEqual([...a.xs], [...b.xs]);
  assert.deepEqual([...a.ys], [...b.ys]);
});

test('selfie oscura: tono en 0.05–0.25 da al menos 2000 puntos en 300×420', () => {
  const w = 300, h = 420, gray = makeGrid(w, h), mask = makeGrid(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = ((x - 150) / 130) ** 2 + ((y - 210) / 190) ** 2 < 1;
    mask.data[y * w + x] = inside ? 1 : 0;
    const eye = ((x - 105) ** 2 + (y - 170) ** 2 < 200) || ((x - 195) ** 2 + (y - 170) ** 2 < 200);
    gray.data[y * w + x] = eye ? 0.05 : 0.12 + 0.13 * (y / h);
  }
  const { xs } = stipple(prepareTone(gray, mask), mask, { rng: mulberry32(7) });
  assert.ok(xs.length >= 2000, `${xs.length}`);
});
