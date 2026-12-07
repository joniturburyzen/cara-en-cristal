#!/usr/bin/env python3
"""
crystal_face: convierte una selfie en un SVG ESTÁTICO pequeño con la cara hecha de puntos 3D
grabada dentro de un bloque de cristal (estilo grabado láser), y además en texto braille.

Uso:
  python crystal_face.py selfie.heic -o cara            # -> cara.svg, cara.txt, cara.png (vista previa)
  python crystal_face.py foto.jpg --depth prof.png --mask mascara.png -o cara

Profundidad, por orden de preferencia:
  1. Selfie en modo Retrato de iPhone (HEIC original): trae mapa de profundidad real de la
     cámara TrueDepth y una máscara de persona con pelo. Es lo mejor y no cuesta nada al usuario.
  2. --depth / --mask: mapas externos (p. ej. de un modelo de profundidad facial).
  3. Sin nada: estimación aproximada (cúpula + detalle de la luz). Sirve para probar, no para lucir.

Por qué se ve 3D aunque esté quieto: la cara se proyecta punto a punto en perspectiva, girada
unos 20°, los puntos lejanos son más pequeños y tenues, y el bloque de cristal con su base de
luz da la escala y el volumen.
"""
import argparse
import math
import sys

import numpy as np
from PIL import Image, ImageOps

try:
    import cv2
except ImportError:
    cv2 = None


# ---------------------------------------------------------------- entrada

def _norm01(a, mask=None, lo=2, hi=98):
    v = a[mask] if mask is not None and mask.any() else a.ravel()
    p0, p1 = np.percentile(v, [lo, hi])
    return np.clip((a - p0) / max(p1 - p0, 1e-6), 0, 1)


def _best_rotation(aux, gray):
    """Los mapas auxiliares del HEIC pueden venir sin rotar: elige el giro que mejor encaja."""
    best, best_s = aux, -2
    g = gray.astype(np.float32)
    for k in range(4):
        r = np.rot90(aux, k)
        if (r.shape[0] > r.shape[1]) != (g.shape[0] > g.shape[1]):
            continue
        rr = np.asarray(Image.fromarray(r.astype(np.float32)).resize(g.shape[::-1]), np.float32)
        gy, gx = np.gradient(rr)
        hy, hx = np.gradient(g)
        a, b = np.hypot(gx, gy).ravel(), np.hypot(hx, hy).ravel()
        s = np.corrcoef(a, b)[0, 1]
        if s > best_s:
            best, best_s = r, s
    return best


def load_heic(path):
    import pillow_heif
    hf = pillow_heif.open_heif(path, convert_hdr_to_8bit=True)
    img = hf.to_pillow().convert("RGB")
    rgb = np.asarray(img)
    gray = np.asarray(img.convert("L"))
    depth = mask = None
    aux = hf.info.get("aux", {}) or {}
    for urn, ids in aux.items():
        for i in ids:
            try:
                a = hf.get_aux_image(i)
                arr = np.asarray(a.to_pillow() if hasattr(a, "to_pillow") else a, dtype=np.float32)
            except Exception:
                continue
            if arr.ndim == 3:
                arr = arr[..., 0]
            arr = _best_rotation(arr, gray)
            arr = np.asarray(Image.fromarray(arr).resize(img.size, Image.BILINEAR), np.float32)
            u = urn.lower()
            if "portraiteffectsmatte" in u:
                mask = arr / max(arr.max(), 1)
            elif "depth" in u or "disparity" in u:
                depth = arr  # en iPhone suele ser disparidad: más alto = más cerca
    # Algunas fotos traen la profundidad como "depth image" en vez de auxiliar
    if depth is None and getattr(hf, "info", {}).get("depth_images"):
        d = hf.info["depth_images"][0]
        arr = np.asarray(d.to_pillow(), np.float32)
        arr = _best_rotation(arr, gray)
        depth = np.asarray(Image.fromarray(arr).resize(img.size, Image.BILINEAR), np.float32)
    return rgb, depth, mask


