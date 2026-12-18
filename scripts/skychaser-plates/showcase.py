"""
Card art for the things you can hold: the Fleet's metal models, the Telescopes and the Binoculars.

Each object is cut out of its real product photograph (public/cards/photo/, masks in real-masks/,
made as real.py describes) and set in front of something from the sky, taken from the set's own
card art: a model in front of where it flew, an instrument in front of what it shows best. The
sky is dimmed and softened so the object leads; a glossy floor carries the object's reflection,
and its edges catch the colour of the sky behind it. Telescopes stand tall enough that the tube
fills the card and the tripod runs down under the name.

Writes public/cards/art/<DESIGNATION>.webp at 880x1168, like real.py.

  python3 scripts/skychaser-plates/showcase.py [DESIGNATION ...]
"""

import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from real import ART, H, W, XX, YY, cutout, finish, load, paste, resize, rim, sharpen  # noqa: E402

# sky: the card whose art stands behind the object. fit: 'wide' sizes by width (w, of the card),
# 'tall' by height (h); cy is the object's centre. 'tripod' puts the top of the object at `top` and
# lets the legs run past the floor, with no floor drawn.
CARDS = {
    # The Fleet, Metal Earth models.
    'FLEET-SATURN-V':     dict(sky='MOON', fit='tall', h=0.66, cy=0.42),
    'FLEET-APOLLO-CSM':   dict(sky='MOON', fit='wide', w=0.90, cy=0.43),
    'FLEET-LUNAR-MODULE': dict(sky='EARTHRISE', fit='wide', w=0.80, cy=0.43),
    'FLEET-LUNAR-ROVER':  dict(sky='EARTHRISE', fit='wide', w=0.90, cy=0.45),
    'FLEET-VOYAGER':      dict(sky='JUPITER', fit='tall', h=0.64, cy=0.42),
    'FLEET-SHUTTLE':      dict(sky='EARTH', fit='wide', w=0.92, cy=0.44),
    'FLEET-HUBBLE':       dict(sky='HUBBLE-DEEP-FIELD', fit='wide', w=0.86, cy=0.43),
    'FLEET-ISS':          dict(sky='EARTH', fit='wide', w=0.94, cy=0.43),
    'FLEET-FALCON-9':     dict(sky='EARTH', fit='tall', h=0.66, cy=0.42),
    'FLEET-STARLINER':    dict(sky='EARTH', fit='wide', w=0.68, cy=0.44),
    'FLEET-ROVER':        dict(sky='MARS', fit='wide', w=0.92, cy=0.45),
    'FLEET-WEBB':         dict(sky='HUBBLE-DEEP-FIELD', fit='wide', w=0.92, cy=0.43),
    'FLEET-ARTEMIS':      dict(sky='MOON', fit='tall', h=0.66, cy=0.42),
    # The Telescopes, each in front of what it shows best.
    'FORESEEN-70':        dict(sky='MOON', fit='tripod', top=0.10, h=1.05),
    'BRESSER-VENUS':      dict(sky='VENUS', fit='tripod', top=0.10, h=1.05),
    'NATGEO-90':          dict(sky='JUPITER', fit='tripod', top=0.11, h=1.00),
    'ASTROMASTER-114':    dict(sky='M42', fit='tripod', top=0.10, h=0.92),
    'NEXSTAR-90':         dict(sky='SATURN', fit='tripod', top=0.10, h=1.05),
    'NEXSTAR-6':          dict(sky='M31', fit='tripod', top=0.09, h=1.00),
    # The Binoculars.
    'BINO-8X21':          dict(sky='MOON', fit='wide', w=0.78, cy=0.45),
    'NATGEO-10X25':       dict(sky='MOON', fit='tall', h=0.50, cy=0.43),
    'FORESEEN-10X50':     dict(sky='M45', fit='wide', w=0.74, cy=0.44),
    'NATGEO-8X42':        dict(sky='ORION', fit='wide', w=0.80, cy=0.45),
    'LANDSCOUT-8X40':     dict(sky='MILKY-WAY', fit='wide', w=0.88, cy=0.45),
}

FLOOR = 0.70  # where the floor meets the sky, as a share of the height, when the object sits on it


def sky(name, floor_y):
    """The sky card's art, softened and dimmed, falling to black at the floor and the edges."""
    a = load(f'{ART}/{name}.webp')
    a = cv2.GaussianBlur(a, (0, 0), 1.6)
    a = np.clip(a * 0.62, 0, 1)
    if floor_y is not None:
        t = np.clip((YY - (floor_y - H * 0.10)) / (H * 0.12), 0, 1)
        a *= (1 - 0.9 * t)[..., None]
    r = np.hypot((XX - W / 2) / (W * 0.72), (YY - H * 0.40) / (H * 0.62))
    a *= np.clip(1.15 - r ** 2 * 0.65, 0.25, 1)[..., None]
    return a


