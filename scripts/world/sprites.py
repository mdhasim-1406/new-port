"""Renders the cloud and foliage sprites, and shrinks the sky HDRs for lighting.
Run: blender -b --factory-startup -P sprites.py"""
import bpy, math, pathlib, random, json
from mathutils import Vector

HERE = pathlib.Path(__file__).parent
PUB = HERE.parent.parent / 'public'
OUT = PUB / 'sprites'; OUT.mkdir(parents=True, exist_ok=True)

def scene(w, h, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.image_settings.file_format = 'WEBP'
    sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.quality = 88
    sc.view_settings.view_transform = 'Standard'
    return sc

def camera(sc, width):
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = width
    o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o)
    o.location = (0, -10, 0); o.rotation_euler = (math.pi/2, 0, 0); sc.camera = o

def light(sc, sun_energy, sun_rot, sky, sky_strength):
    s = bpy.data.lights.new('s', 'SUN'); s.energy = sun_energy; s.color = (1, .96, .9)
    o = bpy.data.objects.new('s', s); sc.collection.objects.link(o); o.rotation_euler = sun_rot
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (*sky, 1); bg.inputs[1].default_value = sky_strength

def cloud(index):
    """Volumetric cloud: a cluster of soft balls eroded by fractal noise, lit by a sun."""
    sc = scene(768, 512, 48); camera(sc, 6.0)
    light(sc, 5.0, (math.radians(35), math.radians(-35), 0), (.55, .68, .9), .9)
    sc.cycles.volume_bounces = 4
    rng = random.Random(40 + index)
    balls = [(Vector((0, 0, -.25)), 1.25)]
    for i in range(9):
        r = rng.uniform(.45, .95)
        balls.append((Vector((rng.uniform(-1.9, 1.9)*(1 - r*.3), rng.uniform(-.5, .5), rng.uniform(-.45, .55)*(1.3 - r))), r))
    bpy.ops.mesh.primitive_cube_add(size=1); box = bpy.context.object; box.scale = (6.4, 3.4, 4.2)
    bpy.ops.object.transform_apply(scale=True)
    m = bpy.data.materials.new('v'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    coord = N('ShaderNodeTexCoord')
    warp = N('ShaderNodeTexNoise'); warp.inputs['Scale'].default_value = 1.6; warp.inputs['Detail'].default_value = 6
    L(coord.outputs['Object'], warp.inputs['Vector'])
    shift = N('ShaderNodeVectorMath'); shift.operation = 'SUBTRACT'; shift.inputs[1].default_value = (.5, .5, .5)
    L(warp.outputs['Color'], shift.inputs[0])
    amp = N('ShaderNodeVectorMath'); amp.operation = 'SCALE'; amp.inputs['Scale'].default_value = 1.25; L(shift.outputs[0], amp.inputs[0])
    pos = N('ShaderNodeVectorMath'); pos.operation = 'ADD'; L(coord.outputs['Object'], pos.inputs[0]); L(amp.outputs[0], pos.inputs[1])
    field = None
    for centre, r in balls:
        d = N('ShaderNodeVectorMath'); d.operation = 'DISTANCE'; L(pos.outputs[0], d.inputs[0]); d.inputs[1].default_value = centre
        v = N('ShaderNodeMapRange'); v.inputs['From Min'].default_value = r; v.inputs['From Max'].default_value = r*.45
        L(d.outputs['Value'], v.inputs['Value'])
        if field is None: field = v.outputs['Result']
        else:
            mx = N('ShaderNodeMath'); mx.operation = 'MAXIMUM'; L(field, mx.inputs[0]); L(v.outputs['Result'], mx.inputs[1]); field = mx.outputs[0]
    fine = N('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 3.6; fine.inputs['Detail'].default_value = 8; fine.inputs['Roughness'].default_value = .68
    L(coord.outputs['Object'], fine.inputs['Vector'])
    erode = N('ShaderNodeMapRange'); erode.inputs['From Min'].default_value = .36; erode.inputs['From Max'].default_value = .66
    erode.inputs['To Min'].default_value = -.7; erode.inputs['To Max'].default_value = .45
    L(fine.outputs['Fac'], erode.inputs['Value'])
    add = N('ShaderNodeMath'); add.operation = 'ADD'; L(field, add.inputs[0]); L(erode.outputs[0], add.inputs[1])
    mul = N('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L(add.outputs[0], mul.inputs[0]); L(field, mul.inputs[1])
    dens = N('ShaderNodeMath'); dens.operation = 'MULTIPLY'; dens.inputs[1].default_value = 7.0; dens.use_clamp = False; L(mul.outputs[0], dens.inputs[0])
    clamp = N('ShaderNodeMath'); clamp.operation = 'MAXIMUM'; clamp.inputs[1].default_value = 0; L(dens.outputs[0], clamp.inputs[0])
    vol = N('ShaderNodeVolumePrincipled'); vol.inputs['Color'].default_value = (.98, .98, .98, 1); vol.inputs['Anisotropy'].default_value = .3
    L(clamp.outputs[0], vol.inputs['Density'])
    vol.inputs['Emission Color'].default_value = (.5, .62, .82, 1)
    glow = N('ShaderNodeMath'); glow.operation = 'MULTIPLY'; glow.inputs[1].default_value = .07; L(clamp.outputs[0], glow.inputs[0])
    L(glow.outputs[0], vol.inputs['Emission Strength'])
    out = N('ShaderNodeOutputMaterial'); L(vol.outputs['Volume'], out.inputs['Volume'])
    box.data.materials.append(m)
    sc.render.filepath = str(OUT / f'cloud{index}.webp'); bpy.ops.render.render(write_still=True)

def leaf_mesh(sc, mat, at, angle, tilt, length, width):
    pts = [(0, 0, 0), (width*.5, 0, length*.35), (width*.4, 0, length*.7), (0, 0, length), (-width*.4, 0, length*.7), (-width*.5, 0, length*.35)]
    me = bpy.data.meshes.new('l'); me.from_pydata(pts, [], [list(range(6))]); me.materials.append(mat)
    o = bpy.data.objects.new('l', me); sc.collection.objects.link(o)
    o.location = at; o.rotation_euler = (tilt, angle, random.uniform(-.5, .5))

def paint(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = .55
    return m

def foliage(name, px, tuft=False):
    sc = scene(px, px, 24); camera(sc, 2.0)
    light(sc, 3.2, (math.radians(40), math.radians(25), 0), (.75, .82, .7), 1.1)
    rng = random.Random(3 if tuft else 5); random.seed(8)
    mats = [paint(f'g{i}', c) for i, c in enumerate(((.16, .30, .05), (.26, .43, .08), (.40, .55, .12), (.11, .22, .05)))]
    if tuft:
        for i in range(90):
            leaf_mesh(sc, mats[i % 4], (rng.uniform(-.45, .45), rng.uniform(-.3, .3), -.95), rng.uniform(-.55, .55), rng.uniform(-.2, .2), rng.uniform(.7, 1.75), .07)
    else:
        for i in range(230):
            r = math.sqrt(rng.random())*.78; a = rng.uniform(0, math.tau)
            leaf_mesh(sc, mats[i % 4], (r*math.cos(a), rng.uniform(-.4, .4), r*math.sin(a)), a*-1 + math.pi/2 + rng.uniform(-.9, .9), rng.uniform(-.7, .7),
                      rng.uniform(.2, .34), rng.uniform(.11, .17))
    sc.render.filepath = str(OUT / f'{name}.webp'); bpy.ops.render.render(write_still=True)

def lighting():
    """Small HDRs for image-based lighting, plus where the sun sits in each."""
    suns = {}
    for key in ('day', 'dusk', 'night'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        img = bpy.data.images.load(str(HERE / '.cache' / f'{key}.hdr'))
        img.scale(512, 256)
        px = list(img.pixels)
        best = max(range(512*128, 512*256), key=lambda i: px[i*4] + px[i*4+1] + px[i*4+2])
        u, v = (best % 512 + .5)/512, (best // 512 + .5)/256
        phi, theta = (u - .5)*math.tau, (v - .5)*math.pi
        suns[key] = [math.cos(theta)*math.cos(phi), math.sin(theta), math.cos(theta)*math.sin(phi)]
        img.file_format = 'HDR'; img.filepath_raw = str(PUB / 'sky' / f'{key}.hdr'); img.save()
    (HERE.parent.parent / 'src' / 'data' / 'suns.json').write_text(json.dumps(suns))
    print('SUNS', suns, flush=True)

import sys
lighting()
if '--lighting' in sys.argv: sys.exit()
foliage('leaves', 512); foliage('grass', 256, tuft=True)
for i in range(4):
    cloud(i); print('CLOUD', i, flush=True)
