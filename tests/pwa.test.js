import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function appFiles() {
  const m = read('sw.js').match(/const APP_FILES = (\[[\s\S]*?\]);/);
  assert.ok(m, 'sw.js debe declarar const APP_FILES = [...]');
  return JSON.parse(m[1]);
}

test('manifest: display standalone, start_url ./, iconos 192 y 512 existen', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  for (const size of ['192x192', '512x512']) {
    const icon = m.icons.find(i => i.sizes === size);
    assert.ok(icon, size);
    assert.ok(fs.existsSync(new URL('../' + icon.src, import.meta.url)), icon.src);
  }
});

test('sw.js: cada ruta de APP_FILES existe en disco (los modelos los descarga scripts/fetch-models.sh)', () => {
  for (const f of appFiles()) {
    if (f === './' || f.startsWith('./models/')) continue;
    assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
  }
});

test('sw.js precachea los modelos, el wasm y todos los módulos de src/', () => {
  const files = appFiles();
  for (const f of ['./models/selfie_multiclass_256x256.tflite', './models/face_landmarker.task',
    './vendor/mediapipe/wasm/vision_wasm_internal.wasm', './vendor/mediapipe/vision_bundle.js']) assert.ok(files.includes(f), f);
  for (const dir of ['src/core', 'src/web']) {
    for (const f of fs.readdirSync(new URL('../' + dir, import.meta.url))) assert.ok(files.includes(`./${dir}/${f}`), f);
  }
});

test('index.html contiene el texto exacto de privacidad y el apple-touch-icon', () => {
  const html = read('index.html');
  assert.ok(html.includes('Privacidad: todo se hace en tu móvil y tu foto no se sube a ningún sitio.'));
  assert.ok(html.includes('rel="apple-touch-icon"'));
  assert.ok(html.includes('rel="manifest"'));
});

test('app.js usa el texto exacto de NoFaceError', () => {
  assert.ok(read('app.js').includes('No encuentro una cara, prueba con una selfie de frente y con buena luz'));
});

test('app.js usa los nombres de archivo de la spec', () => {
  const js = read('app.js');
  for (const f of ['cara-cristal.svg', 'cara-cristal.png', 'cara-braille.txt', 'cara-braille.svg']) assert.ok(js.includes(f), f);
});

test('los cuatro archivos se ofrecen siempre, cada botón dice qué archivo da', () => {
  const html = read('index.html');
  const labels = {
    'cara-cristal.svg': 'Cristal (.svg)',
    'cara-cristal.png': 'Cristal como imagen (.png)',
    'cara-braille.txt': 'Braille en texto (.txt)',
    'cara-braille.svg': 'Braille como dibujo (.svg)',
  };
  for (const [file, label] of Object.entries(labels)) {
    const m = html.match(new RegExp(`<button[^>]*data-file="${file.replace('.', '\\.')}"[^>]*>([\\s\\S]*?)</button>`));
    assert.ok(m, file);
    assert.ok(m[1].includes(label), `${file}: ${m[1]}`);
  }
  assert.ok(!/class="actions"[^>]*hidden/.test(html), 'ningún grupo de botones oculto');
});

test('abierta como archivo (file://) la página avisa en vez de quedarse muda', () => {
  const html = read('index.html');
  assert.ok(html.includes("location.protocol === 'file:'"));
  assert.ok(html.includes('abriendo el archivo'));
  assert.ok(fs.existsSync(new URL('../abrir-en-pc.bat', import.meta.url)));
  assert.ok(fs.existsSync(new URL('../abrir-en-pc.command', import.meta.url)));
});

test('braille: botón Copiar y ajustes de ancho (Móvil, Nota, Pantalla grande) y fondo (Oscuro, Claro)', () => {
  const html = read('index.html');
  assert.ok(/<button[^>]*id="copy-braille"[^>]*>[\s\S]*?Copiar braille/.test(html));
  for (const v of ['movil', 'nota', 'grande']) assert.ok(html.includes(`data-ancho="${v}"`), v);
  for (const v of ['oscuro', 'claro']) assert.ok(html.includes(`data-fondo="${v}"`), v);
  for (const t of ['Móvil', 'Nota', 'Pantalla grande', 'Oscuro', 'Claro']) assert.ok(html.includes(`>${t}<`), t);
});
