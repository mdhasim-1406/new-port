"""Aircast: an orbital weather observatory. One great parabolic dish on a turning yoke, a short truss behind it,
five instrument pods hung from the truss on booms. Dish axis is D; the bowl faces the front and up.
Pieces are loose; the dish petals are separate curved panels that sit on visible back ribs."""
import bmesh
from math import cos, sin, tau, radians as rad
from mathutils import Matrix, Vector
# frame() is injected by build.py

CLOSE = ((-5.2, -11.5, 8.2), (0.0, -1.4, 4.4))   # close-up on the feed horn and the front of the dish

C = Vector((0, .5, 1.5))            # yoke pivot: the aim group turns about the vertical axis through here
D = Vector((0, -.866, .5))          # dish axis (unit): bowl opens toward the front and up
RIM, F, SKIN = 4.25, 2.6, .05       # dish radius, focal length (focus height above vertex), panel thickness
V = Vector((0, -.5, 4.4))           # dish vertex: the lowest rim point passes above the pedestal
T0 = V - D*.75                      # elevation axle, behind the bowl
DEPTH = RIM*RIM/(4*F)               # rim height above the vertex
X = Vector((1, 0, 0)); YD = D.cross(X)
M = Matrix.Translation(V) @ Matrix((X, YD, D)).transposed().to_4x4()   # dish-local to world

def prof(r, a):
    """Paraboloid point at radius r, angle a (dish-local, axis +Z)."""
    return Vector((r*cos(a), r*sin(a), r*r/(4*F)))

def nrm(r, a):
    """Unit normal of the paraboloid at (r, a), pointing into the bowl."""
    k = r/(2*F)
    return Vector((-k*cos(a), -k*sin(a), 1)).normalized()

def world(p): return M @ Vector(p)

def petal(m, r0, r1, a0, a1, mat, bolt=True):
    """One curved panel: a closed shell over the paraboloid patch, with a small bolt on its back."""
    nr, na = 4, 4
    bm = bmesh.new(); top, bot = {}, {}
    for i in range(nr+1):
        for j in range(na+1):
            r = r0 + (r1-r0)*i/nr; a = a0 + (a1-a0)*j/na
            p, n = prof(r, a), nrm(r, a)
            top[i, j] = bm.verts.new(p); bot[i, j] = bm.verts.new(p - n*SKIN)
    for i in range(nr):
        for j in range(na):
            for g in (top, bot): bm.faces.new((g[i, j], g[i+1, j], g[i+1, j+1], g[i, j+1]))
    perim = ([(0, j) for j in range(na+1)] + [(i, na) for i in range(1, nr+1)]
             + [(nr, j) for j in range(na-1, -1, -1)] + [(i, 0) for i in range(nr-1, 0, -1)])
    for p, q in zip(perim, perim[1:] + perim[:1]):
        bm.faces.new((top[p], top[q], bot[q], bot[p]))
    m.add(bm, mat, 'aim', M)
    if bolt:  # two fasteners on the back, each pinned into the rib under the panel
        for r, a in ((r0 + (r1-r0)*.3, a0 + (a1-a0)*.3), (r0 + (r1-r0)*.7, a0 + (a1-a0)*.7)):
            n = nrm(r, a)
            m.cyl(.035, .06, M @ frame(prof(r, a) - n*(SKIN+.03), n), 'dark', 'aim', 10)

