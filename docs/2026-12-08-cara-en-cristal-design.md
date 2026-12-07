# Cara en cristal — diseño

Fecha: 2026-12-08 · Estado: aprobado (2026-12-08)

## Qué es y por qué

Una web app que convierte una selfie en **tu cara hecha de puntos dentro de un bloque de cristal**,
como los cristales grabados con láser, y en **texto braille**. La gracia es tener tu cara en un
archivo pequeño, casi como si fuera texto. Si se intuye algo de 3D, mejor, pero lo esencial es que
el archivo sea pequeño y se reconozca a la persona.

Nace del script `crystal_nick.py` (nick en puntos 3D dentro de un cristal que gira, en SVG). Se ha
validado con una prueba desechable en Python (`crystal_face.py`) usando una selfie real.

## Objetivos

- Esfuerzo mínimo para el usuario: **una sola selfie frontal**, nada más.
- Resultado que impresione y en el que la persona se reconozca.
- Archivos pequeños:
  - **Cristal en SVG estático** (≈ 70–100 KB). Es la pieza principal.
  - **Braille modo oscuro en `.txt`** (60 columnas), para copiar y pegar.
  - **Braille en SVG**, con los puntos dibujados como círculos (no como texto), para que se vea
    igual en cualquier dispositivo.
  - **PNG opcional** del cristal ("guardar como imagen") para la galería y las redes.
- Funciona como app en el iPhone: **web en GitHub Pages añadida a la pantalla de inicio**.

## Lo que no es (no-objetivos)

- No hay animación. En el iPhone, el visor de archivos y WhatsApp muestran los SVG quietos (se
  probó con CSS y con SMIL: ninguno se movió). Todo se diseña para verse bien estático.
- No hace falta reconstruir la cabeza entera ni el 360°.
- No hay servidor, cuentas, base de datos ni galería de usuarios.
- No hay varias fotos ni posturas.

## Lo que lo haría un fracaso aunque funcione

- Que no se reconozca a la persona: puntos repartidos uniformemente, sin rasgos.
- Que la foto salga del teléfono.
- Que la cara se vea deformada. Pasó en la prueba al girarla con profundidad inventada, y por eso
  la vista es frontal.
- Que el SVG se descuadre según el dispositivo, como pasaría con el braille escrito como texto.

## Restricciones

- **Sin servidor**: todo se ejecuta en el navegador del móvil (Safari de iOS como objetivo
  principal). Alojamiento estático en GitHub Pages.
- Hay que portar la lógica del prototipo de Python a JavaScript.
- La profundidad del modo Retrato del iPhone **no** se usa: al elegir la foto desde Safari se suele
  convertir a JPEG y se pierde.
