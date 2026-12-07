import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const py = ['python3', 'python', 'py'].find(c => spawnSync(c, ['--version']).status === 0);

test('scripts/servidor.py sirve JS como JavaScript y WASM como wasm (aunque Windows diga otra cosa)', { skip: !py && 'sin Python' }, async () => {
  const port = 8123;
  const srv = spawn(py, ['scripts/servidor.py', String(port)], { cwd: root, env: { ...process.env, CRISTAL_NO_BROWSER: '1' } });
  try {
    let ok = false;
    for (let i = 0; i < 40 && !ok; i++) {
      await new Promise(r => setTimeout(r, 150));
      ok = await fetch(`http://localhost:${port}/`).then(() => true, () => false);
    }
    assert.ok(ok, 'el servidor no arrancó');
    const type = async p => (await fetch(`http://localhost:${port}/${p}`)).headers.get('content-type');
    assert.match(await type('app.js'), /^text\/javascript/);
    assert.match(await type('vendor/mediapipe/vision_bundle.js'), /^text\/javascript/);
    assert.match(await type('vendor/mediapipe/wasm/vision_wasm_internal.wasm'), /^application\/wasm/);
    assert.match(await type('manifest.webmanifest'), /^application\/manifest\+json/);
  } finally {
    srv.kill();
  }
});
