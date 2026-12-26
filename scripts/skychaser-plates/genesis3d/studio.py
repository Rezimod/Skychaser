"""
The studio every Genesis item is photographed in: a dark sweep, a glossy black
floor that reflects the item, a large soft key, two rim strips for metal edges,
and a portrait camera framed for the card (880 x 1168, the subject in the upper
two thirds, where the card's caption does not cover it).

Run with the bpy module (pip install bpy), never inside the project's Node build:
  python scripts/skychaser-plates/genesis3d/render.py FLEET-SATURN-V ...
"""

import math
import bpy
from mathutils import Vector

W, H = 880, 1168


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 96
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 10
    s.cycles.transmission_bounces = 10
    s.cycles.glossy_bounces = 6
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.render.resolution_x = W
    s.render.resolution_y = H
    s.render.film_transparent = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    return s


# ─── Materials ────────────────────────────────────────────────────────────────

def mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, rough=0.4, coat=0.0, coat_rough=0.05,
        aniso=0.0, transmission=0.0, ior=1.45, emission=None, emission_strength=0.0,
        thin_film=0.0, subsurface=0.0, spec=0.5, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Anisotropic'].default_value = aniso
    b.inputs['Transmission Weight'].default_value = transmission
    b.inputs['IOR'].default_value = ior
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Alpha'].default_value = alpha
    if subsurface:
        b.inputs['Subsurface Weight'].default_value = subsurface
        b.inputs['Subsurface Radius'].default_value = (0.4, 0.2, 0.1)
        b.inputs['Subsurface Scale'].default_value = 0.05
    if thin_film:
        b.inputs['Thin Film Thickness'].default_value = thin_film
        b.inputs['Thin Film IOR'].default_value = 1.6
    if emission:
        b.inputs['Emission Color'].default_value = (*emission, 1)
        b.inputs['Emission Strength'].default_value = emission_strength
    return m


