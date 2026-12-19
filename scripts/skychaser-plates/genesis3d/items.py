"""
Genesis items: stones and meteorites, die-cast planets and space vintage, each
built from solids and procedural materials and photographed in the studio.
compose(designation) -> (roots, accent colour).
"""

import math
import os
import random
from math import radians as rad

import bpy
from mathutils import Vector

from studio import (cyl, box, sphere, torus, rod, text, group, join, enamel, metal, foil, mat, hexc, bumped, image_mat, _finish)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
PLANETS = os.path.join(ROOT, 'public', 'solar-system', 'planets')


# ─── Shader building blocks ───────────────────────────────────────────────────

def _nodes(m):
    nt = m.node_tree
    return nt, nt.nodes['Principled BSDF']


def _coord(nt, scale=1.0, kind='Object'):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs[kind], mp.inputs['Vector'])
    return mp.outputs[0]


def _ramp(nt, stops, src, interp='LINEAR'):
    r = nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.interpolation = interp
    els = r.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], (*stops[0][1], 1)
    els[1].position, els[1].color = stops[-1][0], (*stops[-1][1], 1)
    for pos, col in stops[1:-1]:
        e = els.new(pos)
        e.color = (*col, 1)
    nt.links.new(src, r.inputs['Fac'])
    return r


