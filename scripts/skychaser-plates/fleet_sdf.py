"""
A small signed-distance renderer for the Fleet's die-cast models (numpy and Pillow only).

Each model is built from primitives (spheres, capped cylinders and cones, boxes, flat polygons,
hexagonal prisms), each with a finish: enamel, chrome, gunmetal, gold. The renderer marches rays
against the union, shades with a studio key, rim and fill, reflects a softbox studio, and returns
a premultiplied RGBA image cropped to the model. fleet.py sets that image on the card's sweep.
"""

import math

import numpy as np

F = np.float64


def v3(*a):
    return np.array(a, F)


def unit(v):
    v = np.asarray(v, F)
    return v / np.linalg.norm(v)


def length(a):
    return np.sqrt(np.sum(a * a, -1))


def dot(a, b):
    return np.sum(a * b, -1)


# ---- finishes ---------------------------------------------------------------------------------
# base colour is linear; metal 0 = painted enamel (with a clear coat), 1 = bare metal.

def srgb(h):
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], F)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


FINISH = {
    'cream':    dict(base=srgb('#efe6d2'), metal=0.0, rough=0.32),
    'white':    dict(base=srgb('#f2f0ec'), metal=0.0, rough=0.30),
    'crimson':  dict(base=srgb('#b3202a'), metal=0.0, rough=0.28),
    'orange':   dict(base=srgb('#e8682a'), metal=0.0, rough=0.28),
    'charcoal': dict(base=srgb('#2a2b2f'), metal=0.0, rough=0.40),
    'chrome':   dict(base=srgb('#e4e6ea'), metal=1.0, rough=0.08),
    'steel':    dict(base=srgb('#a9adb4'), metal=1.0, rough=0.30),
    'gunmetal': dict(base=srgb('#5d6168'), metal=1.0, rough=0.34),
    'gold':     dict(base=srgb('#f0b54a'), metal=1.0, rough=0.16),
    'brass':    dict(base=srgb('#c8953e'), metal=1.0, rough=0.30),
    'foil':     dict(base=srgb('#d9a441'), metal=1.0, rough=0.42),
    'panel':    dict(base=srgb('#30365a'), metal=0.6, rough=0.22),
    'amber':    dict(base=srgb('#c87a2c'), metal=0.7, rough=0.26),
    'shield':   dict(base=srgb('#c9c3d6'), metal=1.0, rough=0.24),
    'glass':    dict(base=srgb('#16181d'), metal=0.0, rough=0.06),
}
NAMES = list(FINISH)


# ---- primitives -----------------------------------------------------------------------------
# Every primitive is a function of points p (N, 3) -> distances (N,).

def sphere(c, r):
    c = v3(*c)
    return lambda p: length(p - c) - r


def ellipsoid(c, r):
    c, r = v3(*c), v3(*r)

    def f(p):
        q = (p - c) / r
        k0 = length(q)
        k1 = length(q / r)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)
    return f


def capsule(a, b, r):
    a, b = v3(*a), v3(*b)
    ba = b - a
    bb = float(dot(ba, ba))

    def f(p):
        pa = p - a
        h = np.clip(dot(pa, ba) / bb, 0, 1)
        return length(pa - ba * h[:, None]) - r
    return f


def cylinder(a, b, r):
    """Capped cylinder from a to b."""
    a, b = v3(*a), v3(*b)
    ba = b - a
    baba = float(dot(ba, ba))

    def f(p):
        pa = p - a
        paba = dot(pa, ba)
        x = length(pa * baba - ba * paba[:, None]) - r * baba
        y = np.abs(paba - baba * 0.5) - baba * 0.5
        x2, y2 = x * x, y * y * baba
        d = np.where(np.maximum(x, y) < 0, -np.minimum(x2, y2), np.where(x > 0, x2, 0) + np.where(y > 0, y2, 0))
        return np.sign(d) * np.sqrt(np.abs(d)) / baba
    return f


