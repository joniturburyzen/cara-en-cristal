# Cara en cristal — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app estática (GitHub Pages, instalable en la pantalla de inicio) que convierte una selfie en un SVG de la cara en puntos dentro de un cristal, más braille en `.txt` y en SVG, todo dentro del móvil.

**Architecture:** Un núcleo de funciones puras en JS (tono, dithering, profundidad, proyección, generación de SVG y braille) que recibe píxeles, una máscara y landmarks y devuelve cadenas de texto; se prueba en Node sin navegador. Una capa fina de navegador conecta MediaPipe (segmentación y Face Landmarker, delegado CPU), el canvas, el menú de compartir y el service worker.

**Tech Stack:** JavaScript con módulos ES, sin framework ni compilación; `@mediapipe/tasks-vision` (wasm copiado a `vendor/`); tests con `node --test` (Node ≥ 20); modelos `.tflite`/`.task` en `models/`.

**Spec:** `docs/2026-12-08-cara-en-cristal-design.md` (referencia de parámetros: `prototipo/crystal_face.py`)

## Global Constraints

- Sin servidor: todo el procesado ocurre en el navegador. El hosting es estático (GitHub Pages).
- MediaPipe siempre con `delegate: "CPU"`, porque el GPU desordena las categorías del modelo multiclase en iOS Safari.
- Modelos servidos desde el propio repo (`models/`), nunca desde el CDN de Google en tiempo de ejecución.
- Sin paso de compilación: el navegador carga `index.html` y los `.js` tal cual.
- **Nunca se suben fotos reales al repo**: los fixtures de test son sintéticos.
- La foto se reduce antes de procesarla (lado mayor ≤ 1600 px) y se respeta la orientación EXIF.
- Textos de la interfaz en español. Textos exactos:
  - Privacidad: `Privacidad: todo se hace en tu móvil y tu foto no se sube a ningún sitio.`
  - Sin cara: `No encuentro una cara, prueba con una selfie de frente y con buena luz`
- Archivos de salida: `cara-cristal.svg`, `cara-cristal.png`, `cara-braille.txt`, `cara-braille.svg`.
- Parámetros del prototipo, que son los valores por defecto:
  - Altura de trabajo: 420 px.
  - CLAHE: clip 2.2, rejilla 6×6.
  - Realce del cristal: 2.0 con σ 6. Realce del braille: 2.0 con σ 8.
  - Gamma: 1.4. Paso de rejilla: 1.6. Jitter: ±0.3.
  - Relieve: 0.25. Giro: 0°. Elevación: 7°. Distancia de cámara: 3.2.
  - Encaje del bloque: 0.85 de ancho, 0.9 de alto. Profundidad del bloque: 0.4.
  - Capas de profundidad: 6. Punto: 1.7. Opacidad lejana: 0.7. Polvo: 40. Cuantización: 2.
  - Braille: 60 columnas, aspecto 0.92.
  - Ancho de salida: 720.
- Color del braille SVG: fondo como el del cristal y puntos `#dff3ff`.

## Review Focus

1. Foto sin cara (pared, mascota): la app muestra el mensaje "sin cara" y no se cuelga. → Task 8.
2. Selfie oscura o a contraluz: aun así sale una cara con puntos suficientes, no un cristal vacío. → Task 3.
3. Foto de 48 MP en el iPhone: se reduce antes de procesar y no agota la memoria. → Task 8.
4. La segmentación devuelve una máscara vacía o casi vacía: mismo mensaje "sin cara", sin error de JS. → Task 8.
5. El SVG del cristal no debe dispararse de tamaño con fotos muy claras (muchos puntos): ≤ 150 KB. → Task 6.

---

## File Structure

