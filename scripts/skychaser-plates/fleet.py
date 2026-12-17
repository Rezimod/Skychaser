"""
Card art for the Fleet (Genesis Nos. 125-137): the Skychaser die-cast spacecraft, drawn here as
models on their display plinths, in Skychaser's own finishes (cream and white enamel, crimson and
sunset orange, chrome, gunmetal, gold). No agency insignia, flags or lettering on any of them.

Each model is built from signed-distance primitives (fleet_sdf.py), rendered at twice the size it
sits at, and set on the same charcoal studio sweep as the Telescopes and Treasures (real.py's
'studio'): soft pool of light, floor, contact shadow, faint reflection, rim light.

    python3 scripts/skychaser-plates/fleet.py [DESIGNATION ...]

Writes public/cards/art/<DESIGNATION>.webp (880x1168) and public/cards/art/sm/<DESIGNATION>.webp
(440 wide). Needs only numpy and Pillow.
"""

import math
import os
import sys
import time

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fleet_sdf import (Scene, box, capsule, cone, cylinder, dish, ellipsoid, frame, halfspace, hexprism,  # noqa: E402
                       intersect, polygon_slab, render, rot, sphere, subtract, torus, unit, v3)

W, H = 880, 1168
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ART = os.path.join(ROOT, 'public', 'cards', 'art')

TAU = 2 * math.pi


def ring_points(n, phase=0.0):
    return [(math.cos(phase + i * TAU / n), math.sin(phase + i * TAU / n)) for i in range(n)]


def plinth(s, r, top=0.0, h=None):
    """The Fleet's display base: a gunmetal disc with a crimson band and a chrome lip."""
    h = h or r * 0.16
    s.group((0, top - h / 2, 0), r * 1.1)
    s.add(cylinder((0, top - h, 0), (0, top - h * 0.25, 0), r), 'gunmetal', (r, top - h, r), (-r, top, -r))
    s.add(cylinder((0, top - h * 0.62, 0), (0, top - h * 0.38, 0), r * 1.004), 'crimson')
    s.add(cylinder((0, top - h * 0.25, 0), (0, top, 0), r * 0.96), 'chrome')


def post(s, y0, y1, r):
    s.group(((0, (y0 + y1) / 2, 0)), (y1 - y0) / 2 + r * 3)
    s.add(cylinder((0, y0, 0), (0, y1, 0), r), 'chrome')
    s.add(cylinder((0, y0, 0), (0, y0 + r * 1.5, 0), r * 2.2), 'chrome')


# ---- the models ---------------------------------------------------------------------------------

def sputnik():
    s = Scene()
    c, R = v3(0, 1.05, 0), 0.29
    s.group(c, 0.36)
    s.add(sphere(c, R), 'chrome', c + R, c - R)
    s.add(cylinder(c + v3(0.004, 0, 0), c - v3(0.004, 0, 0), R * 1.012), 'steel')
    s.group(c + v3(-0.8, 0, 0), 1.1)
    for i, (ca, sa) in enumerate(ring_points(4, math.pi / 4)):
        base = c + R * unit((0.42, ca, sa))
        dirn = unit((-1, 0.30 * ca, 0.36 * sa))
        L = 1.45 if i % 2 else 1.7
        s.add(cylinder(base - dirn * 0.02, base + dirn * 0.06, 0.022), 'steel')
        tip = base + dirn * L
        s.add(capsule(base, tip, 0.0075), 'chrome', tip)
    post(s, 0.0, c[1] - R * 0.9, 0.022)
    plinth(s, 0.34)
    return s, dict(yaw=-62, pitch=14)


def saturn_v():
    s = Scene()
    r1, r3, rc = 0.0505, 0.033, 0.0196
    y = 0.0
    # First stage, with the roll-pattern quarters in crimson.
    s.group((0, 0.21, 0), 0.25)
    s.add(cylinder((0, 0, 0), (0, 0.42, 0), r1), 'cream', (r1, 0, r1), (-r1, 0.42, -r1))
    band = cylinder((0, 0.33, 0), (0, 0.42, 0), r1 * 1.006)
    for q in range(2):
        a = q * math.pi
        n1, n2 = (math.cos(a), 0, math.sin(a)), (math.cos(a + math.pi / 2), 0, math.sin(a + math.pi / 2))
        wedge = intersect(band, halfspace((-n1[2], 0, n1[0]), 0), halfspace((n2[2], 0, -n2[0]), 0))
        s.add(wedge, 'crimson')
    s.add(cylinder((0, 0.205, 0), (0, 0.215, 0), r1 * 1.006), 'crimson')
    s.add(cylinder((0, 0.0, 0), (0, 0.05, 0), r1 * 1.006), 'charcoal')
    # Fins and engine fairings.
    s.group((0, 0.03, 0), 0.12)
    for ca, sa in ring_points(4, math.pi / 4):
        radial = v3(ca, 0, sa)
        R = frame(x_axis=radial, z_axis=(0, 1, 0))
        s.add(polygon_slab([(r1 * 0.9, -0.012), (r1 * 0.9, 0.075), (r1 + 0.045, 0.02), (r1 + 0.045, -0.012)], 0.004, R=R), 'charcoal',
              radial * (r1 + 0.05) + v3(0, -0.02, 0))
        s.add(cone(radial * (r1 * 0.95) + v3(0, -0.006, 0), radial * (r1 * 0.95) + v3(0, 0.05, 0), 0.018, 0.004), 'cream')
    # Five engine bells.
    for (ca, sa) in [(0, 0)] + ring_points(4, math.pi / 4):
        o = v3(ca * 0.028, 0, sa * 0.028)
        s.add(cone(o + v3(0, -0.045, 0), o + v3(0, 0.0, 0), 0.016, 0.009), 'gunmetal', o + v3(0, -0.045, 0))
    # Second stage.
    s.group((0, 0.55, 0), 0.15)
    s.add(cylinder((0, 0.42, 0), (0, 0.668, 0), r1), 'white')
    s.add(cylinder((0, 0.42, 0), (0, 0.44, 0), r1 * 1.006), 'crimson')
    s.add(cylinder((0, 0.648, 0), (0, 0.668, 0), r1 * 1.006), 'charcoal')
    # Third stage.
    s.group((0, 0.78, 0), 0.12)
    s.add(cone((0, 0.668, 0), (0, 0.705, 0), r1, r3), 'white')
    s.add(cylinder((0, 0.705, 0), (0, 0.86, 0), r3), 'cream')
    band3 = cylinder((0, 0.80, 0), (0, 0.86, 0), r3 * 1.008)
    s.add(intersect(band3, halfspace((0, 0, 1), 0), halfspace((-1, 0, 0), 0)), 'crimson')
    s.add(intersect(band3, halfspace((0, 0, -1), 0), halfspace((1, 0, 0), 0)), 'crimson')
    s.add(cylinder((0, 0.86, 0), (0, 0.873, 0), r3 * 1.004), 'steel')
    # Adapter, service module, command module and the escape tower.
    s.group((0, 0.98, 0), 0.2)
    s.add(cone((0, 0.873, 0), (0, 0.96, 0), r3, rc), 'white')
    s.add(cylinder((0, 0.96, 0), (0, 1.025, 0), rc), 'chrome')
    s.add(cone((0, 1.025, 0), (0, 1.063, 0), rc, 0.006), 'chrome')
    for ca, sa in ring_points(4, math.pi / 4):
        s.add(capsule((ca * 0.007, 1.06, sa * 0.007), (ca * 0.0025, 1.095, sa * 0.0025), 0.0011), 'crimson')
    s.add(cylinder((0, 1.093, 0), (0, 1.128, 0), 0.0052), 'crimson')
    s.add(cone((0, 1.128, 0), (0, 1.150, 0), 0.0052, 0.0006), 'crimson', (0, 1.15, 0))
    plinth(s, 0.13, top=-0.045, h=0.022)
    return s, dict(yaw=-35, pitch=8)


