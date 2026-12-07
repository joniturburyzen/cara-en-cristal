import { fitSize } from '../core/pipeline.js';

function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad-image')); };
    img.src = url;
  });
}

/**
 * Foto → canvas reducido (lado mayor ≤ 1600) con la orientación EXIF aplicada.
 * Se decodifica con <img> porque los navegadores actuales ya giran la imagen según el EXIF al dibujarla.
 * @returns {Promise<{canvas: HTMLCanvasElement, rgba: Uint8ClampedArray, w: number, h: number}>}
 */
export async function loadPhoto(file) {
  const img = await decode(file);
  const { w, h } = fitSize(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, rgba: ctx.getImageData(0, 0, w, h).data, w, h };
}