```
index.html            interfaz (una página)
styles.css
app.js                orquesta la interfaz: elegir foto → procesar → mostrar → compartir
manifest.webmanifest  instalable
sw.js                 caché sin conexión
icons/                icon-192.png, icon-512.png, apple-touch-icon.png
src/core/grid.js      tipo Grid y utilidades: resize, blur, percentiles, recorte
src/core/rng.js       PRNG con semilla
src/core/tone.js      gris, CLAHE, realce, preparación del tono
src/core/dither.js    Floyd–Steinberg, Atkinson, stipple
src/core/depth.js     cúpula desde la máscara, relieve desde landmarks, fusión
src/core/camera.js    cámara, proyección y caja en perspectiva
src/core/svg.js       dotsPath y crystalSvg
src/core/braille.js   bits, texto y SVG del braille
src/core/pipeline.js  runPipeline (puro)
src/web/mediapipe.js  carga de modelos, segmentar, landmarks
src/web/image.js      archivo → ImageData orientado y reducido
src/web/share.js      compartir o descargar
src/web/png.js        SVG → PNG
vendor/mediapipe/     vision_bundle.mjs + wasm (copiados del paquete npm)
models/               selfie_multiclass_256x256.tflite, face_landmarker.task
scripts/fetch-models.sh
tests/*.test.js
prototipo/crystal_face.py
```

Tipo compartido en todo el núcleo: `Grid = { w: number, h: number, data: Float32Array }` (fila a fila, `data[y*w + x]`).

---

### Task 1: Repo, Grid y RNG

**Files:**
- Create: `package.json` (`"type": "module"`, `"scripts": {"test": "node --test tests/"}`), `.gitignore` (`node_modules/`, `*.jpg`, `*.jpeg`, `*.heic`, `*.png` salvo `icons/`), `src/core/grid.js`, `src/core/rng.js`, `prototipo/crystal_face.py` (copiado), `docs/` (ya existe)
- Test: `tests/grid.test.js`

**Interfaces:**
- Produces:
  - `makeGrid(w, h, fill = 0): Grid`
  - `resizeBox(g: Grid, w, h): Grid` (media por área)
  - `resizeBilinear(g: Grid, w, h): Grid`
  - `gaussianBlur(g: Grid, sigma): Grid` (separable, borde replicado)
  - `percentileNormalize(g: Grid, mask: Grid | null, lo, hi): Grid` (clip a [0,1]; percentiles solo donde mask > 0.5)
  - `crop(g: Grid, x0, y0, x1, y1): Grid`
  - `maskBBox(mask: Grid): {x0,y0,x1,y1} | null` (null si ningún valor > 0.5)
  - `mulberry32(seed): () => number` en `[0,1)`

- [ ] **Step 1: `git init`, crear `package.json` y `.gitignore`, copiar el prototipo a `prototipo/`**

- [ ] **Step 2: Escribir los tests**

```js
test('resizeBox conserva la media', () => { const g = makeGrid(4,4); g.data.set([...Array(16).keys()]); const r = resizeBox(g,2,2); assert.deepEqual([...r.data], [2.5,4.5,10.5,12.5]); });
test('gaussianBlur conserva una constante', () => { const g = makeGrid(10,10,0.7); assert.ok(gaussianBlur(g,3).data.every(v => Math.abs(v-0.7) < 1e-6)); });
test('percentileNormalize usa solo la máscara', () => { /* fuera de máscara valores 1000; dentro 0..1 → dentro sale 0..1 sin aplastar */ });
test('maskBBox null con máscara vacía', () => assert.equal(maskBBox(makeGrid(5,5)), null));
test('mulberry32 es determinista', () => assert.equal(mulberry32(7)(), mulberry32(7)()));
```

- [ ] **Step 3: Ejecutar `npm test` → FAIL (módulos inexistentes)**
- [ ] **Step 4: Implementar `grid.js` y `rng.js`**
- [ ] **Step 5: `npm test` → PASS**
- [ ] **Step 6: Commit** `feat: núcleo Grid y RNG`

---

### Task 2: Tono

**Files:**
- Create: `src/core/tone.js`
- Test: `tests/tone.test.js`

**Interfaces:**
- Consumes: Grid y utilidades de Task 1
- Produces:
  - `toGray(rgba: Uint8ClampedArray, w, h): Grid` (luma Rec.601 en [0,1])
  - `clahe(g: Grid, clip = 2.2, tiles = 6): Grid` (sobre 256 niveles, interpolación bilineal entre teselas, como `cv2.createCLAHE`)
  - `enhance(g: Grid, amount, sigma): Grid` = `clip(g + amount·(g − blur_σ(g)), 0, 1)`
  - `prepareTone(gray: Grid, mask: Grid): Grid` = clahe → `percentileNormalize(·, mask, 1, 99)`