def hexc(h):
    """sRGB hex to linear RGB."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def enamel(color, name='enamel', rough=0.32):
    """Die-cast paint: a pigment under a clear lacquer."""
    return mat(name, hexc(color) if isinstance(color, str) else color, rough=rough, coat=1.0, coat_rough=0.04)


def metal(color='#d9dbde', name='metal', rough=0.22, aniso=0.0):
    return mat(name, hexc(color) if isinstance(color, str) else color, metallic=1.0, rough=rough, aniso=aniso)


def bumped(m, scale=40.0, strength=0.25, detail=6.0, kind='noise'):
    """Adds a fine bump (cast-metal grain, foil crinkle, stone pits) to a material."""
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexNoise' if kind == 'noise' else 'ShaderNodeTexVoronoi')
    tex.inputs['Scale'].default_value = scale
    if kind == 'noise':
        tex.inputs['Detail'].default_value = detail
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    nt.links.new(tex.outputs[0] if kind == 'noise' else tex.outputs['Distance'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def foil(name='foil', color='#d6a646'):
    m = mat(name, hexc(color), metallic=1.0, rough=0.28)
    return bumped(m, scale=18.0, strength=0.55, detail=8)


def banded(name, colors, axis='Z', stops=None, angular=0, base_rough=0.32, coat=1.0, metallic=0.0):
    """A painted part in horizontal bands (or angular segments): colours change along an axis in
    object space. `stops` are band boundaries in object units, one fewer than `colors`."""
    m = mat(name, (1, 1, 1), rough=base_rough, coat=coat, metallic=metallic)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    els = ramp.color_ramp.elements
    lo, hi = stops[0] - 1, stops[-1] + 1
    span = hi - lo
    if angular:
        at = nt.nodes.new('ShaderNodeMath'); at.operation = 'ARCTAN2'
        nt.links.new(sep.outputs['Y'], at.inputs[0]); nt.links.new(sep.outputs['X'], at.inputs[1])
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = angular / (2 * math.pi)
        nt.links.new(at.outputs[0], mul.inputs[0])
        fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'FRACT'
        nt.links.new(mul.outputs[0], fr.inputs[0])
        src = fr.outputs[0]
        lo, span = 0.0, 1.0
    else:
        mp = nt.nodes.new('ShaderNodeMapRange')
        mp.inputs['From Min'].default_value = lo
        mp.inputs['From Max'].default_value = hi
        nt.links.new(sep.outputs[axis], mp.inputs['Value'])
        src = mp.outputs[0]
    els[0].position = 0.0
    els[0].color = (*colors[0], 1)
    for i, st in enumerate(stops):
        e = els.new((st - lo) / span)
        e.color = (*colors[i + 1], 1)
    nt.links.new(src, ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m


def image_mat(name, path, metallic=0.25, rough=0.38, coat=1.0, strength=1.0):
    """A sphere painted with a planet map, under lacquer: an enamelled die-cast planet."""
    m = mat(name, (1, 1, 1), metallic=metallic, rough=rough, coat=coat, coat_rough=0.05)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path)
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.15 * strength
    nt.links.new(tex.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


# ─── Geometry helpers ─────────────────────────────────────────────────────────

def _finish(o, material=None, bevel=0.004, smooth=True, segments=2):
    if material:
        o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(35)
        mod.harden_normals = False
        o.data.shade_auto_smooth() if hasattr(o.data, 'shade_auto_smooth') else None
        mod2 = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
        mod2.keep_sharp = True
    return o


def cyl(r, h, z=0.0, material=None, x=0.0, y=0.0, verts=64, r2=None, bevel=0.004, rot=None, name='cyl', cap=True):
    """A cylinder (or cone, given r2 at the top) standing on z, of height h."""
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z + h / 2),
                                            end_fill_type='NGON' if cap else 'NOTHING')
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(x, y, z + h / 2),
                                        end_fill_type='NGON' if cap else 'NOTHING')
    o = bpy.context.active_object
    o.name = name
    if rot:
        o.rotation_euler = rot
    return _finish(o, material, bevel)


def box(sx, sy, sz, loc=(0, 0, 0), material=None, bevel=0.004, rot=None, name='box'):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if rot:
        o.rotation_euler = rot
    return _finish(o, material, bevel, smooth=False)


def sphere(r, loc=(0, 0, 0), material=None, segs=96, rings=48, scale=None, name='sphere', bevel=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc)
    o = bpy.context.active_object
    o.name = name
    if scale:
        o.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, material, bevel)


def torus(R, r, loc=(0, 0, 0), material=None, rot=None, name='torus', major=96, minor=24):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, major_segments=major, minor_segments=minor)
    o = bpy.context.active_object
    o.name = name
    if rot:
        o.rotation_euler = rot
    return _finish(o, material, 0)


def rod(a, b, r, material=None, verts=16, name='rod'):
    """A thin cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(a + b) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return _finish(o, material, 0)


def text(body, size, loc, material, rot=(math.radians(90), 0, 0), extrude=0.002, align='CENTER', name='text'):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.data.body = body
    o.data.size = size
    o.data.extrude = extrude
    o.data.align_x = align
    o.data.align_y = 'CENTER'
    o.data.materials.append(material)
    return o


def join(objs, name='part'):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    return o


def group(objs, name='group'):
    """Parents objects to an empty, so the whole item can be moved, turned and scaled together."""
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    for o in objs:
        o.parent = e
    return e


# ─── The studio ───────────────────────────────────────────────────────────────