class Tx:
    """Places parts in a model's own frame: world = t + R @ local. Every group adds its bounds."""

    def __init__(self, s, R=None, t=(0, 0, 0)):
        self.s, self.R, self.t = s, (np.eye(3) if R is None else np.asarray(R, float)), v3(*t)

    def w(self, p):
        return self.t + self.R @ v3(*p)

    def group(self, c, r):
        wc = self.w(c)
        self.s.group(wc, r)
        for k in range(3):
            e = np.zeros(3)
            e[k] = r
            self.s.pts += [wc + e, wc - e]
        return self

    def add(self, fn, fin):
        R, t = self.R, self.t
        self.s.add(fn if (R == np.eye(3)).all() and not t.any() else (lambda p: fn((p - t) @ R)), fin)
        return self


def ngon(n, r, phase=0.0):
    """A regular polygon's corners (x, z), its flats at apothem r."""
    rc = r / math.cos(math.pi / n)
    return [(rc * math.cos(phase + (i + 0.5) * TAU / n), rc * math.sin(phase + (i + 0.5) * TAU / n)) for i in range(n)]


def stand_post(s, top, r=0.018):
    post(s, 0.0, top, r)


def vostok():
    s = Scene()
    m = Tx(s)
    m.group((0, 0.52, 0), 0.26)
    m.add(cone((0, 0.32, 0), (0, 0.38, 0), 0.045, 0.07), 'steel')
    m.add(cone((0, 0.38, 0), (0, 0.56, 0), 0.10, 0.205), 'gunmetal')
    m.add(cone((0, 0.56, 0), (0, 0.68, 0), 0.205, 0.11), 'gunmetal')
    m.add(cylinder((0, 0.553, 0), (0, 0.567, 0), 0.209), 'crimson')
    for ca, sa in ring_points(10, 0.2):
        m.add(sphere((ca * 0.165, 0.62, sa * 0.165), 0.034), 'chrome')
    c = v3(0, 0.865, 0)
    m.group(c, 0.27)
    m.add(sphere(c, 0.2), 'cream')
    m.add(torus(c + v3(0, -0.06, 0), 0.19, 0.008), 'charcoal')
    hd = unit((0.95, 0.05, -0.3))
    m.add(cylinder(c + hd * 0.17, c + hd * 0.205, 0.075), 'chrome')
    m.add(torus(c + hd * 0.2, 0.075, 0.006, axis=tuple(hd)), 'steel')
    wd = unit((-0.2, 0.25, -0.95))
    m.add(cylinder(c + wd * 0.17, c + wd * 0.203, 0.03), 'glass')
    for k in range(3):
        a = k * TAU / 3 + 0.5
        m.add(torus(c, 0.201, 0.0045, axis=(math.cos(a), 0.0, math.sin(a))), 'steel')
    for dx in (-1, 1):
        a = c + v3(dx * 0.08, 0.17, 0.03)
        m.add(capsule(a, a + v3(dx * 0.13, 0.22, 0.0), 0.004), 'chrome')
    stand_post(s, 0.33)
    plinth(s, 0.27)
    return s, dict(yaw=-38, pitch=10)


