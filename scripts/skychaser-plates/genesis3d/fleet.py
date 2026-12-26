"""
The Skychaser Fleet: thirteen die-cast spacecraft, each built here from simple
solids at its real proportions, painted as a die-cast model is (lacquered
enamel over zinc alloy, bare polished metal, gold foil), and set on the Fleet's
own display stand: a black lacquered base with a brass rim and a numbered plate.
Original models drawn for Skychaser; no maker's product or logo.
"""

import math
from math import radians as rad
from studio import (cyl, box, sphere, torus, rod, text, group, join, enamel, metal, foil, banded, mat, hexc, bumped, panel_lines)

WHITE = '#eeebe3'
BLACK = '#121214'


def stand(no, name, base_r=0.62, height=0.55, plate=True):
    """The Fleet stand. Returns its parts and the height its rod reaches."""
    lacq = enamel(BLACK, 'stand-black', rough=0.25)
    brass = metal('#c9a04e', 'brass', rough=0.18)
    steel = metal('#d6d8db', 'steel', rough=0.12)
    parts = [
        cyl(base_r, 0.10, 0.0, lacq, bevel=0.018, name='base'),
        cyl(base_r * 1.005, 0.018, 0.055, brass, bevel=0.004, name='rim'),
        cyl(base_r * 0.72, 0.03, 0.10, lacq, bevel=0.01, name='step'),
        cyl(0.028, height, 0.13, steel, verts=32, bevel=0.003, name='rod'),
    ]
    if plate:
        ink = mat('engrave', (0.02, 0.016, 0.01), rough=0.5)
        p = box(0.46, 0.02, 0.075, loc=(0, -base_r * 0.86, 0.075), material=brass, bevel=0.004, rot=(rad(-18), 0, 0), name='plate')
        t1 = text('SKYCHASER FLEET', 0.026, (0, -base_r * 0.86 - 0.012, 0.087), ink, rot=(rad(72), 0, 0), extrude=0.0006)
        t2 = text(f'No. {no:02d}  {name.upper()}', 0.021, (0, -base_r * 0.86 - 0.016, 0.062), ink, rot=(rad(72), 0, 0), extrude=0.0006)
        parts += [p, t1, t2]
    return parts, 0.13 + height


def nozzle(r, h, z, m, x=0.0, y=0.0):
    """A rocket engine bell, hanging down from z."""
    return cyl(r, h, z - h, m, x=x, y=y, r2=r * 0.45, verts=32, bevel=0.002, name='bell')


def fins(n, r, z, h, depth, thick, m, sweep=0.0, offset=0.0):
    out = []
    for i in range(n):
        a = offset + i * 2 * math.pi / n
        b = box(depth, thick, h, loc=((r + depth / 2) * math.cos(a), (r + depth / 2) * math.sin(a), z + h / 2), material=m, bevel=0.003, rot=(0, sweep, a))
        out.append(b)
    return out