- MediaPipe en iOS Safari: hay un fallo conocido con el modelo de segmentación multiclase y el
  delegado GPU, que desordena las categorías
  ([issue #6142](https://github.com/google-ai-edge/mediapipe/issues/6142)). **Usar delegado CPU.**

## Enfoques considerados

1. **Solo MediaPipe** (elegido). Segmentación de la persona con el pelo y Face Landmarker
   (478 puntos 3D) para dar relieve real a la cara; el pelo es una cúpula suave. Ligero, rápido y
   ejecutable en Safari.
2. **Depth Anything en el navegador**: profundidad completa con pelo, pero descarga pesada, lento
   en el móvil y los modelos generales aplanan la cara. Descartado.
3. **Solo recorte con cúpula**: lo más simple, pero sin relieve facial. Descartado.

Se eligió el 1 porque, con vista frontal, la profundidad solo aporta matices. La calidad la deciden
el recorte y el reparto de puntos según la luz, que ya está validado.

## Cómo funciona (decidido)

### Flujo de la app

1. Pantalla inicial: botón para hacerse una selfie o elegir una foto (`<input type="file"
   accept="image/*" capture="user">`).
2. Procesado en el móvil, con indicador de progreso. Los modelos se descargan la primera vez y
   quedan en caché.
3. Resultado: vista del cristal, vista del braille y botones para compartir o descargar cada
   archivo.

### Pipeline (portado de `crystal_face.py`, con los parámetros validados)

1. **Recorte**: el segmentador multiclase de MediaPipe da la máscara de persona con el pelo,
   excluyendo ropa y fondo. Se recorta al rectángulo de la máscara y se reescala a una altura de
   trabajo de unos 420 px.
2. **Tono**: escala de grises, ecualización local tipo CLAHE (clip ≈ 2.2, rejilla 6×6),
   normalización por percentiles dentro de la máscara y realce de rasgos
   `g + 2.0·(g − blur_σ6(g))`. **Este realce es lo que hace legible la cara**: sin él la piel queda
   como una nube uniforme.
3. **Puntos del cristal**: difusión de error Floyd–Steinberg sobre una rejilla de paso ≈ 1.6 px de
   trabajo, con jitter de ±0.3 celda y densidad ∝ `tono^1.4`. Unos 14.000 puntos.
4. **Relieve**: la profundidad de la cara se interpola a partir de la malla del Face Landmarker; en
   el pelo y fuera de la cara se usa una cúpula suave sacada de la silueta. Relieve total ≈ 0.25 del
   ancho.
5. **Render del cristal (SVG)**: vista frontal (giro 0°), cámara elevada unos 7°, perspectiva.
   Bloque de cristal con aristas finas (traseras tenues, delanteras brillantes), base oscura con luz
   que sube desde abajo, un reflejo diagonal suave y algo de polvo. Los puntos se agrupan en 6 capas
   por profundidad (lejos, más pequeños y tenues; opacidad de 0.7 a 1; diámetro cercano ≈ 1.7 px) y
   cada capa es un único `<path>` de subtrayectos `m dx dy h0` con coordenadas enteras relativas.
   Sin filtros ni blur, solo degradados, para que el visor del iPhone lo muestre bien.
6. **Braille**: con el mismo tono (realce σ8), difusión de **Atkinson** a 60 columnas × 2 puntos de
   ancho, con filas de 4 puntos y una corrección de aspecto de 0.92. El fondo es U+2800 para que no
   se descuadre. Modo oscuro: los puntos son las luces.
   - `.txt`: los caracteres tal cual.
   - SVG: los mismos puntos dibujados como círculos sobre fondo oscuro.
7. **PNG**: rasterizar el SVG del cristal en un `<canvas>` a 2× cuando el usuario lo pida.

### Compartir y guardar

- Usar `navigator.canShare({files})` y `navigator.share()`, que abren el menú de compartir de iOS,
  y si no se puede, una descarga normal (`<a download>`).
- **Riesgo**: puede que Safari no acepte compartir archivos `.svg` por ese menú. En ese caso, el SVG
  se ofrece como descarga y el PNG por el menú de compartir.

### Instalable

- `manifest.webmanifest`, iconos y `apple-touch-icon` para añadirla a la pantalla de inicio en modo
  standalone.
- Service worker que guarda en caché la app y los modelos para que funcione sin conexión después de
  la primera vez.

## Decisiones mías (revisables)

- Modelos de MediaPipe **copiados en el repositorio** en vez de cargarlos desde el CDN de Google, para
  no depender de terceros y poder cachearlos. Pesan pocos MB.
- JavaScript sin framework ni paso de compilación (módulos ES), para que GitHub Pages lo sirva tal
  cual.
- La lógica de imagen va en módulos puros (tono, dithering, proyección, generación de SVG y braille)
  que se pueden probar con Node, y la interfaz va aparte.
- Interfaz oscura y mínima, con la estética del cristal. Textos en español.
- Nombres de archivo: `cara-cristal.svg`, `cara-cristal.png`, `cara-braille.txt` y
  `cara-braille.svg`.
- Ancho del braille fijo en 60 columnas en la primera versión.

## Lo que queda para quien lo construya

- La interpolación concreta de la malla de 478 puntos a un mapa de profundidad (por ejemplo, la
  triangulación que da MediaPipe con relleno por baricéntricas) y cómo fundirla con la cúpula del
  pelo.
- La implementación de CLAHE en JS (o una aproximación equivalente que dé un resultado parecido al
  del prototipo).
- El diseño visual exacto de la interfaz, dentro de "oscura y mínima".
- La estructura de las pruebas. Se compara la salida JS con la de Python en la misma imagen, y basta
  con un parecido visual, no con que coincida bit a bit.

## Revisión de constructor (resuelta)

He releído el documento como si tuviera que construirlo sin poder preguntar. No quedan preguntas
que solo pueda responder el autor. Lo que salió lo he decidido yo:

- **Sin cara o con varias personas**: si el Face Landmarker no encuentra ninguna cara, la app avisa
  ("No encuentro una cara, prueba con una selfie de frente y con buena luz"). Si hay varias, usa la
  más grande.
- **Orientación de la foto**: se respeta el EXIF (`createImageBitmap` con
  `imageOrientation: "from-image"`).
- **Foto enorme**: se reduce antes de procesarla (lado mayor ≤ 1600 px) para no agotar la memoria
  en el iPhone.
- **Android/Chrome**: no es el objetivo principal, pero no se usa nada exclusivo de iOS, así que
  debería funcionar.
- **Braille SVG**: fondo oscuro como el del cristal y puntos azul hielo (#dff3ff).
- **Privacidad**: una línea en la interfaz: "Privacidad: todo se hace en tu móvil y tu foto no se sube a ningún sitio." (cambiada porque la frase anterior se leía como un error).
- **Prototipo**: `crystal_face.py` se queda en `prototipo/` como referencia de los parámetros.
- **Nombre provisional del repositorio**: `cara-en-cristal`.
