// Genera icons/icon.svg (cristal con la cara sintética, nunca una foto real).
// PNG: rsvg-convert -w 512 icons/icon.svg -o icons/icon-512.png (y 192, y 180 para apple-touch-icon).
import fs from 'node:fs';
import { runPipeline } from '../src/core/pipeline.js';
import { syntheticFace } from '../tests/fixtures/synthetic-face.js';

const inner = runPipeline(syntheticFace(), { dust: 12, dot: 3.2 }).crystalSvg;
const [, , W, H] = inner.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
const h = 512 * 0.74, w = (h * W) / H;
const body = inner.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>.*?<\/title>/, '');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<rect width="512" height="512" fill="#05070a"/>
<svg x="${((512 - w) / 2).toFixed(1)}" y="${((512 - h) / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="0 0 ${W} ${H}">${body}</svg>
</svg>`;
fs.writeFileSync('icons/icon.svg', svg);
console.log('icons/icon.svg');
