import { crop, maskBBox, resizeBox, resizeBilinear } from './grid.js';
import { toGray, prepareTone } from './tone.js';
import { stipple } from './dither.js';
import { domeFromMask, faceNearFromLandmarks, combineDepth } from './depth.js';
import { crystalSvg } from './svg.js';
import { brailleBits, brailleText, brailleSvg } from './braille.js';
import { asciiText } from './ascii.js';
import { mulberry32 } from './rng.js';

export class NoFaceError extends Error {
  constructor() { super('no-face'); this.name = 'NoFaceError'; }
}

/** Tamaño reducido con lado mayor ≤ maxSide (nunca amplía). */
export function fitSize(w, h, maxSide = 1600) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

const MAX_SVG = 150 * 1024;

/**
 * Selfie → cristal SVG, braille en texto y braille SVG. Puro: no toca el navegador.
 * @param {{rgba: Uint8ClampedArray, w: number, h: number, personMask: import('./grid.js').Grid, landmarks: {x:number,y:number,z:number}[] | null}} input
 */
export function runPipeline({ rgba, w, h, personMask, landmarks }, opts = {}) {
  const { seed = 7, workH = 420, spacing = 1.6, relief = 0.25, brailleCols = 60, ...svgOpts } = opts;
  if (!landmarks || !landmarks.length) throw new NoFaceError();
  const bb = maskBBox(personMask);
  let area = 0;
  for (const v of personMask.data) if (v > 0.5) area++;
  if (!bb || area < 0.02 * w * h) throw new NoFaceError();

  const cw = bb.x1 - bb.x0, ch = bb.y1 - bb.y0;
  const s = workH / ch;
  const ww = Math.max(1, Math.round(cw * s));
  const grayC = crop(toGray(rgba, w, h), bb.x0, bb.y0, bb.x1, bb.y1);
  const gray = s < 1 ? resizeBox(grayC, ww, workH) : resizeBilinear(grayC, ww, workH);
  const mask = resizeBilinear(crop(personMask, bb.x0, bb.y0, bb.x1, bb.y1), ww, workH);
  const tone = prepareTone(gray, mask);

  // Landmarks a coordenadas del recorte; z se reescala para que −z·ww siga en píxeles de trabajo.
  const lm = landmarks.map(p => ({ x: (p.x * w - bb.x0) / cw, y: (p.y * h - bb.y0) / ch, z: (p.z * w) / cw }));
  const depth = combineDepth(domeFromMask(mask), faceNearFromLandmarks(lm, ww, workH, 6), ww);

  let svg, sp = spacing;
  for (let attempt = 0; attempt < 6; attempt++) {
    const rng = mulberry32(seed);
    const { xs, ys } = stipple(tone, mask, { spacing: sp, rng });
    const zs = new Float32Array(xs.length);
    for (let i = 0; i < xs.length; i++) {
      const x = Math.min(ww - 1, Math.max(0, Math.floor(xs[i]))), y = Math.min(workH - 1, Math.max(0, Math.floor(ys[i])));
      zs[i] = (depth.data[y * ww + x] - 0.55) * relief * ww;
    }
    svg = crystalSvg({ xs, ys, zs }, { reliefPx: relief * ww, rng, ...svgOpts });
    if (svg.length <= MAX_SVG) break;
    sp *= 1.15; // demasiados puntos: menos densidad antes que un archivo grande
  }
  // El braille se puede regenerar con otro ancho o fondo sin repetir el resto del cálculo.
  const braille = ({ cols = brailleCols, ink = false } = {}) => {
    const bits = brailleBits(tone, mask, { cols, ink });
    return { txt: brailleText(bits), svg: brailleSvg(bits, { light: ink }) };
  };
  const def = braille();
  const ascii = ({ cols = brailleCols, light = false, aspect = 2.17 } = {}) => ({ txt: asciiText(tone, mask, { cols, light, aspect }) });
  return { crystalSvg: svg, brailleTxt: def.txt, brailleSvg: def.svg, braille, ascii };
}

/**
 * Fallback para cualquier imagen sin cara detectable.
 * Máscara = todo 1s, sin relieve de cara, SVG plano.
 */
export function runPipelineAny({ rgba, w, h }, opts = {}) {
  const { seed = 7, workH = 420, spacing = 1.6, relief = 0.1, brailleCols = 60, ...svgOpts } = opts;

  const s = Math.min(1, workH / h);
  const ww = Math.max(1, Math.round(w * s));
  const wh = Math.max(1, Math.round(h * s));
  const grayFull = toGray(rgba, w, h);
  const gray = s < 1 ? resizeBox(grayFull, ww, wh) : resizeBilinear(grayFull, ww, wh);

  // Máscara = todo 1s: procesa toda la imagen sin recorte de persona
  const mask = { data: new Float32Array(ww * wh).fill(1), w: ww, h: wh };
  const tone = prepareTone(gray, mask);
  const depth = domeFromMask(mask);

  let svg, sp = spacing;
  for (let attempt = 0; attempt < 6; attempt++) {
    const rng = mulberry32(seed);
    const { xs, ys } = stipple(tone, mask, { spacing: sp, rng });
    const zs = new Float32Array(xs.length);
    for (let i = 0; i < xs.length; i++) {
      const x = Math.min(ww - 1, Math.max(0, Math.floor(xs[i]))), y = Math.min(wh - 1, Math.max(0, Math.floor(ys[i])));
      zs[i] = (depth.data[y * ww + x] - 0.55) * relief * ww;
    }
    svg = crystalSvg({ xs, ys, zs }, { reliefPx: relief * ww, rng, ...svgOpts });
    if (svg.length <= MAX_SVG) break;
    sp *= 1.15;
  }
  const braille = ({ cols = brailleCols, ink = false } = {}) => {
    const bits = brailleBits(tone, mask, { cols, ink });
    return { txt: brailleText(bits), svg: brailleSvg(bits, { light: ink }) };
  };
  const def = braille();
  const ascii = ({ cols = brailleCols, light = false, aspect = 2.17 } = {}) => ({ txt: asciiText(tone, mask, { cols, light, aspect }) });
  return { crystalSvg: svg, brailleTxt: def.txt, brailleSvg: def.svg, braille, ascii, noFace: true };
}
