import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dotsPath, crystalSvg } from '../src/core/svg.js';
import { mulberry32 } from '../src/core/rng.js';

/** Comprobación mínima de XML bien formado: etiquetas equilibradas. */
function balanced(xml) {
  const stack = [];
  for (const m of xml.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    const [, close, name, self] = m;
    if (self) continue;
    if (close) { if (stack.pop() !== name) return false; } else stack.push(name);
  }
  return stack.length === 0;
}

function cloud(n, seed = 1) {
  const r = mulberry32(seed);
  const xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n);
  for (let i = 0; i < n; i++) { xs[i] = r() * 300; ys[i] = r() * 420; zs[i] = (r() - 0.5) * 80; }
  return { xs, ys, zs };
}

test('dotsPath: dos puntos → "M2 2h0m2 0h0" con q=1', () => {
  assert.equal(dotsPath([2, 4], [2, 2], 1), 'M2 2h0m2 0h0');
});

test('dotsPath: dy negativo sin espacio', () => {
  assert.equal(dotsPath([0, 3], [10, 1], 1), 'M3 1h0m-3 9h0');
});

test('dotsPath vacío', () => assert.equal(dotsPath([], [], 1), ''));

test('crystalSvg es XML equilibrado con 6 capas de puntos', () => {
  const svg = crystalSvg(cloud(3000), { rng: mulberry32(2), reliefPx: 80 });
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(balanced(svg));
  assert.equal((svg.match(/data-capa="/g) || []).length, 6);
});

test('crystalSvg no contiene <filter, <style ni <animate', () => {
  const svg = crystalSvg(cloud(500), { rng: mulberry32(2), reliefPx: 80 });
  assert.ok(!/<filter|<style|<animate/.test(svg));
});

test('crystalSvg: todos los puntos de la cara están dentro del viewBox', () => {
  const svg = crystalSvg(cloud(2000), { rng: mulberry32(2), reliefPx: 80 });
  const [, , W, H] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  for (const m of svg.matchAll(/data-capa="\d" d="([^"]*)"/g)) {
    let x = 0, y = 0;
    for (const t of m[1].matchAll(/([Mm])(-?\d+)[ ]?(-?\d+)h0/g)) {
      if (t[1] === 'M') { x = +t[2]; y = +t[3]; } else { x += +t[2]; y += +t[3]; }
      assert.ok(x >= 0 && x <= W * 2 && y >= 0 && y <= H * 2);
    }
  }
});

test('tamaño ≤ 150 KB con 20000 puntos', () => {
  const svg = crystalSvg(cloud(20000), { rng: mulberry32(2), reliefPx: 80 });
  assert.ok(svg.length <= 150 * 1024, `${svg.length}`);
});

test('crystalSvg sin puntos dibuja el cristal vacío (portada de la app)', () => {
  const svg = crystalSvg({ xs: [], ys: [], zs: [] }, { rng: mulberry32(1) });
  assert.ok(balanced(svg));
  assert.equal((svg.match(/data-capa="/g) || []).length, 6);
});

test('crystalSvg con extent y sin puntos encuadra igual que una nube con esa extensión', () => {
  const vb = s => s.match(/viewBox="([^"]+)"/)[1];
  const cloud2 = crystalSvg({ xs: [0, 300], ys: [0, 420], zs: [0, 0] }, { rng: mulberry32(1) });
  const empty = crystalSvg({ xs: [], ys: [], zs: [] }, { rng: mulberry32(1), extent: { w: 300, h: 420 } });
  assert.equal(vb(empty), vb(cloud2));
});
