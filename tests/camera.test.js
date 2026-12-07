import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, project, projectBox, BOX_FACES } from '../src/core/camera.js';

test('giro 0: un punto con z>0 se ve más grande (más lejos del centro)', () => {
  const cam = makeCamera({ yawDeg: 0, pitchDeg: 0, dist: 1000 });
  const [a] = project(cam, 100, 0, 0), [b] = project(cam, 100, 0, 200);
  assert.ok(b > a);
});

test('giro 0 y pitch 0: el centro se queda en el centro', () => {
  const cam = makeCamera({ yawDeg: 0, pitchDeg: 0, dist: 1000 });
  const [x, y] = project(cam, 0, 0, 0);
  assert.equal(x, 0); assert.equal(y, 0);
});

test('cámara bien elevada (pitch 30): la cara de arriba de la caja es frontal y la de abajo no', () => {
  const cam = makeCamera({ yawDeg: 0, pitchDeg: 30, dist: 1500 });
  const b = projectBox(cam, { cx: 0, cy: 0, cz: 0, hw: 200, hh: 250, hd: 80 });
  assert.equal(b.front['-y'], true);
  assert.equal(b.front['+y'], false);
  assert.equal(b.front['+z'], true);
  assert.equal(b.front['-z'], false);
});

test('siempre 12 aristas; con giro 0 y pitch 7 (vista del prototipo) solo +z es frontal → 4 aristas frontales y 8 traseras', () => {
  const cam = makeCamera({ yawDeg: 0, pitchDeg: 7, dist: 1500 });
  const b = projectBox(cam, { cx: 0, cy: 0, cz: 0, hw: 200, hh: 250, hd: 80 });
  assert.equal(b.edges.length, 12);
  assert.deepEqual(Object.entries(b.front).filter(([, v]) => v).map(([k]) => k), ['+z']);
  assert.equal(b.edges.filter(e => e.front).length, 4);
  assert.equal(b.pts.length, 8);
});

test('BOX_FACES tiene 6 caras de 4 esquinas', () => {
  assert.equal(Object.keys(BOX_FACES).length, 6);
  for (const f of Object.values(BOX_FACES)) assert.equal(f.idx.length, 4);
});