- [ ] **Step 1: Tests**

```js
test('toGray: blanco=1, negro=0', ...);
test('clahe aumenta el contraste local de una rampa suave', () => { /* rampa 0.4..0.6: rango de salida > 0.4 */ });
test('enhance no cambia una imagen plana', ...);
test('prepareTone deja el 1–99% dentro de la máscara en [0,1]', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Commit** `feat: preparación del tono`

---

### Task 3: Dithering y stipple

**Files:**
- Create: `src/core/dither.js`
- Test: `tests/dither.test.js`

**Interfaces:**
- Consumes: Task 1, `enhance` de Task 2
- Produces:
  - `floydSteinberg(t: Grid): Uint8Array` (umbral 0.5, recorrido de izquierda a derecha)
  - `atkinson(t: Grid): Uint8Array` (reparte error/8 a (0,1),(0,2),(1,−1),(1,0),(1,1),(2,0))
  - `stipple(tone: Grid, mask: Grid, {spacing=1.6, gamma=1.4, unsharp=2.0, sigma=6, jitter=0.3, rng}): {xs: Float32Array, ys: Float32Array}`. Objetivo = `enhance(tone)^gamma · clamp(mask)`, `resizeBox` a `floor(w/spacing)×floor(h/spacing)`, FS, y cada celda encendida va a `((x+0.5+U(−j,j))·spacing, (y+0.5+U(−j,j))·spacing)`.

- [ ] **Step 1: Tests**

```js
test('FS: gris 0.25 enciende ~25%', () => { const n = sum(floydSteinberg(makeGrid(100,100,0.25))); assert.ok(Math.abs(n/1e4 - 0.25) < 0.02); });
test('Atkinson: blanco todo encendido, negro nada', ...);
test('stipple respeta la máscara', () => { /* máscara en la mitad izquierda → todos los xs < w/2 + spacing */ });
test('stipple con semilla es determinista', ...);
test('selfie oscura: tono en 0.05–0.25 da al menos 2000 puntos en 300×420', () => { /* Review Focus 2: prepareTone + stipple sobre una cara sintética oscura */ });
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Commit** `feat: dithering y stipple`

---

### Task 4: Profundidad

**Files:**
- Create: `src/core/depth.js`
- Test: `tests/depth.test.js`

**Interfaces:**
- Consumes: Task 1
- Produces:
  - `domeFromMask(mask: Grid): Grid`: transformada de distancia exacta (Felzenszwalb, 2 pasadas 1D), normalizada por su máximo, perfil `sqrt(1 − (1 − d)²)` y blur σ 4.
  - `faceNearFromLandmarks(landmarks: {x,y,z}[], w, h, sigma = 6): {near: Grid, weight: Grid}`: `x,y` normalizados a la imagen recortada; `near = −z·w` (en px; cuanto más negativo es `z` de MediaPipe, más cerca está el punto). Convolución normalizada: se reparte `near` y `1` en el píxel de cada landmark, se aplica `gaussianBlur` a ambos y se divide. `weight = clamp(blurW / max(blurW) · 4, 0, 1)`.
  - `combineDepth(dome: Grid, face: {near, weight} | null, cropW): Grid` = `0.35·cropW·dome + weight·(near − mediana(near donde weight>0.5))`, y después `percentileNormalize(·, null, 1, 99.5)`.

- [ ] **Step 1: Tests**