def cone(a, b, ra, rb):
    """Capped cone (frustum) from a (radius ra) to b (radius rb)."""
    a, b = v3(*a), v3(*b)
    rba = rb - ra
    ba = b - a
    baba = float(dot(ba, ba))

    def f(p):
        pa = p - a
        papa = dot(pa, pa)
        paba = dot(pa, ba) / baba
        x = np.sqrt(np.maximum(papa - paba * paba * baba, 0))
        cax = np.maximum(0, x - np.where(paba < 0.5, ra, rb))
        cay = np.abs(paba - 0.5) - 0.5
        k = rba * rba + baba
        ff = np.clip((rba * (x - ra) + paba * baba) / k, 0, 1)
        cbx = x - ra - ff * rba
        cby = paba - ff
        s = np.where((cbx < 0) & (cay < 0), -1.0, 1.0)
        return s * np.sqrt(np.minimum(cax * cax + cay * cay * baba, cbx * cbx + cby * cby * baba))
    return f


def frame(x_axis=None, y_axis=None, z_axis=None):
    """A rotation whose columns are the local axes in world space, from any two of them."""
    ax = [None if v is None else unit(v) for v in (x_axis, y_axis, z_axis)]
    x, y, z = ax
    if x is None:
        x = unit(np.cross(y, z))
    if y is None:
        y = unit(np.cross(z, x))
    if z is None:
        z = unit(np.cross(x, y))
    y = unit(np.cross(z, x))
    return np.stack([x, y, z], 1).astype(F)


def rot(axis, deg):
    axis = unit(axis)
    a = math.radians(deg)
    K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]], F)
    return (np.eye(3, dtype=F) + math.sin(a) * K + (1 - math.cos(a)) * K @ K).astype(F)


def box(c, half, R=None, r=0.0):
    c, half = v3(*c), v3(*half) - r
    R = np.eye(3, dtype=F) if R is None else R

    def f(p):
        q = np.abs((p - c) @ R) - half
        return length(np.maximum(q, 0)) + np.minimum(np.max(q, -1), 0) - r
    return f


def polygon_slab(points, thick, c=(0, 0, 0), R=None, r=0.0):
    """A convex polygon in the local x-z plane, given thickness along local y."""
    pts = np.array(points, F)
    c = v3(*c)
    R = np.eye(3, dtype=F) if R is None else R
    n = len(pts)
    edges = []
    cx = pts.mean(0)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        e = b - a
        nrm = unit(np.array([e[1], -e[0]], F))
        if np.dot(cx - a, nrm) > 0:
            nrm = -nrm
        edges.append((a, nrm))

    def f(p):
        q = (p - c) @ R
        xz = q[:, [0, 2]]
        d2 = np.full(len(q), -1e9, F)
        for a, nrm in edges:
            d2 = np.maximum(d2, (xz - a) @ nrm)
        dy = np.abs(q[:, 1]) - thick * 0.5
        w = np.stack([d2, dy], 1)
        return length(np.maximum(w, 0)) + np.minimum(np.max(w, -1), 0) - r
    return f


def hexprism(c, rad, half_h, R=None):
    """A hexagon (flat to flat 2*rad... corner radius rad) in the local x-y plane, depth along local z."""
    c = v3(*c)
    R = np.eye(3, dtype=F) if R is None else R
    k = np.array([-0.8660254, 0.5, 0.57735], F)
    h = rad * 0.8660254

    def f(p):
        q = np.abs((p - c) @ R)
        xy = q[:, :2]
        t = 2 * np.minimum(xy @ k[:2], 0)[:, None] * k[:2]
        xy = xy - t
        dx = length(xy - np.stack([np.clip(xy[:, 0], -k[2] * h, k[2] * h), np.full(len(q), h, F)], 1)) * np.sign(xy[:, 1] - h)
        dz = q[:, 2] - half_h
        w = np.stack([dx, dz], 1)
        return np.minimum(np.max(w, -1), 0) + length(np.maximum(w, 0))
    return f


