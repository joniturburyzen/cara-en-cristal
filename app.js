import { runPipeline, NoFaceError } from './src/core/pipeline.js';
import { colsForWidth } from './src/core/braille.js';
import { crystalSvg } from './src/core/svg.js';
import { mulberry32 } from './src/core/rng.js';
import { loadPhoto } from './src/web/image.js';
import { svgToPng } from './src/web/png.js';
import { shareOrDownload } from './src/web/share.js';

const NO_FACE = 'No encuentro una cara, prueba con una selfie de frente y con buena luz';
const FAILED = 'No he podido procesar esta foto. Prueba con otra.';
const NO_MODELS = 'No he podido cargar los modelos de la app. Si la estás publicando tú, descarga los modelos con scripts/fetch-models.sh y súbelos a la carpeta models. Si no, revisa tu conexión y vuelve a intentarlo.';
class ModelsError extends Error {}

const $ = s => document.querySelector(s);
const viewCristal = $('#view-cristal'), viewBraille = $('#view-braille'), status = $('#status');
let result = null;
let ancho = 'movil', fondo = 'oscuro', braille = null;
let anchoAscii = 'movil', fondoAscii = 'oscuro', ascii = null;

/** Aspect ratio real (alto/ancho) del char en el bubble de este dispositivo y fuente. */
function mobileColsAscii() {
  const probe = document.createElement('span');
  probe.className = 'bubble';
  probe.style.cssText = 'position:absolute;visibility:hidden;padding:0;white-space:pre';
  probe.textContent = '\u2588'.repeat(20) + '\n' + '\u2588'.repeat(20);
  document.body.appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  const charW = r.width / 20 || 10;
  const charH = r.height / 2 || 20;
  const aspect = charH / charW || 2.0;
  const chatW = Math.min(screen.width, screen.height) * 0.65;
  const cols = colsForWidth(chatW - 28, charW, 20, 120);
  return { cols, aspect };
}

/** Caracteres braille que caben en un chat con el móvil en vertical, medidos con la letra de este dispositivo. */
function mobileCols() {
  const probe = document.createElement('span');
  probe.className = 'bubble';
  probe.style.cssText = 'position:absolute;visibility:hidden;padding:0;white-space:pre';
  probe.textContent = '\u28ff'.repeat(20);
  document.body.appendChild(probe);
  const charW = probe.getBoundingClientRect().width / 20 || 10;
  probe.remove();
  const chatW = Math.min(screen.width, screen.height) * 0.65; // ancho útil de una burbuja de chat (estimación conservadora)
  return colsForWidth(chatW - 28, charW, 20, 40);
}
const COLS = { nota: 60, grande: 90 };

function updateAscii() {
  if (!result) return;
  let cols, aspect;
  if (anchoAscii === 'movil') { ({ cols, aspect } = mobileColsAscii()); } else { cols = COLS[anchoAscii]; aspect = 2.0; }
  ascii = result.ascii({ cols, light: fondoAscii === 'claro', aspect });
  const pre = $('#ascii-text');
  pre.textContent = ascii.txt;
  pre.dataset.fondo = fondoAscii;
  const help = {
    movil: `${cols} caracteres de ancho, calculado para tu pantalla.`,
    nota: `${cols} caracteres de ancho: para notas o el móvil en horizontal.`,
    grande: `${cols} caracteres de ancho: para el ordenador o una tablet.`,
  }[anchoAscii];
  $('#ascii-help').textContent = `${help} ${fondoAscii === 'claro' ? 'Para chats con fondo blanco.' : 'Para chats en modo oscuro.'}`;
  for (const b of document.querySelectorAll('[data-ascii-ancho]')) b.setAttribute('aria-checked', String(b.dataset.asciiAncho === anchoAscii));
  for (const b of document.querySelectorAll('[data-ascii-fondo]')) b.setAttribute('aria-checked', String(b.dataset.asciiFondo === fondoAscii));
}

function updateBraille() {
  if (!result) return;
  const cols = ancho === 'movil' ? mobileCols() : COLS[ancho];
  braille = result.braille({ cols, ink: fondo === 'claro' });
  const pre = $('#braille-text');
  pre.textContent = braille.txt;
  pre.dataset.fondo = fondo;
  const help = {
    movil: `${cols} caracteres de ancho, calculado para tu pantalla: debería caber en un chat con el móvil en vertical.`,
    nota: '60 caracteres de ancho: para notas o el móvil en horizontal.',
    grande: '90 caracteres de ancho: para el ordenador o una tablet.',
  }[ancho];
  $('#braille-help').textContent = `${help} ${fondo === 'claro' ? 'Para chats o apps con fondo blanco.' : 'Para chats o apps en modo oscuro.'}`;
  for (const b of document.querySelectorAll('[data-ancho]')) b.setAttribute('aria-checked', String(b.dataset.ancho === ancho));
  for (const b of document.querySelectorAll('[data-fondo]')) b.setAttribute('aria-checked', String(b.dataset.fondo === fondo));
}

const setState = s => { document.body.dataset.state = s; };
const say = t => { status.textContent = t; };

if (document.body.dataset.state === 'blocked') throw new Error('abierta como archivo'); // ver index.html

