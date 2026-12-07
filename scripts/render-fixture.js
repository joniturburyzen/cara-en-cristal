// Genera las salidas de la cara sintética en out/ para revisarlas a ojo (out/ no se sube).
import fs from 'node:fs';
import { runPipeline } from '../src/core/pipeline.js';
import { syntheticFace } from '../tests/fixtures/synthetic-face.js';

fs.mkdirSync('out', { recursive: true });
const r = runPipeline(syntheticFace());
fs.writeFileSync('out/fixture-cristal.svg', r.crystalSvg);
fs.writeFileSync('out/fixture-braille.svg', r.brailleSvg);
fs.writeFileSync('out/fixture-braille.txt', r.brailleTxt + '\n');
console.log(`out/fixture-cristal.svg ${(r.crystalSvg.length / 1024).toFixed(0)} KB · out/fixture-braille.svg · out/fixture-braille.txt`);