def pod_body(m, x, y, z, i):
    """An instrument bay hung close under the truss: shared chassis, a different instrument in each."""
    down, front = (0, 0, -1), (0, -1, 0); at = Vector((x, y, z)); low = at - Vector((0, 0, .72))
    m.box((2.1, 1.5, 1.4), frame(at, (0, 0, 1)), 'hull', bevel=.12)
    m.box((1.7, .08, 1.0), frame(at + Vector((0, -.76, 0)), (0, 0, 1)), 'dark', bevel=.02)
    for sx in (-1, 1):
        for k in range(4): m.box((.07, 1.1, .16), frame(at + Vector((sx*1.07, 0, -.4+k*.27)), (0, 0, 1)), 'radiator', bevel=.01)
    m.cyl(.09, .08, frame(at + Vector((.65, -.82, .3)), front), 'warm', f'lamp{i}', 16)
    m.cyl(.85, .16, frame(low, down), 'plate', segs=32, bevel=.02)
    if i == 0:    # wide radiometer drum
        m.cyl(.7, .7, frame(low - Vector((0, 0, .4)), down), 'silicon', segs=32, bevel=.05)
        m.cyl(.74, .1, frame(low - Vector((0, 0, .55)), down), 'gold', segs=32)
    elif i == 1:  # sounding horn
        m.cyl(.3, .9, frame(low - Vector((0, 0, .5)), down), 'plate', segs=28, r2=.75)
        m.cyl(.62, .04, frame(low - Vector((0, 0, .94)), down), 'glass', segs=28)
    elif i == 2:  # twin telescope barrels
        for sx in (-.36, .36):
            m.cyl(.32, 1.2, frame(low + Vector((sx, 0, -.65)), down), 'hull', segs=28, bevel=.02)
            m.cyl(.35, .12, frame(low + Vector((sx, 0, -1.18)), down), 'dark', segs=28); m.cyl(.25, .04, frame(low + Vector((sx, 0, -1.25)), down), 'glass', segs=24)
    elif i == 3:  # phased array face, tilted forward
        turn = frame(low + Vector((0, -.15, -.45)), (0, -.45, -1))
        m.box((1.7, 1.3, .22), turn, 'dark', bevel=.04)
        for u in range(5):
            for v in range(4): m.box((.28, .26, .05), turn @ Matrix.Translation(((u-2)*.32, (v-1.5)*.3, .13)), 'silicon', bevel=.008)
        for sx in (-.5, .5): m.rod(low + Vector((sx, .3, 0)), low + Vector((sx, .1, -.45)), .08, 'plate')
    else:         # a small steerable dish
        m.item('dish', frame(low - Vector((0, 0, .08)), (0, -.55, -1)) @ Matrix.Scale(.72, 4))

def _sphere(r):
    import bmesh as _b
    bm = _b.new(); _b.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=r); return bm