def area(name, loc, target, size, energy, color=(1, 1, 1), size_y=None, spread=None):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy = energy
    d.color = color
    d.shape = 'DISK' if size_y is None and name == 'key' else 'RECTANGLE'
    d.size = size
    d.size_y = size_y or size
    if spread:
        d.spread = spread
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def studio(accent=(0.55, 0.62, 0.8), floor=True, key=900.0, backdrop=0.02, glow=0.22, backlight=0.0):
    """Lights, floor and backdrop. `accent` tints the faint glow behind the item."""
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    wn = w.node_tree
    bg = wn.nodes['Background']
    bg.inputs['Color'].default_value = (0.004, 0.004, 0.005, 1)
    # What metal and glass reflect: a dim studio, lighter overhead. The camera never sees it.
    sky = wn.nodes.new('ShaderNodeBackground')
    tc = wn.nodes.new('ShaderNodeTexCoord')
    sep = wn.nodes.new('ShaderNodeSeparateXYZ')
    wn.links.new(tc.outputs['Generated'], sep.inputs[0])
    rmp = wn.nodes.new('ShaderNodeValToRGB')
    rmp.color_ramp.elements[0].position = 0.45; rmp.color_ramp.elements[0].color = (0.01, 0.01, 0.012, 1)
    rmp.color_ramp.elements[1].position = 1.0; rmp.color_ramp.elements[1].color = (0.16, 0.16, 0.17, 1)
    wn.links.new(sep.outputs['Z'], rmp.inputs['Fac'])
    wn.links.new(rmp.outputs['Color'], sky.inputs['Color'])
    lp = wn.nodes.new('ShaderNodeLightPath')
    mix = wn.nodes.new('ShaderNodeMixShader')
    wn.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0])
    wn.links.new(sky.outputs[0], mix.inputs[1])
    wn.links.new(bg.outputs[0], mix.inputs[2])
    wn.links.new(mix.outputs[0], wn.nodes['World Output'].inputs['Surface'])

    if floor:
        fm = mat('floor', (0.006, 0.006, 0.007), rough=0.12, spec=0.6)
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
        f = bpy.context.active_object
        f.name = 'floor'
        f.data.materials.append(fm)

    # A backdrop far behind: a soft radial glow in the item's colour, on near-black.
    bm = bpy.data.materials.new('backdrop')
    bm.use_nodes = True
    nt = bm.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    grad = nt.nodes.new('ShaderNodeTexGradient'); grad.gradient_type = 'SPHERICAL'
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.075, 0.075, 0.075)
    mp.inputs['Location'].default_value = (0, 0, -0.42)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (backdrop * 0.4, backdrop * 0.4, backdrop * 0.45, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (accent[0] * glow, accent[1] * glow, accent[2] * glow, 1)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], grad.inputs['Vector'])
    nt.links.new(grad.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    em.inputs['Strength'].default_value = 1.0
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 14, 6))
    bd = bpy.context.active_object
    bd.name = 'backdrop'
    bd.scale = (40, 1, 30)
    bd.rotation_euler = (math.radians(90), 0, 0)
    bd.data.materials.append(bm)
    bd.visible_glossy = False
    bd.visible_diffuse = False

    # Key: a big softbox high to the left and in front. Fill: low and dim, from the right.
    area('key', (-3.2, -4.2, 5.0), (0, 0, 1.1), 4.2, key, (1.0, 0.97, 0.93))
    area('fill', (4.0, -3.5, 1.6), (0, 0, 1.0), 2.4, key * 0.18, (0.86, 0.9, 1.0))
    # Two tall strips behind, either side: the bright lines along a metal edge.
    area('rimL', (-3.2, 2.6, 2.4), (0, 0, 1.2), 0.5, key * 0.55, (0.92, 0.95, 1.0), size_y=4.5)
    area('rimR', (3.2, 2.6, 2.4), (0, 0, 1.2), 0.5, key * 0.55, (1.0, 0.95, 0.9), size_y=4.5)
    # A long strip overhead, so a curved metal or glossy top carries a highlight.
    area('top', (0, -0.6, 6.0), (0, 0, 0), 1.0, key * 0.35, size_y=5.0)
    if backlight:
        # Behind and below a transparent stone: light that comes through it, as a gem lamp does.
        g = area('gem', (0, 3.0, 0.6), (0, 0, 0.6), 1.6, key * backlight, (1.0, 0.98, 0.95))
        g.visible_camera = False
        g.visible_glossy = False


