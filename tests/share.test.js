import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareOrDownload } from '../src/web/share.js';

function fakeDoc() {
  const clicked = [];
  const doc = {
    clicked,
    createElement: () => ({ click() { clicked.push({ download: this.download, href: this.href }); } }),
    body: { appendChild() {}, removeChild() {} },
  };
  return doc;
}
const url = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };

test('usa share si canShare acepta', async () => {
  let shared = null;
  const nav = { canShare: () => true, share: async d => { shared = d; } };
  const doc = fakeDoc();
  const r = await shareOrDownload(new Blob(['<svg/>'], { type: 'image/svg+xml' }), 'cara-cristal.svg', nav, doc, url);
  assert.equal(r, 'shared');
  assert.equal(shared.files[0].name, 'cara-cristal.svg');
  assert.equal(doc.clicked.length, 0);
});

test('descarga si canShare no existe', async () => {
  const doc = fakeDoc();
  const r = await shareOrDownload(new Blob(['x']), 'cara-cristal.svg', {}, doc, url);
  assert.equal(r, 'downloaded');
  assert.equal(doc.clicked[0].download, 'cara-cristal.svg');
});

test('descarga si canShare rechaza el SVG', async () => {
  const doc = fakeDoc();
  const r = await shareOrDownload(new Blob(['x']), 'cara-cristal.svg', { canShare: () => false, share: async () => { throw new Error('no'); } }, doc, url);
  assert.equal(r, 'downloaded');
});

test('AbortError → cancelled, sin descarga', async () => {
  const doc = fakeDoc();
  const nav = { canShare: () => true, share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } };
  const r = await shareOrDownload(new Blob(['x']), 'cara-braille.txt', nav, doc, url);
  assert.equal(r, 'cancelled');
  assert.equal(doc.clicked.length, 0);
});

test('otro error al compartir → descarga', async () => {
  const doc = fakeDoc();
  const nav = { canShare: () => true, share: async () => { throw new Error('NotAllowedError'); } };
  const r = await shareOrDownload(new Blob(['x']), 'cara-braille.txt', nav, doc, url);
  assert.equal(r, 'downloaded');
});
