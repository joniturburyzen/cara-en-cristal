/**
 * Cámara en perspectiva: y hacia abajo, z hacia el espectador.
 * Primero gira alrededor del eje vertical (yaw) y luego se eleva (pitch).
 */
export function makeCamera({ yawDeg = 0, pitchDeg = 0, dist }) {
  const yaw = (yawDeg * Math.PI) / 180, pitch = (pitchDeg * Math.PI) / 180;
  return { cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch), dist };
}

function view(cam, x, y, z) {
  const x1 = x * cam.cy + z * cam.sy;
  const z1 = -x * cam.sy + z * cam.cy;
  const y2 = y * cam.cp + z1 * cam.sp;
  const z2 = z1 * cam.cp - y * cam.sp;
  return [x1, y2, z2];
}

/** @returns {[number, number, number]} coordenadas de pantalla y profundidad de cámara (mayor = más cerca) */
export function project(cam, x, y, z) {
  const [x1, y2, z2] = view(cam, x, y, z);
  const s = cam.dist / (cam.dist - z2);
  return [x1 * s, y2 * s, z2];
}

/** Esquinas: bit0 = x, bit1 = y, bit2 = z (0 = negativo, 1 = positivo). */
export const BOX_FACES = {
  '-x': { idx: [0, 2, 6, 4], n: [-1, 0, 0] },
  '+x': { idx: [1, 3, 7, 5], n: [1, 0, 0] },
  '-y': { idx: [0, 1, 5, 4], n: [0, -1, 0] },
  '+y': { idx: [2, 3, 7, 6], n: [0, 1, 0] },
  '-z': { idx: [0, 1, 3, 2], n: [0, 0, -1] },
  '+z': { idx: [4, 5, 7, 6], n: [0, 0, 1] },
};

/** Proyecta una caja: esquinas, caras visibles desde la cámara y aristas (frontal si toca una cara visible). */
export function projectBox(cam, { cx, cy, cz, hw, hh, hd }) {
  const corners = [];
  for (let i = 0; i < 8; i++) corners.push([cx + (i & 1 ? hw : -hw), cy + (i & 2 ? hh : -hh), cz + (i & 4 ? hd : -hd)]);
  const pts = corners.map(c => project(cam, ...c));
  const front = {};
  for (const [name, { idx, n }] of Object.entries(BOX_FACES)) {
    const c = [0, 1, 2].map(k => idx.reduce((s, i) => s + corners[i][k], 0) / 4);
    const nv = view(cam, ...n), cv = view(cam, ...c);
    const toCam = [-cv[0], -cv[1], cam.dist - cv[2]];
    front[name] = nv[0] * toCam[0] + nv[1] * toCam[1] + nv[2] * toCam[2] > 0;
  }
  const seen = new Set(), edges = [];
  for (const { idx } of Object.values(BOX_FACES)) {
    for (let k = 0; k < 4; k++) {
      const a = Math.min(idx[k], idx[(k + 1) % 4]), b = Math.max(idx[k], idx[(k + 1) % 4]);
      const key = a * 8 + b;
      if (seen.has(key)) continue;
      seen.add(key);
      const isFront = Object.entries(BOX_FACES).some(([f, v]) => v.idx.includes(a) && v.idx.includes(b) && front[f]);
      edges.push({ a, b, front: isFront });
    }
  }
  return { pts, front, edges };
}