def torus(c, R_major, r_minor, axis=(0, 1, 0)):
    c = v3(*c)
    M = frame(y_axis=axis, z_axis=np.cross(axis, (1, 0, 0)) if abs(axis[0]) < 0.9 else np.cross(axis, (0, 0, 1)))

    def f(p):
        q = (p - c) @ M
        xz = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - R_major
        return np.sqrt(xz * xz + q[:, 1] ** 2) - r_minor
    return f


def dish(c, axis, radius, depth, thick):
    """A shallow bowl: a slice of a spherical shell, opening along axis."""
    c, axis = v3(*c), unit(axis)
    R = (radius * radius + depth * depth) / (2 * depth)
    centre = c + axis * (R - 0.0)  # sphere centre in front of the rim plane's vertex

    def f(p):
        shell = np.abs(length(p - centre) - R) - thick * 0.5
        h = dot(p - c, axis)  # height above the dish's vertex
        cut = h - depth
        return np.maximum(shell, cut)
    return f


def intersect(*fs):
    return lambda p: np.max(np.stack([f(p) for f in fs], 0), 0)


def subtract(a, b):
    return lambda p: np.maximum(a(p), -b(p))


def halfspace(n, offset):
    """Points with dot(p, n) < offset are inside."""
    n = unit(n)
    return lambda p: dot(p, n) - offset


def smooth_union(a, b, k):
    def f(p):
        d1, d2 = a(p), b(p)
        h = np.clip(0.5 + 0.5 * (d2 - d1) / k, 0, 1)
        return d2 * (1 - h) + d1 * h - k * h * (1 - h)
    return f


# ---- scene ----------------------------------------------------------------------------------

class Scene:
    """Primitives with finishes, grouped under bounding spheres so a ray far from a group skips it."""

    def __init__(self):
        self.groups = []  # (centre, radius, [(fn, mat_index)])
        self.cur = None
        self.pts = []

    def group(self, centre=None, radius=None):
        self.cur = [None if centre is None else v3(*centre), radius, []]
        self.groups.append(self.cur)
        return self

    def add(self, fn, finish, *bound_pts):
        if self.cur is None:
            self.group()
        self.cur[2].append((fn, NAMES.index(finish)))
        for b in bound_pts:
            self.pts.append(v3(*b))
        return self

    def bounds(self, pad=0.02):
        P = np.stack(self.pts)
        return P.min(0) - pad, P.max(0) + pad

    def eval(self, p, want_mat=False):
        d = np.full(len(p), 1e9, F)
        m = np.zeros(len(p), np.int16) if want_mat else None
        for c, r, items in self.groups:
            if c is None:
                sel = slice(None)
            else:
                # Far from a group, its bounding sphere stands in for it (never nearer than its parts).
                db = length(p - c) - r
                far = db > 0.03 * r
                d = np.where(far, np.minimum(d, db), d)
                sel = np.nonzero(~far)[0]
                if len(sel) == 0:
                    continue
            q = p[sel]
            dd = d[sel]
            mm = m[sel] if want_mat else None
            for fn, mi in items:
                di = fn(q).astype(F)
                if want_mat:
                    mm = np.where(di < dd, mi, mm)
                dd = np.minimum(dd, di)
            d[sel] = dd
            if want_mat:
                m[sel] = mm
        return (d, m) if want_mat else d


# ---- render ---------------------------------------------------------------------------------

def look_at(eye, target, up=(0, 1, 0)):
    fwd = unit(np.asarray(target, F) - np.asarray(eye, F))
    right = unit(np.cross(fwd, up))
    upv = np.cross(right, fwd)
    return right.astype(F), upv.astype(F), fwd.astype(F)