def mercury():
    s = Scene()
    m = Tx(s)
    m.group((0, 0.5, 0), 0.36)
    m.add(cylinder((0, 0.20, 0), (0, 0.27, 0), 0.095), 'steel')
    for ca, sa in ring_points(3, 0.4):
        m.add(capsule((ca * 0.095, 0.24, sa * 0.095), (ca * 0.235, 0.287, sa * 0.235), 0.006), 'chrome')
    m.add(intersect(ellipsoid((0, 0.32, 0), (0.25, 0.05, 0.25)), halfspace((0, 1, 0), 0.32)), 'amber')
    m.add(cylinder((0, 0.315, 0), (0, 0.335, 0), 0.25), 'brass')
    m.add(cone((0, 0.335, 0), (0, 0.66, 0), 0.248, 0.118), 'charcoal')
    for i, (ca, sa) in enumerate(ring_points(24)):
        m.add(capsule((ca * 0.247, 0.34, sa * 0.247), (ca * 0.119, 0.655, sa * 0.119), 0.0035), 'gunmetal')
    for y, r in ((0.45, 0.205), (0.56, 0.163)):
        m.add(cylinder((0, y - 0.004, 0), (0, y + 0.004, 0), r + 0.004), 'steel')
    m.add(box((0, 0.54, 0.165), (0.04, 0.03, 0.03), R=rot((1, 0, 0), -23), r=0.008), 'glass')
    m.group((0, 0.98, 0), 0.34)
    m.add(cylinder((0, 0.66, 0), (0, 0.78, 0), 0.118), 'gunmetal')
    m.add(cylinder((0, 0.78, 0), (0, 0.87, 0), 0.085), 'steel')
    for ca, sa in ring_points(3, 0.4):
        a, b = v3(ca * 0.07, 0.87, sa * 0.07), v3(ca * 0.03, 1.08, sa * 0.03)
        m.add(capsule(a, b, 0.006), 'crimson')
    for y in (0.94, 1.01):
        k = (y - 0.87) / 0.21
        rr = 0.07 + (0.03 - 0.07) * k
        pts = [v3(ca * rr, y, sa * rr) for ca, sa in ring_points(3, 0.4)]
        for i in range(3):
            m.add(capsule(pts[i], pts[(i + 1) % 3], 0.004), 'crimson')
    m.add(cylinder((0, 1.07, 0), (0, 1.22, 0), 0.026), 'crimson')
    m.add(cone((0, 1.22, 0), (0, 1.29, 0), 0.026, 0.004), 'crimson')
    for ca, sa in ring_points(3, 0.4):
        m.add(cone((ca * 0.016, 1.07, sa * 0.016), (ca * 0.03, 1.05, sa * 0.03), 0.007, 0.011), 'steel')
    stand_post(s, 0.20, 0.022)
    plinth(s, 0.3)
    return s, dict(yaw=-28, pitch=10)


def gemini():
    s = Scene()
    R = rot((0, 0, 1), -38)
    m = Tx(s, R, (0, 0.47, 0) - R @ v3(0, 0.3, 0))
    m.group((0, 0.4, 0), 0.45)
    m.add(cone((0, 0.0, 0), (0, 0.36, 0), 0.245, 0.19), 'white')
    m.add(cylinder((0, 0.02, 0), (0, 0.05, 0), 0.243), 'crimson')
    m.add(cylinder((0, -0.006, 0), (0, 0.01, 0), 0.238), 'steel')
    for ca, sa in ring_points(8):
        m.add(cone((ca * 0.12, -0.03, sa * 0.12), (ca * 0.12, 0.0, sa * 0.12), 0.024, 0.012), 'gunmetal')
    m.add(cylinder((0, 0.355, 0), (0, 0.372, 0), 0.193), 'steel')
    m.add(cone((0, 0.37, 0), (0, 0.66, 0), 0.19, 0.092), 'charcoal')
    for i, (ca, sa) in enumerate(ring_points(20)):
        m.add(capsule((ca * 0.189, 0.375, sa * 0.189), (ca * 0.093, 0.655, sa * 0.093), 0.003), 'gunmetal')
    for dx in (-0.055, 0.055):
        m.add(box((dx, 0.535, 0.14), (0.035, 0.045, 0.02), R=rot((1, 0, 0), -18), r=0.01), 'glass')
    m.add(cylinder((0, 0.66, 0), (0, 0.745, 0), 0.092), 'gunmetal')
    m.add(cone((0, 0.745, 0), (0, 0.80, 0), 0.092, 0.06), 'steel')
    m.add(cylinder((0, 0.80, 0), (0, 0.815, 0), 0.06), 'crimson')
    stand_post(s, 0.47, 0.022)
    plinth(s, 0.3)
    return s, dict(yaw=20, pitch=10)


def soyuz():
    s = Scene()
    m = Tx(s)
    rc = 0.034
    m.group((0, 0.27, 0), 0.3)
    m.add(cone((0, 0.05, 0), (0, 0.2, 0), 0.026, rc), 'cream')
    m.add(cylinder((0, 0.2, 0), (0, 0.52, 0), rc), 'cream')
    m.add(cylinder((0, 0.42, 0), (0, 0.432, 0), rc * 1.01), 'crimson')
    m.add(cone((0, 0.02, 0), (0, 0.05, 0), 0.02, 0.016), 'gunmetal')
    for ca, sa in ring_points(4, math.pi / 4):
        rad = v3(ca, 0, sa)
        a, b = rad * 0.062 + v3(0, 0.045, 0), rad * 0.037 + v3(0, 0.33, 0)
        m.add(cone(a, b, 0.032, 0.006), 'cream')
        m.add(cone(rad * 0.062 + v3(0, 0.015, 0), rad * 0.062 + v3(0, 0.045, 0), 0.026, 0.028), 'gunmetal')
        m.add(cone(rad * 0.059 + v3(0, 0.27, 0), b + rad * 0.001, 0.0105, 0.0062), 'orange')
        Rf = frame(x_axis=rad, z_axis=(0, 1, 0))
        m.add(polygon_slab([(0.0, 0.045), (0.0, 0.085), (0.04, 0.05), (0.04, 0.045)], 0.003, c=rad * 0.085, R=Rf), 'charcoal')
    m.group((0, 0.72, 0), 0.25)
    m.add(cylinder((0, 0.52, 0), (0, 0.548, 0), rc * 0.92), 'charcoal')
    for i, (ca, sa) in enumerate(ring_points(12)):
        m.add(capsule((ca * rc * 0.97, 0.52, sa * rc * 0.97), (ca * rc * 0.97, 0.548, sa * rc * 0.97), 0.0022), 'steel')
    m.add(cylinder((0, 0.548, 0), (0, 0.63, 0), 0.031), 'cream')
    m.add(cone((0, 0.63, 0), (0, 0.652, 0), 0.031, 0.043), 'white')
    m.add(cylinder((0, 0.652, 0), (0, 0.765, 0), 0.043), 'white')
    m.add(cylinder((0, 0.70, 0), (0, 0.716, 0), 0.0435), 'orange')
    m.add(cone((0, 0.765, 0), (0, 0.835, 0), 0.043, 0.014), 'white')
    m.add(cylinder((0, 0.835, 0), (0, 0.885, 0), 0.007), 'crimson')
    m.add(cone((0, 0.885, 0), (0, 0.905, 0), 0.007, 0.001), 'crimson')
    for ca, sa in ring_points(4, math.pi / 4):
        m.add(box((ca * 0.046, 0.79, sa * 0.046), (0.006, 0.012, 0.006), R=frame(x_axis=(ca, 0, sa), y_axis=(0, 1, 0))), 'steel')
    plinth(s, 0.13, top=0.02, h=0.022)
    return s, dict(yaw=-30, pitch=8)


