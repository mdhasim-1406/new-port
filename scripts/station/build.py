"""World B: machines of silicon, ceramic and gold, made of many loose pieces the browser can assemble.
Blender axes: Z up, the visitor looks toward +Y. One module per machine in machines/<name>.py with build(m).
Run: blender -b --factory-startup -P build.py -- [names] [--preview]"""
import bpy, bmesh, importlib.util, json, math, pathlib, random, subprocess, sys
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent
RAW, PREV, OUT = HERE / 'raw', HERE / 'previews', ROOT / 'public' / 'station'
SCULTA = pathlib.Path.home() / 'dental/dental-atelier/tools/sculta/node_modules/.bin/sculta'
for d in (RAW, PREV, OUT): d.mkdir(parents=True, exist_ok=True)

def lin(h): return tuple(((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4 for i in (0, 2, 4))
# colour, metallic, roughness, emission
MATS = {
    'silicon': (lin('2c3846'), .9, .22, 0), 'hull': (lin('dcd8ce'), 0, .66, 0), 'plate': (lin('b9b6ad'), .25, .45, 0),
    'dark': (lin('24272c'), .6, .5, 0), 'gold': (lin('d3a04c'), 1, .28, 0), 'copper': (lin('b4683f'), 1, .35, 0),
    'radiator': (lin('d9dcdc'), .1, .35, 0), 'glass': (lin('10161c'), .2, .05, 0),
    'window': (lin('ffcf8f'), 0, .4, 2.5), 'warm': (lin('ffb45e'), 0, .4, 9), 'cold': (lin('cfe4ff'), 0, .4, 7),
}
MAX_PIECE = 3.0
SLIDES = ('cargo', 'held', 'door', 'fit', 'petal', 'lamp')  # these groups slide or stand still

def frame(at, normal, up=(0, 0, 1)):
    """Matrix that puts local +Z along `normal` at `at`, local +Y close to `up`."""
    z = Vector(normal).normalized(); y = Vector(up)
    if abs(z.dot(y.normalized())) > .98: y = Vector((0, 1, 0))
    x = y.cross(z).normalized(); y = z.cross(x)
    return Matrix.Translation(Vector(at)) @ Matrix((x, y, z)).transposed().to_4x4()

class Machine:
    def __init__(self, name):
        self.name, self.parts, self.pivots, self.parents = name, {}, {}, {}
        self.rng = random.Random(name)
        self._lib = {}

    def pivot(self, group, at=(0, 0, 0), axis=(0, 0, 1), parent=None):
        """Moving groups turn about `axis` through `at` (Blender axes). `parent` is the group that carries this one."""
        self.pivots[group] = (Vector(at), Vector(axis)); self.parents[group] = parent

    def add(self, bm, mat, group='static', matrix=None, bevel=0.0, tint=.06):
        """Every connected component of `bm` becomes one loose piece."""
        if matrix is not None: bm.transform(matrix)
        if bevel:
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .6]
            bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.index_update()
        p = self.parts.setdefault((group, mat), {'v': [], 'f': [], 'c': [], 'k': []})
        seen = set()
        for start in bm.verts:
            if start.index in seen: continue
            stack, comp = [start], []
            seen.add(start.index)
            while stack:
                v = stack.pop(); comp.append(v)
                for e in v.link_edges:
                    o = e.other_vert(v)
                    if o.index not in seen: seen.add(o.index); stack.append(o)
            lo = Vector(map(min, zip(*(v.co for v in comp)))); hi = Vector(map(max, zip(*(v.co for v in comp))))
            if max(hi - lo) > MAX_PIECE + 1e-3:
                print(f'WARN {self.name}: {group}.{mat} piece is {max(hi-lo):.1f} long', flush=True)
            base = len(p['v']); index = {v.index: base + i for i, v in enumerate(comp)}
            shade = 1 + self.rng.uniform(-tint, tint)*(2 if mat in ('hull', 'plate') else 1)
            p['v'] += [v.co.copy() for v in comp]
            p['k'] += [(lo + hi)/2] * len(comp)
            p['c'] += [tuple(min(1, c*shade) for c in MATS[mat][0])] * len(comp)
            p['f'] += [[index[v.index] for v in f.verts] for f in {f for v in comp for f in v.link_faces}]
        bm.free()

    # ---------- primitives ----------
    def box(self, size, matrix, mat, group='static', bevel=.02):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Diagonal((*size, 1)))
        self.add(bm, mat, group, matrix, min(bevel, min(size)*.3))

    def cyl(self, r, h, matrix, mat, group='static', segs=16, r2=None, bevel=0.0):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=h)
        self.add(bm, mat, group, matrix, bevel)

    def rod(self, a, b, r, mat, group='static', segs=8):
        """A bar from a to b, split so that no piece is too long."""
        a, b = Vector(a), Vector(b); n = max(1, math.ceil((b-a).length/(MAX_PIECE*.95)))
        for i in range(n):
            p, q = a.lerp(b, i/n), a.lerp(b, (i+1)/n)
            self.cyl(r, (q-p).length, frame((p+q)/2, q-p), mat, group, segs)

    def tube(self, points, r, mat, group='static', segs=6):
        """A bent pipe through the points, as one piece (handrails, cable runs)."""
        pts = [Vector(p) for p in points]; bm = bmesh.new(); rings = []
        side = (pts[1]-pts[0]).orthogonal().normalized()
        for i, p in enumerate(pts):
            t = (pts[min(i+1, len(pts)-1)] - pts[max(i-1, 0)]).normalized()
            side = (side - t*side.dot(t)).normalized(); up = t.cross(side)
            rings.append([bm.verts.new(p + (side*math.cos(a) + up*math.sin(a))*r) for a in (k*math.tau/segs for k in range(segs))])
        for a, b in zip(rings, rings[1:]):
            for k in range(segs): bm.faces.new((a[k], a[(k+1) % segs], b[(k+1) % segs], b[k]))
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        self.add(bm, mat, group)

    def sector(self, profile, a0, a1, mat, group='static', steps=6, bevel=.03, matrix=None):
        """Sweep a closed (radius, y) outline around the Y axis from angle a0 to a1 (radians, 0 = +X, up = +Z)."""
        bm = bmesh.new()
        rings = [[bm.verts.new((r*math.cos(a), y, r*math.sin(a))) for r, y in profile]
                 for a in (a0 + (a1-a0)*i/steps for i in range(steps+1))]
        n = len(profile)
        for p, q in zip(rings, rings[1:]):
            for k in range(n): bm.faces.new((p[k], p[(k+1) % n], q[(k+1) % n], q[k]))
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        self.add(bm, mat, group, matrix, bevel)

    def item(self, name, matrix, group='static', file='common'):
        """Place a Sculta item: every part called <name>__<material> in sculta/<file>.sculta."""
        if file not in self._lib:
            glb = RAW / f'{self.name}.{file}.glb'
            run = subprocess.run([str(SCULTA), 'eval', '--strict', '--scene', '--json', '--out', str(glb), str(HERE/'sculta'/f'{file}.sculta')],
                                 capture_output=True, text=True)
            if run.returncode: sys.exit(f'sculta {file}: {run.stdout[-1500:]} {run.stderr[-500:]}')
            before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(glb)); self._lib[file] = {}
            for o in [o for o in bpy.data.objects if o not in before]:
                if o.type == 'MESH':
                    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
                    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
                    me = bpy.data.meshes.new('lib'); bm.to_mesh(me); bm.free()
                    self._lib[file][o.name.split('.')[0]] = me
            for o in [o for o in bpy.data.objects if o not in before]: bpy.data.objects.remove(o)
        names = {'dish': ('dish', 'feed', 'yoke', 'axle')}.get(name, (name,))
        found = [(k, me) for k, me in self._lib[file].items() if k.split('__')[0] in names]
        if not found: sys.exit(f'no Sculta item {name} in {file}: {sorted(self._lib[file])}')
        for key, me in found:
            bm = bmesh.new(); bm.from_mesh(me); self.add(bm, key.split('__')[1], group, matrix)

    # ---------- finish ----------
    def check(self):
        """Turn every rotating group (with what it carries) through a full circle and report new contacts."""
        def tree(want, turn=None):
            verts, faces, key = [], [], []
            for (g, mat), p in self.parts.items():
                if want(g):
                    b = len(verts); verts += [turn @ v for v in p['v']] if turn else p['v']
                    faces += [[b+i for i in f] for f in p['f']]; key += [(g, mat, tuple(p['k'][f[0]])) for f in p['f']]
            return BVHTree.FromPolygons(verts, faces), key, verts, faces
        for group, (at, axis) in self.pivots.items():
            if group.startswith(SLIDES): continue
            family = {group}
            for _ in self.pivots: family |= {g for g, p in self.parents.items() if p in family}
            fixed, fkey, *_ = tree(lambda g: g not in family)
            hits = {}
            for k in range(24):
                turn = Matrix.Translation(at) @ Matrix.Rotation(k*math.tau/24, 4, axis) @ Matrix.Translation(-at)
                moving, mkey, verts, faces = tree(lambda g: g in family, turn)
                for i, j in moving.overlap(fixed):
                    d = verts[faces[i][0]] - at; off = (d - axis.normalized()*d.dot(axis.normalized())).length
                    if off > .8: hits.setdefault((mkey[i][:2], fkey[j][:2]), []).append((k*15, off))
            for (a, b), at_ in sorted(hits.items()):
                print(f'HIT {self.name}: {".".join(a)} touches {".".join(b)} at {sorted({d for d, _ in at_})[:6]} deg, {max(o for _, o in at_):.1f} from the axis', flush=True)

    def finish(self):
        self.check()
        verts, tris = [], []
        for p in self.parts.values():
            b = len(verts); verts += p['v']; tris += [[b+i for i in f] for f in p['f']]
        tree = BVHTree.FromPolygons(verts, tris)
        dirs = []
        for i in range(18):
            z = 1 - (i+.5)/18*.95; r = math.sqrt(1-z*z); dirs.append(Vector((r*math.cos(i*2.39996), r*math.sin(i*2.39996), z)))
        made, total, pieces = [], 0, 0
        for (group, mat), p in sorted(self.parts.items()):
            me = bpy.data.meshes.new(f'{group}.{mat}'); me.from_pydata(p['v'], [], p['f']); me.update()
            me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(32))
            lit = MATS[mat][3] > 0
            col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            normals = [n.vector.copy() for n in me.vertex_normals]
            for i, v in enumerate(me.vertices):
                ao = 1.0
                if not lit:
                    q = Vector((0, 0, 1)).rotation_difference(normals[i]); o = v.co + normals[i]*.012; occ = 0
                    for d in dirs:
                        hit = tree.ray_cast(o, q @ d, 1.6)
                        if hit[0] is not None: occ += 1 - hit[3]/1.6*.7
                    ao = max(.12, 1 - occ/len(dirs)*1.05)
                    # handling and exhaust marks: broad patches, heavier where parts meet
                    if mat in ('hull', 'plate', 'radiator'):
                        ao *= 1 - .3*max(0, noise.noise(v.co*.9) + .5*noise.noise(v.co*4.1))*(1.5-ao)
                col.data[i].color = (*(c*ao for c in p['c'][i]), 1)
            pivot, axis = self.pivots.get(group, (Vector(), Vector((0, 0, 1))))
            k = np.array([(c - pivot)[:] for c in p['k']], dtype=np.float32)
            attr = me.attributes.new('_centre', 'FLOAT_VECTOR', 'POINT')
            attr.data.foreach_set('vector', np.stack([k[:, 0], k[:, 2], -k[:, 1]], 1).ravel())  # browser axes, written raw
            me.materials.append(material(mat))
            obj = bpy.data.objects.new(f'{group}.{mat}', me); bpy.context.scene.collection.objects.link(obj)
            obj['group'] = group
            if group != 'static':
                me.transform(Matrix.Translation(-pivot)); obj.location = pivot
                if self.parents.get(group): obj['parent'] = self.parents[group]
                obj['pivot'] = [pivot.x, pivot.z, -pivot.y]; obj['axis'] = [axis.x, axis.z, -axis.y]
            me.calc_loop_triangles(); total += len(me.loop_triangles); pieces += len({tuple(c) for c in p['k']}); made.append(obj)
        raw = RAW / f'{self.name}.out.glb'
        bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', export_extras=True, export_texcoords=False,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_attributes=True)
        out = OUT / f'{self.name}.glb'
        subprocess.run(['npx', 'gltf-transform', 'meshopt', str(raw), str(out)], cwd=ROOT, check=True, capture_output=True)
        print(f'MACHINE {self.name} tris={total} pieces={pieces} meshes={len(made)} kb={out.stat().st_size//1024}', flush=True)

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    _, metal, rough, glow = MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if glow: b.inputs['Emission Color'].default_value = (*MATS[name][0], 1); b.inputs['Emission Strength'].default_value = glow
    return m

