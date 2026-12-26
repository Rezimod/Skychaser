"""
Renders Genesis item art: public/cards/art/<DESIGNATION>.webp (880 x 1168).
  /opt/bvenv/bin/python scripts/skychaser-plates/genesis3d/render.py FLEET-SATURN-V [...] [--out DIR] [--samples N]
"""
import math
import os
import sys
from math import radians as rad

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
import studio
from studio import group

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))


def glows():
    import re
    out = {}
    for f in ('genesis-items.ts', 'fleet.ts'):
        src = open(os.path.join(ROOT, 'src', 'lib', 'sets', 'first-light', f)).read()
        for m in re.finditer(r"designation: '([A-Z0-9-]+)'.*?glow: '(#[0-9a-fA-F]{6})'", src, re.S):
            out[m.group(1)] = m.group(2)
    return out


from studio import bounds, descendants


def compose_fleet(d):
    import fleet
    no, name, build, opt = fleet.MODELS[d]
    parts = build()
    model = group(parts, 'model')
    model.rotation_euler = (rad(opt.get('tilt', 0)), 0, rad(opt.get('turn', 0)))
    lo, hi = bounds(descendants(model))
    size = hi - lo
    # Each model is shown at a size that reads: tall ones by height, wide ones by width.
    k = min(2.25 / size.z, 1.9 / max(size.x, size.y * 0.8))
    model.scale = (k, k, k)
    lo, hi = bounds(descendants(model))
    base_r = 0.68 if opt.get('on_base') else 0.5
    stand_h = 0.0 if opt.get('on_base') else (0.22 if size.z / max(size.x, size.y) > 2 else 0.42)
    sparts, top = fleet.stand(no, name, base_r=base_r, height=max(stand_h, 0.02), plate=True)
    if opt.get('on_base'):
        top = 0.13
    cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    model.location += Vector((-cx, -cy, top - lo.z))
    stand = group(sparts, 'stand')
    return [model, stand], studio.hexc('#8fa6d8')


GEMS = {'BLUE-TOPAZ', 'PERIDOT', 'TANZANITE', 'AQUAMARINE', 'FLUORITE', 'GARNET', 'ROSE-QUARTZ', 'LIBYAN-GLASS', 'DARWIN-GLASS', 'CARNELIAN', 'STARDUST-VIAL', 'SEYMCHAN', 'BRENHAM'}


def items_backlight(d):
    return {'LIBYAN-GLASS': 0.5, 'SEYMCHAN': 0.6, 'BRENHAM': 0.6}.get(d, 1.4) if d in GEMS else 0.0


def main():
    args = [a for a in sys.argv[1:]]
    out = os.path.join(ROOT, 'public', 'cards', 'art')
    samples = 96
    if '--out' in args:
        i = args.index('--out'); out = args[i + 1]; del args[i:i + 2]
    cutout = '--cutout' in args
    if cutout:
        args.remove('--cutout')
    photo = '--photo' in args
    if photo:
        args.remove('--photo')
    if '--samples' in args:
        i = args.index('--samples'); samples = int(args[i + 1]); del args[i:i + 2]
    os.makedirs(out, exist_ok=True)
    for d in args:
        s = studio.reset()
        s.cycles.samples = samples
        if d.startswith('FLEET-'):
            roots, accent = compose_fleet(d)
        else:
            import items
            roots, accent = items.compose(d, glows().get(d, '#9fb0d0'))
        allobjs = [o for r in roots for o in descendants(r)]
        lo, hi = bounds(allobjs)
        # Frame: the whole item in the upper two-thirds, centred.
        h = hi.z - lo.z
        target = Vector(((lo.x + hi.x) / 2, 0, lo.z + h * 0.5))
        studio_accent = accent
        if photo:
            # The product-photo look: a lit graphite sweep, rim light, the model measured into frame.
            s.render.resolution_percentage = 125
            # Painted planet globes take less light than bare metal, or their colours wash out.
            studio.photo_studio(accent=studio.hexc(glows().get(d, '#9fb0d0')), key=440.0 if d.startswith('MODEL-') else 800.0)
            studio.frame_photo(allobjs)
            png = os.path.join(out, f'{d}.png')
            studio.render(png)
            print('rendered', d, flush=True)
            continue
        studio.studio(accent=accent, backlight=items_backlight(d))
        if cutout:
            # A clean cut-out: backdrop and floor unseen by the camera (the floor still lights the item), the rest transparent.
            s.render.film_transparent = True
            s.render.resolution_percentage = 125
            s.cycles.film_transparent_glass = True
            for o in bpy.data.objects:
                if o.name == 'backdrop':
                    o.visible_camera = False
                    o.visible_glossy = False
                if o.name == 'floor':
                    o.visible_camera = False
        lens = 70
        fov_h = 2 * math.atan(12 / lens)  # vertical, sensor 24 mm
        need = max(h / (0.77 if d.startswith('FLEET-') else 0.74), (hi.x - lo.x) / (0.753 * (0.80 if d.startswith('FLEET-') else 0.72)))
        dist = need / 2 / math.tan(fov_h / 2) + max(hi.y, -lo.y)
        studio.camera(target=(target.x, 0, target.z), dist=dist, height=target.z + dist * 0.16, lens=lens)
        png = os.path.join('/tmp', f'g3d-{d}.png')
        if cutout:
            s.render.image_settings.color_mode = 'RGBA'
            png = os.path.join(out, f'{d}.png')
        studio.render(png)
        from PIL import Image
        if not cutout:
            Image.open(png).convert('RGB').save(os.path.join(out, f'{d}.webp'), quality=88, method=6)
        print('rendered', d, flush=True)


main()
