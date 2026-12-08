// Service worker: guarda la app, el motor de MediaPipe y los modelos para que funcione sin conexión.
// Al cambiar cualquier archivo, sube la versión de CACHE.
const CACHE = 'cara-en-cristal-v14';
const APP_FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./vendor/mediapipe/vision_bundle.js",
  "./vendor/mediapipe/wasm/vision_wasm_internal.js",
  "./vendor/mediapipe/wasm/vision_wasm_internal.wasm",
  "./models/selfie_multiclass_256x256.tflite",
  "./models/face_landmarker.task",
  "./src/core/ascii.js",
  "./src/core/braille.js",
  "./src/core/camera.js",
  "./src/core/depth.js",
  "./src/core/dither.js",
  "./src/core/grid.js",
  "./src/core/mask.js",
  "./src/core/pipeline.js",
  "./src/core/rng.js",
  "./src/core/svg.js",
  "./src/core/tone.js",
  "./src/web/image.js",
  "./src/web/mediapipe.js",
  "./src/web/png.js",
  "./src/web/share.js"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
