const TYPES = { svg: 'image/svg+xml', png: 'image/png', txt: 'text/plain;charset=utf-8' };

/** Tipo MIME a partir de la extensión del nombre. */
export function mimeFor(filename) {
  return TYPES[filename.split('.').pop()] || 'application/octet-stream';
}

/**
 * Abre el menú de compartir del sistema con el archivo; si no se puede, lo descarga.
 * @returns {Promise<'shared'|'downloaded'|'cancelled'>}
 */
export async function shareOrDownload(blob, filename, nav = globalThis.navigator, doc = globalThis.document, url = globalThis.URL) {
  const file = new File([blob], filename, { type: blob.type || mimeFor(filename) });
  const data = { files: [file] };
  if (nav && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
    let ok = false;
    try { ok = nav.canShare(data); } catch { ok = false; }
    if (ok) {
      try { await nav.share(data); return 'shared'; } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
      }
    }
  }
  const href = url.createObjectURL(file);
  const a = doc.createElement('a');
  a.href = href;
  a.download = filename;
  doc.body.appendChild(a);
  a.click();
  doc.body.removeChild(a);
  const t = setTimeout(() => url.revokeObjectURL(href), 10000);
  t?.unref?.();
  return 'downloaded';
}