def env(R, rough, cam):
    """The studio a polished model reflects: a large softbox above, a strip to the left, a dimmer
    one to the right, a warm bounce card low right, a dark floor. Rougher finishes see it blurred."""
    right, up, fwd = cam
    x, y, z = dot(R, right), dot(R, up), dot(R, -fwd)
    w = 0.08 + rough * 0.9
    top = 1.9 * np.clip((y - 0.55 + w) / (2 * w), 0, 1) * np.clip((0.35 - np.abs(x) * 0.5 + w) / (2 * w), 0, 1)
    left = 1.25 * np.clip((-x - 0.72 + w) / (2 * w), 0, 1) * np.clip((0.55 - np.abs(y - 0.15) + w) / (2 * w), 0, 1)
    rightl = 0.55 * np.clip((x - 0.78 + w) / (2 * w), 0, 1) * np.clip((0.4 - np.abs(y) + w) / (2 * w), 0, 1)
    warm = 0.18 * np.clip((x - 0.2 + w) / (2 * w), 0, 1) * np.clip((-y - 0.1 + w) / (2 * w), 0, 1)
    floor = np.where(y < -0.05, 0.035, 0.07 + 0.05 * np.clip(y, 0, 1))
    c = (top + left + rightl + floor)[:, None] * v3(1.0, 1.0, 1.02) + warm[:, None] * v3(1.0, 0.72, 0.5)
    return c