def build(m):
    # ---------- the dish: five rings of curved petals, each its own piece ----------
    rings = [(.5, 1.2, 14), (1.2, 2.0, 18), (2.0, 2.8, 24), (2.8, 3.5, 30), (3.5, RIM-.03, 36)]
    for k, (r0, r1, n) in enumerate(rings):
        r0 = r0 + .03 if k else r0
        for i in range(n):
            a0, a1 = i*tau/n + .025, (i+1)*tau/n - .025
            mat = ('hull', 'plate', 'hull', 'plate', 'silicon')[k]   # one finish per ring: ceramic inner rings, dark outer ring
            petal(m, r0, r1, a0, a1, mat)

    # back ribs: 24 spokes on the convex side, each split into pieces that meet the hoops
    for i in range(24):
        a = i*tau/24
        pts = [world(prof(r, a) - nrm(r, a)*.12) for r in (.5, 1.5, 2.5, RIM-.05)]
        m.tube(pts[:3], .055, 'plate', 'aim', segs=8); m.tube(pts[2:], .055, 'plate', 'aim', segs=8)
        tip = prof(RIM, a)  # each rib ends in a bolted plate on the rim
        m.box((.3, .3, .16), M @ frame(tip - nrm(RIM, a)*.14, nrm(RIM, a), Vector((cos(a), sin(a), 0))), 'gold' if i % 4 == 0 else 'dark', 'aim')
    # back hoops, each in twelve 30-degree arcs
    for r in (1.6, 2.9, 3.95):
        for k in range(12):
            ts = [k*tau/12 + d*tau/36 for d in (0, 1, 2)]
            m.tube([world(prof(r, t) - nrm(r, t)*.17) for t in ts], .045, 'dark', 'aim', segs=8)
    # rim lip
    for k in range(12):
        ts = [k*tau/12 + d*tau/36 for d in (0, 1, 2)]
        m.tube([world(prof(RIM, t)) for t in ts], .12, 'hull', 'aim', segs=10)
    # rear hub and trunnion axle
    m.cyl(.62, .95, M @ Matrix.Translation((0, 0, -.6)), 'dark', 'aim', 32, bevel=.04)
    m.cyl(.55, .05, M @ Matrix.Translation((0, 0, .02)), 'dark', 'aim', 32)
    m.rod(T0 - X*1.7, T0 + X*1.7, .16, 'gold', 'aim', segs=16)

    # feed horn at the focus, carried by three struts from the rim
    m.cyl(.36, .8, M @ Matrix.Translation((0, 0, F-.2)), 'hull', 'aim', 24, r2=.15)
    m.cyl(.4, .08, M @ Matrix.Translation((0, 0, F-.58)), 'gold', 'aim', 28)
    for deg in (90, 210, 330):
        a = rad(deg)
        m.rod(world(prof(RIM-.05, a)), world(Vector((.36*cos(a), .36*sin(a), F-.58))), .07, 'plate', 'aim', segs=10)
        m.box((.42, .42, .3), M @ frame(prof(RIM-.05, a) + nrm(RIM, a)*.12, nrm(RIM, a), Vector((cos(a), sin(a), 0))), 'plate', 'aim', bevel=.04)

    # ---------- the yoke: turntable, crown and a fork to the trunnion ----------
    m.cyl(1.2, .14, frame(Vector((0, .5, 1.49)), (0, 0, 1)), 'gold', 'aim', 40, bevel=.02)   # bearing ring on the pedestal
    for s in (-1, 1): m.box((1.75, 1.1, .42), frame(Vector((s*.89, .5, 1.75)), (0, 0, 1)), 'hull', 'aim', bevel=.06)    # crown, two halves
    for s in (-1, 1):
        a_pt, b_pt = Vector((s*1.45, .5, 1.9)), T0 + X*(s*1.45)
        m.box((.34, .62, (b_pt-a_pt).length), frame((a_pt+b_pt)/2, b_pt-a_pt, (0, 1, 0)), 'hull', 'aim', bevel=.05)
        m.cyl(.5, .62, frame(T0 + X*(s*1.45), X*s), 'hull', 'aim', 32, bevel=.04)                 # elevation drive housing
        m.cyl(.4, .1, frame(T0 + X*(s*1.8), X*s), 'gold', 'aim', 32, bevel=.02)

    # ---------- static pedestal, its column to the floor, and the short truss behind the dish ----------
    m.cyl(1.4, .6, frame(Vector((0, .5, 1.1)), (0, 0, 1)), 'dark', 'static', 40, bevel=.04)
    m.rod(Vector((0, .5, .8)), Vector((0, .5, -6.2)), .32, 'hull')
    m.box((2.2, 2.0, .3), frame(Vector((0, .5, -6.5)), (0, 0, 1)), 'dark', 'static', bevel=.06)  # foot plate
    m.cyl(.45, .5, frame(Vector((0, .5, -6.2)), (0, 0, 1)), 'gold', 'static', 24)
    for s in (-1, 1):
        m.rod(Vector((0, .5, -3.0)), Vector((s*3.0, 3.4, -1.6)), .12, 'plate')
        m.rod(Vector((0, .5, -6.2)), Vector((s*2.6, 3.4, -2.9)), .1, 'plate')
    m.rod(Vector((0, .5, 1.0)), Vector((0, 3.4, -1.6)), .28, 'hull')
    m.pivot('aim', C, (0, 0, 1))
    nodes = [-6.6 + k*1.1 for k in range(13)]
    for y, z in ((3.4, -1.6), (4.2, -2.9), (4.8, -1.5)):
        m.rod(Vector((-6.6, y, z)), Vector((6.6, y, z)), .1, 'plate')
    for k, x in enumerate(nodes):
        m.rod(Vector((x, 3.4, -1.6)), Vector((x, 4.2, -2.9)), .05, 'dark', segs=6)
        m.rod(Vector((x, 4.8, -1.5)), Vector((x, 4.2, -2.9)), .05, 'dark', segs=6); m.rod(Vector((x, 3.4, -1.6)), Vector((x, 4.8, -1.5)), .05, 'dark', segs=6)
        if k < 12:
            m.rod(Vector((x, 3.4, -1.6)), Vector((x+1.1, 4.2, -2.9)), .045, 'dark', segs=6)
            m.rod(Vector((x, 4.2, -2.9)), Vector((x+1.1, 3.4, -1.6)), .045, 'dark', segs=6)

    # ---------- five pods on booms, each one different ----------
    for i, x in enumerate((-5.6, -2.8, 0, 2.8, 5.6)):
        for sx in (-.7, .7):  # hangers from both chords to the chassis lid
            for y, z in ((3.4, -1.6), (4.2, -2.9)):
                m.rod(Vector((x+sx, y, z)), Vector((x+sx, 3.8 + (y-3.8)*.9, -3.35)), .09, 'plate')
                m.box((.3, .3, .26), frame(Vector((x+sx, y, z)), (0, 0, 1)), 'dark', bevel=.03)
        pod_body(m, x, 3.8, -4.05, i)