def lunar_module():
    s = Scene()
    m = Tx(s)
    m.group((0, 0.2, 0), 0.62)
    oct8 = ngon(8, 0.21, math.pi / 8 - math.pi / 8)
    m.add(polygon_slab(oct8, 0.2, c=(0, 0.31, 0), r=0.004), 'foil')
    m.add(polygon_slab(ngon(8, 0.214, 0), 0.016, c=(0, 0.405, 0)), 'charcoal')
    m.add(cone((0, 0.16, 0), (0, 0.22, 0), 0.07, 0.04), 'steel')
    for ca, sa in ring_points(4, math.pi / 4):
        d = v3(ca, 0, sa)
        top, foot = d * 0.2 + v3(0, 0.37, 0), d * 0.47 + v3(0, 0.05, 0)
        m.add(capsule(top, foot, 0.014), 'foil')
        m.add(capsule(d * 0.21 + v3(0, 0.22, 0), foot * 0.55 + top * 0.45, 0.007), 'steel')
        side = v3(-sa, 0, ca)
        for sg in (-1, 1):
            m.add(capsule(d * 0.19 + side * sg * 0.12 + v3(0, 0.23, 0), foot * 0.65 + top * 0.35, 0.005), 'steel')
        m.add(cylinder(foot - v3(0, 0.045, 0), foot - v3(0, 0.03, 0), 0.055), 'steel')
        m.add(cone(foot - v3(0, 0.03, 0), foot + v3(0, 0.0, 0), 0.05, 0.02), 'steel')
    m.group((0, 0.56, 0), 0.32)
    m.add(box((0, 0.555, -0.02), (0.18, 0.12, 0.13), r=0.012), 'shield')
    m.add(box((0, 0.6, 0.12), (0.12, 0.09, 0.07), R=rot((1, 0, 0), 12), r=0.01), 'shield')
    m.add(box((0, 0.49, 0.18), (0.055, 0.055, 0.012), r=0.004), 'charcoal')
    for dx in (-0.06, 0.06):
        m.add(polygon_slab([(dx - 0.045, 0.0), (dx + 0.045, 0.0), (dx + (0.04 if dx > 0 else -0.04), 0.05)][::1], 0.01,
                           c=(0, 0.635, 0.188), R=frame(x_axis=(1, 0, 0), z_axis=(0, 1, -0.2))), 'glass')
    m.add(box((0, 0.56, -0.19), (0.13, 0.09, 0.05), r=0.006), 'charcoal')
    m.add(cylinder((0, 0.67, -0.02), (0, 0.73, -0.02), 0.06), 'steel')
    m.add(torus((0, 0.73, -0.02), 0.06, 0.006), 'chrome')
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = v3(sx * 0.2, 0.64, sz * 0.1 - 0.02)
            m.add(box(c, (0.018, 0.018, 0.018), r=0.003), 'gunmetal')
            for dd in ((sx, 0, 0), (0, 1, 0), (0, 0, sz)):
                m.add(cone(c + v3(*dd) * 0.018, c + v3(*dd) * 0.038, 0.006, 0.011), 'steel')
    m.add(capsule((-0.12, 0.67, -0.1), (-0.17, 0.78, -0.12), 0.006), 'steel')
    m.add(dish((-0.17, 0.78, -0.12), unit((-0.4, 1, 0.5)), 0.06, 0.018, 0.005), 'white')
    m.add(capsule((0.13, 0.67, 0.02), (0.15, 0.77, 0.05), 0.006), 'steel')
    m.add(dish((0.15, 0.77, 0.05), unit((0.2, 0.6, 1)), 0.045, 0.012, 0.005), 'white')
    plinth(s, 0.58, top=0.005, h=0.06)
    return s, dict(yaw=-32, pitch=14)