def floor(canvas, layer, alpha, cx, fy, w, h, tint):
    """A dark glossy floor: a contact shadow, the object mirrored and fading, a faint line of light."""
    below = (YY >= fy)[..., None]
    base = np.zeros_like(canvas) + np.array([0.012, 0.013, 0.016], np.float32)
    glow = np.exp(-((XX - cx) / (W * 0.48)) ** 2 - ((YY - fy) / (H * 0.07)) ** 2)[..., None] * (0.05 + tint * 0.10)
    canvas = np.where(below, base + glow, canvas)
    shadow = np.exp(-((XX - cx) / (w * 0.45)) ** 2 - ((YY - fy) / (H * 0.014)) ** 2)
    canvas *= (1 - 0.7 * shadow)[..., None]
    span = min(H - fy, int(h * 0.7))
    rows = np.clip(2 * fy - np.arange(fy, fy + span), 0, H - 1)
    refl, ra = np.zeros_like(layer), np.zeros_like(alpha)
    refl[fy:fy + span], ra[fy:fy + span] = layer[rows], alpha[rows]
    fade = np.exp(-np.clip(YY - fy, 0, None) / (h * 0.16)) * 0.30
    ra = cv2.GaussianBlur(ra * fade, (0, 0), 2.5)
    canvas = canvas * (1 - ra[..., None]) + cv2.GaussianBlur(refl, (0, 0), 2.5) * ra[..., None]
    line = np.exp(-((YY - fy) / 1.4) ** 2) * np.exp(-((XX - cx) / (W * 0.42)) ** 2) * 0.10
    return canvas + line[..., None] * tint


def showcase(des, c):
    rgb, m = cutout(des)
    mh, mw = m.shape
    if c['fit'] == 'tripod':
        s = min(c['h'] * H / mh, 0.96 * W / mw)
    elif c['fit'] == 'tall':
        s = min(c['h'] * H / mh, 0.92 * W / mw)
    else:
        s = min(c['w'] * W / mw, 0.56 * H / mh)
    h, w = int(round(mh * s)), int(round(mw * s))
    rgb, m = resize(rgb, w, h), resize(m, w, h)
    rgb = sharpen(rgb, 0.3 if s < 1 else 0.45)
    lum = rgb.mean(-1)
    lo, hi = np.percentile(lum[m > 0.5], [0.4, 99.6])
    rgb = np.clip((rgb - lo) / max(hi - lo, 1e-3) * 0.98, 0, 1)

    cx = W * 0.5
    if c['fit'] == 'tripod':
        x0, y0 = int(cx - w / 2), int(c['top'] * H)
        fy = None
    else:
        cy = c['cy'] * H
        x0, y0 = int(cx - w / 2), int(cy - h / 2)
        fy = int(min(H * 0.95, max(y0 + h, H * FLOOR)))
        y0 = fy - h  # the object stands on the floor
        if y0 < H * 0.06:
            y0 = int(H * 0.06)
            fy = y0 + h

    canvas = sky(c['sky'], fy)
    # The sky's own colour, for the light that falls on the object's edges.
    tint_rgb = cv2.resize(canvas, (1, 1), interpolation=cv2.INTER_AREA)[0, 0]
    tint_rgb = tint_rgb / max(tint_rgb.max(), 1e-3)
    tint = float(np.clip(canvas.mean() * 6, 0.3, 1))

    layer = paste(np.zeros((H, W, 3), np.float32), rgb, x0, y0)
    alpha = paste(np.zeros((H, W), np.float32), m, x0, y0)
    if fy is not None:
        canvas = floor(canvas, layer, alpha, cx, fy, w, h, tint)
    else:
        # The tripod fades into the dark under the name.
        t = np.clip((YY - H * 0.70) / (H * 0.22), 0, 1)
        layer *= (1 - 0.75 * t)[..., None]

    # A soft dark halo behind the object, so it lifts off the sky.
    halo = cv2.GaussianBlur(alpha, (0, 0), max(6.0, w * 0.03))
    canvas *= (1 - 0.45 * halo)[..., None]
    a3 = alpha[..., None]
    canvas = canvas * (1 - a3) + layer * a3
    k = max(1.5, w * 0.004)
    canvas += rim(alpha, (-0.7, -0.7), k, 0.26) * tint_rgb + rim(alpha, (0.8, -0.4), k * 1.3, 0.30) * tint_rgb
    return finish(canvas, sum(des.encode()))


def main():
    only = sys.argv[1:]
    for des, c in CARDS.items():
        if only and des not in only:
            continue
        out = f'{ART}/{des}.webp'
        showcase(des, c).save(out, 'WEBP', quality=90, method=6)
        print(des, os.path.getsize(out))


if __name__ == '__main__':
    main()