def render(scene, yaw, pitch, height_px, fov=20.0, roll=0.0, light_yaw=0.0):
    lo, hi = scene.bounds()
    centre = (lo + hi) / 2
    radius = float(np.linalg.norm(hi - lo) / 2)
    dist = radius / math.tan(math.radians(fov / 2)) * 1.05
    yr, pr = math.radians(yaw), math.radians(pitch)
    eye = centre + dist * v3(math.sin(yr) * math.cos(pr), math.sin(pr), math.cos(yr) * math.cos(pr))
    right, up, fwd = look_at(eye, centre)
    if roll:
        Rr = rot(fwd, roll)
        right, up = right @ Rr.T, up @ Rr.T
    cam = (right, up, fwd)

    # Frame tightly: project the bounding box corners.
    corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], F)
    rel = corners - eye
    zc = rel @ fwd
    xs, ys = (rel @ right) / zc, (rel @ up) / zc
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    scale = height_px / (y1 - y0)
    Wpx, Hpx = int(math.ceil((x1 - x0) * scale)), int(height_px)

    jj, ii = np.mgrid[0:Hpx, 0:Wpx].astype(F)
    sx = x0 + (ii.ravel() + 0.5) / scale
    sy = y1 - (jj.ravel() + 0.5) / scale
    rd = sx[:, None] * right + sy[:, None] * up + fwd
    rd /= length(rd)[:, None]
    N = len(rd)

    # Rays against the bounding box: only those that enter it are marched.
    inv = 1.0 / np.where(np.abs(rd) < 1e-8, 1e-8, rd)
    t0 = (lo - eye) * inv
    t1 = (hi - eye) * inv
    tmin = np.max(np.minimum(t0, t1), 1)
    tmax = np.min(np.maximum(t0, t1), 1)
    live = np.nonzero(tmax > np.maximum(tmin, 0))[0]
    t = np.maximum(tmin[live], 0).astype(F)
    tend = tmax[live]
    hit = np.zeros(N, bool)
    thit = np.zeros(N, F)
    eps = 0.35 / scale  # about a third of a pixel at the model
    idx = live
    for _ in range(220):
        if len(idx) == 0:
            break
        p = eye + rd[idx] * t[:, None]
        d = scene.eval(p)
        done = d < eps
        hit[idx[done]] = True
        thit[idx[done]] = t[done]
        t = t + np.maximum(d, eps * 0.5) * 0.9
        keep = (~done) & (t < tend)
        idx, t, tend = idx[keep], t[keep], tend[keep]

    hi_idx = np.nonzero(hit)[0]
    P = eye + rd[hi_idx] * thit[hi_idx, None]
    e = eps * 0.8
    nrm = np.zeros_like(P)
    for k in range(3):
        o = np.zeros(3, F)
        o[k] = e
        nrm[:, k] = scene.eval(P + o) - scene.eval(P - o)
    nrm /= np.maximum(length(nrm), 1e-9)[:, None]
    _, mat = scene.eval(P, want_mat=True)
    V = -rd[hi_idx]
    flip = dot(nrm, V) < 0
    nrm[flip] *= -1

    # Ambient occlusion from five steps out along the normal.
    occ = np.zeros(len(P), F)
    sz = radius * 0.06
    for i in range(1, 6):
        h = sz * i / 5
        occ += (h - scene.eval(P + nrm * h)) * (0.5 ** i) / sz
    ao = np.clip(1 - 2.2 * occ, 0.15, 1)

    base = np.stack([FINISH[n]['base'] for n in NAMES])[mat]
    metal = np.array([FINISH[n]['metal'] for n in NAMES], F)[mat]
    rough = np.array([FINISH[n]['rough'] for n in NAMES], F)[mat]

    ly = math.radians(light_yaw)
    def cam_dir(x, y, z):
        d = x * right + y * up - z * fwd
        Rl = rot(up, light_yaw) if light_yaw else np.eye(3, dtype=F)
        return unit(d @ Rl.T)
    lights = [(cam_dir(-0.55, 0.75, 0.55), 2.6, v3(1.0, 0.97, 0.92)),   # key, upper left front
              (cam_dir(0.75, 0.35, -0.6), 1.6, v3(0.9, 0.95, 1.0)),     # rim, right behind
              (cam_dir(0.6, -0.15, 0.6), 0.45, v3(1.0, 0.85, 0.72))]    # warm fill, low right

    # Soft shadow from the key light, started a little off the surface so curved enamel does not
    # shadow itself in streaks.
    Lk = lights[0][0]
    sh = np.ones(len(P), F)
    off = eps * 4 + radius * 0.003
    start = P + nrm * off
    ts = np.full(len(P), off, F)
    act = np.nonzero(dot(nrm, Lk) > 0)[0]
    for _ in range(80):
        if len(act) == 0:
            break
        q = start[act] + Lk * ts[act, None]
        d = scene.eval(q)
        ts[act] += np.clip(d, eps, radius * 0.1)
        blocked = d <= eps * 0.5
        sh[act[blocked]] = 0
        act = act[(~blocked) & (ts[act] < radius * 2)]
    sh = 0.25 + 0.75 * sh

    F0 = 0.04 * (1 - metal[:, None]) + base * metal[:, None]
    ndv = np.clip(dot(nrm, V), 0, 1)
    fres = F0 + (1 - F0) * ((1 - ndv) ** 5)[:, None]
    shin = 2.0 / np.maximum(rough ** 4, 1e-4) - 2
    shin = np.minimum(shin, 4000)
    col = np.zeros_like(P)
    for i, (L, I, lc) in enumerate(lights):
        ndl = np.clip(dot(nrm, L), 0, 1)
        Hh = unit_rows(L + V)
        ndh = np.clip(dot(nrm, Hh), 0, 1)
        spec = (shin + 8) / (8 * math.pi) * ndh ** shin
        s = sh if i == 0 else 1.0
        col += (base * (1 - metal[:, None]) * ndl[:, None] / math.pi * 3.2 + fres * spec[:, None] * ndl[:, None]) * (I * s if np.ndim(s) == 0 else (I * s)[:, None]) * lc
    R = rd[hi_idx] - 2 * dot(rd[hi_idx], nrm)[:, None] * nrm
    envc = env(R, rough, cam)
    col += base * (1 - metal[:, None]) * 0.10 * ao[:, None]
    # Bare metal reflects the studio in its own colour; enamel carries a clear coat.
    col += envc * fres * ao[:, None] ** 0.5
    col *= (0.55 + 0.45 * ao)[:, None]

    # Filmic tone map and sRGB.
    col = col / (1 + col * 0.18)
    col = np.clip(col, 0, None)
    col = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.power(col, 1 / 2.4) - 0.055)

    img = np.zeros((N, 4), F)
    img[hi_idx, :3] = np.clip(col, 0, 1)
    img[hi_idx, 3] = 1
    return img.reshape(Hpx, Wpx, 4)


def unit_rows(a):
    return a / np.maximum(length(a), 1e-9)[:, None]
