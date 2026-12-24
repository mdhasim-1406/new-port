"""The world: eight floating places, built procedurally in Blender with baked ambient occlusion in vertex colours.
Mechanical parts come from the Sculta sources in ../models. Front of every place is -Y (becomes +Z in the browser).
Animated node names are read by src/stage: spin_ orbit_ roll_ bob_ door_ lock_ lamp_ petal_ build_ gear_.
Run: blender -b --factory-startup -P build.py -- [names...]"""
import bpy, bmesh, json, math, pathlib, random, runpy, sys
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

HERE = pathlib.Path(__file__).parent
RAW = HERE.parent / 'models' / 'raw'
OUT = HERE.parent.parent / 'public' / 'world'; OUT.mkdir(parents=True, exist_ok=True)
PREV = HERE / 'previews'; PREV.mkdir(exist_ok=True)

def lin(h):
    return tuple(((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4 for i in (0, 2, 4))
BONE, SAND, SAND2, TERRA, VERD, TEAL = map(lin, ('efe2c9', 'd9b384', 'c2905f', 'ae5636', '4f9a8c', '1f555c'))
BRASS, SAFF, LEAF, LEAF2, ROCK, ROCK2, INK, WATER = map(lin, ('c8943c', 'ffb04a', '6f8f4a', '93a552', '8d6a58', '5d4444', '22323a', '5fa7a6'))

class Place:
    def __init__(self, name):
        self.name, self.parts, self.pivots = name, {}, {}
        self.rng = random.Random(name)
        self.spots = []
        self.extra = {'leaves': [], 'grass': [], 'falls': [], 'lamps': []}

    # ---------- geometry intake ----------
    def surface(self, color, mat):
        if mat in ('glow', 'cliff', 'paving', 'wood', 'water', 'window', 'roof', 'moss', 'slate'): return mat
        if color in (BRASS, INK): return 'metal'
        if color == WATER: return 'water'
        if color in (ROCK, ROCK2): return 'wood'
        if color in (LEAF, LEAF2): return 'moss'
        if color == BONE: return 'wall'
        if color in (SAND, SAND2): return 'block'
        if color == VERD: return 'roof'
        if color == TEAL: return 'window'
        return 'plaster'

    def add(self, verts, faces, color, node='static', mat='stone', smooth=False, jitter=.07, axis=None):
        mat = self.surface(color, mat)
        if mat in ('wall', 'block', 'cliff', 'paving', 'wood', 'moss'):
            color = tuple(1 - (1 - c) * .12 for c in color)
        p = self.parts.setdefault((node, mat), {'v': [], 'f': [], 'c': [], 's': [], 'u': []})
        base = len(p['v'])
        tint = 1 + self.rng.uniform(-jitter, jitter)
        p['v'] += verts
        p['c'] += [tuple(min(1, c*tint) for c in color)] * len(verts)
        p['f'] += [[base+i for i in f] for f in faces]
        p['s'] += [smooth] * len(faces)
        p['u'] += [axis] * len(faces)

    def emit(self, bm, matrix, color, **kw):
        bm.transform(matrix); bm.verts.index_update()
        self.add([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], color, **kw)
        bm.free()

    def pivot(self, node, at): self.pivots[node] = Vector(at)

    def spot(self, title, text, at, eye):
        """A place the visitor can fly to: `at` is what they look at, `eye` is where the camera sits (Blender axes)."""
        swap = lambda v: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
        self.spots.append({'title': title, 'text': text, 'at': swap(at), 'eye': swap(eye), '_at': Vector(at), '_eye': Vector(eye)})

    # ---------- primitives ----------
    def box(self, c, s, color, rz=0, bevel=.07, rx=0, ry=0, **kw):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=Vector(s), verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(s)*.3), segments=1, affect='EDGES', profile=.5)
        self.emit(bm, Matrix.LocRotScale(Vector(c), Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X'), None), color, **kw)

    def cyl(self, c, r, h, color, r2=None, seg=24, rx=0, ry=0, rz=0, **kw):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
        kw.setdefault('smooth', seg >= 16)
        if not rx and not ry and seg >= 12: kw.setdefault('axis', (c[0], c[1], max(r, r if r2 is None else r2)))
        if color == TERRA and r2 is not None and r2 < r*.3: kw['mat'] = 'roof'
        self.emit(bm, Matrix.LocRotScale(Vector(c), Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X'), None), color, **kw)

    def dome(self, c, r, color, squash=1.0, seg=32, **kw):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=16, radius=r)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context='VERTS')
        kw.setdefault('smooth', True)
        kw.setdefault('axis', (c[0], c[1], r*.8))
        if color in (VERD, TERRA): kw['mat'] = 'roof'
        self.emit(bm, Matrix.LocRotScale(Vector(c), None, Vector((1, 1, squash))), color, **kw)

    def ball(self, c, r, color, sub=3, rough=0.0, scale=(1, 1, 1), **kw):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        off = Vector((self.rng.random()*9, self.rng.random()*9, self.rng.random()*9))
        for v in bm.verts:
            v.co *= 1 + rough*noise.fractal(v.co*(1.6/max(r, .01)) + off, 1, 2, 3)
        self.emit(bm, Matrix.LocRotScale(Vector(c), None, Vector(scale)), color, **kw)

    def torus(self, c, R, r, color, seg=64, tube=8, a0=0, a1=math.tau, rx=0, ry=0, rz=0, **kw):
        closed = abs(a1-a0-math.tau) < 1e-4
        n = seg if closed else seg+1
        m = Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X')
        vs = []
        for i in range(n):
            a = a0 + (a1-a0)*i/seg
            for j in range(tube):
                b = math.tau*j/tube
                vs.append(m @ Vector(((R+r*math.cos(b))*math.cos(a), (R+r*math.cos(b))*math.sin(a), r*math.sin(b))) + Vector(c))
        fs = [[i*tube+j, ((i+1) % n)*tube+j, ((i+1) % n)*tube+(j+1) % tube, i*tube+(j+1) % tube]
              for i in range(seg) for j in range(tube)]
        kw.setdefault('smooth', True)
        self.add(vs, fs, color, **kw)

    def arcwall(self, c, ri, ro, h, a0, a1, color, seg=40, plane='XY', **kw):
        """Curved wall (plane XY, extruded up) or arch (plane XZ, extruded in depth)."""
        vs = []
        for i in range(seg+1):
            a = a0 + (a1-a0)*i/seg
            for r, e in ((ri, 0), (ro, 0), (ro, h), (ri, h)):
                x, y = r*math.cos(a), r*math.sin(a)
                vs.append(Vector(c) + (Vector((x, y, e)) if plane == 'XY' else Vector((x, e-h/2, y))))
        fs = [[i*4+j, i*4+(j+1) % 4, (i+1)*4+(j+1) % 4, (i+1)*4+j] for i in range(seg) for j in range(4)]
        fs += [[3, 2, 1, 0], [seg*4, seg*4+1, seg*4+2, seg*4+3]]
        if plane != 'XY': fs = [f[::-1] for f in fs]
        self.add(vs, fs, color, **kw)

    # ---------- architecture kit ----------
    def column(self, x, y, z, h, r, color=BONE, **kw):
        self.box((x, y, z+.12), (r*3, r*3, .24), SAND2, **kw)
        self.cyl((x, y, z+h/2), r*1.12, h-.4, color, r2=r*.88, seg=14, **kw)
        self.torus((x, y, z+.32), r*1.15, r*.22, SAND, seg=20, tube=6, **kw)
        self.torus((x, y, z+h-.36), r*.95, r*.2, SAND, seg=20, tube=6, **kw)
        self.box((x, y, z+h-.12), (r*3.1, r*3.1, .24), SAND2, **kw)

    def cupola(self, x, y, z, r, roof=VERD, posts=8):
        self.cyl((x, y, z+.15), r*1.18, .3, SAND2, seg=posts*2)
        for i in range(posts):
            a = math.tau*i/posts
            self.column(x+r*math.cos(a), y+r*math.sin(a), z+.3, r*1.3, r*.09)
        top = z+.3+r*1.3
        self.cyl((x, y, top+.14), r*1.25, .28, BONE, seg=32)
        self.dome((x, y, top+.28), r*1.08, roof, squash=.95, mat='metal')
        self.ball((x, y, top+.28+r*1.08), r*.14, BRASS, mat='metal')
        self.cyl((x, y, top+.28+r*1.32), r*.035, r*.55, BRASS, mat='metal', seg=8)

    def lamp(self, x, y, z, node='static', h=1.3):
        self.cyl((x, y, z+h/2), .06, h, INK, seg=8, mat='metal')
        self.ball((x, y, z+h+.14), .2, SAFF, sub=2, node=node, mat='glow', smooth=True, jitter=0)
        if node == 'static': self.extra['lamps'].append([x, y, z+h+.14, 1.6])
        self.cyl((x, y, z+h+.38), .26, .2, VERD, r2=.02, seg=8, mat='metal')

    def clump(self, x, y, z, rx, rz, color, cards=None):
        self.extra['leaves'].append([x, y, z, rx, rz, *[round(c, 3) for c in color], cards or int(46*max(rx, rz*.6))])

    def tree(self, x, y, z, s=1.0, leaf=None):
        leaf = leaf or self.rng.choice((LEAF, LEAF2, LEAF2, TERRA))
        self.cyl((x, y, z+.6*s), .15*s, 1.25*s, ROCK2, r2=.07*s, seg=8, mat='wood')
        for dx, dy in ((.35, .1), (-.3, -.15)):
            self.box((x+dx*s*.5, y+dy*s*.5, z+1.15*s), (.08*s, .08*s, .8*s), ROCK2, rz=dx, ry=dx*1.6, bevel=0, mat='wood')
        for dx, dy, dz, rad in ((0, 0, 1.75, .78), (.5, .12, 1.35, .52), (-.45, -.2, 1.42, .55), (.05, .35, 2.2, .46)):
            self.clump(x+dx*s, y+dy*s, z+dz*s, rad*s, rad*s*.85, leaf)

    def cypress(self, x, y, z, h):
        self.cyl((x, y, z+h*.15), .1, h*.3, ROCK2, seg=6, mat='wood')
        for i in range(5):
            k = i/4
            self.clump(x, y, z+h*(.24+k*.68), h*.17*(1-k*.62), h*.14, TEAL if i % 2 else LEAF, cards=int(h*7*(1-k*.5)))

    def turf(self, R, count, z=.08, inner=.62):
        r = self.rng
        for _ in range(count):
            a = r.uniform(0, math.tau); d = R*math.sqrt(r.uniform(inner*inner, .9))
            if -2.0 < math.atan2(math.sin(a), math.cos(a)) < -1.14: continue
            for _ in range(3):
                self.extra['grass'].append([d*math.cos(a)+r.uniform(-.4, .4), d*math.sin(a)+r.uniform(-.4, .4), z, r.uniform(.28, .6)])

    def stairs(self, x, y, z, w, n, color=BONE, rise=.18, run=.42):
        for i in range(n):
            self.box((x, y - (n-i)*run + run/2, z - (n-1-i)*rise - rise/2), (w, run+.05, rise), color, bevel=.03)

    def rail(self, R, z, a0=0, a1=math.tau, gap=.62, color=BONE, cx=0, cy=0):
        n = int(R*abs(a1-a0)/gap)
        for i in range(n+1):
            a = a0 + (a1-a0)*i/n
            self.box((cx+R*math.cos(a), cy+R*math.sin(a), z+.28), (.14, .14, .56), color, rz=a, bevel=.03)
        self.torus((cx, cy, z+.6), R, .08, color, seg=max(24, n*2), tube=6, a0=a0, a1=a1, smooth=True)

    def island(self, R, depth=None, top=SAND, trees=10, seed_ang=0):
        """Paved top at z=0, layered cliff and hanging rock below, stray boulders around."""
        r = self.rng; depth = depth or R*1.05
        off = Vector((r.random()*20, r.random()*20, r.random()*20))
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
        for v in bm.verts:
            p = v.co.copy()
            n = noise.fractal(p*2.1+off, .9, 2.1, 4)
            if p.z > 0:
                v.co = Vector((p.x*R*.98, p.y*R*.98, -.35 - (1-p.z)*.25))
            else:
                k = (-p.z)
                pinch = 1 - .62*k**1.4
                stepped = math.floor((k*depth)/1.3)*1.3/depth
                v.co = Vector((p.x*R*pinch*(1+.2*n), p.y*R*pinch*(1+.2*n), -.45 - (stepped*.6+k*.4)*depth*(1+.35*max(0, n))))
        for v in bm.verts:
            v.index
        bm.verts.index_update()
        verts = [v.co.copy() for v in bm.verts]
        groups = {}
        for f in bm.faces:
            z = sum(v.co.z for v in f.verts)/3
            band = int(-z/1.25) % 4
            groups.setdefault(band, []).append([v.index for v in f.verts])
        bm.free()
        for band, faces in groups.items():
            used = sorted({i for f in faces for i in f}); remap = {o: n for n, o in enumerate(used)}
            self.add([verts[i] for i in used], [[remap[i] for i in f] for f in faces],
                     (ROCK, SAND2, ROCK2, ROCK)[band], jitter=.05, mat='cliff')
        self.cyl((0, 0, -.22), R, .44, BONE, seg=72, smooth=False)
        self.cyl((0, 0, .03), R*.93, .1, top, seg=72, smooth=False, mat='paving')
        self.turf(R*.93, int(R*26))
        for i in range(34):
            a = r.uniform(0, math.tau); d = R*r.uniform(.93, 1.0)
            self.clump(d*math.cos(a), d*math.sin(a), r.uniform(-1.4, -.1), r.uniform(.45, .9), r.uniform(.35, .9), r.choice((LEAF, LEAF2)))
        for k in (.8, .56, .32):
            self.torus((0, 0, .085), R*k, .055, SAND2, seg=96, tube=4)
        for i in range(trees):
            a = seed_ang + math.tau*i/trees + r.uniform(-.2, .2)
            if -2.25 < math.atan2(math.sin(a), math.cos(a)) < -.9: continue
            self.tree(R*.84*math.cos(a), R*.84*math.sin(a), .05, r.uniform(.7, 1.15))

    def sculta(self, file, group, node, matrix, color, mat='metal'):
        """Import one named group from a Sculta GLB, recolour it and place it."""
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(RAW / f'{file}.glb'))
        for o in [o for o in bpy.data.objects if o not in before]:
            if o.type == 'MESH' and o.name.split('__')[0] == group:
                kind = o.name.split('__')[1].rstrip('0123456789.')
                col = {'silver': color, 'red': BRASS, 'brass': BRASS, 'dark': INK, 'ceramic': BONE, 'glow': SAFF, 'glass': WATER}[kind]
                bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
                bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
                self.emit(bm, matrix, col, node=node, mat='glow' if kind == 'glow' else mat)
        for o in [o for o in bpy.data.objects if o not in before]:
            bpy.data.objects.remove(o)

    # ---------- finish: subdivide, bake AO, export ----------
    def finish(self):
        objs = []
        for (node, mat), p in self.parts.items():
            me = bpy.data.meshes.new(f'{node}.{mat}')
            me.from_pydata(p['v'], [], p['f']); me.update()
            uv = me.uv_layers.new(name='UVMap').data
            scale = {'wall': 3.6, 'block': 3.6, 'roof': 2.6, 'plaster': 3.0, 'cliff': 7.5, 'paving': 4.2, 'wood': 1.6, 'metal': 1.8, 'moss': 3.0}.get(mat, 2.0)
            for poly, axis in zip(me.polygons, p['u']):
                n = poly.normal
                pts = [me.vertices[me.loops[l].vertex_index].co for l in poly.loop_indices]
                if abs(n.z) > (.93 if axis else .6):
                    coords = [(q.x, q.y) for q in pts]
                elif axis:
                    cx, cy, rad = axis
                    ang = [math.atan2(q.y-cy, q.x-cx) for q in pts]
                    if max(ang) - min(ang) > math.pi: ang = [a + math.tau if a < 0 else a for a in ang]
                    repeats = max(1, round(math.tau*rad/scale))
                    coords = [(a/math.tau*repeats*scale, q.z) for a, q in zip(ang, pts)]
                else:
                    t = Vector((-n.y, n.x, 0)).normalized()
                    coords = [(q.dot(t), q.z) for q in pts]
                for l, (u, v) in zip(poly.loop_indices, coords):
                    uv[l].uv = (.5 + u/scale/64, .5 + v/scale/64)
            col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            for i, c in enumerate(p['c']): col.data[i].color = (*c, 1)
            me.polygons.foreach_set('use_smooth', p['s'])
            bm = bmesh.new(); bm.from_mesh(me)
            if node == 'static':
                long = [e for e in bm.edges if e.calc_length() > 1.6]
                if long: bmesh.ops.subdivide_edges(bm, edges=long, cuts=2, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
            bm.to_mesh(me); bm.free()
            objs.append((node, mat, me))
        verts, tris = [], []
        for node, mat, me in objs:
            if node.startswith(('bob_', 'build_', 'door_')): continue
            base = len(verts); verts += [v.co.copy() for v in me.vertices]
            tris += [[base+i for i in f.vertices] for f in me.polygons]
        tree = BVHTree.FromPolygons(verts, tris)
        def leafy(a, b, pad):
            ab = b - a
            for x, y, z, rad, *_ in self.extra['leaves']:
                c = Vector((x, y, z)); t = max(0, min(1, (c-a).dot(ab)/max(ab.length_squared, 1e-6)))
                if (a + ab*t - c).length < rad*1.15 + pad: return True
            return False
        def clear(eye, at):
            ray = at - eye
            d = ray.normalized()
            near = tree.find_nearest(eye)[3]
            if near is not None and near < 1.8: return False
            if tree.ray_cast(eye, d, ray.length*.75)[0] is not None: return False
            if leafy(eye, eye + ray*.7, 0) or leafy(eye, eye, 1.6): return False
            side = d.orthogonal().normalized()
            for k in range(6):
                q = d + (Matrix.Rotation(k*math.tau/6, 3, d) @ side)*.32
                if tree.ray_cast(eye, q.normalized(), 3.6)[0] is not None: return False
            return True
        for s in self.spots:
            eye, at = s['_eye'], s['_at']
            v = eye - at
            dist, yaw, pitch = min(max(v.length, 12), 18), math.atan2(v.y, v.x), math.asin(max(-1, min(1, v.z/v.length)))
            options = ((dist*f, yaw+dy, min(1.35, pitch+dp)) for dp in (0, .2, .45, .7, 1.0) for f in (1, 1.25, 1.5)
                       for dy in (0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2))
            for d, y, p in options:
                q = at + Vector((math.cos(p)*math.cos(y), math.cos(p)*math.sin(y), math.sin(p)))*d
                if clear(q, at):
                    s['eye'] = [round(q.x, 3), round(q.z, 3), round(-q.y, 3)]
                    break
            else:
                print(f"SPOT BLOCKED {self.name}: {s['title']}", flush=True)
        dirs = []
        for i in range(22):
            z = 1 - (i+.5)/22*.92; rr = math.sqrt(1-z*z); a = i*2.39996
            dirs.append(Vector((rr*math.cos(a), rr*math.sin(a), z)))
        for node, mat, me in objs:
            if mat == 'glow': continue
            col = me.color_attributes['Col'].data
            normals = [n.vector.copy() for n in me.vertex_normals]
            for i, v in enumerate(me.vertices):
                n = normals[i]; q = Vector((0, 0, 1)).rotation_difference(n)
                origin = v.co + n*.03; occ = 0.0
                for d in dirs:
                    hit = tree.ray_cast(origin, q @ d, 3.2)
                    if hit[0] is not None: occ += 1 - (hit[3]/3.2)*.7
                ao = max(0, 1 - occ/len(dirs)*1.15)
                grain = 1 + .09*noise.noise(v.co*1.7) + .06*noise.noise(v.co*5.3)
                c = col[i].color
                # shadows lean cool and violet-brown, like open-sky bounce
                col[i].color = tuple(min(1, c[k]*grain*((.34, .30, .40)[k] + (1-(.34, .30, .40)[k])*ao)) for k in range(3)) + (1,)
        return objs

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Col'
    nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = {'metal': .38, 'glow': .5, 'water': .1, 'window': .12}.get(name, .85)
    b.inputs['Metallic'].default_value = .55 if name in ('metal', 'window') else 0
    if name == 'glow':
        nt.links.new(a.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 3.5
    return m

def export(place):
    objs = place.finish()
    nodes, total = {}, 0
    for node, mat, me in objs:
        me.materials.append(material(mat))
        nodes.setdefault(node, []).append(me)
        me.calc_loop_triangles(); total += len(me.loop_triangles)
    for node, meshes in nodes.items():
        made = []
        for me in meshes:
            o = bpy.data.objects.new(node, me); bpy.context.scene.collection.objects.link(o); made.append(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in made: o.select_set(True)
        bpy.context.view_layer.objects.active = made[0]
        if len(made) > 1: bpy.ops.object.join()
        obj = bpy.context.view_layer.objects.active; obj.name = node
        pv = place.pivots.get(node) if node != 'static' else None
        if pv is not None:
            obj.data.transform(Matrix.Translation(-pv)); obj.location = pv
            obj['pivot'] = [pv.x, pv.z, -pv.y]  # browser axes; survives mesh quantisation
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{place.name}.glb'), export_format='GLB', export_materials='EXPORT',
                              export_texcoords=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    # sidecar in browser axes
    swap = lambda r: [round(r[0], 3), round(r[2], 3), round(-r[1], 3), *[round(v, 3) for v in r[3:]]]
    (OUT / f'{place.name}.json').write_text(json.dumps({**{k: [swap(r) for r in v] for k, v in place.extra.items()}, 'spots': [{k: v for k, v in s.items() if k[0] != '_'} for s in place.spots]}, separators=(',', ':')))
    print(f'PLACE {place.name} tris={total} nodes={len(nodes)} leaves={len(place.extra["leaves"])} grass={len(place.extra["grass"])}', flush=True)

def preview(name, R):
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('c'); cam.lens = 55
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
    d = Vector((.45, -1, .42)).normalized(); co.location = Vector((0, 0, R*.25)) + d*R*4.3
    co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 3.6; sun.color = (1, .78, .55); sun.angle = .05
    so = bpy.data.objects.new('s', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(58), 0, math.radians(-48))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (*lin('a9bfc4'), 1); bg.inputs[1].default_value = .85
    sc.view_settings.view_transform = 'Standard'
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.render.resolution_x = sc.render.resolution_y = 560
    sc.render.filepath = str(PREV / f'{name}.png'); bpy.ops.render.render(write_still=True)

sys.path.insert(0, str(HERE))
import places

if __name__ == '__main__':
    wanted = [a for a in sys.argv[sys.argv.index('--')+1:] if not a.startswith('--')] if '--' in sys.argv else []
    for name, (fn, R) in places.PLACES.items():
        if wanted and name not in wanted: continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        place = Place(name); fn(place, sys.modules[__name__]); places.dress(place, sys.modules[__name__])
        district = HERE / 'districts' / f'{name}.py'
        if district.exists(): runpy.run_path(str(district))['build'](place, sys.modules[__name__])
        export(place)
        if '--preview' in sys.argv: preview(name, R)
