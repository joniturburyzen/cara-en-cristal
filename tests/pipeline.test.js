import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid } from '../src/core/grid.js';
import { runPipeline, NoFaceError, fitSize } from '../src/core/pipeline.js';
import { syntheticFace } from './fixtures/synthetic-face.js';

test('cara sintética → tres salidas no vacías y deterministas con la misma semilla', () => {
  const f = syntheticFace();
  const a = runPipeline(f, { seed: 7 }), b = runPipeline(f, { seed: 7 });
  assert.ok(a.crystalSvg.startsWith('<svg') && a.crystalSvg.length > 5000);
  assert.ok(a.brailleSvg.startsWith('<svg'));
  assert.ok(a.brailleTxt.split('\n').length > 10);
  assert.equal(a.crystalSvg, b.crystalSvg);
  assert.equal(a.brailleTxt, b.brailleTxt);
});

test('landmarks null → NoFaceError', () => {
  const f = syntheticFace();
  assert.throws(() => runPipeline({ ...f, landmarks: null }), NoFaceError);
});

test('máscara vacía → NoFaceError', () => {
  const f = syntheticFace();
  assert.throws(() => runPipeline({ ...f, personMask: makeGrid(f.w, f.h) }), NoFaceError);
});

test('máscara diminuta (<2% de la imagen) → NoFaceError', () => {
  const f = syntheticFace();
  const m = makeGrid(f.w, f.h);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) m.data[y * f.w + x] = 1;
  assert.throws(() => runPipeline({ ...f, personMask: m }), NoFaceError);
});

test('fitSize(8064, 6048) → lado mayor 1600, proporción conservada', () => {
  const { w, h } = fitSize(8064, 6048);
  assert.equal(w, 1600);
  assert.ok(Math.abs(w / h - 8064 / 6048) < 0.01);
});

test('fitSize no amplía fotos pequeñas', () => assert.deepEqual(fitSize(640, 480), { w: 640, h: 480 }));

test('result.braille(opts) regenera el braille con otro ancho y fondo sin repetir todo', () => {
  const r = runPipeline(syntheticFace());
  const b = r.braille({ cols: 30, ink: true });
  assert.ok(b.txt.split('\n').every(l => [...l].length <= 30));
  assert.notEqual(b.txt, r.brailleTxt);
  assert.ok(b.svg.includes('#0d1620'));
  const same = r.braille({ cols: 60, ink: false });
  assert.equal(same.txt, r.brailleTxt);
});
