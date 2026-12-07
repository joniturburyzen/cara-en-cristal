import { FilesetResolver, ImageSegmenter, FaceLandmarker } from '../../vendor/mediapipe/vision_bundle.mjs';
import { assembleMask } from '../core/mask.js';
import { resizeBilinear } from '../core/grid.js';

let segmenter = null, landmarker = null;

/** Carga los modelos (solo la primera vez). Siempre en CPU: en iOS Safari el GPU desordena las categorías. */
export async function loadModels(base = './') {
  if (segmenter && landmarker) return;
  const vision = await FilesetResolver.forVisionTasks(base + 'vendor/mediapipe/wasm');
  [segmenter, landmarker] = await Promise.all([
    ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: base + 'models/selfie_multiclass_256x256.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
    }),
    FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: base + 'models/face_landmarker.task', delegate: 'CPU' },
      runningMode: 'IMAGE', numFaces: 4,
    }),
  ]);
}

/** Máscara de la persona (pelo, cara y cuello) al tamaño de la imagen. */
export function personMask(image, w, h) {
  const res = segmenter.segment(image);
  try {
    const cm = res.categoryMask;
    const m = assembleMask(cm.getAsUint8Array(), cm.width, cm.height);
    return cm.width === w && cm.height === h ? m : resizeBilinear(m, w, h);
  } finally {
    res.close?.();
  }
}

/** Landmarks de la cara más grande, o null si no hay ninguna. */
export function faceLandmarks(image) {
  const faces = landmarker.detect(image).faceLandmarks || [];
  let best = null, bestArea = 0;
  for (const f of faces) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const p of f) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const a = (x1 - x0) * (y1 - y0);
    if (a > bestArea) { bestArea = a; best = f; }
  }
  return best ? best.map(p => ({ x: p.x, y: p.y, z: p.z })) : null;
}