def preview(name, close):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.010, .013, .018, 1)
    def area(at, size, power, color):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = color
        o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = at
        o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
    sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 4.5; sun.angle = .009; sun.color = (1, .95, .88)
    so = bpy.data.objects.new('s', sun); sc.collection.objects.link(so); so.rotation_euler = Vector((20, 17, -15)).to_track_quat('-Z', 'Y').to_euler()
    area((24, 14, 6), 12, 6000, (.62, .78, 1)); area((4, -34, -8), 18, 1500, (.8, .88, 1))
    sc.view_settings.view_transform = 'AgX'; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1200, 900
    for tag, at, look, lens in (('', (13, -39, 9), (0, 0, -1), 50), ('_close', *close, 50)):
        cam = bpy.data.cameras.new('c'); cam.lens = lens; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
        co.location = at; co.rotation_euler = (Vector(look)-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
        sc.render.filepath = str(PREV / f'{name}{tag}.png'); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    names = [a for a in args if not a.startswith('--')] or sorted(p.stem for p in (HERE/'machines').glob('*.py'))
    for name in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        spec = importlib.util.spec_from_file_location(name, HERE/'machines'/f'{name}.py')
        mod = importlib.util.module_from_spec(spec); mod.frame = frame; spec.loader.exec_module(mod)
        m = Machine(name); mod.build(m); m.finish()
        if '--preview' in args: preview(name, getattr(mod, 'CLOSE', ((-1.5, -11, 7.5), (-3.6, 0, 5.2))))