// Portada: el cristal vacío, con las proporciones de un busto, esperando una cara.
const EMPTY = crystalSvg({ xs: [], ys: [], zs: [] }, { rng: mulberry32(7), extent: { w: 300, h: 420 }, title: 'Cristal vacío' });
const showEmpty = () => { viewCristal.classList.remove('grabando'); viewCristal.innerHTML = EMPTY; $('#braille-text').textContent = ''; braille = null; $('#ascii-text').textContent = ''; ascii = null; };
showEmpty();

async function process(file) {
  if (!file) return;
  setState('working');
  showTab('cristal');
  try {
    say('Preparando el láser (solo la primera vez)…');
    let mp;
    try {
      mp = await import('./src/web/mediapipe.js');
      await mp.loadModels('./');
    } catch (e) { console.error(e); throw new ModelsError(); }
    say('Buscando tu cara…');
    const photo = await loadPhoto(file);
    const landmarks = mp.faceLandmarks(photo.canvas);
    const personMask = landmarks ? mp.personMask(photo.canvas, photo.w, photo.h) : null;
    say('Grabando el cristal…');
    await new Promise(r => setTimeout(r, 30)); // deja pintar el mensaje antes del cálculo
    if (!landmarks) throw new NoFaceError();
    result = runPipeline({ rgba: photo.rgba, w: photo.w, h: photo.h, personMask, landmarks });
    viewCristal.innerHTML = result.crystalSvg;
    updateBraille();
    updateAscii();
    viewCristal.classList.remove('grabando');
    void viewCristal.offsetWidth;
    viewCristal.classList.add('grabando');
    setState('result');
  } catch (e) {
    console.error(e);
    $('#error-text').textContent = e instanceof NoFaceError ? NO_FACE : e instanceof ModelsError ? NO_MODELS : FAILED;
    result = null;
    showEmpty();
    setState('error');
  } finally {
    say('');
    $('#in-camera').value = ''; $('#in-library').value = '';
  }
}

function showTab(name) {
  for (const t of ['cristal', 'braille', 'ascii']) {
    const on = t === name;
    $(`#tab-${t}`).setAttribute('aria-selected', String(on));
    $(`#view-${t}`).hidden = !on;
  }
  $('#braille-opts').hidden = name !== 'braille';
  $('#ascii-opts').hidden = name !== 'ascii';
}

async function fileBlob(name) {
  if (name === 'cara-cristal.svg') return new Blob([result.crystalSvg], { type: 'image/svg+xml' });
  if (name === 'cara-cristal.png') return svgToPng(result.crystalSvg, 2);
  if (name === 'cara-braille.txt') return new Blob([braille.txt + '\n'], { type: 'text/plain;charset=utf-8' });
  if (name === 'cara-ascii.txt') return new Blob([ascii.txt + '\n'], { type: 'text/plain;charset=utf-8' });
  if (name === 'cara-braille.svg') return new Blob([braille.svg], { type: 'image/svg+xml' });
}

$('#in-camera').addEventListener('change', e => process(e.target.files[0]));
$('#in-library').addEventListener('change', e => process(e.target.files[0]));
$('#tab-cristal').addEventListener('click', () => showTab('cristal'));
$('#tab-braille').addEventListener('click', () => showTab('braille'));
$('#tab-ascii').addEventListener('click', () => showTab('ascii'));
for (const b of document.querySelectorAll('[data-file]')) {
  b.addEventListener('click', async () => {
    if (!result) return;
    const msg = $('#action-msg');
    msg.textContent = '';
    try { await shareOrDownload(await fileBlob(b.dataset.file), b.dataset.file); } catch (e) {
      console.error(e);
      msg.textContent = `No he podido crear ${b.dataset.file} en este navegador. Prueba con otro botón.`;
    }
  });
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}
$('#copy-ascii').addEventListener('click', async () => {
  if (!ascii) return;
  const ok = await copyText(ascii.txt);
  $('#action-msg').textContent = ok
    ? 'Copiado. Pégalo en el chat tal cual.'
    : 'No he podido copiar. Usa "ASCII en texto (.txt)" y cópialo desde el archivo.';
});
$('#copy-braille').addEventListener('click', async () => {
  if (!braille) return;
  const ok = await copyText(braille.txt);
  $('#action-msg').textContent = ok
    ? 'Copiado. Pégalo en el chat tal cual, sin tocar los huecos de la izquierda.'
    : 'No he podido copiar. Usa "Braille en texto (.txt)" y cópialo desde el archivo.';
});
for (const b of document.querySelectorAll('[data-ancho]')) b.addEventListener('click', () => { ancho = b.dataset.ancho; updateBraille(); });
for (const b of document.querySelectorAll('[data-fondo]')) b.addEventListener('click', () => { fondo = b.dataset.fondo; updateBraille(); });
for (const b of document.querySelectorAll('[data-ascii-ancho]')) b.addEventListener('click', () => { anchoAscii = b.dataset.asciiAncho; updateAscii(); });
for (const b of document.querySelectorAll('[data-ascii-fondo]')) b.addEventListener('click', () => { fondoAscii = b.dataset.asciiFondo; updateAscii(); });

const restart = () => { $('#action-msg').textContent = ''; result = null; showEmpty(); showTab('cristal'); setState('idle'); };
$('#again').addEventListener('click', restart);
$('#retry').addEventListener('click', restart);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