def shuttle():
    s = Scene()
    R = rot((0, 0, 1), 24)
    m = Tx(s, R, (0, 0.52, 0))
    m.group((0.05, 0.0, 0), 0.82)
    m.add(box((-0.08, 0.0, 0), (0.5, 0.075, 0.085), r=0.05), 'white')
    m.add(ellipsoid((0.42, -0.005, 0), (0.24, 0.078, 0.084)), 'white')
    m.add(intersect(ellipsoid((0.42, -0.005, 0), (0.245, 0.083, 0.089)), halfspace((-1, 0, 0), -0.6)), 'charcoal')
    m.add(intersect(box((-0.08, -0.05, 0), (0.5, 0.04, 0.0865), r=0.03), halfspace((0, 1, 0), -0.055)), 'charcoal')
    for dz in (-0.03, 0.03):
        m.add(box((0.5, 0.06, dz), (0.03, 0.012, 0.024), R=rot((0, 0, 1), -30), r=0.006), 'glass')
    m.add(box((-0.05, 0.073, 0), (0.33, 0.004, 0.003)), 'steel')
    strake = [(0.40, 0.06), (-0.05, 0.22), (-0.05, 0.06)]
    main = [(-0.05, 0.06), (-0.05, 0.22), (-0.45, 0.48), (-0.56, 0.48), (-0.56, 0.06)]
    for sz in (1, -1):
        for poly in (strake, main):
            pts = [(x, sz * z) for x, z in poly]
            m.add(polygon_slab(pts, 0.022, c=(0, -0.05, 0), r=0.004), 'white')
            m.add(polygon_slab(pts, 0.006, c=(0, -0.063, 0)), 'charcoal')
        m.add(capsule((0.40, -0.05, sz * 0.06), (-0.05, -0.05, sz * 0.22), 0.009), 'charcoal')
        m.add(capsule((-0.05, -0.05, sz * 0.22), (-0.45, -0.05, sz * 0.48), 0.009), 'charcoal')
        m.add(capsule((-0.42, 0.06, sz * 0.07), (-0.6, 0.06, sz * 0.07), 0.04), 'white')
        m.add(cone((-0.6, 0.06, sz * 0.07), (-0.64, 0.06, sz * 0.07), 0.012, 0.018), 'steel')
    m.add(polygon_slab([(-0.30, 0.06), (-0.56, 0.4), (-0.66, 0.4), (-0.62, 0.06)], 0.018, R=frame(x_axis=(1, 0, 0), z_axis=(0, 1, 0)), r=0.003), 'white')
    m.add(polygon_slab([(-0.548, 0.36), (-0.56, 0.4), (-0.66, 0.4), (-0.651, 0.36)], 0.021, R=frame(x_axis=(1, 0, 0), z_axis=(0, 1, 0))), 'charcoal')
    for y, z in ((0.03, 0.0), (-0.025, 0.04), (-0.025, -0.04)):
        m.add(cone((-0.58, y, z), (-0.67, y, z), 0.016, 0.03), 'steel')
    m.add(box((-0.6, -0.06, 0), (0.04, 0.01, 0.07)), 'charcoal')
    stand_post(s, 0.48, 0.02)
    plinth(s, 0.3)
    return s, dict(yaw=-30, pitch=20)


def hubble():
    s = Scene()
    R = rot((0, 0, 1), 18)
    m = Tx(s, R, (0, 0.55, 0))
    m.group((0, 0, 0), 0.86)
    m.add(cylinder((-0.42, 0, 0), (0.48, 0, 0), 0.14), 'shield')
    m.add(cylinder((-0.72, 0, 0), (-0.42, 0, 0), 0.158), 'steel')
    m.add(cylinder((-0.735, 0, 0), (-0.72, 0, 0), 0.15), 'gunmetal')
    for x in (-0.42, -0.1, 0.2):
        m.add(cylinder((x - 0.006, 0, 0), (x + 0.006, 0, 0), 0.144), 'charcoal')
    m.add(subtract(cylinder((0.47, 0, 0), (0.49, 0, 0), 0.145), cylinder((0.4, 0, 0), (0.6, 0, 0), 0.128)), 'steel')
    m.add(cylinder((0.47, 0, 0), (0.475, 0, 0), 0.128), 'glass')
    th = math.radians(100)
    hinge = v3(0.48, 0.14, 0)
    dc = hinge + v3(0.14 * math.sin(th), -0.14 * math.cos(th), 0)
    n = v3(math.cos(th), math.sin(th), 0)
    m.add(cylinder(dc - n * 0.005, dc + n * 0.005, 0.14), 'shield')
    for sz in (1, -1):
        m.add(capsule((-0.3, 0, sz * 0.14), (-0.3, 0, sz * 0.21), 0.01), 'steel')
        m.add(box((-0.12, 0, sz * 0.31), (0.44, 0.004, 0.095)), 'panel')
        m.add(box((-0.12, 0, sz * 0.31), (0.445, 0.002, 0.1)), 'gold')
        for x in np.linspace(-0.5, 0.26, 6):
            m.add(box((x, 0, sz * 0.31), (0.004, 0.0055, 0.095)), 'steel')
        m.add(box((-0.12, 0, sz * 0.31), (0.44, 0.0055, 0.003)), 'steel')
    for sy in (1, -1):
        a = v3(-0.2, sy * 0.14, 0)
        b = a + v3(0, sy * 0.13, 0)
        m.add(capsule(a, b, 0.006), 'steel')
        m.add(dish(b, (0.5, sy * 0.6, 0.6), 0.06, 0.015, 0.005), 'white')
    stand_post(s, 0.47, 0.02)
    plinth(s, 0.3)
    return s, dict(yaw=-48, pitch=12)


def voyager():
    s = Scene()
    m = Tx(s)
    m.group((0, 0.45, 0), 0.62)
    m.add(polygon_slab(ngon(10, 0.15), 0.1, c=(0, 0.35, 0), r=0.004), 'gunmetal')
    m.add(polygon_slab(ngon(10, 0.152), 0.012, c=(0, 0.35, 0)), 'foil')
    m.add(cylinder((0.0, 0.35, 0.15), (0.0, 0.35, 0.158), 0.062), 'gold')
    m.add(cylinder((0.0, 0.35, 0.157), (0.0, 0.35, 0.159), 0.012), 'charcoal')
    m.add(cone((0, 0.4, 0), (0, 0.5, 0), 0.1, 0.03), 'steel')
    m.add(dish((0, 0.5, 0), (0, 1, 0), 0.36, 0.085, 0.012), 'white')
    for ca, sa in ring_points(4, 0.3):
        m.add(capsule((ca * 0.25, 0.555, sa * 0.25), (0, 0.66, 0), 0.004), 'steel')
    m.add(cone((0, 0.6, 0), (0, 0.67, 0), 0.006, 0.04), 'white')
    m.group((-0.4, 0.3, 0.1), 0.42)
    a, b = v3(-0.14, 0.33, 0.05), v3(-0.72, 0.25, 0.2)
    m.add(capsule(a, b, 0.008), 'steel')
    for k in (0.45, 0.65, 0.85):
        p = a + (b - a) * k
        d = unit(b - a)
        m.add(cylinder(p - d * 0.05, p + d * 0.05, 0.035), 'charcoal')
        for j in range(4):
            q = frame(x_axis=d, y_axis=(0, 1, 0))
            fin = q @ v3(0, math.cos(j * TAU / 4 + 0.4), math.sin(j * TAU / 4 + 0.4))
            m.add(box(p + fin * 0.045, (0.05, 0.004, 0.004), R=frame(x_axis=d, y_axis=fin)), 'charcoal')
    m.group((0.38, 0.4, 0.1), 0.4)
    a, b = v3(0.14, 0.36, 0.05), v3(0.58, 0.42, 0.18)
    m.add(capsule(a, b, 0.008), 'steel')
    m.add(box(b, (0.05, 0.04, 0.05), r=0.006), 'foil')
    m.add(cylinder(b + v3(0.0, 0.03, 0.05), b + v3(0.0, 0.03, 0.12), 0.022), 'charcoal')
    m.add(cylinder(b + v3(0.04, 0.0, 0.05), b + v3(0.04, 0.0, 0.1), 0.015), 'glass')
    m.add(capsule(v3(0.1, 0.3, -0.05), v3(0.62, 0.22, -0.45), 0.0045), 'steel')
    m.group((0.36, 0.26, -0.25), 0.36)
    m.add(capsule(v3(0.1, 0.3, -0.05), v3(0.62, 0.22, -0.45), 0.0045), 'steel')
    stand_post(s, 0.3, 0.02)
    plinth(s, 0.28)
    return s, dict(yaw=-26, pitch=16)