def noise_colour(m, stops, scale=3.0, detail=8.0, distortion=0.0, coord_scale=1.0, bump=0.0, bump_scale=None, rough_var=None):
    """Mottled colour from noise: most stones."""
    nt, b = _nodes(m)
    v = _coord(nt, coord_scale)
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Distortion'].default_value = distortion
    nt.links.new(v, n.inputs['Vector'])
    r = _ramp(nt, [(p, hexc(c)) for p, c in stops], n.outputs['Fac'])
    nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    if bump:
        n2 = nt.nodes.new('ShaderNodeTexNoise')
        n2.inputs['Scale'].default_value = bump_scale or scale * 8
        n2.inputs['Detail'].default_value = 10
        nt.links.new(v, n2.inputs['Vector'])
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        nt.links.new(n2.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    if rough_var:
        rr = _ramp(nt, [(0.3, (rough_var[0],) * 3), (0.7, (rough_var[1],) * 3)], n.outputs['Fac'])
        nt.links.new(rr.outputs['Color'], b.inputs['Roughness'])
    return m


def bands(m, stops, scale=4.0, distortion=4.0, kind='RINGS', axis='Z', detail=4.0):
    """Banded colour (malachite, tiger's eye, agate-like layers)."""
    nt, b = _nodes(m)
    v = _coord(nt, 1.0)
    w = nt.nodes.new('ShaderNodeTexWave')
    w.wave_type = kind
    if kind == 'BANDS':
        w.bands_direction = axis
    else:
        w.rings_direction = 'SPHERICAL'
    w.inputs['Scale'].default_value = scale
    w.inputs['Distortion'].default_value = distortion
    w.inputs['Detail'].default_value = detail
    nt.links.new(v, w.inputs['Vector'])
    r = _ramp(nt, [(p, hexc(c)) for p, c in stops], w.outputs['Fac'])
    nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    return m


def flecks(m, base, fleck, scale=30.0, threshold=0.06, fleck_metal=True, base_stops=None, noise_scale=4.0):
    """A ground colour with bright metallic flecks (lapis with pyrite, chondrite with metal grains)."""
    nt, b = _nodes(m)
    v = _coord(nt, 1.0)
    vo = nt.nodes.new('ShaderNodeTexVoronoi')
    vo.feature = 'DISTANCE_TO_EDGE' if False else 'F1'
    vo.inputs['Scale'].default_value = scale
    nt.links.new(v, vo.inputs['Vector'])
    th = nt.nodes.new('ShaderNodeMath'); th.operation = 'LESS_THAN'; th.inputs[1].default_value = threshold
    nt.links.new(vo.outputs['Distance'], th.inputs[0])
    if base_stops:
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = noise_scale; n.inputs['Detail'].default_value = 8
        nt.links.new(v, n.inputs['Vector'])
        basec = _ramp(nt, [(p, hexc(c)) for p, c in base_stops], n.outputs['Fac']).outputs['Color']
    else:
        rgb = nt.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*hexc(base), 1)
        basec = rgb.outputs[0]
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(th.outputs[0], mix.inputs['Factor'])
    nt.links.new(basec, mix.inputs['A'])
    mix.inputs['B'].default_value = (*hexc(fleck), 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    if fleck_metal:
        nt.links.new(th.outputs[0], b.inputs['Metallic'])
    return m


def cells(m, matrix, cell, scale=6.0, edge=0.08, cell_transmission=0.0, cell_rough=0.15):
    """Olivine crystals set in metal (pallasite), or chondrules in a stony matrix."""
    nt, b = _nodes(m)
    v = _coord(nt, 1.0)
    vo = nt.nodes.new('ShaderNodeTexVoronoi')
    vo.feature = 'DISTANCE_TO_EDGE'
    vo.inputs['Scale'].default_value = scale
    nt.links.new(v, vo.inputs['Vector'])
    th = nt.nodes.new('ShaderNodeMath'); th.operation = 'GREATER_THAN'; th.inputs[1].default_value = edge
    nt.links.new(vo.outputs['Distance'], th.inputs[0])
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 14; n.inputs['Detail'].default_value = 6
    nt.links.new(v, n.inputs['Vector'])
    cc = _ramp(nt, [(0.3, hexc(cell[0])), (0.7, hexc(cell[1]))], n.outputs['Fac'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(th.outputs[0], mix.inputs['Factor'])
    mix.inputs['A'].default_value = (*hexc(matrix), 1)
    nt.links.new(cc.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    nt.links.new(th.outputs[0], inv.inputs[1])
    nt.links.new(inv.outputs[0], b.inputs['Metallic'])
    if cell_transmission:
        tm = nt.nodes.new('ShaderNodeMath'); tm.operation = 'MULTIPLY'; tm.inputs[1].default_value = cell_transmission
        nt.links.new(th.outputs[0], tm.inputs[0])
        nt.links.new(tm.outputs[0], b.inputs['Transmission Weight'])
    return m


def widmanstatten(m, scale=6.0):
    """The etched crossing bands of an iron meteorite's cut face."""
    nt, b = _nodes(m)
    v = _coord(nt, 1.0)
    acc = None
    for ang in (0, 60, 120):
        rot = nt.nodes.new('ShaderNodeVectorRotate'); rot.rotation_type = 'Z_AXIS'; rot.inputs['Angle'].default_value = rad(ang)
        nt.links.new(v, rot.inputs['Vector'])
        w = nt.nodes.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'X'
        w.inputs['Scale'].default_value = scale; w.inputs['Distortion'].default_value = 3.5; w.inputs['Detail'].default_value = 3
        nt.links.new(rot.outputs[0], w.inputs['Vector'])
        if acc is None:
            acc = w.outputs['Fac']
        else:
            mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'
            nt.links.new(acc, mx.inputs[0]); nt.links.new(w.outputs['Fac'], mx.inputs[1]); acc = mx.outputs[0]
    r = _ramp(nt, [(0.55, hexc('#8d9196')), (0.8, hexc('#d9dcdf'))], acc)
    nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    rr = _ramp(nt, [(0.55, (0.45,) * 3), (0.8, (0.12,) * 3)], acc)
    nt.links.new(rr.outputs['Color'], b.inputs['Roughness'])
    return m


# ─── Geometry ─────────────────────────────────────────────────────────────────

def displaced(obj, strength, scale, kind='CLOUDS', seed=0, depth=3):
    tex = bpy.data.textures.new(f'disp{seed}', kind)
    if kind == 'CLOUDS':
        tex.noise_scale = scale
        tex.noise_depth = depth
    elif kind == 'VORONOI':
        tex.noise_scale = scale
        tex.distance_metric = 'DISTANCE'
    mod = obj.modifiers.new('disp', 'DISPLACE')
    mod.texture = tex
    mod.strength = strength
    mod.texture_coords = 'OBJECT'
    empty = bpy.data.objects.new(f'dispo{seed}', None)
    bpy.context.collection.objects.link(empty)
    empty.location = (seed * 3.1, seed * 1.7, seed * 2.3)
    mod.texture_coords_object = empty
    return obj


def rock(material, size=(1, 0.8, 0.65), seed=1, lumpy=0.35, scale=0.9, fine=0.04, sub=5, kind='CLOUDS', name='rock'):
    """An irregular stone: a subdivided icosphere, pushed in and out by noise."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=0.5)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    displaced(o, lumpy, scale, kind, seed)
    if fine:
        displaced(o, fine, 0.12, 'CLOUDS', seed + 50, depth=6)
    o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def tumbled(material, size=(1, 0.78, 0.55), seed=1):
    """A polished, tumbled stone: rounded, with gentle lumps and a softer gloss."""
    b = material.node_tree.nodes['Principled BSDF']
    b.inputs['Coat Roughness'].default_value = 0.14
    b.inputs['Roughness'].default_value = max(b.inputs['Roughness'].default_value, 0.26)
    random.seed(seed)
    sz = (size[0] * random.uniform(0.9, 1.1), size[1] * random.uniform(0.85, 1.1), size[2] * random.uniform(0.85, 1.2))
    return rock(material, sz, seed, lumpy=0.24, scale=1.1, fine=0.0, sub=5)


def crystal(material, r=0.25, h=1.0, tip=0.35, sides=6, loc=(0, 0, 0), tilt=(0, 0), turn=0, bevel=0.006, name='crystal'):
    """A prism with a pointed termination, standing from its base."""
    body = cyl(r, h, 0, material, verts=sides, bevel=bevel, name=name)
    point = cyl(r, tip, h, material, verts=sides, r2=0.0, bevel=bevel, name=name + '-tip')
    c = join([body, point], name)
    for p in c.data.polygons:
        p.use_smooth = False
    c.location = loc
    c.rotation_euler = (rad(tilt[0]), rad(tilt[1]), rad(turn))
    return c


def gem(material, r=0.5, name='gem'):
    """A round brilliant: a table, a crown and a pointed pavilion, faceted flat."""
    crown = cyl(r, r * 0.32, 0.0, material, verts=16, r2=r * 0.56, bevel=0, name='crown')
    pav = cyl(r * 0.001, r * 0.86, -r * 0.86, material, verts=16, r2=r, bevel=0, name='pavilion')
    girdle = cyl(r, r * 0.04, -0.02 * r, material, verts=32, bevel=0, name='girdle')
    g = join([crown, pav, girdle], name)
    for p in g.data.polygons:
        p.use_smooth = False
    return g


def cabochon(material, r=0.5, h=0.32, oval=0.78, name='cab'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1)
    o = bpy.context.active_object
    o.name = name
    o.scale = (r, r * oval, h)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for v in o.data.vertices:
        if v.co.z < 0:
            v.co.z *= 0.15
    o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def slice_(material, r=0.7, t=0.05, seed=3, crust=None, name='slice'):
    """A thin cut slice with an irregular outline, standing upright, face to the camera."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=r, depth=t)
    o = bpy.context.active_object
    o.name = name
    random.seed(seed)
    ph = [random.uniform(0, 6.28) for _ in range(4)]
    for v in o.data.vertices:
        a = math.atan2(v.co.y, v.co.x)
        k = 1 + 0.14 * math.sin(2 * a + ph[0]) + 0.08 * math.sin(3 * a + ph[1]) + 0.05 * math.sin(5 * a + ph[2])
        v.co.x *= k * 1.15
        v.co.y *= k * 0.85
    o.data.materials.append(material)
    if crust:
        o.data.materials.append(crust)
        for p in o.data.polygons:
            if abs(p.normal.z) < 0.5:
                p.material_index = 1
    o.rotation_euler = (rad(82), 0, rad(-8))
    bev = o.modifiers.new('b', 'BEVEL'); bev.width = 0.006; bev.segments = 2
    return o


def acrylic_stand(w=0.5, h=0.18):
    """A small black stand a slice or a pin leans in."""
    blk = enamel('#0c0c0d', 'stand', 0.2)
    return [box(w, 0.32, 0.04, loc=(0, 0.02, 0.02), material=blk, bevel=0.008),
            box(w * 0.9, 0.03, h, loc=(0, 0.12, h / 2 + 0.03), material=blk, bevel=0.006, rot=(rad(-12), 0, 0))]


# ─── Stones and meteorites ────────────────────────────────────────────────────

def crust_mat(name='crust', color='#1d1a17'):
    m = mat(name, hexc(color), rough=0.75)
    return noise_colour(m, [(0.3, '#16120f'), (0.6, color), (0.8, '#3a2c22')], scale=8, bump=0.6, bump_scale=60)


def iron_mat(name='iron', rust=0.25):
    m = mat(name, hexc('#5a5c5e'), metallic=0.85, rough=0.55)
    return noise_colour(m, [(0.25, '#232221'), (0.5, '#3d3c3b'), (0.7, '#5a3a24' if rust > 0.2 else '#45474a'), (0.92, '#6a6c6f')],
                        scale=5, bump=0.5, bump_scale=70, rough_var=(0.35, 0.75))


def stone(d):
    glass = lambda name, col, rough=0.08, tr=1.0: mat(name, hexc(col), transmission=tr, rough=rough, ior=1.52)
    T = {
        'CAUCASUS-OBSIDIAN': lambda: [rock(mat('obs', hexc('#0b0b0c'), rough=0.04, coat=0.6), (1.1, 0.8, 0.62), 4, lumpy=0.45, scale=0.7, fine=0.0, kind='VORONOI')],
        'HEMATITE': lambda: [_botryoid()],
        'BLACK-TOURMALINE': lambda: _cluster(bumped(mat('schorl', hexc('#0c0c0e'), rough=0.12, coat=0.5), scale=120, strength=0.35), sides=9, n=3, r=0.18),
        'CARNELIAN': lambda: [tumbled(noise_colour(mat('carn', hexc('#c24a1c'), rough=0.12, transmission=0.35, subsurface=0.4, coat=1.0), [(0.2, '#8a2a0f'), (0.6, '#d0581f'), (0.9, '#e88a45')], scale=2.5), seed=2)],
        'LAPIS-NIGHT-SKY': lambda: [tumbled(flecks(mat('lapis', hexc('#1f3c9a'), rough=0.16, coat=1.0), '#1f3c9a', '#f2cf63', scale=45, threshold=0.13, fleck_metal=False, base_stops=[(0.2, '#0f2266'), (0.55, '#1d3fa6'), (0.8, '#3a5cc0'), (0.95, '#c8cfe0')]), seed=6)],
        'PYRITE-CUBE': lambda: _cubes(),
        'RHODONITE': lambda: [tumbled(_veined(mat('rhod', hexc('#d87b86'), rough=0.18, coat=1.0), '#c9606e', '#f0a8b0', '#1a1414'), seed=8)],
        'ROSE-QUARTZ': lambda: [rock(noise_colour(mat('rose', hexc('#f2b6c0'), rough=0.2, transmission=0.6, subsurface=0.3, coat=1.0), [(0.3, '#e9a4b2'), (0.7, '#f7cfd6')], scale=2), (1.1, 0.85, 0.7), 9, lumpy=0.2, scale=1.1, fine=0.0)],
        'STARDUST-VIAL': lambda: _vial(),
        'TIGERS-EYE': lambda: [tumbled(_aniso(bands(mat('tiger', hexc('#b07a2a'), rough=0.18, coat=1.0, aniso=0.9), [(0.1, '#3a2008'), (0.45, '#9a6620'), (0.6, '#d29a3c'), (0.9, '#5a3510')], scale=1.6, distortion=7.0, kind='BANDS', axis='X', detail=6)), seed=10)],
        'FLUORITE': lambda: [_octa(mat('fluor', hexc('#7f5bd0'), transmission=0.9, rough=0.05, ior=1.43))],
        'GARNET': lambda: [_dodeca(mat('garnet', hexc('#7a0f22'), transmission=0.85, rough=0.06, ior=1.8))],
        'LABRADORITE': lambda: [tumbled(noise_colour(mat('labra', hexc('#3c4248'), rough=0.12, coat=1.0, thin_film=520), [(0.3, '#2c3238'), (0.6, '#4b5560'), (0.8, '#2f6d8a')], scale=2.0, distortion=1.5), seed=12)],
        'MALACHITE': lambda: [tumbled(bands(mat('mal', hexc('#1f8a5a'), rough=0.14, coat=1.0), [(0.0, '#0b4a2c'), (0.35, '#178a55'), (0.6, '#3fc08a'), (0.9, '#0d5a36')], scale=6, distortion=3.0), seed=13)],
        'TEKTITE': lambda: [_drop(mat('tek', hexc('#0e0d0c'), rough=0.25, coat=0.3))],
        'CAMPO-SHARD': lambda: [rock(iron_mat('campo'), (0.9, 0.6, 0.5), 15, lumpy=0.5, scale=0.6, fine=0.05, kind='VORONOI')],
        'SAHARA-CHONDRITE': lambda: [rock(crust_mat('sahara', '#4a3526'), (1.0, 0.8, 0.6), 16, lumpy=0.3, scale=0.8)],
        'BLUE-TOPAZ': lambda: [_gem_on_floor(mat('topaz', hexc('#a6dcf6'), transmission=1.0, rough=0.0, ior=1.62))],
        'ALETAI': lambda: [_cut_iron(17)],
        'BLACK-STAR-DIOPSIDE': lambda: [cabochon(_aniso(mat('diop', hexc('#0d0d0f'), rough=0.18, coat=1.0, aniso=0.95)), r=0.6, h=0.42)],
        'CHELYABINSK': lambda: [_two_tone(17, '#141210', '#8d8a85')],
        'ETHIOPIAN-OPAL': lambda: [cabochon(_opal(), r=0.6, h=0.38)],
        'PERIDOT': lambda: [_gem_on_floor(mat('peridot', hexc('#8fc22a'), transmission=1.0, rough=0.0, ior=1.67))],
        'AGOUDAL': lambda: [rock(iron_mat('agoudal', 0.4), (1.0, 0.75, 0.55), 19, lumpy=0.4, scale=0.8, kind='VORONOI')],
        'LIBYAN-GLASS': lambda: [rock(noise_colour(mat('lib', hexc('#d9b84a'), transmission=0.8, rough=0.4, ior=1.46), [(0.3, '#c9a43a'), (0.7, '#e6cc6a')], scale=2), (1.05, 0.8, 0.75), 20, lumpy=0.4, scale=0.7, fine=0.03)],
        'TANZANITE': lambda: [_gem_on_floor(mat('tanz', hexc('#4a3fd0'), transmission=1.0, rough=0.0, ior=1.69))],
        'DARWIN-GLASS': lambda: [rock(noise_colour(mat('darwin', hexc('#5d7f45'), transmission=0.7, rough=0.3, ior=1.48), [(0.3, '#3d5a2e'), (0.7, '#8aa865')], scale=3), (1.2, 0.5, 0.55), 21, lumpy=0.6, scale=0.5, fine=0.03)],
        'SIKHOTE-SHRAPNEL': lambda: [rock(iron_mat('shrap', 0.3), (1.2, 0.55, 0.6), 22, lumpy=0.85, scale=0.45, fine=0.06, kind='VORONOI')],
        'CHONDRITE-SLICE': lambda: [slice_(flecks(mat('chslice', hexc('#8e8576'), rough=0.5, coat=0.1), '#8e8576', '#d8dadc', scale=30, threshold=0.07, base_stops=[(0.2, '#2e2a22'), (0.42, '#544c3e'), (0.58, '#7a705e'), (0.75, '#3c362c')], noise_scale=10), r=0.6, crust=crust_mat('chcrust'))],
        'AQUAMARINE': lambda: _cluster(mat('aqua', hexc('#8fd6ea'), transmission=0.95, rough=0.04, ior=1.58), sides=6, n=1, r=0.26, h=1.05),
        'NWA-EUCRITE': lambda: [_two_tone(23, '#151311', '#b8b1a3')],
        'SEYMCHAN': lambda: [slice_(cells(mat('seym', hexc('#c9cdd2'), rough=0.3, metallic=1.0), '#d6d9dc', ('#5a4a0a', '#a88a22'), scale=5, edge=0.1, cell_transmission=0.7), r=0.62, crust=iron_mat('seymc'))],
        'SIKHOTE-INDIVIDUAL': lambda: [rock(iron_mat('sikind', 0.1), (1.05, 0.8, 0.7), 25, lumpy=0.18, scale=0.5, fine=0.02, kind='VORONOI')],
        'MARTIAN-METEORITE': lambda: [_two_tone(26, '#16130f', '#5c6a52')],
        'BRENHAM': lambda: [slice_(cells(mat('bren', hexc('#c3c6ca'), rough=0.3, metallic=1.0), '#d0d3d6', ('#6a4808', '#b07a1a'), scale=4, edge=0.09, cell_transmission=0.7), r=0.7, crust=iron_mat('brenc', 0.4))],
    }
    return T[d]()


def _aniso(m):
    return m


def _veined(m, base, light, vein):
    nt, b = _nodes(m)
    v = _coord(nt, 1.0)
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 2.5; n.inputs['Detail'].default_value = 10; n.inputs['Distortion'].default_value = 2
    nt.links.new(v, n.inputs['Vector'])
    r = _ramp(nt, [(0.0, hexc(base)), (0.47, hexc(light)), (0.49, hexc(vein)), (0.51, hexc(vein)), (0.53, hexc(base)), (1.0, hexc(light))], n.outputs['Fac'])
    nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    return m


def _opal():
    m = mat('opal', hexc('#f2d9b0'), rough=0.08, coat=1.0, subsurface=0.3, thin_film=700)
    nt, b = _nodes(m)
    v = _coord(nt, 1.0)
    vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 7
    nt.links.new(v, vo.inputs['Vector'])
    r = _ramp(nt, [(0.0, hexc('#f0c070')), (0.25, hexc('#e86a3a')), (0.5, hexc('#5ad07a')), (0.75, hexc('#4a8ae8')), (1.0, hexc('#f2e4c4'))], vo.outputs['Color'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['Factor'].default_value = 0.7
    mix.inputs['A'].default_value = (*hexc('#f2dcb6'), 1)
    nt.links.new(r.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    nt.links.new(r.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 0.35
    return m


def _botryoid():
    m = mat('hem', hexc('#5a5d62'), metallic=0.9, rough=0.18)
    parts = []
    random.seed(5)
    for i in range(26):
        x, y = random.uniform(-0.5, 0.5), random.uniform(-0.35, 0.35)
        r = random.uniform(0.14, 0.26)
        parts.append(sphere(r, (x, y, 0.15 + random.uniform(0, 0.15)), m, segs=32, rings=16))
    parts.append(rock(m, (1.3, 0.95, 0.4), 5, lumpy=0.15, scale=1.0, fine=0.0))
    return join(parts, 'hematite')


def _cluster(m, sides=6, n=4, r=0.2, h=0.9):
    random.seed(7)
    parts = [crystal(m, r, h, r * 1.4, sides, name='c0')]
    for i in range(1, n):
        a = i * 2 * math.pi / max(n - 1, 1)
        parts.append(crystal(m, r * random.uniform(0.55, 0.8), h * random.uniform(0.5, 0.75), r * 1.1, sides,
                             loc=(0.28 * math.cos(a), 0.28 * math.sin(a), 0), tilt=(random.uniform(-25, 25), random.uniform(-25, 25)), name=f'c{i}'))
    return parts


def _cubes():
    m = mat('pyrite', hexc('#cfa94a'), metallic=1.0, rough=0.16)
    m = bumped(m, scale=4, strength=0.08)
    parts = [box(0.8, 0.8, 0.8, loc=(0, 0, 0.4), material=m, bevel=0.01, rot=(0, 0, rad(30)))]
    parts.append(box(0.42, 0.42, 0.42, loc=(0.5, -0.3, 0.21), material=m, bevel=0.008, rot=(0, 0, rad(10))))
    parts.append(box(0.3, 0.3, 0.3, loc=(-0.48, -0.25, 0.15), material=m, bevel=0.006, rot=(0, 0, rad(55))))
    return parts


def _octa(m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=4, ring_count=2, radius=0.6, location=(0, 0, 0.6))
    o = bpy.context.active_object
    o.rotation_euler = (rad(10), rad(-15), rad(20))
    return _finish(o, m, 0.01, smooth=False)


def _dodeca(m):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.55, location=(0, 0, 0.55))
    o = bpy.context.active_object
    o.rotation_euler = (rad(15), rad(25), 0)
    return _finish(o, m, 0.01, smooth=False)


def _drop(m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.5, location=(0, 0, 0.35))
    o = bpy.context.active_object
    for v in o.data.vertices:
        k = 1 - 0.45 * max(0, v.co.x) * 2
        v.co.y *= 0.62 * k + 0.1
        v.co.z *= 0.62 * k + 0.1
        v.co.x *= 1.5
    displaced(o, 0.05, 0.2, 'CLOUDS', 14)
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    o.rotation_euler = (0, 0, rad(25))
    return o


def _gem_on_floor(m):
    g = gem(m, 0.55)
    g.rotation_euler = (rad(55), 0, rad(10))
    g.location = (0, 0, 0.55)
    return g


def _cut(rock_obj, inside, depth=0.32):
    """Saws a face off a rock, facing the camera: the new face takes the inside material."""
    bpy.ops.mesh.primitive_cube_add(size=2, location=(0, -1.0 - depth + 0.5 * 0, 0))
    cutter = bpy.context.active_object
    cutter.location = (0, -(1.0 + (0.5 * rock_obj.dimensions.y) - depth), rock_obj.location.z)
    cutter.rotation_euler = (rad(-10), 0, rad(-32))
    cutter.data.materials.append(inside)
    mod = rock_obj.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.object = cutter
    mod.material_mode = 'TRANSFER'
    cutter.hide_render = True
    cutter.hide_viewport = True
    return rock_obj


def _cut_iron(seed):
    """An iron with one face cut, polished and etched."""
    r = rock(iron_mat(f'iron{seed}'), (1.1, 0.7, 0.8), seed, lumpy=0.35, scale=0.7, kind='VORONOI')
    return _cut(r, widmanstatten(mat('etched', hexc('#b5b8bb'), metallic=1.0, rough=0.25), 16), 0.1)


def _two_tone(seed, crust, inside):
    """A stony meteorite: fusion crust all round, one face cut to show the light stone inside."""
    r = rock(crust_mat(f'crust{seed}', crust), (1.0, 0.78, 0.7), seed, lumpy=0.3, scale=0.8)
    dark = '#%02x%02x%02x' % tuple(int(int(inside[i:i + 2], 16) * 0.55) for i in (1, 3, 5))
    face = flecks(mat(f'in{seed}', hexc(dark), rough=0.5, coat=0.0), dark, '#f0f1f2', scale=22, threshold=0.1,
                  base_stops=[(0.2, '#1e1c19'), (0.42, dark), (0.58, '#5e594f'), (0.72, dark), (0.88, '#24221e')], noise_scale=11)
    return _cut(r, face, 0.1)


def _vial():
    glass = mat('vial', (0.95, 0.97, 1.0), transmission=1.0, rough=0.02, ior=1.5)
    cork = noise_colour(mat('cork', hexc('#a57a4a'), rough=0.85), [(0.3, '#8a6238'), (0.7, '#c39a64')], scale=40, bump=0.4)
    parts = [cyl(0.22, 0.9, 0.0, glass, verts=48, bevel=0.02, name='glass'),
             cyl(0.18, 0.22, 0.86, cork, verts=32, bevel=0.01, name='cork')]
    grains = mat('grain', hexc('#4a3c30'), rough=0.6)
    random.seed(11)
    for i in range(70):
        a, rr = random.uniform(0, 6.28), random.uniform(0, 0.16)
        parts.append(sphere(random.uniform(0.018, 0.04), (rr * math.cos(a), rr * math.sin(a), 0.04 + random.uniform(0, 0.28)), grains, segs=8, rings=6))
    v = group(parts, 'vial')
    v.rotation_euler = (0, rad(-8), 0)
    return v


# ─── Die-cast planets ─────────────────────────────────────────────────────────

def planet_stand(top=1.25):
    blk = enamel('#0d0d0e', 'pstand', 0.25)
    brass = metal('#c9a04e', 'pbrass', 0.2)
    return [cyl(0.5, 0.09, 0.0, blk, bevel=0.015), cyl(0.505, 0.016, 0.05, brass, bevel=0.003),
            cyl(0.035, top - 0.09, 0.09, brass, verts=32, bevel=0.003)]


def planet(name, r=0.62, ring=None, tilt=20):
    tex = os.path.join(PLANETS, f'{name}.jpg')
    m = image_mat(name, tex, metallic=0.35, rough=0.32)
    s = sphere(r, (0, 0, 0), m, segs=128, rings=64, name=name)
    s.rotation_euler = (rad(tilt), 0, rad(-70))
    parts = [s]
    if ring:
        rm = bpy.data.materials.new('ring'); rm.use_nodes = True
        nt = rm.node_tree; b = nt.nodes['Principled BSDF']
        b.inputs['Metallic'].default_value = 0.6; b.inputs['Roughness'].default_value = 0.3; b.inputs['Coat Weight'].default_value = 1
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
        ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; nt.links.new(tc.outputs['Object'], ln.inputs[0])
        mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs['From Min'].default_value = r * 1.22; mp.inputs['From Max'].default_value = r * 2.3
        nt.links.new(ln.outputs['Value'], mp.inputs['Value'])
        im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(PLANETS, 'saturn-rings.png'))
        cmb = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(mp.outputs[0], cmb.inputs[0]); cmb.inputs[1].default_value = 0.5
        nt.links.new(cmb.outputs[0], im.inputs['Vector'])
        nt.links.new(im.outputs['Color'], b.inputs['Base Color'])
        nt.links.new(im.outputs['Alpha'], b.inputs['Alpha'])
        import bmesh
        me = bpy.data.meshes.new('ring'); bm = bmesh.new()
        n = 128
        outer = [bm.verts.new((r * 2.3 * math.cos(i * 2 * math.pi / n), r * 2.3 * math.sin(i * 2 * math.pi / n), 0)) for i in range(n)]
        inner = [bm.verts.new((r * 1.22 * math.cos(i * 2 * math.pi / n), r * 1.22 * math.sin(i * 2 * math.pi / n), 0)) for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((inner[i], outer[i], outer[j], inner[j]))
        bm.to_mesh(me)
        rr = bpy.data.objects.new('ring', me)
        bpy.context.collection.objects.link(rr)
        rr.data.materials.append(rm)
        sol = rr.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.012
        rr.rotation_euler = (rad(tilt + 8), rad(-6), 0)
        parts.append(rr)
    return parts


def model(d):
    names = {'MODEL-MERCURY': 'mercury', 'MODEL-VENUS': 'venus', 'MODEL-EARTH': 'earth', 'MODEL-MOON': 'moon', 'MODEL-MARS': 'mars',
             'MODEL-JUPITER': 'jupiter', 'MODEL-SATURN': 'saturn', 'MODEL-URANUS': 'uranus', 'MODEL-NEPTUNE': 'neptune', 'MODEL-PLUTO': 'pluto'}
    if d in names:
        n = names[d]
        r = {'jupiter': 0.8, 'saturn': 0.5}.get(n, 0.6)
        p = planet(n, r, ring=(n == 'saturn'), tilt=26 if n == 'saturn' else 18)
        g = group(p, 'planet')
        g.location = (0, 0, 1.25 + r)
        return [g, group(planet_stand(1.25 + r * 0.1), 'stand')]
    if d == 'MODEL-MOON-BASE':
        p = planet('moon', 0.62, tilt=0)
        lm_gold = foil('mlm', '#c9973a'); alu = metal('#c9ccd0', 'malu', 0.3)
        lm = [cyl(0.07, 0.05, 0.0, lm_gold, verts=8), box(0.09, 0.08, 0.06, loc=(0, 0, 0.08), material=alu, bevel=0.003)]
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2
            lm.append(rod((0.06 * math.cos(a), 0.06 * math.sin(a), 0.03), (0.11 * math.cos(a), 0.11 * math.sin(a), -0.02), 0.006, lm_gold))
        lm.append(rod((0.14, 0.0, -0.01), (0.14, 0.0, 0.16), 0.003, alu))
        lm.append(box(0.07, 0.004, 0.045, loc=(0.175, 0, 0.14), material=enamel('#e8e6e0', 'flag', 0.4)))
        lmg = group(lm, 'lm')
        lmg.location = (0, 0, 0.62)
        g = group(p + [lmg], 'moonbase')
        g.rotation_euler = (rad(-25), 0, 0)
        g.location = (0, 0, 1.25 + 0.62)
        return [g, group(planet_stand(1.33), 'stand')]
    if d == 'MODEL-ORRERY':
        brass = metal('#cfa24a', 'obrass', 0.16)
        blk = enamel('#0d0d0e', 'obase', 0.25)
        parts = [cyl(0.85, 0.1, 0.0, blk, bevel=0.02), cyl(0.855, 0.018, 0.06, brass), cyl(0.05, 0.9, 0.1, brass, verts=32)]
        sun = sphere(0.22, (0, 0, 1.1), mat('osun', hexc('#e9a23a'), metallic=1.0, rough=0.12))
        parts.append(sun)
        pl = [('mercury', 0.04, 0.34), ('venus', 0.06, 0.48), ('earth', 0.065, 0.62), ('mars', 0.05, 0.76), ('jupiter', 0.13, 0.98), ('saturn', 0.11, 1.2), ('uranus', 0.08, 1.38), ('neptune', 0.08, 1.54)]
        for i, (n, r, R) in enumerate(pl):
            a = rad(-80 + i * 47)
            z = 1.0 - i * 0.035
            x, y = R * math.cos(a), R * math.sin(a)
            parts.append(rod((0, 0, z), (x, y, z), 0.008, brass))
            parts.append(rod((x, y, z), (x, y, z + 0.08), 0.006, brass))
            parts.append(sphere(r, (x, y, z + 0.08 + r), image_mat(f'o{n}', os.path.join(PLANETS, f'{n}.jpg'), metallic=0.3, rough=0.3), segs=48, rings=24))
        return [group(parts, 'orrery')]
    raise KeyError(d)


# ─── Space vintage ────────────────────────────────────────────────────────────

def dial(r, face='#e9e3d0', ink='#1a1a1a', letters=('С', 'В', 'Ю', 'З'), glow=False, z=0.0, ticks=36):
    """A compass card: face, tick ring, four letters, a red-and-blue needle."""
    parts = []
    fm = mat('face', hexc(face), rough=0.45, emission=hexc('#9fe0a0') if glow else None, emission_strength=0.6 if glow else 0)
    parts.append(cyl(r, 0.01, z, fm, verts=96, bevel=0))
    im = mat('ink', hexc(ink), rough=0.5)
    for i in range(ticks):
        a = i * 2 * math.pi / ticks
        L = 0.16 if i % 9 == 0 else 0.09
        parts.append(box(0.012 * r * 5, r * L, 0.004, loc=((r * (1 - L / 2 - 0.04)) * math.cos(a), (r * (1 - L / 2 - 0.04)) * math.sin(a), z + 0.012), material=im, bevel=0, rot=(0, 0, a + math.pi / 2)))
    for i, ch in enumerate(letters):
        a = math.pi / 2 - i * math.pi / 2
        t = text(ch, r * 0.22, (r * 0.62 * math.cos(a), r * 0.62 * math.sin(a), z + 0.012), im, rot=(0, 0, a - math.pi / 2), extrude=0.001)
        parts.append(t)
    red = enamel('#c42a22', 'nred', 0.3); blue = enamel('#1f3d8a', 'nblue', 0.3)
    nz = z + 0.03
    for col, s in ((red, 1), (blue, -1)):
        n = cyl(r * 0.09, r * 0.72, 0.0, col, verts=4, r2=0.0, bevel=0)
        n.scale = (1, 0.35, 1)
        n.rotation_euler = (s * -rad(90), 0, rad(-20))
        n.location = (0, 0, nz)
        parts.append(n)
    parts.append(cyl(r * 0.06, 0.02, nz - 0.01, metal('#d9b25a', 'pivot', 0.2), verts=24))
    return parts


def lens_mat(name='lens'):
    return mat(name, (0.02, 0.025, 0.03), rough=0.02, thin_film=380, coat=1.0)


def vintage(d):
    brass = metal('#c49a46', 'vbrass', 0.22)
    steel = metal('#c9ccd0', 'vsteel', 0.25)
    blk = enamel('#151515', 'vblack', 0.5)
    glass = mat('vglass', (1, 1, 1), transmission=1.0, rough=0.0, ior=1.5)
    if d == 'VINTAGE-GAGARIN-BADGE':
        red = enamel('#b8231b', 'pinred', 0.22)
        gold = metal('#d6a84a', 'pingold', 0.18)
        parts = []
        star = _star(0.7, 0.3, 0.06, red)
        parts.append(star)
        edge = _star(0.76, 0.33, 0.045, gold); edge.location.z = -0.01
        parts.append(edge)
        parts.append(cyl(0.24, 0.035, 0.05, gold, verts=64))
        parts.append(cyl(0.2, 0.04, 0.05, enamel('#1a3d8f', 'pinblue', 0.22), verts=64))
        t = text('12·IV·1961', 0.075, (0, -0.42, 0.075), gold, rot=(0, 0, 0), extrude=0.008)
        parts.append(t)
        rk = [cyl(0.025, 0.2, 0.0, gold, verts=16), cyl(0.025, 0.06, 0.2, gold, r2=0.0, verts=16)]
        rkg = group(rk, 'rocket'); rkg.rotation_euler = (0, rad(-40), 0); rkg.location = (-0.08, 0, 0.09)
        parts.append(rkg)
        g = group(parts, 'badge')
        g.rotation_euler = (rad(70), 0, rad(-8))
        g.location = (0, 0, 0.85)
        return [g, group(acrylic_stand(0.7, 0.12), 'stand')]
    if d in ('VINTAGE-TOURIST-COMPASS', 'VINTAGE-SOKOL', 'VINTAGE-ADRIANOV'):
        body_m = {'VINTAGE-TOURIST-COMPASS': steel, 'VINTAGE-SOKOL': blk, 'VINTAGE-ADRIANOV': metal('#6f7466', 'adr', 0.45)}[d]
        R = 0.55
        parts = [cyl(R, 0.16, 0.0, body_m, verts=96, bevel=0.02), torus(R * 0.97, 0.045, loc=(0, 0, 0.17), material=brass if d != 'VINTAGE-TOURIST-COMPASS' else steel, major=128)]
        parts += dial(R * 0.86, face='#16181a' if d == 'VINTAGE-ADRIANOV' else '#ece4cc', ink='#d8f0c8' if d == 'VINTAGE-ADRIANOV' else '#1a1a1a', glow=d == 'VINTAGE-ADRIANOV', z=0.161)
        dome = sphere(R * 0.93, (0, 0, 0.17), glass, scale=(1, 1, 0.22 if d == 'VINTAGE-SOKOL' else 0.1))
        dome.visible_shadow = False
        parts.append(dome)
        if d == 'VINTAGE-TOURIST-COMPASS':
            strap = noise_colour(mat('strap', hexc('#3a2618'), rough=0.6), [(0.3, '#2c1c12'), (0.7, '#4a3220')], scale=60, bump=0.3)
            for s in (-1, 1):
                b = box(0.42, 0.9, 0.05, loc=(0, s * 0.95, -0.12), material=strap, bevel=0.02, rot=(s * rad(-14), 0, 0))
                parts.append(b)
        if d == 'VINTAGE-ADRIANOV':
            lid = cyl(R, 0.04, 0.0, body_m, verts=96, bevel=0.01)
            lid.location = (0, R * 0.98, 0.17); lid.rotation_euler = (rad(-75), 0, 0)
            parts.append(lid)
            parts.append(box(0.06, 0.04, 0.1, loc=(0, -R * 1.02, 0.2), material=body_m))
        g = group(parts, 'compass')
        g.rotation_euler = (rad(52), 0, rad(-6))
        g.location = (0, 0, 0.62)
        return [g]
    if d == 'VINTAGE-TOURIST-2':
        olive = enamel('#4c5639', 'olive', 0.45)
        parts = [box(1.0, 0.62, 0.08, loc=(0, 0, 0.04), material=olive, bevel=0.02)]
        parts += [o for o in dial(0.26, z=0.08)]
        parts.append(sphere(0.25, (0, 0, 0.1), glass, scale=(1, 1, 0.16)))
        lid = box(1.0, 0.62, 0.04, loc=(0, 0, 0), material=olive, bevel=0.02)
        lid.location = (0, 0.31, 0.32); lid.rotation_euler = (rad(-70), 0, 0)
        mirror = box(0.5, 0.3, 0.01, loc=(0, 0.28, 0.3), material=metal('#e9ecef', 'mirror', 0.02), rot=(rad(-70), 0, 0))
        parts += [lid, mirror, rod((0, -0.31, 0.08), (0, -0.48, 0.35), 0.01, steel)]
        g = group(parts, 'folding')
        g.rotation_euler = (rad(20), 0, rad(-18))
        return [g]
    if d == 'VINTAGE-BRASS-MONOCULAR':
        parts = []
        z = 0.0
        for i, (r, L) in enumerate([(0.2, 0.55), (0.17, 0.5), (0.145, 0.45), (0.12, 0.35)]):
            parts.append(cyl(r, L, z, brass, verts=64, bevel=0.01))
            parts.append(cyl(r * 1.06, 0.035, z + L - 0.02, brass, verts=64, bevel=0.008))
            z += L - 0.04
        parts.append(cyl(0.19, 0.01, -0.005, lens_mat(), verts=64, bevel=0))
        parts.append(cyl(0.09, 0.08, z, metal('#2a2622', 'eyecup', 0.5), verts=48))
        leather = noise_colour(mat('lea', hexc('#3a2416'), rough=0.6), [(0.3, '#2a1a10'), (0.7, '#4c3020')], scale=80, bump=0.35)
        parts.append(cyl(0.205, 0.32, 0.12, leather, verts=64, bevel=0.005))
        g = group(parts, 'mono')
        g.rotation_euler = (rad(-84), 0, rad(-62))
        g.location = (0, 0, 0.21)
        return [g]
    if d == 'VINTAGE-KOMZ-MONOCULAR':
        rub = bumped(enamel('#1a1b1c', 'rubber', 0.7), scale=200, strength=0.3)
        parts = [cyl(0.24, 0.55, 0.0, rub, verts=64, bevel=0.02), cyl(0.2, 0.35, 0.55, rub, verts=64, r2=0.13, bevel=0.02),
                 cyl(0.14, 0.2, 0.9, rub, verts=64, bevel=0.02), cyl(0.15, 0.12, 1.08, bumped(enamel('#121212', 'cup', 0.8), scale=50, strength=0.4), verts=64, bevel=0.03)]
        knurl = bumped(metal('#2b2b2c', 'knurl', 0.5), scale=1, strength=0.8, kind='voronoi')
        parts.append(cyl(0.215, 0.1, 0.7, knurl, verts=64, bevel=0.01))
        parts.append(cyl(0.22, 0.01, -0.006, lens_mat('komz-lens'), verts=64, bevel=0))
        parts.append(text('8×30', 0.07, (0, -0.245, 0.3), metal('#e0e0e0', 'print', 0.4), rot=(rad(90), 0, 0), extrude=0.001))
        g = group(parts, 'komz')
        g.rotation_euler = (rad(-66), 0, rad(-22))
        g.location = (0, 0, 0.32)
        return [g]
    if d == 'VINTAGE-KI-13':
        plate = box(0.9, 0.9, 0.06, loc=(0, 0, 0), material=blk, bevel=0.03)
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.3, depth=0.5, location=(0, 0, 0))
        hole = bpy.context.active_object
        bo = plate.modifiers.new('hole', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'; bo.object = hole
        hole.hide_render = True; hole.hide_viewport = True
        parts = [plate]
        for x in (-0.36, 0.36):
            for y in (-0.36, 0.36):
                parts.append(cyl(0.035, 0.02, 0.03, metal('#cfcfcf', 'screw', 0.3), x=x, y=y, verts=24))
        parts.append(cyl(0.36, 0.55, -0.75, blk, verts=64, bevel=0.02))
        gl = cyl(0.3, 0.015, 0.02, glass, verts=64)
        gl.visible_shadow = False
        parts.append(gl)
        parts.append(cyl(0.3, 0.01, -0.045, mat('kiback', hexc('#0b0b0b'), rough=0.6), verts=64))
        parts.append(box(0.56, 0.17, 0.02, loc=(0, -0.02, -0.03), material=mat('kicard', hexc('#262624'), rough=0.45), bevel=0.01))
        ink = mat('lum', hexc('#e8f2d8'), rough=0.5, emission=hexc('#c9f0b0'), emission_strength=0.7)
        for i, n in enumerate(['33', 'N', '3', '6']):
            parts.append(text(n, 0.09, (-0.2 + i * 0.13, -0.02, -0.015), ink, rot=(0, 0, 0), extrude=0.001))
        parts.append(box(0.012, 0.4, 0.012, loc=(0, 0.0, 0.012), material=enamel('#d2b04a', 'lubber', 0.3)))
        g = group(parts, 'ki13')
        g.rotation_euler = (rad(78), 0, rad(-14))
        g.location = (0, 0, 0.75)
        return [g]
    raise KeyError(d)


def _star(R, r, h, m):
    import bmesh
    me = bpy.data.meshes.new('star')
    bm = bmesh.new()
    vs = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rr = R if i % 2 == 0 else r
        vs.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), 0)))
    f = bm.faces.new(vs)
    bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in bm.verts:
        if v not in vs:
            v.co.z = h
    bm.to_mesh(me)
    o = bpy.data.objects.new('star', me)
    bpy.context.collection.objects.link(o)
    return _finish(o, m, 0.01, smooth=False)


GLOW = {}


def compose(d, glow='#9fb0d0'):
    from studio import hexc as hx
    if d.startswith('MODEL-'):
        parts = model(d)
    elif d.startswith('VINTAGE-'):
        parts = vintage(d)
    else:
        parts = stone(d)
    if not isinstance(parts, (list, tuple)):
        parts = [parts]
    roots = []
    loose = []
    for p in parts:
        (roots if p.type == 'EMPTY' else loose).append(p)
    if loose:
        roots.append(group(loose, 'item'))
    # Rest the item on the floor.
    from studio import bounds, descendants
    lo, hi = bounds([o for r in roots for o in descendants(r)])
    for r in roots:
        r.location.z -= lo.z
        r.location.x -= (lo.x + hi.x) / 2
    return roots, hx(GLOW.get(d, glow))
