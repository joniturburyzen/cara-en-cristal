import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../src/core/grid.js';
import { domeFromMask, faceNearFromLandmarks, combineDepth } from '../src/core/depth.js';

function disc(w, h, r) {
  const m = makeGrid(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m.data[y * w + x] = (x - w / 2) ** 2 + (y - h / 2) ** 2 < r * r ? 1 : 0;
  return m;
}

test('domeFromMask: máximo en el centro de un disco, 0 lejos fuera', () => {
  const d = domeFromMask(disc(81, 81, 30));
  const c = d.data[40 * 81 + 40];
  assert.ok(c > 0.9, `${c}`);
  assert.ok(d.data[40 * 81 + 20] < c);
  assert.ok(d.data[0] < 0.01);
});

test('domeFromMask: perfil redondeado (a media distancia ya pasa de 0.8)', () => {
  const d = domeFromMask(disc(81, 81, 30));
  assert.ok(d.data[40 * 81 + 25] > 0.8, `${d.data[40 * 81 + 25]}`);
});

test('domeFromMask de una máscara vacía es todo cero', () => {
  assert.ok(domeFromMask(makeGrid(10, 10)).data.every(v => v === 0));
});

test('faceNear: un landmark con z más negativo sale más cerca', () => {
  const lm = [];
  for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) lm.push({ x: 0.25 + i * 0.05, y: 0.25 + j * 0.05, z: 0 });
  lm[60] = { ...lm[60], z: -0.08 }; // centro: la "nariz"
  const { near, weight } = faceNearFromLandmarks(lm, 100, 100, 6);
  assert.ok(near.data[50 * 100 + 50] > near.data[30 * 100 + 30] + 0.5);
  assert.ok(weight.data[50 * 100 + 50] > 0.9);
  assert.ok(weight.data[2 * 100 + 2] < 0.1);
});

test('combineDepth sin cara = cúpula normalizada', () => {
  const dome = domeFromMask(disc(60, 60, 25));
  const d = combineDepth(dome, null, 60);
  assert.ok(Math.max(...d.data) <= 1 && Math.min(...d.data) >= 0);
  assert.ok(d.data[30 * 60 + 30] > 0.95);
});

test('combineDepth con cara: la nariz queda más cerca que la mejilla', () => {
  const dome = domeFromMask(disc(100, 100, 45));
  const lm = [];
  for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) lm.push({ x: 0.25 + i * 0.05, y: 0.25 + j * 0.05, z: 0 });
  lm[60] = { ...lm[60], z: -0.08 };
  const d = combineDepth(dome, faceNearFromLandmarks(lm, 100, 100, 6), 100);
  const dNoFace = combineDepth(dome, null, 100);
  const bump = (d.data[50 * 100 + 50] - d.data[50 * 100 + 35]) - (dNoFace.data[50 * 100 + 50] - dNoFace.data[50 * 100 + 35]);
  assert.ok(bump > 0, `${bump}`);
});