def slab(points, thickness, material, axis='Y', offset=0.0, name='slab', bevel=0.004):
    """A flat plate cut to a 2D outline. axis 'Y': points are (x, z), the plate lies across Y at `offset`.
    axis 'X': points are (y, z), the plate lies across X at `offset`."""
    import bpy, bmesh
    from studio import _finish
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = []
    for a, b in points:
        vs.append(bm.verts.new((a, offset, b) if axis == 'Y' else (offset, a, b)))
    f = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    shift = (0, thickness, 0) if axis == 'Y' else (thickness, 0, 0)
    bmesh.ops.translate(bm, vec=shift, verts=[e for e in ex['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    return _finish(o, material, bevel, smooth=False)


def shuttle():
    """The full launch stack: orange external tank, two boosters, the orbiter on the tank's back (facing the camera)."""
    parts = []
    w = enamel(WHITE, 'orb-white', 0.3)
    blk = enamel('#151517', 'tiles', 0.5)
    foam = bumped(mat('et-foam', hexc('#c4631f'), rough=0.62, coat=0.25), scale=60, strength=0.18)
    srb = panel_lines(enamel('#f1efe9', 'srb', 0.3), 0.16, 0.25, 0)
    # External tank.
    parts.append(cyl(0.143, 1.3, 0.0, panel_lines(foam, 0.2, 0.2, 0), verts=64, name='et'))
    parts.append(cyl(0.143, 0.18, 1.3, foam, r2=0.085, verts=64, name='et-ogive'))
    parts.append(cyl(0.085, 0.12, 1.48, foam, r2=0.012, verts=64, name='et-nose'))
    parts.append(cyl(0.012, 0.05, 1.6, metal('#bfc2c6', 'et-spike', 0.3), r2=0.002, verts=16))
    for z in (0.42, 0.98):
        parts.append(cyl(0.145, 0.012, z, mat('et-ring', hexc('#9d4d18'), rough=0.6), verts=64))
    # Solid rocket boosters.
    for s in (-1, 1):
        x = s * 0.218
        parts.append(cyl(0.085, 0.09, 0.0, enamel('#e7e4dc', 'skirt', 0.35), x=x, r2=0.063, verts=48, name='aft-skirt'))
        parts.append(cyl(0.063, 1.31, 0.09, srb, x=x, verts=48, name='srb'))
        for z in (0.38, 0.68, 0.98):
            parts.append(cyl(0.065, 0.014, z, metal('#b9bcc0', 'joint', 0.3), x=x, verts=48))
        parts.append(cyl(0.063, 0.1, 1.40, w, x=x, r2=0.05, verts=48))
        parts.append(cyl(0.05, 0.08, 1.50, w, x=x, r2=0.012, verts=48, name='srb-nose'))
        parts.append(nozzle(0.05, 0.08, 0.0, metal('#4a4b4e', 'srb-noz', 0.4), x))
        parts.append(rod((x * 0.7, 0, 1.2), (x * 0.4, 0, 1.2), 0.01, metal('#8d9095', 'strut', 0.3)))
    # The orbiter, belly on the tank, its back toward the camera (-Y).
    y0 = -0.255
    zb = 0.16
    fus = cyl(0.09, 0.98, zb, panel_lines(enamel(WHITE, 'orb-body', 0.3), 0.09, 0.25, 0), y=y0, verts=48, name='orb-fuselage')
    fus.scale = (1.0, 0.95, 1.0)
    parts.append(fus)
    parts.append(cyl(0.09, 0.16, zb + 0.98, w, y=y0, r2=0.055, verts=48, name='orb-nose'))
    parts.append(cyl(0.055, 0.06, zb + 1.14, blk, y=y0, r2=0.012, verts=48, name='orb-nose-cap'))
    for dx in (-0.03, 0.0, 0.03):
        parts.append(box(0.022, 0.01, 0.022, loc=(dx, y0 - 0.088, zb + 1.03), material=mat('win', (0.01, 0.01, 0.012), rough=0.05), bevel=0.002))
    # Payload bay door seams.
    seam = mat('seam', (0.05, 0.05, 0.055), rough=0.5)
    for dx in (-0.06, 0.0, 0.06):
        parts.append(box(0.004, 0.006, 0.6, loc=(dx, y0 - 0.088, zb + 0.6), material=seam, bevel=0.0))
    # Double-delta wings in one plate, black leading edges.
    half = [(0.06, 0.0), (0.42, 0.0), (0.42, 0.07), (0.19, 0.45), (0.11, 0.82), (0.06, 0.82)]
    for s in (-1, 1):
        pts = [(s * px, zb + pz) for px, pz in half]
        if s < 0:
            pts = pts[::-1]
        parts.append(slab(pts, 0.03, w, axis='Y', offset=y0 + 0.02, name='wing'))
        parts.append(rod((s * 0.42, y0 + 0.035, zb + 0.075), (s * 0.19, y0 + 0.035, zb + 0.45), 0.011, blk))
        parts.append(rod((s * 0.19, y0 + 0.035, zb + 0.45), (s * 0.11, y0 + 0.035, zb + 0.82), 0.011, blk))
    # Vertical fin, pointing at the camera; OMS pods; three main engines.
    fin = [(-0.08, 0.10), (-0.08, 0.42), (-0.33, 0.12), (-0.33, 0.02)]
    parts.append(slab([(y0 + a, zb + b) for a, b in fin], 0.022, w, axis='X', offset=-0.011, name='fin'))
    parts.append(box(0.024, 0.02, 0.2, loc=(0, y0 - 0.2, zb + 0.15), material=blk, bevel=0.004, rot=(rad(-50), 0, 0)))
    for s in (-1, 1):
        parts.append(cyl(0.034, 0.22, zb + 0.02, w, x=s * 0.055, y=y0 - 0.07, r2=0.02, verts=32, name='oms'))
    ssme = metal('#c9ccd0', 'ssme', 0.22)
    for x, y in ((0.0, y0 - 0.045), (-0.045, y0 + 0.025), (0.045, y0 + 0.025)):
        parts.append(nozzle(0.034, 0.1, zb, ssme, x, y))
    return parts


def lunar_rover():
    """Apollo's lunar roving vehicle: open tube chassis, wire-mesh wheels, folding seats, umbrella antenna."""
    parts = []
    alu = metal('#cdd1d6', 'lrv', 0.3)
    tube = metal('#b9bec4', 'lrv-tube', 0.25)
    dark = enamel('#2b2d30', 'lrv-dark', 0.5)
    gold = foil('lrv-gold', '#c9973a')
    # Chassis: floor panels and a tube frame.
    parts.append(box(1.0, 0.46, 0.025, loc=(0, 0, 0.3), material=bumped(metal('#aeb3b9', 'floor', 0.45), scale=60, strength=0.15), bevel=0.006))
    for y in (-0.23, 0.23):
        parts.append(rod((-0.56, y, 0.31), (0.56, y, 0.31), 0.014, tube))
    for x in (-0.56, -0.18, 0.18, 0.56):
        parts.append(rod((x, -0.23, 0.31), (x, 0.23, 0.31), 0.012, tube))
    for xs in (-1, 1):
        for y in (-0.23, 0.23):
            parts.append(rod((xs * 0.42, y, 0.31), (xs * 0.42, y + (0.09 if y > 0 else -0.09), 0.2), 0.012, tube))
    # Wheels: woven mesh with titanium chevrons, dark hubs, beige fenders.
    mesh_ = bumped(metal('#a6abb1', 'wire', 0.5), scale=140, strength=0.9, kind='voronoi')
    chev = metal('#d8c58f', 'chevron', 0.3)
    for x in (-0.42, 0.42):
        for y in (-0.34, 0.34):
            wh = cyl(0.165, 0.11, 0.0, mesh_, verts=64, rot=(rad(90), 0, 0), name='wheel')
            wh.location = (x, y, 0.165)
            parts.append(wh)
            for i in range(18):
                a = i * 2 * math.pi / 18
                parts.append(box(0.02, 0.112, 0.006, loc=(x + 0.167 * math.cos(a), y, 0.165 + 0.167 * math.sin(a)), material=chev, bevel=0.001, rot=(0, -a + math.pi / 2, 0)))
            hub = cyl(0.06, 0.12, 0.0, dark, verts=32, rot=(rad(90), 0, 0))
            hub.location = (x, y, 0.165)
            parts.append(hub)
            fender = enamel('#a9a497', 'fender', 0.45)
            parts.append(box(0.22, 0.13, 0.012, loc=(x, y, 0.355), material=fender, bevel=0.004))
            for s in (-1, 1):
                parts.append(box(0.12, 0.13, 0.012, loc=(x + s * 0.15, y, 0.33), material=fender, bevel=0.004, rot=(0, s * rad(28), 0)))
    # Folding seats: tube frames with blue-grey webbing.
    web = bumped(enamel('#4c5d74', 'webbing', 0.75), scale=90, strength=0.3)
    for y in (-0.12, 0.12):
        parts.append(box(0.17, 0.17, 0.02, loc=(0.0, y, 0.36), material=web, bevel=0.004))
        parts.append(box(0.02, 0.17, 0.17, loc=(-0.1, y, 0.45), material=web, bevel=0.004, rot=(0, rad(-12), 0)))
        for dy in (-0.085, 0.085):
            parts.append(rod((0.08, y + dy, 0.37), (-0.11, y + dy, 0.37), 0.007, tube))
            parts.append(rod((-0.11, y + dy, 0.37), (-0.13, y + dy, 0.54), 0.007, tube))
    # Console post, hand controller, battery covers in gold foil, tool pallet.
    parts.append(rod((0.3, 0, 0.32), (0.3, 0, 0.5), 0.012, tube))
    parts.append(box(0.06, 0.2, 0.12, loc=(0.31, 0, 0.55), material=dark, bevel=0.006, rot=(0, rad(-20), 0)))
    parts.append(rod((0.15, 0, 0.33), (0.15, 0, 0.43), 0.008, dark))
    parts.append(box(0.03, 0.08, 0.015, loc=(0.15, 0, 0.44), material=dark))
    parts.append(box(0.18, 0.36, 0.08, loc=(0.47, 0, 0.36), material=gold, bevel=0.01))
    parts.append(box(0.2, 0.4, 0.12, loc=(-0.47, 0, 0.38), material=bumped(metal('#9ca1a7', 'pallet', 0.4), scale=40, strength=0.2), bevel=0.01))
    # Umbrella high-gain antenna, low-gain helix, TV camera.
    parts.append(rod((0.45, 0.16, 0.42), (0.47, 0.18, 0.86), 0.008, tube))
    dish = cyl(0.17, 0.07, 0.0, metal('#e6e7e9', 'umbrella', 0.32), r2=0.012, verts=24, cap=False, name='hga')
    dish.location = (0.47, 0.18, 0.86)
    dish.rotation_euler = (rad(-20), rad(10), 0)
    parts.append(dish)
    for i in range(8):
        a = i * math.pi / 4
        parts.append(rod((0.47, 0.18, 0.89), (0.47 + 0.16 * math.cos(a), 0.18 + 0.16 * math.sin(a), 0.865), 0.003, tube))
    parts.append(rod((0.45, -0.17, 0.42), (0.45, -0.17, 0.7), 0.006, tube))
    parts.append(cyl(0.025, 0.12, 0.7, enamel('#e9e7e0', 'lga', 0.4), x=0.45, y=-0.17, verts=16))
    parts.append(rod((0.55, -0.06, 0.4), (0.56, -0.06, 0.55), 0.008, tube))
    parts.append(box(0.08, 0.06, 0.06, loc=(0.58, -0.06, 0.58), material=enamel('#e2e0d8', 'tv', 0.35), bevel=0.006))
    parts.append(cyl(0.018, 0.03, 0.0, mat('lens', (0.01, 0.01, 0.012), rough=0.05), verts=24, rot=(0, rad(90), 0)))
    parts[-1].location = (0.63, -0.06, 0.58)
    return parts


def mars_rover():
    """A six-wheeled Mars rover: rocker-bogie legs, camera mast, robotic arm, RTG power unit with fins."""
    parts = []
    white = panel_lines(enamel('#e9e7e0', 'rover-body', 0.35), 0.09, 0.25, 6)
    deck = bumped(metal('#b4b0a6', 'deck', 0.45), scale=30, strength=0.2)
    anod = metal('#6c7076', 'anod', 0.35)
    alu = metal('#c3c7cc', 'rover-alu', 0.3)
    dark = enamel('#232427', 'rover-dark', 0.45)
    lens = mat('lens', (0.01, 0.01, 0.012), rough=0.04, coat=1.0)
    parts.append(box(0.72, 0.5, 0.2, loc=(0, 0, 0.44), material=white, bevel=0.015, name='body'))
    parts.append(box(0.7, 0.48, 0.02, loc=(0, 0, 0.55), material=deck, bevel=0.004))
    for x, y, sx, sy in ((0.12, -0.1, 0.16, 0.12), (-0.08, 0.12, 0.2, 0.14), (0.2, 0.14, 0.1, 0.1)):
        parts.append(box(sx, sy, 0.05, loc=(x, y, 0.585), material=alu, bevel=0.006))
    # RTG power unit at the back, angled, with fins.
    # Built standing at the origin, fins radial, then tipped back into place.
    rtg = [cyl(0.075, 0.26, -0.13, anod, verts=32, name='rtg')]
    for i in range(8):
        a = i * math.pi / 4
        rtg.append(box(0.07, 0.006, 0.24, loc=(0.1 * math.cos(a), 0.1 * math.sin(a), 0), material=dark, bevel=0.001, rot=(0, 0, a)))
    rtg = join(rtg, 'rtg')
    rtg.rotation_euler = (0, rad(-62), 0)
    rtg.location = (-0.46, 0, 0.58)
    parts.append(rtg)
    # Mast and head.
    parts.append(rod((0.3, -0.18, 0.56), (0.3, -0.18, 1.02), 0.022, alu))
    parts.append(box(0.1, 0.22, 0.09, loc=(0.31, -0.18, 1.07), material=white, bevel=0.012, name='head'))
    for dy in (-0.06, 0.06):
        c = cyl(0.022, 0.02, 0.0, lens, verts=24, rot=(0, rad(90), 0)); c.location = (0.365, -0.18 + dy, 1.06); parts.append(c)
    c = cyl(0.03, 0.03, 0.0, lens, verts=32, rot=(0, rad(90), 0)); c.location = (0.37, -0.18, 1.1); parts.append(c)
    # High-gain antenna (hexagonal), UHF.
    parts.append(rod((-0.18, 0.18, 0.56), (-0.18, 0.18, 0.66), 0.015, alu))
    hga = cyl(0.11, 0.025, 0.0, metal('#d9dadc', 'hga', 0.25), verts=6); hga.location = (-0.18, 0.18, 0.68); hga.rotation_euler = (rad(25), rad(-10), 0); parts.append(hga)
    parts.append(cyl(0.03, 0.1, 0.56, alu, x=-0.05, y=-0.16, verts=16))
    # Robotic arm, folded at the front, with its tool turret.
    j = [(0.36, -0.16, 0.46), (0.5, -0.16, 0.44), (0.5, 0.12, 0.38), (0.44, 0.12, 0.3)]
    for a, b in zip(j, j[1:]):
        parts.append(rod(a, b, 0.018, alu))
        parts.append(sphere(0.026, b, dark, segs=16, rings=8))
    parts.append(cyl(0.06, 0.07, 0.22, dark, x=0.44, y=0.12, verts=24))
    for i in range(4):
        a = i * math.pi / 2
        parts.append(box(0.03, 0.03, 0.05, loc=(0.44 + 0.06 * math.cos(a), 0.12 + 0.06 * math.sin(a), 0.24), material=alu, bevel=0.004))
    # Six wheels with grousers, on rocker-bogie legs.
    wheel = metal('#b9bdc3', 'rover-wheel', 0.32)
    for x in (0.34, 0.0, -0.32):
        for s in (-1, 1):
            y = s * 0.36
            w_ = cyl(0.105, 0.09, 0.0, wheel, verts=48, rot=(rad(90), 0, 0), name='wheel'); w_.location = (x, y, 0.105); parts.append(w_)
            for i in range(16):
                a = i * 2 * math.pi / 16
                parts.append(box(0.012, 0.092, 0.01, loc=(x + 0.106 * math.cos(a), y, 0.105 + 0.106 * math.sin(a)), material=wheel, bevel=0.001, rot=(0, -a + math.pi / 2, 0)))
            hub = cyl(0.035, 0.095, 0.0, dark, verts=24, rot=(rad(90), 0, 0)); hub.location = (x, y, 0.105); parts.append(hub)
            parts.append(rod((x, y - s * 0.0, 0.105), (x, s * 0.3, 0.27), 0.014, anod))
    for s in (-1, 1):
        y = s * 0.3
        parts.append(rod((0.0, y, 0.42), (0.34, y, 0.27), 0.016, anod))
        parts.append(rod((0.0, y, 0.42), (-0.16, y, 0.3), 0.016, anod))
        parts.append(rod((0.0, y, 0.27), (-0.32, y, 0.27), 0.016, anod))
        parts.append(sphere(0.03, (0.0, y, 0.42), dark, segs=16, rings=8))
        parts.append(sphere(0.025, (-0.16, y, 0.3), dark, segs=16, rings=8))
    parts.append(rod((0.05, -0.3, 0.57), (0.05, 0.3, 0.57), 0.012, anod))
    return parts


# ─── The models. Each returns (parts, z of its own bottom) built standing at z = 0. ───

def saturn_v():
    w, k = hexc(WHITE), hexc(BLACK)
    R = 0.18
    # S-IC: white with the black roll pattern; S-II white with a black ring; S-IVB with black panels.
    sic_roll = panel_lines(banded('sic-roll', [w, k, w, k], angular=4, stops=[0.25, 0.5, 0.75]), 0.1, 0.3, 16)
    parts = []
    parts.append(cyl(R, 0.62, 0.0, sic_roll, name='S-IC-lower'))
    parts.append(cyl(R, 0.10, 0.62, enamel(WHITE, 'w1'), name='S-IC-top'))
    parts.append(cyl(R, 0.06, 0.72, enamel(BLACK, 'inter1'), name='interstage'))
    parts.append(cyl(R, 0.5, 0.78, panel_lines(enamel(WHITE, 'S-II'), 0.085, 0.3, 16), name='S-II'))
    parts.append(cyl(R, 0.04, 1.28, enamel(BLACK, 'b2'), name='S-II-band'))
    parts.append(cyl(R, 0.05, 1.32, enamel(WHITE, 'w2'), name='S-II-top'))
    parts.append(cyl(R, 0.06, 1.37, enamel(WHITE, 'w3'), r2=0.13, name='taper'))
    sivb = banded('sivb', [w, k, w], angular=2, stops=[0.25, 0.75])
    parts.append(cyl(0.13, 0.28, 1.43, sivb, name='S-IVB'))
    parts.append(cyl(0.13, 0.035, 1.71, enamel(BLACK, 'iu'), name='IU'))
    parts.append(cyl(0.13, 0.11, 1.745, metal('#c8ccd2', 'sla', 0.3), r2=0.12, name='SLA'))
    parts.append(cyl(0.12, 0.11, 1.855, metal('#e3e5e8', 'sm', 0.18), name='SM'))
    parts.append(cyl(0.12, 0.11, 1.965, metal('#ececee', 'cm', 0.12), r2=0.03, name='CM'))
    # Launch escape tower: a lattice reads as a thin red-black rod and rocket at this size.
    ink = enamel('#111113', 'stencil', rough=0.4)
    for i, ch in enumerate('USA'):
        parts.append(text(ch, 0.062, (0.0, -R - 0.002, 1.14 - i * 0.075), ink, extrude=0.0015))
    les = enamel('#9a2a22', 'les', rough=0.35)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        parts.append(rod((0.03 * math.cos(a), 0.03 * math.sin(a), 2.07), (0.012 * math.cos(a), 0.012 * math.sin(a), 2.17), 0.004, les))
    parts.append(cyl(0.018, 0.17, 2.17, les, verts=24, name='LES'))
    parts.append(cyl(0.018, 0.05, 2.34, les, r2=0.003, verts=24, name='LES-tip'))
    # Five F-1 engines and four fins with fairings.
    eng = metal('#3a3a3c', 'f1', 0.45)
    for x, y in [(0, 0), (0.1, 0.1), (-0.1, 0.1), (0.1, -0.1), (-0.1, -0.1)]:
        parts.append(nozzle(0.07, 0.13, 0.02, eng, x, y))
    fin = enamel(BLACK, 'fin')
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        parts.append(cyl(0.045, 0.2, 0.0, enamel(WHITE, 'fair'), x=(R + 0.01) * math.cos(a), y=(R + 0.01) * math.sin(a), r2=0.012, name='fairing'))
    parts += fins(4, R + 0.03, 0.0, 0.1, 0.07, 0.012, fin, offset=math.pi / 4)
    return parts


def apollo_csm():
    """Command and service module, docked nose to nose with the lunar module."""
    parts = []
    sm_m = metal('#e9eaec', 'sm', 0.16)
    parts.append(cyl(0.2, 0.5, 0.25, sm_m, name='SM'))
    parts.append(nozzle(0.12, 0.25, 0.25, metal('#8a8d92', 'sps', 0.35)))
    parts.append(cyl(0.2, 0.32, 0.75, metal('#f1f1f2', 'cm', 0.1), r2=0.04, name='CM'))
    parts.append(cyl(0.045, 0.06, 1.07, metal('#bfc2c6', 'probe', 0.25), name='probe'))
    # Radiator panels and the high-gain antenna.
    for a in (0, math.pi):
        parts.append(box(0.012, 0.16, 0.3, loc=(0.2 * math.cos(a), 0.2 * math.sin(a), 0.5), material=enamel('#f4f4f2', 'rad'), bevel=0.002))
    parts.append(rod((0.0, -0.2, 0.32), (0.0, -0.42, 0.2), 0.01, metal('#d5d7da', 'ant', 0.2)))
    for dx in (-0.04, 0.04):
        for dz in (-0.04, 0.04):
            parts.append(cyl(0.035, 0.03, 0.18 + dz, metal('#cfd2d6', 'hga', 0.2), x=dx, y=-0.44, rot=(rad(90), 0, 0)))
    # RCS quads.
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        parts.append(box(0.05, 0.05, 0.08, loc=(0.21 * math.cos(a), 0.21 * math.sin(a), 0.62), material=metal('#bdbfc3', 'rcs', 0.3)))
    return parts


def lunar_module():
    parts = []
    gold = foil('lm-gold', '#c9973a')
    black = enamel('#1d1c1b', 'lm-black', rough=0.5)
    alu = metal('#b8bcc2', 'lm-alu', 0.42)
    # Descent stage: an octagon in gold foil, with black panels.
    parts.append(cyl(0.34, 0.26, 0.28, gold, verts=8, bevel=0.01, name='descent'))
    parts.append(cyl(0.12, 0.08, 0.2, metal('#5b5a58', 'de', 0.4), r2=0.08, name='engine'))
    # Ascent stage: the faceted crew cabin in front, two triangular windows, the hatch below them,
    # the dark equipment bay behind, fuel tanks bulging at the sides, thruster quads at the corners.
    cabin_m = panel_lines(metal('#c2c6cc', 'lm-cabin', 0.34), 0.06, 0.25, 6)
    cab = [(-0.24, 0.56), (0.24, 0.56), (0.28, 0.70), (0.21, 0.86), (-0.21, 0.86), (-0.28, 0.70)]
    parts.append(slab(cab, 0.30, cabin_m, axis='Y', offset=-0.30, name='cabin', bevel=0.008))
    win = mat('lm-win', (0.01, 0.01, 0.012), rough=0.04, coat=1.0)
    for sx in (-1, 1):
        tri = [(sx * 0.04, 0.72), (sx * 0.17, 0.72), (sx * 0.04, 0.83)]
        if sx < 0:
            tri = tri[::-1]
        parts.append(slab(tri, 0.01, win, axis='Y', offset=-0.308, name='window', bevel=0.0))
    parts.append(box(0.13, 0.02, 0.13, loc=(0, -0.31, 0.63), material=enamel('#3b3d40', 'lm-hatch', 0.45), bevel=0.004))
    parts.append(box(0.42, 0.26, 0.26, loc=(0, 0.13, 0.69), material=bumped(enamel('#1c1c1e', 'lm-bay', 0.55), scale=30, strength=0.2), bevel=0.01))
    for sx in (-1, 1):
        t = cyl(0.075, 0.24, 0.0, metal('#d4d6d9', 'lm-tank', 0.28), verts=32, rot=(rad(90), 0, 0))
        t.location = (sx * 0.31, -0.02, 0.66)
        parts.append(t)
    parts.append(cyl(0.075, 0.07, 0.86, metal('#d0d3d6', 'lm-tunnel', 0.3), verts=32))
    parts.append(torus(0.075, 0.008, (0, 0, 0.93), metal('#e2e4e6', 'lm-ring', 0.2)))
    quad = metal('#9ea2a7', 'lm-rcs', 0.35)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * 0.27, sy * 0.17 - 0.06
            parts.append(rod((sx * 0.2, cy, 0.8), (cx, cy, 0.82), 0.008, quad))
            parts.append(box(0.05, 0.05, 0.05, loc=(cx, cy, 0.82), material=quad, bevel=0.004))
            for dx, dy, dz in ((sx, 0, 0), (0, 0, 1), (0, 0, -1)):
                n = cyl(0.012, 0.03, 0.0, metal('#5d5f62', 'lm-noz', 0.4), r2=0.006, verts=12)
                n.location = (cx + dx * 0.04, cy + dy * 0.04, 0.82 + dz * 0.04 - (0.015 if dz else 0))
                if dx:
                    n.rotation_euler = (0, rad(90) * dx, 0)
                elif dz < 0:
                    n.rotation_euler = (rad(180), 0, 0)
                parts.append(n)
    parts.append(rod((0.16, -0.2, 0.86), (0.2, -0.24, 1.0), 0.007, alu))
    dish = cyl(0.06, 0.03, 0.0, metal('#e6e7e9', 'lm-radar', 0.25), r2=0.01, verts=24, cap=False)
    dish.location = (0.2, -0.25, 1.0)
    dish.rotation_euler = (rad(-60), 0, 0)
    parts.append(dish)
    parts.append(rod((-0.14, 0.1, 0.86), (-0.2, 0.12, 1.08), 0.005, alu))
    # Four legs with footpads.
    for i in range(4):
        ang = math.pi / 4 + i * math.pi / 2
        top = (0.3 * math.cos(ang), 0.3 * math.sin(ang), 0.45)
        foot = (0.62 * math.cos(ang), 0.62 * math.sin(ang), 0.04)
        parts.append(rod(top, foot, 0.018, gold))
        parts.append(rod((0.3 * math.cos(ang), 0.3 * math.sin(ang), 0.3), foot, 0.008, alu))
        parts.append(cyl(0.07, 0.03, 0.02, alu, x=foot[0], y=foot[1], r2=0.05, name='pad'))
    parts.append(box(0.16, 0.24, 0.02, loc=(0, -0.48, 0.25), material=alu, rot=(rad(-55), 0, 0)))
    return parts


def voyager():
    parts = []
    dish = metal('#efefea', 'dish', 0.3)
    parts.append(cyl(0.55, 0.12, 0.95, dish, r2=0.1, verts=96, cap=True, name='dish'))
    parts.append(cyl(0.02, 0.22, 1.07, metal('#c9ccd0', 'feed', 0.3), name='feed'))
    for i in range(3):
        a = i * 2 * math.pi / 3
        parts.append(rod((0.45 * math.cos(a), 0.45 * math.sin(a), 1.06), (0, 0, 1.28), 0.004, metal('#c9ccd0', 'strut', 0.3)))
    bus = metal('#505358', 'bus', 0.35)
    parts.append(cyl(0.2, 0.16, 0.78, bus, verts=10, bevel=0.008, name='bus'))
    parts.append(cyl(0.16, 0.04, 0.74, foil('voy-gold', '#b88a35'), verts=10, name='bus-foil'))
    # The golden record, on the bus's side.
    parts.append(cyl(0.07, 0.008, 0.82, metal('#d9a43b', 'record', 0.12), y=-0.2, rot=(rad(90), 0, 0), name='record'))
    # Magnetometer boom (long, thin) and the RTG and science booms.
    parts.append(rod((0.12, 0.0, 0.84), (1.25, 0.0, 1.0), 0.007, metal('#9da2a8', 'boom', 0.3)))
    parts.append(rod((-0.15, 0.0, 0.82), (-0.75, 0.0, 0.72), 0.014, metal('#9da2a8', 'boom2', 0.3)))
    for d in (0.0, 0.1, 0.2):
        parts.append(cyl(0.06, 0.08, 0.68, metal('#4b4c4e', 'rtg', 0.45), x=-0.55 - d, rot=(0, rad(80), 0)))
    parts.append(rod((0.1, 0.1, 0.82), (0.55, 0.45, 0.65), 0.01, metal('#9da2a8', 'boom3', 0.3)))
    parts.append(box(0.14, 0.1, 0.1, loc=(0.58, 0.48, 0.64), material=foil('sci', '#b88a35')))
    return parts


def hubble():
    parts = []
    alu = metal('#d7dadf', 'hst', 0.28)
    alu.node_tree.nodes['Principled BSDF'].inputs['Anisotropic'].default_value = 0.5
    parts.append(cyl(0.22, 0.75, 0.0, alu, verts=48, name='tube'))
    parts.append(cyl(0.225, 0.04, 0.37, metal('#9ea3aa', 'ring', 0.3), name='ring'))
    parts.append(cyl(0.24, 0.38, -0.38, foil('hst-aft', '#b9bcc0'), verts=48, name='aft'))
    door = cyl(0.23, 0.02, 0.0, alu, verts=48, name='door')
    door.location = (0, 0.23, 0.78)
    door.rotation_euler = (rad(-60), 0, 0)
    parts.append(door)
    panel = mat('solar', hexc('#1d2a55'), metallic=0.3, rough=0.25, coat=1.0)
    for s in (-1, 1):
        parts.append(box(0.32, 0.012, 1.05, loc=(s * 0.48, 0, 0.12), material=panel, bevel=0.003))
        parts.append(rod((s * 0.24, 0, 0.12), (s * 0.32, 0, 0.12), 0.012, alu))
    parts.append(rod((0.0, -0.22, 0.1), (0.0, -0.5, 0.1), 0.008, alu))
    parts.append(cyl(0.08, 0.02, 0.1, metal('#e9eaec', 'hga', 0.25), y=-0.52, rot=(rad(90), 0, 0)))
    return parts


def iss():
    parts = []
    truss = metal('#c3c7cc', 'truss', 0.35)
    mod = metal('#e8e9eb', 'module', 0.22)
    panel = mat('iss-solar', hexc('#a86a2a'), metallic=0.6, rough=0.3, coat=1.0)
    parts.append(box(2.2, 0.08, 0.08, loc=(0, 0, 0.6), material=truss, bevel=0.004, name='truss'))
    for x in (-0.95, -0.7, 0.7, 0.95):
        for z in (1, -1):
            parts.append(box(0.18, 0.01, 0.62, loc=(x, 0, 0.6 + z * 0.36), material=panel, bevel=0.002))
    for x in (-0.3, 0.3):
        parts.append(box(0.14, 0.18, 0.006, loc=(x, 0.08, 0.6), material=enamel('#f0f0ee', 'radiator', 0.35)))
    # The modules run across the truss.
    parts.append(cyl(0.08, 0.7, 0.0, mod, y=-0.35, rot=(rad(90), 0, 0), name='lab'))
    parts[-1].location = (0, 0.35, 0.6)
    parts.append(cyl(0.07, 0.5, 0.0, mod, rot=(rad(90), 0, 0), name='russian'))
    parts[-1].location = (0, -0.05, 0.6)
    parts.append(sphere(0.085, loc=(0, -0.08, 0.6), material=mod))
    for x in (-0.18, 0.18):
        parts.append(box(0.24, 0.006, 0.1, loc=(x, -0.3, 0.6), material=mat('rus-solar', hexc('#1f2d5c'), metallic=0.3, rough=0.25, coat=1.0)))
    return parts


def falcon_9():
    parts = []
    w = enamel('#f3f2ee', 'f9-white', 0.28)
    blk = enamel('#141416', 'f9-black', 0.4)
    parts.append(cyl(0.12, 1.55, 0.0, panel_lines(enamel('#f3f2ee', 'f9-body', 0.28), 0.12, 0.25, 0), verts=48, name='first-stage'))
    ink = enamel('#1b1b1d', 'f9-ink', 0.4)
    for i, ch in enumerate('SKYCHASER'):
        parts.append(text(ch, 0.045, (0.0, -0.122, 1.25 - i * 0.055), ink, extrude=0.0015))
    parts.append(cyl(0.122, 0.14, 1.55, blk, verts=48, name='interstage'))
    parts.append(cyl(0.12, 0.42, 1.69, w, verts=48, name='second-stage'))
    # Dragon capsule on top: white with a black trunk band.
    parts.append(cyl(0.12, 0.08, 2.11, enamel('#151517', 'trunk', 0.5), verts=48))
    parts.append(cyl(0.12, 0.16, 2.19, w, r2=0.075, verts=48, name='dragon'))
    parts.append(cyl(0.075, 0.07, 2.35, w, r2=0.02, verts=48, name='nosecone'))
    for i in range(4):
        a = i * math.pi / 2
        parts.append(box(0.14, 0.012, 0.12, loc=(0.14 * math.cos(a), 0.14 * math.sin(a), 1.47), material=metal('#9a9da2', 'grid', 0.4), rot=(0, 0, a)))
        parts.append(rod((0.11 * math.cos(a), 0.11 * math.sin(a), 0.18), (0.26 * math.cos(a), 0.26 * math.sin(a), -0.02), 0.02, blk))
    for i in range(9):
        a = i * 2 * math.pi / 8
        r = 0 if i == 8 else 0.075
        parts.append(nozzle(0.032, 0.07, 0.0, metal('#3f4043', 'merlin', 0.4), r * math.cos(a), r * math.sin(a)))
    return parts


def artemis():
    parts = []
    orange = enamel('#c56a2a', 'sls-core', 0.55)
    orange = bumped(orange, scale=60, strength=0.15)
    w = enamel(WHITE, 'srb', 0.3)
    parts.append(cyl(0.17, 1.6, 0.0, orange, verts=48, name='core'))
    parts.append(cyl(0.17, 0.2, 1.6, enamel('#f0eee8', 'icps', 0.3), r2=0.12, name='adapter'))
    parts.append(cyl(0.12, 0.18, 1.8, enamel('#f0eee8', 'icps2', 0.3), name='icps'))
    parts.append(cyl(0.12, 0.14, 1.98, metal('#dfe1e4', 'orion-sm', 0.2), name='orion-sm'))
    parts.append(cyl(0.12, 0.12, 2.12, enamel('#f3f2ee', 'fairing', 0.3), r2=0.07, name='lav'))
    parts.append(cyl(0.07, 0.12, 2.24, enamel('#f3f2ee', 'lav2', 0.3), r2=0.02))
    parts.append(cyl(0.015, 0.12, 2.36, enamel('#9a2a22', 'abort', 0.35), r2=0.004, verts=16))
    for s in (-1, 1):
        parts.append(cyl(0.085, 1.65, -0.05, panel_lines(enamel(WHITE, f'srb{s}', 0.3), 0.2, 0.3, 0), x=s * 0.27, verts=40, name='booster'))
        parts.append(cyl(0.085, 0.16, 1.6, w, x=s * 0.27, r2=0.02, verts=40, name='booster-nose'))
        parts.append(cyl(0.085, 0.05, 0.55, enamel('#151517', 'srb-band', 0.4), x=s * 0.27, verts=40))
        parts.append(nozzle(0.07, 0.12, -0.05, metal('#4a4b4d', 'srb-noz', 0.45), s * 0.27, 0))
    for x in (-0.07, 0.07):
        for y in (-0.07, 0.07):
            parts.append(nozzle(0.05, 0.09, 0.0, metal('#3f4043', 'rs25', 0.4), x, y))
    return parts


def starliner():
    parts = []
    w = enamel('#eeeeea', 'cst-white', 0.3)
    parts.append(cyl(0.45, 0.32, 0.0, w, r2=0.22, verts=64, name='capsule'))
    parts.append(cyl(0.455, 0.06, 0.06, enamel('#1f4f9a', 'cst-blue', 0.3), r2=0.42, verts=64, name='band'))
    parts.append(cyl(0.22, 0.06, 0.32, metal('#c9ccd0', 'dock', 0.25), r2=0.16, verts=48))
    parts.append(cyl(0.46, 0.22, -0.22, enamel('#2a2c30', 'cst-sm', 0.45), verts=64, name='service'))
    panel = mat('cst-solar', hexc('#1c2a52'), metallic=0.3, rough=0.25, coat=1.0)
    parts.append(cyl(0.47, 0.012, -0.05, panel, verts=64))
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        parts.append(nozzle(0.05, 0.08, -0.22, metal('#45474a', 'cst-noz', 0.4), 0.3 * math.cos(a), 0.3 * math.sin(a)))
    for i in range(6):
        a = i * math.pi / 3
        parts.append(box(0.06, 0.03, 0.04, loc=(0.36 * math.cos(a), 0.36 * math.sin(a), 0.14), material=mat('cst-win', (0.02, 0.02, 0.025), rough=0.05), rot=(0, rad(35), a)))
    return parts


def webb():
    parts = []
    gold = mat('webb-gold', hexc('#f0c060'), metallic=1.0, rough=0.26)
    shield = mat('kapton', hexc('#c9b9d6'), metallic=0.85, rough=0.18, thin_film=420)
    # Five-layer sunshield: stacked diamonds, slightly apart.
    for i in range(5):
        s = box(1.6 - i * 0.06, 0.95 - i * 0.03, 0.006, loc=(0, 0, 0.06 + i * 0.035), material=shield, bevel=0.002, rot=(0, 0, rad(45)))
        s.scale = (1.0, 0.62, 1.0)
        parts.append(s)
    # The mirror: eighteen hexagons, tilted back on a black frame.
    from studio import cyl as c2
    frame = enamel('#18181a', 'webb-frame', 0.5)
    hexes = []
    r = 0.11
    pts = [(0, 0)]
    for ring in (1, 2):
        for k in range(6 * ring):
            side = k // ring
            t = k % ring
            a0, a1 = side * math.pi / 3, (side + 1) * math.pi / 3
            p0 = (ring * math.cos(a0), ring * math.sin(a0))
            p1 = (ring * math.cos(a1), ring * math.sin(a1))
            pts.append((p0[0] + (p1[0] - p0[0]) * t / ring, p0[1] + (p1[1] - p0[1]) * t / ring))
    for (u, v) in pts[1:19]:
        x, y = u * r * 1.735, v * r * 1.735
        h = c2(r * 0.985, 0.02, 0.0, gold, x=x, y=y, verts=6, bevel=0.004, rot=(0, 0, rad(30)), name='seg')
        hexes.append(h)
    mirror = join(hexes, 'mirror')
    mirror.rotation_euler = (rad(75), 0, 0)
    mirror.location = (0, 0.05, 0.78)
    parts.append(mirror)
    parts.append(cyl(0.05, 0.02, 0.0, frame, verts=24))
    parts[-1].location = (0, -0.05, 0.78)
    # Secondary mirror on three struts.
    sec = (0, -0.45, 0.88)
    for (u, v) in [(-0.3, 0.6), (0.3, 0.6), (0, 1.05)]:
        parts.append(rod((u * 0.5, 0.05 - 0.05, 0.6 + v * 0.3), sec, 0.008, frame))
    parts.append(cyl(0.035, 0.015, 0.0, gold, verts=6))
    parts[-1].location = sec
    parts.append(cyl(0.1, 0.5, 0.12, frame, verts=24))
    parts[-1].location = (0, 0.15, 0.25)
    return parts


MODELS = {
    'FLEET-SATURN-V': (1, 'Saturn V', saturn_v, {'upright': True}),
    'FLEET-APOLLO-CSM': (2, 'Apollo CSM', apollo_csm, {'upright': True, 'tilt': -12}),
    'FLEET-LUNAR-MODULE': (3, 'Lunar Module', lunar_module, {'upright': True, 'on_base': True}),
    'FLEET-LUNAR-ROVER': (4, 'Lunar Rover', lunar_rover, {'upright': True, 'on_base': True, 'turn': -30}),
    'FLEET-VOYAGER': (5, 'Voyager', voyager, {'upright': True, 'turn': 20}),
    'FLEET-SHUTTLE': (6, 'Space Shuttle', shuttle, {'upright': True, 'turn': -32}),
    'FLEET-HUBBLE': (7, 'Hubble', hubble, {'upright': True, 'tilt': -25, 'turn': 25}),
    'FLEET-ISS': (8, 'Space Station', iss, {'upright': True, 'turn': 15}),
    'FLEET-FALCON-9': (9, 'Falcon 9', falcon_9, {'upright': True}),
    'FLEET-ROVER': (10, 'Mars Rover', mars_rover, {'upright': True, 'on_base': True, 'turn': -28}),
    'FLEET-ARTEMIS': (11, 'Artemis SLS', artemis, {'upright': True}),
    'FLEET-STARLINER': (12, 'Starliner', starliner, {'upright': True, 'tilt': -15}),
    'FLEET-WEBB': (13, 'James Webb', webb, {'upright': True, 'turn': 25}),
}