def load_inputs(path, depth_path=None, mask_path=None, depth_far_is_white=False):
    depth = mask = None
    if path.lower().endswith((".heic", ".heif")):
        rgb, depth, mask = load_heic(path)
    else:
        img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
        rgb = np.asarray(img)
    size = (rgb.shape[1], rgb.shape[0])
    if depth_path:
        d = Image.open(depth_path).convert("F").resize(size, Image.BILINEAR)
        depth = np.asarray(d, np.float32)
        if depth_far_is_white:
            depth = depth.max() - depth
    if mask_path:
        m = Image.open(mask_path).convert("L").resize(size, Image.BILINEAR)
        mask = np.asarray(m, np.float32) / 255
    return rgb, depth, mask


def estimate_mask(rgb):
    """Sin máscara: GrabCut desde un rectángulo central (sin modelos que descargar)."""
    h, w = rgb.shape[:2]
    if cv2 is None:
        yy, xx = np.mgrid[0:h, 0:w]
        return (((xx - w / 2) / (0.38 * w)) ** 2 + ((yy - h * 0.48) / (0.46 * h)) ** 2 < 1).astype(np.float32)
    m = np.zeros((h, w), np.uint8)
    rect = (int(w * 0.12), int(h * 0.04), int(w * 0.76), int(h * 0.94))
    bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    small = cv2.resize(rgb, (w // 2, h // 2))
    m = np.zeros(small.shape[:2], np.uint8)
    rect = tuple(v // 2 for v in rect)
    cv2.grabCut(small[..., ::-1].copy(), m, rect, bg, fg, 5, cv2.GC_INIT_WITH_RECT)
    m = ((m == 1) | (m == 3)).astype(np.float32)
    return cv2.resize(m, (w, h))


def estimate_depth(gray01, mask):
    """Sin profundidad: cúpula a partir de la silueta + algo de relieve de la luz. Aproximado."""
    from scipy import ndimage
    dt = ndimage.distance_transform_edt(mask > 0.5)
    dt = dt / max(dt.max(), 1)
    dome = np.sqrt(np.clip(1 - (1 - dt) ** 2, 0, 1))
    return ndimage.gaussian_filter(dome, 4)


# ---------------------------------------------------------------- puntos

def prepare(rgb, depth, mask, work_h):
    gray = np.asarray(Image.fromarray(rgb).convert("L"), np.float32) / 255
    if mask is None:
        if depth is not None:
            dn = _norm01(depth)
            mask = (dn > np.percentile(dn, 55)).astype(np.float32)  # lo cercano = persona
        else:
            mask = estimate_mask(rgb)
    est = depth is None
    if est:
        depth = estimate_depth(gray, mask)
    mb = mask > 0.5
    ys, xs = np.nonzero(mb)
    if len(xs) < 100:
        raise SystemExit("No encuentro a la persona en la foto.")
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = lambda a: a[y0:y1, x0:x1]
    gray, depth, mask = crop(gray), crop(depth), crop(mask)
    s = work_h / gray.shape[0]
    size = (max(1, int(gray.shape[1] * s)), work_h)
    rs = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize(size, Image.BILINEAR), np.float32)
    gray, depth, mask = rs(gray), rs(depth), rs(mask)
    mb = mask > 0.5
    # Contraste local: es lo que hace que los rasgos se lean en puntos
    if cv2 is not None:
        g8 = (np.clip(gray, 0, 1) * 255).astype(np.uint8)
        g8 = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(6, 6)).apply(g8)
        gray = g8.astype(np.float32) / 255
    gray = _norm01(gray, mb, 1, 99)
    from scipy import ndimage
    depth = ndimage.gaussian_filter(depth, 1.2)
    depth = _norm01(depth, mb, 1, 99.5)
    return gray, depth, mask, est


def stipple(gray, mask, spacing, gamma, edge_boost, rng, unsharp=0.0):
    """Densidad de puntos ∝ luz (como el láser). Floyd–Steinberg sobre una rejilla + jitter.
    El realce (unsharp) es lo que hace legibles ojos, cejas y labios: sin él la piel es un gris uniforme."""
    from scipy import ndimage
    h, w = gray.shape
    if unsharp:
        gray = np.clip(gray + unsharp * (gray - ndimage.gaussian_filter(gray, 6)), 0, 1)
    gx, gy = ndimage.sobel(gray, 1), ndimage.sobel(gray, 0)
    edge = _norm01(np.hypot(gx, gy), mask > 0.5, 5, 99)
    target = np.clip(gray ** gamma + edge_boost * edge * gray ** 0.5, 0, 1) * np.clip(mask, 0, 1)
    gh, gw = int(h / spacing), int(w / spacing)
    t = np.asarray(Image.fromarray(target).resize((gw, gh), Image.BOX), np.float32).copy()
    out = np.zeros_like(t, bool)
    for y in range(gh):
        row = t[y]
        for x in range(gw):
            v = row[x]
            o = v >= 0.5
            out[y, x] = o
            err = v - (1.0 if o else 0.0)
            if x + 1 < gw:
                row[x + 1] += err * 7 / 16
            if y + 1 < gh:
                if x > 0:
                    t[y + 1, x - 1] += err * 3 / 16
                t[y + 1, x] += err * 5 / 16
                if x + 1 < gw:
                    t[y + 1, x + 1] += err * 1 / 16
    yy, xx = np.nonzero(out)
    px = (xx + 0.5 + rng.uniform(-0.3, 0.3, len(xx))) * spacing
    py = (yy + 0.5 + rng.uniform(-0.3, 0.3, len(yy))) * spacing
    return px, py


# ---------------------------------------------------------------- 3D

class Cam:
    def __init__(self, yaw, pitch, dist):
        self.cy, self.sy = math.cos(yaw), math.sin(yaw)
        self.cp, self.sp = math.cos(pitch), math.sin(pitch)
        self.dist = dist

    def view(self, x, y, z):
        """y hacia abajo, z hacia el espectador. Devuelve coordenadas de cámara."""
        x1 = x * self.cy + z * self.sy
        z1 = -x * self.sy + z * self.cy
        y2 = y * self.cp + z1 * self.sp
        z2 = z1 * self.cp - y * self.sp
        return x1, y2, z2

    def proj(self, x, y, z):
        x1, y2, z2 = self.view(x, y, z)
        s = self.dist / (self.dist - z2)
        return x1 * s, y2 * s, z2


BOX_FACES = {  # índices de esquinas (bit0=x, bit1=y, bit2=z) y normal
    "-x": ((0, 2, 6, 4), (-1, 0, 0)), "+x": ((1, 3, 7, 5), (1, 0, 0)),
    "-y": ((0, 1, 5, 4), (0, -1, 0)), "+y": ((2, 3, 7, 6), (0, 1, 0)),
    "-z": ((0, 1, 3, 2), (0, 0, -1)), "+z": ((4, 5, 7, 6), (0, 0, 1)),
}


def box(cam, cx, cy, cz, hw, hh, hd):
    corners = []
    for i in range(8):
        corners.append((cx + (hw if i & 1 else -hw), cy + (hh if i & 2 else -hh), cz + (hd if i & 4 else -hd)))
    pr = [cam.proj(*c) for c in corners]
    front = {}
    for name, (idx, n) in BOX_FACES.items():
        c = np.mean([corners[i] for i in idx], axis=0)
        nv = cam.view(*n)
        cv = cam.view(*c)
        to_cam = (-cv[0], -cv[1], cam.dist - cv[2])
        front[name] = nv[0] * to_cam[0] + nv[1] * to_cam[1] + nv[2] * to_cam[2] > 0
    edges = []
    seen = set()
    for name, (idx, _) in BOX_FACES.items():
        for k in range(4):
            a, b = sorted((idx[k], idx[(k + 1) % 4]))
            if (a, b) in seen:
                continue
            seen.add((a, b))
            faces = [f for f, (ii, _) in BOX_FACES.items() if a in ii and b in ii]
            edges.append(((a, b), any(front[f] for f in faces)))
    return pr, front, edges


# ---------------------------------------------------------------- SVG

def f1(v):
    return str(int(round(v)))


def dots_path(xs, ys, q):
    """Puntos como subtrayectos de longitud cero, en coordenadas enteras relativas (compacto)."""
    X = np.round(np.asarray(xs) * q).astype(int)
    Y = np.round(np.asarray(ys) * q).astype(int)
    order = np.lexsort((X, Y // 8))
    X, Y = X[order], Y[order]
    out, px, py = [], 0, 0
    for x, y in zip(X, Y):
        dx, dy = x - px, y - py
        out.append(f"m{dx}{'' if dy < 0 else ' '}{dy}h0")
        px, py = x, y
    s = "".join(out)
    return "M" + s[1:] if s else ""


def build_svg(args, gray, depth, mask, rng):
    h, w = gray.shape
    px, py = stipple(gray, mask, args.spacing, args.gamma, args.edge, rng, args.unsharp)
    # Coordenadas del objeto: centradas, unidades = px de trabajo
    X = px - w / 2
    Y = py - h / 2
    dpt = depth[np.clip(py.astype(int), 0, h - 1), np.clip(px.astype(int), 0, w - 1)]
    relief = args.relief * w
    Z = (dpt - 0.55) * relief
    # Un segundo velo de puntos tenues un poco por detrás: da volumen de "grabado" y no de cáscara
    k = rng.random(len(X)) < args.shell
    X = np.concatenate([X, X[k] + rng.normal(0, 0.6, k.sum())])
    Y = np.concatenate([Y, Y[k] + rng.normal(0, 0.6, k.sum())])
    Z = np.concatenate([Z, Z[k] - args.shell_depth * relief * rng.random(k.sum())])

    # Bloque de cristal alrededor de la nube de puntos (no de la foto: la ropa oscura no cuenta)
    X = X - (X.max() + X.min()) / 2
    Y = Y - (Y.max() + Y.min()) / 2
    hw = np.ptp(X) / 2 / args.fill_w
    hh = np.ptp(Y) / 2 / args.fill_h
    hw = max(hw, hh * args.min_aspect)
    hd = max(relief * 0.9, hw * args.depth_ratio)
    cy_face = -hh * 0.04
    Y = Y + cy_face

    cam = Cam(math.radians(args.yaw), math.radians(args.pitch), dist=args.cam_dist * 2 * hw)
    sx, sy, sz = cam.proj(X, Y, Z)

    # Base de luz (LED) bajo el bloque
    m = hw * 0.08
    bh_base = hh * 0.16
    base_pr, base_front, _ = box(cam, 0, hh + bh_base / 2 + 0.5, 0, hw + m, bh_base / 2, hd + m)
    blk_pr, blk_front, blk_edges = box(cam, 0, 0, 0, hw, hh, hd)

    allx = [p[0] for p in base_pr + blk_pr]
    ally = [p[1] for p in base_pr + blk_pr]
    pad = 0.07 * (max(allx) - min(allx))
    vx0, vx1 = min(allx) - pad, max(allx) + pad
    vy0, vy1 = min(ally) - pad * 1.2, max(ally) + pad * 1.3
    # Escala de salida a la anchura pedida
    S = args.width / (vx1 - vx0)
    W, H = args.width, int(round((vy1 - vy0) * S))
    T = lambda x, y: ((x - vx0) * S, (y - vy0) * S)
    q = args.quant  # subunidades por px en el path de puntos

    def poly(pr, idx):
        return " ".join(f"{f1(T(*pr[i][:2])[0])},{f1(T(*pr[i][:2])[1])}" for i in idx)

    o = []
    o.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
    o.append(f"<title>{args.title}</title>")
    # Degradados
    bx0, by_bottom = T(0, hh)
    _, by_top = T(0, -hh)
    o.append(
        "<defs>"
        '<radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#18212e"/>'
        '<stop offset="1" stop-color="#05070a"/></radialGradient>'
        '<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7cc8ff" stop-opacity=".45"/>'
        '<stop offset="1" stop-color="#7cc8ff" stop-opacity="0"/></radialGradient>'
        f'<linearGradient id="up" gradientUnits="userSpaceOnUse" x1="0" y1="{f1(by_bottom)}" x2="0" y2="{f1(by_top)}">'
        '<stop offset="0" stop-color="#8fd2ff" stop-opacity=".22"/><stop offset=".55" stop-color="#8fd2ff" stop-opacity=".03"/>'
        '<stop offset="1" stop-color="#8fd2ff" stop-opacity="0"/></linearGradient>'
        '<linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset=".18" stop-color="#fff" stop-opacity="0"/>'
        '<stop offset=".3" stop-color="#fff" stop-opacity=".09"/><stop offset=".36" stop-color="#fff" stop-opacity="0"/>'
        '<stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset=".66" stop-color="#fff" stop-opacity=".05"/>'
        '<stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>'
        '<linearGradient id="slab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2836"/>'
        '<stop offset="1" stop-color="#07090c"/></linearGradient>'
        "</defs>"
    )
    o.append(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')

    # Halo de luz sobre la "mesa"
    gx, gy = T(*cam.proj(0, hh + bh_base, 0)[:2])
    rw = (hw + m) * 2.2 * S
    o.append(f'<ellipse cx="{f1(gx)}" cy="{f1(gy)}" rx="{f1(rw)}" ry="{f1(rw * 0.28)}" fill="url(#halo)"/>')

    # Base: caras visibles
    shade = {"+y": None, "-y": "#9fd8ff", "+z": "url(#slab)", "-z": "url(#slab)", "+x": "#0c1118", "-x": "#0c1118"}
    for name, (idx, _) in BOX_FACES.items():
        if base_front[name]:
            fill = shade[name]
            if fill is None:
                continue
            extra = ' fill-opacity=".10"' if name == "-y" else ""
            o.append(f'<polygon points="{poly(base_pr, idx)}" fill="{fill}"{extra} stroke="#2a3a4c" stroke-width="1"/>')

    # Cristal: caras traseras y aristas traseras
    for name, (idx, _) in BOX_FACES.items():
        if not blk_front[name]:
            o.append(f'<polygon points="{poly(blk_pr, idx)}" fill="#9fd8ff" fill-opacity=".035"/>')
    back = [e for e, fr in blk_edges if not fr]
    if back:
        d = "".join(f"M{f1(T(*blk_pr[a][:2])[0])} {f1(T(*blk_pr[a][:2])[1])}L{f1(T(*blk_pr[b][:2])[0])} {f1(T(*blk_pr[b][:2])[1])}" for a, b in back)
        o.append(f'<path d="{d}" fill="none" stroke="#9fd8ff" stroke-opacity=".22" stroke-width="1"/>')

    # Polvo en el cristal
    nd = args.dust
    dx = rng.uniform(-hw * 0.95, hw * 0.95, nd)
    dy = rng.uniform(-hh * 0.95, hh * 0.95, nd)
    dz = rng.uniform(-hd * 0.95, hd * 0.95, nd)
    ddx, ddy, _ = cam.proj(dx, dy, dz)
    tx, ty = T(ddx, ddy)
    o.append(f'<path d="{dots_path(tx, ty, 1)}" stroke="#dff3ff" stroke-opacity=".3" stroke-width="1.1" '
             f'stroke-linecap="round" fill="none"/>')

    # Puntos de la cara, agrupados por profundidad: lejos = pequeños y tenues
    tx, ty = T(sx, sy)
    zn = (sz - sz.min()) / max(np.ptp(sz), 1e-6)
    bins = args.bins
    b = np.minimum((zn * bins).astype(int), bins - 1)
    # Un poco más de brillo cerca de la base (la luz viene de abajo)
    for i in range(bins):
        sel = b == i
        if not sel.any():
            continue
        t = (i + 0.5) / bins
        op = args.op_far + (1 - args.op_far) * t ** 1.3
        r = args.dot * (0.62 + 0.5 * t)
        col = "#eef9ff" if t > 0.5 else "#cde9ff"
        o.append(f'<path transform="scale({1 / q:g})" d="{dots_path(tx[sel], ty[sel], q)}" stroke="{col}" '
                 f'stroke-opacity="{op:.2f}" stroke-width="{r * q:.1f}" stroke-linecap="round" fill="none"/>')

    # Cristal: caras delanteras (luz desde abajo + reflejo) y aristas
    for name, (idx, _) in BOX_FACES.items():
        if blk_front[name]:
            o.append(f'<polygon points="{poly(blk_pr, idx)}" fill="url(#up)"/>')
            if name == "+z":
                o.append(f'<polygon points="{poly(blk_pr, idx)}" fill="url(#shine)"/>')
    front = [e for e, fr in blk_edges if fr]
    d = "".join(f"M{f1(T(*blk_pr[a][:2])[0])} {f1(T(*blk_pr[a][:2])[1])}L{f1(T(*blk_pr[b][:2])[0])} {f1(T(*blk_pr[b][:2])[1])}" for a, b in front)
    o.append(f'<path d="{d}" fill="none" stroke="#bfe6ff" stroke-opacity=".18" stroke-width="3" stroke-linejoin="round"/>')
    o.append(f'<path d="{d}" fill="none" stroke="#e6f6ff" stroke-opacity=".75" stroke-width="1" stroke-linejoin="round"/>')
    o.append("</svg>")
    return "\n".join(o), len(X)


# ---------------------------------------------------------------- braille

def atkinson(t):
    """Difusión de error de Atkinson: reparte solo 3/4 del error, así a baja resolución
    los claros quedan limpios y los rasgos oscuros se ven más definidos que con Floyd–Steinberg."""
    t = t.copy()
    ph, pw = t.shape
    out = np.zeros_like(t, bool)
    for y in range(ph):
        for x in range(pw):
            v = t[y, x]
            o = v >= 0.5
            out[y, x] = o
            e = (v - o) / 8
            for dy, dx in ((0, 1), (0, 2), (1, -1), (1, 0), (1, 1), (2, 0)):
                yy, xx = y + dy, x + dx
                if yy < ph and 0 <= xx < pw:
                    t[yy, xx] += e
    return out


def braille(gray, mask, cols, gamma, unsharp=0.0, ink=False):
    """Texto braille: cada carácter son 2×4 puntos. Fondo = U+2800 para que no se descuadre."""
    from scipy import ndimage
    h, w = gray.shape
    if unsharp:
        gray = np.clip(gray + unsharp * (gray - ndimage.gaussian_filter(gray, 8)), 0, 1)
    pw = cols * 2
    rows = max(1, int(round(h / w * pw / 4 * 0.92)))
    ph = rows * 4
    # ink=True: los puntos son las sombras (se lee bien con fondo claro, como un dibujo a lápiz)
    tone = (1 - gray) ** 0.9 if ink else gray ** gamma
    t = np.asarray(Image.fromarray(tone * np.clip(mask, 0, 1)).resize((pw, ph), Image.BOX), np.float32).copy()
    out = atkinson(t)
    bits = [(0, 0, 0x01), (1, 0, 0x02), (2, 0, 0x04), (0, 1, 0x08), (1, 1, 0x10), (2, 1, 0x20), (3, 0, 0x40), (3, 1, 0x80)]
    lines = []
    for r in range(rows):
        line = []
        for c in range(cols):
            v = 0
            for dy, dx, bit in bits:
                if out[r * 4 + dy, c * 2 + dx]:
                    v |= bit
            line.append(chr(0x2800 + v))
        lines.append("".join(line).rstrip("⠀") or "⠀")
    # quitar filas vacías arriba/abajo
    while lines and lines[0] == "⠀":
        lines.pop(0)
    while lines and lines[-1] == "⠀":
        lines.pop()
    return "\n".join(lines)


# ---------------------------------------------------------------- main

def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("photo")
    p.add_argument("-o", "--out", default="cristal")
    p.add_argument("--depth", help="mapa de profundidad (blanco = cerca)")
    p.add_argument("--depth-far-is-white", action="store_true")
    p.add_argument("--mask", help="máscara de la persona (blanco = persona)")
    p.add_argument("--title", default="cara en cristal")
    p.add_argument("--width", type=int, default=720)
    p.add_argument("--work-h", type=int, default=420, help="resolución interna de la cara")
    p.add_argument("--spacing", type=float, default=1.8, help="separación de la rejilla de puntos (px internos)")
    p.add_argument("--gamma", type=float, default=1.4, help=">1 = menos puntos en sombras")
    p.add_argument("--unsharp", type=float, default=2.0, help="realce de rasgos")
    p.add_argument("--edge", type=float, default=0.0, help="refuerzo de contornos")
    p.add_argument("--relief", type=float, default=0.38, help="profundidad de la cara, fracción del ancho")
    p.add_argument("--shell", type=float, default=0.0, help="fracción de puntos duplicados por detrás")
    p.add_argument("--shell-depth", type=float, default=0.12)
    p.add_argument("--yaw", type=float, default=-15, help="giro del bloque en grados")
    p.add_argument("--pitch", type=float, default=11, help="elevación de la cámara en grados")
    p.add_argument("--cam-dist", type=float, default=3.2, help="distancia de cámara en anchos de bloque")
    p.add_argument("--fill-w", type=float, default=0.85)
    p.add_argument("--fill-h", type=float, default=0.9)
    p.add_argument("--min-aspect", type=float, default=0.72)
    p.add_argument("--depth-ratio", type=float, default=0.4)
    p.add_argument("--bins", type=int, default=6)
    p.add_argument("--dot", type=float, default=1.9, help="diámetro del punto cercano (px de salida)")
    p.add_argument("--op-far", type=float, default=0.7)
    p.add_argument("--quant", type=int, default=2)
    p.add_argument("--dust", type=int, default=40)
    p.add_argument("--braille-cols", type=int, default=36)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--no-png", action="store_true")
    a = p.parse_args(argv)

    rng = np.random.default_rng(a.seed)
    rgb, depth, mask = load_inputs(a.photo, a.depth, a.mask, a.depth_far_is_white)
    gray, depth, mask, est = prepare(rgb, depth, mask, a.work_h)
    if est:
        print("aviso: sin mapa de profundidad; uso una estimación aproximada", file=sys.stderr)
    svg, n = build_svg(a, gray, depth, mask, rng)
    with open(a.out + ".svg", "w", encoding="utf-8") as f:
        f.write(svg)
    txt = braille(gray, mask, a.braille_cols, a.gamma, a.unsharp)
    with open(a.out + ".txt", "w", encoding="utf-8") as f:
        f.write(txt + "\n")
    with open(a.out + "-claro.txt", "w", encoding="utf-8") as f:
        f.write(braille(gray, mask, a.braille_cols, a.gamma, a.unsharp, ink=True) + "\n")
    msg = f"{a.out}.svg: {len(svg.encode()) / 1024:.0f} KB, {n} puntos | {a.out}.txt: {len(txt)} caracteres"
    if not a.no_png:
        try:
            import cairosvg
            cairosvg.svg2png(bytestring=svg.encode(), write_to=a.out + ".png", output_width=a.width * 2)
            msg += f" | {a.out}.png"
        except Exception as e:
            msg += f" (sin PNG: {e})"
    print(msg)


if __name__ == "__main__":
    main()