```js
test('domeFromMask: máximo en el centro de un disco, 0 fuera', ...);
test('faceNear: un landmark con z más negativo sale más cerca', () => { /* nariz z=-0.08, resto z=0 → near en la nariz > near en la mejilla */ });
test('combineDepth sin cara = cúpula normalizada', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Commit** `feat: relieve desde máscara y landmarks`

---

### Task 5: Cámara y caja

**Files:**
- Create: `src/core/camera.js`
- Test: `tests/camera.test.js`

**Interfaces:**
- Produces (traducción directa de `Cam`, `box` y `BOX_FACES` del prototipo, con y hacia abajo y z hacia el espectador):
  - `makeCamera({yawDeg, pitchDeg, dist}): Camera`
  - `project(cam, x, y, z): [sx, sy, sz]`
  - `projectBox(cam, {cx,cy,cz,hw,hh,hd}): {pts: [sx,sy,sz][8], front: Record<'-x'|'+x'|'-y'|'+y'|'-z'|'+z', boolean>, edges: {a,b,front:boolean}[12]}`
  - `BOX_FACES` (los mismos índices que el prototipo)

- [ ] **Step 1: Tests**

```js
test('giro 0: un punto con z>0 se ve más grande', ...);
test('cámara elevada (pitch>0): la cara de arriba de la caja es frontal y la de abajo no', ...);
test('siempre 12 aristas; con giro 0 y pitch 7 solo +z y -y son frontales → 7 aristas frontales y 5 traseras', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Commit** `feat: proyección y caja`

---

### Task 6: SVG del cristal

**Files:**
- Create: `src/core/svg.js`
- Test: `tests/svg.test.js`

**Interfaces:**
- Consumes: Tasks 1, 5
- Produces:
  - `dotsPath(xs, ys, q): string`: coordenadas enteras `round(v·q)`, ordenadas por (franja de 8 en y, x), formato `M x y h0` seguido de `m dx dy h0` (sin espacio antes de un `dy` negativo), como `dots_path` del prototipo.
  - `crystalSvg({xs, ys, zs}, opts): string`: las mismas capas, degradados (`bg`, `halo`, `up`, `shine`, `slab`) y orden de dibujo que `build_svg` del prototipo (fondo → halo → base → caras y aristas traseras → polvo → 6 capas de puntos de lejos a cerca → caras delanteras con `up` y `shine` → aristas delanteras doble trazo). El bloque se dimensiona a partir de la extensión de los puntos, no de la foto. Sin `<filter>`, sin `<style>`, sin animación.

- [ ] **Step 1: Tests**

```js
test('dotsPath: dos puntos → "M2 2h0m2 0h0" con q=1', ...);
test('crystalSvg es XML válido con 6 paths de puntos', () => { /* parsear con un parser mínimo o contar <path ... stroke-linecap="round" */ });
test('crystalSvg no contiene <filter, <style ni <animate', ...);
test('tamaño ≤ 150 KB con 20000 puntos', ...); // Review Focus 5
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Commit** `feat: SVG del cristal`

> Si el test de 150 KB falla, subir `spacing` de forma adaptativa en `runPipeline` (Task 8) hasta caber, en vez de comprimir el formato.

---

### Task 7: Braille

**Files:**
- Create: `src/core/braille.js`
- Test: `tests/braille.test.js`

**Interfaces:**
- Consumes: Tasks 1, 2 (`enhance`), 3 (`atkinson`)
- Produces:
  - `brailleBits(tone: Grid, mask: Grid, {cols=60, aspect=0.92, gamma=1.4, unsharp=2.0, sigma=8}): {bits: Uint8Array, pw, ph, rows, cols}`
  - `brailleText(b): string`: los bits del carácter son `(0,0)=0x01 (1,0)=0x02 (2,0)=0x04 (0,1)=0x08 (1,1)=0x10 (2,1)=0x20 (3,0)=0x40 (3,1)=0x80` (fila, columna). Fondo U+2800. Se quitan los U+2800 al final de cada línea y las líneas vacías del principio y del final.
  - `brailleSvg(b, {dot=2.2, gap=4.4, pad=24}): string`: un círculo por bit encendido, en la rejilla `(col·gap, fila·gap·1.05)`, dentro de un único `<path>` hecho con `dotsPath`, sobre el fondo oscuro del cristal y con color `#dff3ff`.

- [ ] **Step 1: Tests**

```js
test('brailleText: 2×4 todo encendido = "⣿"', ...);
test('brailleText: punto (0,0) solo = "⠁"', ...);
test('cada línea tiene ≤ 60 caracteres', ...);
test('brailleSvg tiene tantos subtrayectos h0 como bits encendidos', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Commit** `feat: braille en texto y SVG`

---

### Task 8: Pipeline puro y errores

**Files:**
- Create: `src/core/pipeline.js`
- Test: `tests/pipeline.test.js`, `tests/fixtures/synthetic-face.js` (genera RGBA, máscara y 478 landmarks de una cara sintética: elipse clara, ojos y boca oscuros, nariz con z negativo)

**Interfaces:**
- Consumes: Tasks 1–7
- Produces:
  - `class NoFaceError extends Error`
  - `fitSize(w, h, maxSide = 1600): {w, h}` (nunca amplía)
  - `runPipeline({rgba, w, h, personMask: Grid, landmarks: {x,y,z}[] | null}, opts?): {crystalSvg: string, brailleTxt: string, brailleSvg: string}`. Pasos: lanza `NoFaceError` si `landmarks` es null o si `maskBBox` es null o cubre menos del 2% de la imagen → recorta al bbox → reescala a una altura de 420 → `prepareTone` → `stipple` → profundidad (`domeFromMask`, `faceNearFromLandmarks` con los landmarks pasados a coordenadas del recorte, `combineDepth`) → `Z = (depth − 0.55)·relief·w` → `crystalSvg` → braille.

- [ ] **Step 1: Tests**

```js
test('cara sintética → tres salidas no vacías y deterministas con la misma semilla', ...);
test('landmarks null → NoFaceError', ...);          // Review Focus 1
test('máscara vacía → NoFaceError', ...);           // Review Focus 4
test('fitSize(8064, 6048) → lado mayor 1600, proporción conservada', ...); // Review Focus 3
test('fitSize no amplía fotos pequeñas', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Comparación visual con el prototipo**: `node scripts/render-fixture.js` escribe `out/fixture-cristal.svg` y `out/fixture-braille.txt`, y `python3 prototipo/crystal_face.py` genera sobre la misma imagen sintética (exportada a PNG por el script). Abrir ambos y comprobar que se parecen: mismo encuadre y densidad similar. No se sube `out/`.
- [ ] **Step 6: Commit** `feat: pipeline completo`

---

### Task 9: Capa de navegador (MediaPipe, imagen, PNG, compartir)

**Files:**
- Create: `src/web/mediapipe.js`, `src/web/image.js`, `src/web/png.js`, `src/web/share.js`, `scripts/fetch-models.sh`, `vendor/mediapipe/` (copiado desde `node_modules/@mediapipe/tasks-vision/`: `vision_bundle.mjs` y `wasm/`; la versión se fija en `package.json` como devDependency)
- Test: `tests/share.test.js`

**Interfaces:**
- Consumes: `fitSize` (Task 8)
- Produces:
  - `loadModels(base = './'): Promise<void>`: `FilesetResolver.forVisionTasks(base+'vendor/mediapipe/wasm')`. El `ImageSegmenter` usa `models/selfie_multiclass_256x256.tflite`, `runningMode 'IMAGE'`, `outputCategoryMask: true` y `delegate: 'CPU'`. El `FaceLandmarker` usa `models/face_landmarker.task`, `numFaces: 4` y `delegate: 'CPU'`.
  - `personMask(image: ImageBitmap): Grid`: categorías 1 (pelo), 3 (piel de la cara) y 5 (otros/accesorios) → 1; fondo (0), ropa (4) y cuerpo (2) → 0. Hay que comprobar los índices contra la model card del modelo antes de implementar, porque ahí se decide si entra el cuello.
  - `faceLandmarks(image): {x,y,z}[] | null`: la cara de bbox más grande, o null.
  - `loadPhoto(file: File): Promise<{bitmap: ImageBitmap, rgba, w, h}>`: `createImageBitmap(file, {imageOrientation: 'from-image'})`, reducción con `fitSize` y dibujo en un `OffscreenCanvas` (o un `<canvas>` si no existe).
  - `svgToPng(svg: string, scale = 2): Promise<Blob>`
  - `shareOrDownload(blob, filename, nav = navigator, doc = document): Promise<'shared'|'downloaded'|'cancelled'>`: si `nav.canShare?.({files:[file]})`, usa `share`, y un `AbortError` cuenta como `'cancelled'`; si no, descarga con `<a download>`.
  - `scripts/fetch-models.sh`: `curl -L` desde las URLs oficiales `https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite` y `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task` a `models/`.

- [ ] **Step 1: Tests de `shareOrDownload` con `nav` y `doc` simulados**

```js
test('usa share si canShare acepta', ...);       // → 'shared'
test('descarga si canShare no existe o rechaza el SVG', ...); // → 'downloaded', crea <a download="cara-cristal.svg">
test('AbortError → cancelled, sin descarga', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar los cuatro módulos y el script, y copiar `vendor/`**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Ejecutar `scripts/fetch-models.sh` en una máquina con acceso a internet y comprobar que existen los dos modelos.** Los modelos sí se suben al repo, que es lo que permite servirlos desde GitHub Pages.
- [ ] **Step 6: Commit** `feat: adaptadores de navegador`

---

### Task 10: Interfaz y PWA

**Files:**
- Create: `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js`, `icons/` (192, 512 y apple-touch 180, generados a partir de un render del cristal sin cara)
- Test: `tests/pwa.test.js`

**Interfaces:**
- Consumes: `loadModels`, `personMask`, `faceLandmarks`, `loadPhoto` y `svgToPng` (Task 9); `runPipeline` y `NoFaceError` (Task 8); `shareOrDownload` (Task 9)
- Flujo de `app.js`: el botón "Hacer selfie" abre `<input type="file" accept="image/*" capture="user">`. Al elegir la foto se muestra "Procesando…", se cargan los modelos (solo la primera vez), se ejecuta `runPipeline` y aparecen dos pestañas, Cristal y Braille. Hay cuatro botones: `cara-cristal.svg`, `cara-cristal.png`, `cara-braille.txt` y `cara-braille.svg`. Con `NoFaceError` se muestra el texto exacto de la sección Global Constraints. Debajo, siempre visible, la línea de privacidad.
- `sw.js`: precachea `APP_FILES` (todos los ficheros de la app, `vendor/` y `models/`) con un nombre de caché versionado. Estrategia: primero la caché y, si no está, la red.

- [ ] **Step 1: Tests**

```js
test('manifest: display standalone, start_url ./, iconos 192 y 512 existen', ...);
test('sw.js: cada ruta de APP_FILES existe en disco', ...);
test('index.html contiene los textos exactos de privacidad', ...);
test('app.js usa el texto exacto de NoFaceError', ...);
```

- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: Probar en local** con `npx http-server -p 8080`, desde Chrome de escritorio con una foto propia. El resultado debe parecerse a `cara-frontal.png` del prototipo y debe salir el mensaje con una foto sin cara.
- [ ] **Step 6: Commit** `feat: interfaz e instalable`

---

### Task 11: Publicación y prueba en iPhone

**Files:**
- Create: `README.md` (qué es, privacidad, cómo publicarlo en GitHub Pages, cómo añadirlo a la pantalla de inicio, cómo regenerar los modelos)

- [ ] **Step 1: Escribir el README**
- [ ] **Step 2: El usuario crea el repo `cara-en-cristal` en GitHub, hace push y activa Pages (rama `main`, raíz)**
- [ ] **Step 3: Checklist en el iPhone**:
  - Se añade a la pantalla de inicio.
  - Funciona en modo avión después de la primera carga.
  - La selfie con la cámara frontal sale bien orientada.
  - Una foto sin cara muestra el mensaje.
  - Cada uno de los cuatro archivos se comparte o se descarga.
  - `cara-cristal.svg` se abre como imagen en Archivos.
  - El PNG se guarda en Fotos.
- [ ] **Step 4: Commit** `docs: README`

---

## Self-review

- Cobertura de la spec:
  - Flujo de la app → Task 10.
  - Pipeline: recorte → 8 y 9; tono → 2; puntos → 3; relieve → 4; render → 5 y 6; braille → 7; PNG → 9.
  - Compartir, incluido el riesgo del SVG → 9.
  - Instalable → 10.
  - Errores y casos límite → 8.
  - Privacidad → 10.
  - Prototipo en el repo → 1.
- Coherencia de tipos: `Grid` es el mismo en todas las tareas; `stipple` → `{xs, ys}` lo consume `runPipeline`; `brailleBits` → `brailleText`/`brailleSvg`.
- Pendiente de verificar al implementar: los índices de categorías del modelo multiclase (Task 9, Step 3).