def camera(target=(0, 0, 1.05), dist=7.4, height=1.55, lens=70, fstop=None, focus=None):
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    c.sensor_fit = 'VERTICAL'
    c.sensor_height = 24
    o = bpy.data.objects.new('cam', c)
    bpy.context.collection.objects.link(o)
    o.location = (0, -dist, height)
    o.rotation_euler = (Vector(target) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
    # The subject sits in the upper part of the card: shift the frame down so it rises.
    c.shift_y = -0.115
    if fstop:
        c.dof.use_dof = True
        c.dof.aperture_fstop = fstop
        c.dof.focus_distance = focus or (Vector(target) - Vector(o.location)).length
    bpy.context.scene.camera = o
    return o


def fit(root, height=2.1, base_z=0.0):
    """Scales an item (an empty and its children) so it stands `height` tall with its foot on base_z."""
    bpy.context.view_layer.update()
    pts = []
    for o in [root, *root.children_recursive]:
        if o.type in {'MESH', 'CURVE', 'FONT'}:
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = min(p.z for p in pts)
    hi = max(p.z for p in pts)
    k = height / (hi - lo)
    root.scale = (k, k, k)
    root.location.z += base_z - lo * k
    bpy.context.view_layer.update()
    return k


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def bounds(objs):
    """The true extent of the objects as they render: every evaluated vertex, in world space."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    xs, ys, zs = [], [], []
    for o in objs:
        if o.type in {'MESH', 'CURVE', 'FONT'}:
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            mw = o.matrix_world
            for v in me.vertices:
                p = mw @ v.co
                xs.append(p.x); ys.append(p.y); zs.append(p.z)
            ev.to_mesh_clear()
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def descendants(root):
    return [root, *root.children_recursive]


def panel_lines(m, spacing=0.09, depth=0.35, vertical=8):
    """Engraved panel lines on a painted body: rings every `spacing` up the body, and seams around it."""
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    # Rings: a narrow dip every `spacing` in z.
    mz = nt.nodes.new('ShaderNodeMath'); mz.operation = 'DIVIDE'; mz.inputs[1].default_value = spacing
    nt.links.new(sep.outputs['Z'], mz.inputs[0])
    fz = nt.nodes.new('ShaderNodeMath'); fz.operation = 'PINGPONG'; fz.inputs[1].default_value = 0.5
    nt.links.new(mz.outputs[0], fz.inputs[0])
    sz = nt.nodes.new('ShaderNodeMath'); sz.operation = 'GREATER_THAN'; sz.inputs[1].default_value = 0.47
    nt.links.new(fz.outputs[0], sz.inputs[0])
    out = sz.outputs[0]
    if vertical:
        at = nt.nodes.new('ShaderNodeMath'); at.operation = 'ARCTAN2'
        nt.links.new(sep.outputs['Y'], at.inputs[0]); nt.links.new(sep.outputs['X'], at.inputs[1])
        ma = nt.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY'; ma.inputs[1].default_value = vertical / (2 * math.pi)
        nt.links.new(at.outputs[0], ma.inputs[0])
        fa = nt.nodes.new('ShaderNodeMath'); fa.operation = 'PINGPONG'; fa.inputs[1].default_value = 0.5
        nt.links.new(ma.outputs[0], fa.inputs[0])
        sa = nt.nodes.new('ShaderNodeMath'); sa.operation = 'GREATER_THAN'; sa.inputs[1].default_value = 0.485
        nt.links.new(fa.outputs[0], sa.inputs[0])
        mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'
        nt.links.new(out, mx.inputs[0]); nt.links.new(sa.outputs[0], mx.inputs[1])
        out = mx.outputs[0]
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    nt.links.new(out, inv.inputs[1])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = depth; bump.inputs['Distance'].default_value = 0.002
    nt.links.new(inv.outputs[0], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


# ─── The product-photo studio (Fleet and planet models) ───────────────────────

def _sweep(material, width=40.0, depth_front=10.0, wall_y=6.0, radius=3.0, height=16.0, segs=24):
    """A seamless paper sweep: floor running back into a curve and up a wall, as in a product studio."""
    import bmesh
    prof = [(-depth_front, 0.0), (wall_y - radius, 0.0)]
    for i in range(1, segs + 1):
        a = (math.pi / 2) * i / segs
        prof.append((wall_y - radius + radius * math.sin(a), radius - radius * math.cos(a)))
    prof.append((wall_y, height))
    me = bpy.data.meshes.new('sweep')
    bm = bmesh.new()
    rows = []
    for x in (-width / 2, width / 2):
        rows.append([bm.verts.new((x, y, z)) for y, z in prof])
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = bpy.data.objects.new('sweep', me)
    bpy.context.collection.objects.link(o)
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(material)
    return o


def photo_studio(accent=(0.55, 0.62, 0.8), key=800.0):
    """A dark graphite sweep with a soft pool of light on the wall behind the model, big softboxes for
    long reflections on the metal, and two rim strips that draw its outline against the dark."""
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.012, 0.012, 0.014, 1)
    bg.inputs['Strength'].default_value = 1.0

    tint = tuple(0.82 + 0.18 * c for c in accent)
    paper = mat('paper', (0.0065 * tint[0], 0.0068 * tint[1], 0.0078 * tint[2]), rough=0.62, spec=0.18)
    _sweep(paper)

    def light(name, loc, target, size, energy, color=(1, 1, 1), size_y=None):
        o = area(name, loc, target, size, energy, color, size_y)
        o.visible_camera = False
        return o

    k = light('key', (-3.4, -4.6, 5.2), (0, 0, 1.2), 3.2, key, (1.0, 0.97, 0.92))
    k.data.spread = math.radians(55)
    f = light('fill', (4.4, -3.6, 2.0), (0, 0, 1.0), 2.6, key * 0.22, (0.88, 0.92, 1.0))
    f.data.spread = math.radians(60)
    light('rimL', (-2.6, 2.2, 2.6), (0, 0, 1.3), 0.45, key * 0.9, (0.9, 0.94, 1.0), size_y=4.2)
    light('rimR', (2.6, 2.2, 2.6), (0, 0, 1.3), 0.45, key * 0.9, (1.0, 0.95, 0.88), size_y=4.2)
    light('top', (0, -0.4, 6.2), (0, 0, 0.8), 1.2, key * 0.45, size_y=4.0)
    # The pool of light on the wall behind: a soft spot, faintly in the model's own colour.
    sp = bpy.data.lights.new('pool', 'SPOT')
    sp.energy = key * 3.0
    sp.spot_size = math.radians(42)
    sp.spot_blend = 1.0
    sp.shadow_soft_size = 1.5
    sp.color = tuple(0.65 + 0.35 * c for c in accent)
    o = bpy.data.objects.new('pool', sp)
    bpy.context.collection.objects.link(o)
    o.location = (0, -1.0, 1.0)
    o.rotation_euler = (Vector((0, 6.0, 2.6)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False


def frame_photo(objs, lens=85, center_y=0.60, height_frac=0.56, width_frac=0.80, elev=0.16, fstop=4.0):
    """A camera on the model: long lens, slightly above, the model standing in the upper part of the
    portrait frame, measured on screen from its real vertices, the wall behind falling out of focus."""
    from bpy_extras.object_utils import world_to_camera_view
    scene = bpy.context.scene
    lo, hi = bounds(objs)
    target = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2))
    if (hi.z - lo.z) > 2.2 * max(hi.x - lo.x, hi.y - lo.y):
        height_frac = max(height_frac, 0.66)  # a slim rocket stands taller in the frame
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    c.sensor_fit = 'VERTICAL'
    c.sensor_height = 24
    cam = bpy.data.objects.new('cam', c)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    dist = 10.0
    pts = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type in {'MESH', 'CURVE', 'FONT'}:
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            step = max(1, len(me.vertices) // 4000)
            pts += [o.matrix_world @ me.vertices[i].co for i in range(0, len(me.vertices), step)]
            ev.to_mesh_clear()
    aspect = scene.render.resolution_x / scene.render.resolution_y
    for _ in range(4):
        cam.location = target + Vector((0, -dist, dist * elev))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        c.shift_x = c.shift_y = 0.0
        bpy.context.view_layer.update()
        v = [world_to_camera_view(scene, cam, p) for p in pts]
        xs, ys = [p.x for p in v], [p.y for p in v]
        s = max((max(ys) - min(ys)) / height_frac, (max(xs) - min(xs)) / width_frac)
        dist *= s
    bpy.context.view_layer.update()
    v = [world_to_camera_view(scene, cam, p) for p in pts]
    xs, ys = [p.x for p in v], [p.y for p in v]
    xc, yc = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    c.shift_x = (xc - 0.5) * aspect
    c.shift_y = (yc - center_y)
    c.dof.use_dof = True
    c.dof.aperture_fstop = fstop
    c.dof.focus_distance = (target - cam.location).length
    return cam
