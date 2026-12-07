# Cara en cristal

Hazte una selfie y tu cara queda grabada en puntos dentro de un bloque de cristal, como los
cristales grabados con láser. También sale en braille: como texto para pegar y como dibujo.

Todo ocurre en el navegador del móvil. **La foto nunca sale del teléfono**: no hay servidor.

Qué genera:

- `cara-cristal.svg`: el cristal con tu cara, unos 90 KB. Se abre como imagen en el iPhone.
- `cara-cristal.png`: el mismo cristal como imagen, para guardarlo en Fotos o subirlo a redes.
- `cara-braille.txt`: tu cara en caracteres braille (60 de ancho) para copiar y pegar.
- `cara-braille.svg`: el braille dibujado con puntos; se ve igual en cualquier dispositivo.

## Publicarlo en GitHub Pages

1. Descarga los modelos de MediaPipe (solo una vez, necesitas internet):

   ```sh
   sh scripts/fetch-models.sh        # Mac/Linux
   scripts\fetch-models.bat          # Windows
   ```

   Esto crea `models/selfie_multiclass_256x256.tflite` y `models/face_landmarker.task`. Súbelos al
   repositorio: la app los sirve desde aquí para funcionar sin conexión.

2. Crea el repositorio `cara-en-cristal` en GitHub, haz push de la rama `main` y en
   **Settings → Pages** elige *Deploy from a branch*, rama `main`, carpeta `/ (root)`.

3. Abre `https://<tu-usuario>.github.io/cara-en-cristal/` en Safari del iPhone y, en el menú de
   compartir, pulsa **Añadir a pantalla de inicio**.

La primera vez descarga unos 35 MB (el motor de MediaPipe y los modelos). Después funciona sin
conexión.

## Probarlo en el ordenador

**No abras `index.html` con doble clic**: el navegador bloquea las apps abiertas como archivo y no
haría nada. Usa el lanzador, que descarga los modelos si faltan, arranca un servidor local y abre
`http://localhost:8080`:

- Windows: doble clic en `abrir-en-pc.bat`.
- Mac: doble clic en `abrir-en-pc.command`. Si macOS lo bloquea: clic derecho → Abrir.

Necesita Python o Node.js instalado. Para cerrarlo, cierra la ventana negra.

Para desarrollo:

```sh
npm install        # solo para los tests y para actualizar vendor/
npm test           # tests del núcleo (Node 20 o superior)
npm run serve      # http://localhost:8080
```

`node scripts/render-fixture.js` genera en `out/` el resultado de una cara sintética para revisarlo
a ojo.

## Cómo está hecho

- `src/core/`: funciones puras que se prueban en Node:
  - `tone.js`: tono (CLAHE y realce de rasgos).
  - `dither.js`: reparto de puntos según la luz.
  - `depth.js`: relieve a partir de la silueta y de los 478 puntos de la cara.
  - `camera.js`: perspectiva.
  - `svg.js`: el cristal.
  - `braille.js`: el braille.
  - `mask.js`: pelo, cara y cuello.
  - `pipeline.js`: une todo lo anterior.
- `src/web/`: lo que necesita el navegador: MediaPipe (siempre en CPU, porque en iOS Safari el GPU
  desordena las categorías del segmentador), carga de la foto con su orientación, PNG y compartir.
- `vendor/mediapipe/`: copia de `@mediapipe/tasks-vision` 1.3.0 (`npm run vendor` la regenera).
- `sw.js`: caché sin conexión. **Sube `CACHE` de versión cada vez que cambies un archivo**, o los
  móviles seguirán usando la versión vieja.
- `prototipo/crystal_face.py`: el prototipo en Python con el que se ajustaron los parámetros.
- `docs/`: diseño y plan.

No subas fotos reales al repositorio: los tests usan una cara sintética.

## Comprobar en el iPhone

- [ ] Se añade a la pantalla de inicio y se abre a pantalla completa.
- [ ] Después de la primera carga funciona en modo avión.
- [ ] Una selfie con la cámara frontal sale bien orientada.
- [ ] Una foto sin cara muestra "No encuentro una cara…".
- [ ] Los cuatro botones comparten o descargan su archivo.
- [ ] `cara-cristal.svg` se abre como imagen en Archivos.
- [ ] El PNG se guarda en Fotos.

## Licencias

MediaPipe (`vendor/mediapipe/`, modelos): Apache 2.0, © Google.