def rover():
    s = Scene()
    m = Tx(s)
    m.group((0, 0.22, 0), 0.6)
    for x in (0.27, 0.0, -0.27):
        for sz in (1, -1):
            c = v3(x, 0.075, sz * 0.23)
            m.add(cylinder(c - v3(0, 0, 0.035), c + v3(0, 0, 0.035), 0.072), 'charcoal')
            m.add(cylinder(c - v3(0, 0, 0.037), c + v3(0, 0, 0.037), 0.062), 'gunmetal')
            m.add(cylinder(c + v3(0, 0, sz * 0.03), c + v3(0, 0, sz * 0.04), 0.025), 'chrome')
            for j in range(10):
                a = j * TAU / 10
                m.add(box(c + v3(math.cos(a), math.sin(a), 0) * 0.07, (0.006, 0.006, 0.036), R=rot((0, 0, 1), math.degrees(a))), 'gunmetal')
    for sz in (1, -1):
        z = sz * 0.17
        piv, bog = v3(0.06, 0.24, z), v3(-0.13, 0.17, z)
        m.add(capsule(v3(0.27, 0.075, z), piv, 0.012), 'steel')
        m.add(capsule(piv, bog, 0.012), 'steel')
        m.add(capsule(bog, v3(0.0, 0.075, z), 0.011), 'steel')
        m.add(capsule(bog, v3(-0.27, 0.075, z), 0.011), 'steel')
        for p in (piv, bog):
            m.add(cylinder(p - v3(0, 0, 0.02), p + v3(0, 0, 0.02), 0.02), 'chrome')
        for x in (0.27, 0.0, -0.27):
            m.add(capsule(v3(x, 0.075, z), v3(x, 0.075, sz * 0.2), 0.012), 'steel')
    m.add(box((0, 0.27, 0), (0.25, 0.06, 0.15), r=0.012), 'white')
    m.add(box((0, 0.335, 0), (0.24, 0.006, 0.145), r=0.004), 'cream')
    m.add(box((0.01, 0.27, 0.151), (0.2, 0.035, 0.003)), 'crimson')
    m.group((-0.25, 0.4, 0), 0.25)
    a, b = v3(-0.24, 0.3, 0), v3(-0.36, 0.42, 0)
    m.add(cylinder(a, b, 0.05), 'charcoal')
    d = unit(b - a)
    for j in range(6):
        fin = frame(x_axis=d, y_axis=(0, 0, 1)) @ v3(0, math.cos(j * TAU / 6), math.sin(j * TAU / 6))
        m.add(box((a + b) / 2 + fin * 0.062, (0.075, 0.003, 0.012), R=frame(x_axis=d, y_axis=fin)), 'charcoal')
    m.group((0.18, 0.55, 0.08), 0.22)
    m.add(capsule((0.17, 0.34, 0.09), (0.17, 0.62, 0.09), 0.013), 'white')
    m.add(box((0.17, 0.66, 0.09), (0.04, 0.035, 0.075), r=0.008), 'white')
    for dz in (0.035, -0.035):
        m.add(cylinder((0.205, 0.665, 0.09 + dz), (0.22, 0.665, 0.09 + dz), 0.014), 'glass')
    m.add(cylinder((0.18, 0.63, 0.13), (0.18, 0.635, 0.17), 0.02), 'glass')
    m.group((-0.05, 0.38, -0.05), 0.2)
    m.add(capsule((-0.06, 0.34, -0.08), (-0.06, 0.39, -0.08), 0.008), 'steel')
    m.add(polygon_slab(ngon(6, 0.06), 0.012, c=(-0.06, 0.395, -0.08), R=rot((1, 0, 0), 15)), 'steel')
    m.add(capsule((0.05, 0.34, -0.1), (0.05, 0.43, -0.1), 0.006), 'steel')
    m.add(sphere((0.05, 0.44, -0.1), 0.014), 'white')
    m.group((0.36, 0.25, 0), 0.16)
    m.add(capsule((0.25, 0.28, -0.06), (0.36, 0.3, -0.06), 0.01), 'steel')
    m.add(capsule((0.36, 0.3, -0.06), (0.37, 0.2, 0.05), 0.01), 'steel')
    m.add(box((0.38, 0.19, 0.07), (0.035, 0.035, 0.035), r=0.008), 'gunmetal')
    plinth(s, 0.5, top=0.003, h=0.06)
    return s, dict(yaw=-30, pitch=13)


def iss():
    s = Scene()
    m = Tx(s, None, (0, 0.5, 0))
    m.group((0, 0, 0), 1.0)
    m.add(box((0, 0.04, 0), (0.88, 0.022, 0.022), r=0.004), 'steel')
    for x in np.linspace(-0.84, 0.84, 22):
        m.add(box((x, 0.04, 0), (0.003, 0.024, 0.024)), 'gunmetal')
    for x in (-0.84, -0.66, 0.66, 0.84):
        for sz in (1, -1):
            m.add(capsule((x, 0.04, sz * 0.02), (x, 0.04, sz * 0.6), 0.004), 'steel')
            for dx in (-0.034, 0.034):
                m.add(box((x + dx, 0.04, sz * 0.32), (0.03, 0.003, 0.26)), 'amber')
                for zz in np.linspace(0.08, 0.56, 6):
                    m.add(box((x + dx, 0.04, sz * zz), (0.031, 0.0045, 0.002)), 'steel')
    for x in (-0.38, 0.38):
        m.add(box((x, -0.06, 0), (0.09, 0.09, 0.004), R=rot((1, 0, 0), 25)), 'white')
    m.group((0, -0.05, 0.0), 0.62)
    m.add(capsule((0, -0.05, -0.38), (0, -0.05, 0.4), 0.042), 'white')
    for z in (-0.18, 0.12, 0.38):
        m.add(cylinder((0, -0.05, z - 0.008), (0, -0.05, z + 0.008), 0.046), 'steel')
    m.add(capsule((0, -0.05, 0.12), (0.2, -0.05, 0.12), 0.04), 'white')
    m.add(capsule((0, -0.05, 0.12), (-0.18, -0.05, 0.12), 0.04), 'white')
    m.add(cylinder((0, -0.05, -0.18), (0, 0.04, -0.18), 0.02), 'steel')
    m.add(capsule((0, -0.05, -0.4), (0, -0.05, -0.58), 0.032), 'cream')
    for sx in (1, -1):
        m.add(box((sx * 0.16, -0.05, -0.5), (0.11, 0.003, 0.035)), 'panel')
        m.add(capsule((0, -0.05, -0.5), (sx * 0.05, -0.05, -0.5), 0.004), 'steel')
    stand_post(s, 0.45, 0.02)
    plinth(s, 0.3)
    return s, dict(yaw=-24, pitch=24)


def webb():
    s = Scene()
    m = Tx(s)
    m.group((0, 0.34, 0), 0.7)
    shape = [(0.62, 0.0), (0.33, 0.4), (-0.33, 0.4), (-0.62, 0.0), (-0.33, -0.4), (0.33, -0.4)]
    for i in range(5):
        k = 1 - i * 0.035
        m.add(polygon_slab([(x * k, z * k) for x, z in shape], 0.004, c=(0, 0.3 + i * 0.022, 0)), 'shield')
    m.add(box((0, 0.26, 0), (0.08, 0.04, 0.08), r=0.006), 'charcoal')
    m.add(box((0, 0.34, -0.02), (0.05, 0.04, 0.05)), 'gunmetal')
    # The primary mirror: eighteen gold hexagons, two rings round an empty centre.
    rad = 0.068
    hh = rad * 0.8660254
    tilt = rot((1, 0, 0), 12)
    mc = v3(0, 0.66, -0.06)
    m.group(mc, 0.42)
    m.add(box(mc + tilt @ v3(0, -0.02, -0.03), (0.17, 0.2, 0.012), R=tilt), 'charcoal')
    for q in range(-2, 3):
        for r in range(-2, 3):
            dist = (abs(q) + abs(r) + abs(q + r)) // 2
            if dist == 0 or dist > 2:
                continue
            x = rad * 1.5 * q
            y = hh * (2 * r + q)
            if abs(x) > 0.25 and abs(y) > 0.15:
                pass
            z = -(x * x + y * y) * 0.18
            c = mc + tilt @ v3(x, y, z)
            nrm = unit(tilt @ v3(-x * 0.36, -y * 0.36, 1.0))
            m.add(hexprism(c, rad * 0.965, 0.008, R=frame(z_axis=nrm, y_axis=tilt @ v3(0, 1, 0))), 'gold')
    sm = mc + tilt @ v3(0, 0.0, 0.42)
    for p in (v3(0, 0.3, 0.0), v3(-0.26, -0.15, 0.0), v3(0.26, -0.15, 0.0)):
        m.add(capsule(mc + tilt @ p, sm, 0.004), 'steel')
    m.add(cylinder(sm - tilt @ v3(0, 0, 0.008), sm + tilt @ v3(0, 0, 0.008), 0.03), 'gold')
    m.add(cylinder(mc + tilt @ v3(0, 0, -0.01), mc + tilt @ v3(0, 0, 0.06), 0.025), 'gunmetal')
    for sx in (-1, 1):
        m.add(capsule(v3(sx * 0.12, 0.42, -0.04), mc + tilt @ v3(sx * 0.12, -0.2, -0.03), 0.006), 'steel')
    stand_post(s, 0.25, 0.022)
    plinth(s, 0.3)
    return s, dict(yaw=-22, pitch=14)


MODELS = {
    'FLEET-SPUTNIK': (sputnik, dict(w=0.8)),
    'FLEET-VOSTOK': (vostok, dict(stand=True)),
    'FLEET-MERCURY': (mercury, dict(stand=True)),
    'FLEET-GEMINI': (gemini, dict(w=0.74)),
    'FLEET-SOYUZ': (soyuz, dict(stand=True)),
    'FLEET-LUNAR-MODULE': (lunar_module, dict(w=0.84)),
    'FLEET-SHUTTLE': (shuttle, dict(w=0.86)),
    'FLEET-HUBBLE': (hubble, dict(w=0.84)),
    'FLEET-SATURN-V': (saturn_v, dict(stand=True)),
    'FLEET-VOYAGER': (voyager, dict(w=0.88)),
    'FLEET-ROVER': (rover, dict(w=0.84)),
    'FLEET-ISS': (iss, dict(w=0.92)),
    'FLEET-WEBB': (webb, dict(w=0.84)),
}


# ---- the card: the studio sweep real.py uses --------------------------------------------------

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def blur(a, sigma):
    """Separable Gaussian blur in float, over the first two axes."""
    r = max(1, int(math.ceil(sigma * 3)))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2).astype(np.float32)
    k /= k.sum()
    out = a.astype(np.float32)
    for axis in (0, 1):
        pad = [(0, 0)] * out.ndim
        pad[axis] = (r, r)
        p = np.pad(out, pad, mode='edge')
        n = out.shape[axis]
        acc = np.zeros_like(out)
        for i, w in enumerate(k):
            acc += w * np.take(p, np.arange(i, i + n), axis=axis)
        out = acc
    return out


def sweep(cx, cy, floor_y):
    r = np.hypot((XX - cx) / (W * 0.62), (YY - cy) / (H * 0.42))
    wall = 0.04 + 0.17 * np.exp(-r ** 2 * 1.3)
    wall = wall[..., None] * np.array([0.93, 0.95, 1.0], np.float32)
    t = np.clip((YY - floor_y) / (H * 0.18), 0, 1)
    below = (YY > floor_y)[..., None]
    fr = np.hypot((XX - cx) / (W * 0.5), (YY - floor_y) / (H * 0.06))
    floor = (0.07 * np.exp(-fr ** 2) + 0.02 * (1 - t))[..., None] * np.array([0.93, 0.95, 1.0], np.float32)
    line = np.exp(-((YY - floor_y) / 1.6) ** 2) * np.exp(-((XX - cx) / (W * 0.45)) ** 2) * 0.05
    return np.where(below, floor, wall) + line[..., None]


def rim(alpha, d, width, strength):
    dx, dy = int(round(d[0] * width)), int(round(d[1] * width))
    shifted = np.roll(np.roll(alpha, dy, 0), dx, 1)
    edge = blur(np.clip(alpha - shifted, 0, 1), max(0.6, width * 0.4))
    return edge[..., None] * np.array([1.0, 0.98, 0.95], np.float32) * strength


def trim(img):
    ys, xs = np.nonzero(img[..., 3] > 0)
    return img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def place(des, spec, view):
    scene, cam = MODELS[des][0]()
    view = {**cam, **view}
    # Size on the card first, then render at twice that and bring it down (antialiasing).
    probe = trim(render(scene, height_px=160, **view))
    ph, pw = probe.shape[:2]
    if spec.get('stand'):
        s = min(0.61 * H / ph, 0.9 * W / pw)
    else:
        s = min(spec['w'] * W / pw, spec.get('hmax', 0.62) * H / ph)
    h = int(round(ph * s))
    t0 = time.time()
    big = render(scene, height_px=int(round(h * 2 * 160 / ph)), **view)
    big = trim(big)
    big = big[: big.shape[0] // 2 * 2, : big.shape[1] // 2 * 2]
    rgba = Image.fromarray((np.clip(big, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    # Premultiplied downsample so the dark edges do not halo.
    pm = big.copy()
    pm[..., :3] *= pm[..., 3:4]
    small = np.stack([np.asarray(Image.fromarray(pm[..., k]).resize((big.shape[1] // 2, big.shape[0] // 2), Image.LANCZOS))
                      for k in range(4)], -1)
    small = np.clip(small, 0, 1)
    a = small[..., 3:4]
    rgb = np.where(a > 1e-4, small[..., :3] / np.maximum(a, 1e-4), 0)
    print(f'  {des}: {big.shape[1]}x{big.shape[0]} in {time.time() - t0:.1f}s')
    return rgb, a[..., 0], rgba


def card(des):
    spec = MODELS[des][1]
    rgb, m, _ = place(des, spec, {})
    h, w = m.shape
    cx = W * 0.5
    top = spec.get('top', 0.13)
    if spec.get('stand'):
        y0 = int(top * H + (0.61 * H - h))
    else:
        y0 = int(spec.get('cy', 0.44) * H - h / 2)
        y0 = min(y0, int(0.74 * H) - h)
    x0 = int(cx - w / 2)
    floor_y = y0 + h - max(2, int(h * 0.006))
    cy = y0 + h * 0.45

    canvas = sweep(cx, cy, floor_y)
    layer = np.zeros((H, W, 3), np.float32)
    alpha = np.zeros((H, W), np.float32)
    layer[y0:y0 + h, x0:x0 + w] = rgb
    alpha[y0:y0 + h, x0:x0 + w] = m

    fy = int(floor_y)
    shadow = np.exp(-((XX - cx) / (w * 0.42)) ** 2 - ((YY - fy) / (H * 0.012)) ** 2)
    canvas *= (1 - 0.6 * shadow)[..., None]
    span = min(H - fy, int(h * 0.6))
    rows = np.clip(2 * fy - np.arange(fy, fy + span), 0, H - 1)
    refl, ra = np.zeros_like(layer), np.zeros_like(alpha)
    refl[fy:fy + span], ra[fy:fy + span] = layer[rows], alpha[rows]
    fade = np.exp(-np.clip(YY - fy, 0, None) / (h * 0.12)) * 0.22
    ra = blur(ra * fade, 2.0)
    canvas = canvas * (1 - ra[..., None]) + blur(refl, 2.0) * ra[..., None]

    a3 = alpha[..., None]
    canvas = canvas * (1 - a3) + layer * a3
    k = max(1.5, w * 0.005)
    canvas += rim(alpha, (-0.7, -0.7), k, 0.18) + rim(alpha, (0.8, -0.4), k * 1.2, 0.12)
    rng = np.random.default_rng(sum(des.encode()))
    out = np.clip(canvas + rng.normal(0, 0.004, canvas.shape).astype(np.float32), 0, 1)
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8))


def main():
    names = sys.argv[1:] or list(MODELS)
    missing = [n for n in names if n not in MODELS]
    if missing:
        raise SystemExit('not in the Fleet: ' + ', '.join(missing))
    os.makedirs(os.path.join(ART, 'sm'), exist_ok=True)
    for des in names:
        im = card(des)
        im.save(os.path.join(ART, f'{des}.webp'), quality=90, method=6)
        im.resize((440, int(round(H * 440 / W))), Image.LANCZOS).save(os.path.join(ART, 'sm', f'{des}.webp'), quality=74, method=6)
        print(des)


if __name__ == '__main__':
    main()
