"""Helpdesk: four nested gimbal rings around a sealed core, hung in a static cradle.

Ring k turns about A[k] and lies in the plane of A[k] and A[k+1]. Its shafts sit on A[k] and
land on a lug carried by ring k-1 (ring0 lands on the cradle). The sealed core is two halves
that slide apart along A4 on a spine carried by ring3.
"""
import bmesh
import math
from mathutils import Vector

# frame() is injected by build.py

R = (7.4, 6.0, 4.7, 3.5)          # ring centre-line radii
GAP = (40, 220, 130, 310)         # centre of each ring's gap, degrees
HALF_GAP = 12.5                   # gap is 25 degrees wide
CLOSE = ((-2.6, -9.0, 3.4), (-1.0, 0.0, 0.2))


def circ(r, u, v, t, dr=0., dw=0.):
    """Point at angle t (degrees) on a ring of radius r in plane (u, v); dr is radial, dw along u x v."""
    c, s = math.cos(math.radians(t)), math.sin(math.radians(t))
    return (u * c + v * s) * (r + dr) + u.cross(v) * dw


def radial(u, v, t):
    c, s = math.cos(math.radians(t)), math.sin(math.radians(t))
    return u * c + v * s


def tangent(u, v, t):
    c, s = math.cos(math.radians(t)), math.sin(math.radians(t))
    return v * c - u * s


def arcs(gap, n):
    """n segments filling the ring outside its gap, with a small seam between each."""
    a = gap + HALF_GAP; step = (360 - 2 * HALF_GAP) / n
    return [(a + i * step + .25, a + (i + 1) * step - .25) for i in range(n)]


def u_ref(axis): return axis.orthogonal().normalized()


def build(m):
    f = frame  # noqa: F821
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

    # turning axes; each consecutive pair is orthogonal, so the rings hang at different tilts
    A = [Z, X, Vector((0, .8, .6)).normalized()]
    A.append((Vector((.5, .25, -.8)) - A[2] * Vector((.5, .25, -.8)).dot(A[2])).normalized())
    A.append((X - A[3] * X.dot(A[3])).normalized())
    for k in range(4): m.pivot(f'ring{k}', (0, 0, 0), A[k], f'ring{k-1}' if k else None)
    m.pivot('door0', (0, 0, 0), A[4], 'ring3'); m.pivot('door1', (0, 0, 0), -A[4], 'ring3')

    def cp(k, t, dr=0., dw=0.): return circ(R[k], A[k+1], A[k], t, dr, dw)
    def rd(k, t): return radial(A[k+1], A[k], t)
    def tn(k, t): return tangent(A[k+1], A[k], t)
    def wv(k): return A[k+1].cross(A[k])

    def sweep(k, prof, t0, t1, mat, g, bevel=.02, steps=2):
        """Sweep a closed (dr, dw) profile of ring k from angle t0 to t1 as one piece."""
        bm = bmesh.new(); rings = []
        for i in range(steps + 1):
            t = t0 + (t1 - t0) * i / steps
            rings.append([bm.verts.new(cp(k, t, dr, dw)) for dr, dw in prof])
        n = len(prof)
        for a, b in zip(rings, rings[1:]):
            for j in range(n): bm.faces.new((a[j], a[(j+1) % n], b[(j+1) % n], b[j]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        m.add(bm, mat, g, bevel=bevel)

    def cap(k, t, size, mat, g):
        """End cap at a gap edge: size = (radial, across, along-ring)."""
        m.box(size, f(cp(k, t), tn(k, t), wv(k)), mat, g, bevel=.03)

    def bearings(k):
        """Ring k's two shafts on A[k], each a gold-collared bar to ring k-1's lug (or the cradle for ring0)."""
        g = f'ring{k}'
        for s in (1, -1):
            p = A[k] * (s * R[k])
            q = A[k] * (s * R[k-1]) if k else Z * (s * 8.5)
            m.rod(p, q, .2, 'dark', g, segs=8)
            m.cyl(.44, .36, f((p + q) / 2, A[k], wv(k)), 'gold', g, segs=28, bevel=.03)
            m.cyl(.4, .3, f(p + A[k] * (s * .1), A[k], wv(k)), 'dark', g, segs=24, bevel=.03)

    def lug_for_inner(k):
        """Lugs on ring k where ring k+1's shafts land (on A[k+1], at angles 0 and 180)."""
        for s in (1, -1):
            m.box((1.0, 1.15, .72), f(A[k+1] * (s * R[k]), A[k+1], wv(k)), 'plate', f'ring{k}', bevel=.07)

    # ---------- ring0: heavy ceramic box ring, dark service panels, four bolts a segment ----------
    k = 0
    for i, (t0, t1) in enumerate(arcs(GAP[0], 30)):
        sweep(k, [(-.5, -.42), (-.38, -.55), (.38, -.55), (.5, -.42), (.5, .42), (.38, .55), (-.38, .55), (-.5, .42)], t0, t1, 'hull' if i % 5 else 'plate', 'ring0', bevel=.02)
        sweep(k, [(-.57, -.2), (-.5, -.2), (-.5, .2), (-.57, .2)], t0, t1, 'dark', 'ring0', bevel=.01)
        if i % 2 == 0:
            sweep(k, [(.5, -.26), (.57, -.26), (.57, .26), (.5, .26)], t0, t1, 'dark', 'ring0', bevel=.01)
        for ta in (t0 + .25 * (t1 - t0), t0 + .75 * (t1 - t0)):
            for dw in (-.32, .32):
                m.cyl(.05, .08, f(cp(k, ta, .5, dw), rd(k, ta), wv(k)), 'dark', 'ring0', segs=10)
    for t in (GAP[0] + HALF_GAP, GAP[0] + 360 - HALF_GAP): 
        cap(k, t, (1.6, 1.7, .8), 'dark', 'ring0')
        for dw in (-.55, .55): m.box((1.68, .16, .5), f(cp(k, t, 0, dw), tn(k, t), wv(k)), 'gold', 'ring0')
        m.box((.7, .3, .86), f(cp(k, t), tn(k, t), wv(k)), 'cold', 'ring0', bevel=.02)
    bearings(0)
    lug_for_inner(0)

    # ---------- ring1: open truss, two rails, cross bars and diagonals ----------
    k = 1
    arc1 = arcs(GAP[1], 30)
    for s in (1, -1):
        for t0, t1 in arc1:
            sweep(k, [(-.17, s*.3), (.17, s*.3), (.17, s*.54), (-.17, s*.54)], t0, t1, 'dark', 'ring1', bevel=.01, steps=1)
    for t0, t1 in arc1:
        m.rod(cp(k, t0, 0, .43), cp(k, t0, 0, -.43), .045, 'plate', 'ring1', segs=6)
        m.rod(cp(k, t0, 0, .43), cp(k, t1, 0, -.43), .045, 'plate', 'ring1', segs=6)
    for t in (GAP[1] + HALF_GAP, GAP[1] + 360 - HALF_GAP): cap(k, t, (.3, 1.1, .25), 'plate', 'ring1')
    bearings(1)
    lug_for_inner(1)

    # ---------- ring2: silicon tiles alternating with ceramic, bolted at each tile ----------
    k = 2
    for i, (t0, t1) in enumerate(arcs(GAP[2], 30)):
        sweep(k, [(-.3, -.46), (.24, -.46), (.24, .46), (-.3, .46)], t0, t1, 'dark' if i % 5 else 'hull', 'ring2', bevel=.02)
        if i % 5:
            for w0, w1 in ((-.45, -.02), (.02, .45)): sweep(k, [(.25, w0), (.3, w0), (.3, w1), (.25, w1)], t0, t1, 'silicon', 'ring2', bevel=.008)
            for s in (-1, 1): sweep(k, [(-.26, s*.47), (.2, s*.47), (.2, s*.51), (-.26, s*.51)], t0, t1, 'silicon', 'ring2', bevel=.008)
        ta = (t0 + t1) / 2
        m.cyl(.05, .08, f(cp(k, ta, .3, 0), rd(k, ta), wv(k)), 'gold', 'ring2', segs=8)
    for t in (GAP[2] + HALF_GAP, GAP[2] + 360 - HALF_GAP): cap(k, t, (.6, 1.0, .25), 'plate', 'ring2')
    bearings(2)
    lug_for_inner(2)

    # ---------- ring3: slim dark section with gold lips ----------
    k = 3
    for t0, t1 in arcs(GAP[3], 30):
        sweep(k, [(-.13, -.13), (.13, -.13), (.13, .13), (-.13, .13)], t0, t1, 'dark', 'ring3', bevel=.01)
        sweep(k, [(.13, -.15), (.2, -.15), (.2, .15), (.13, .15)], t0, t1, 'gold', 'ring3', bevel=.01)
    for t in (GAP[3] + HALF_GAP, GAP[3] + 360 - HALF_GAP): cap(k, t, (.45, .4, .25), 'gold', 'ring3')
    bearings(3)
    lug_for_inner(3)

    # spine through the core along A4, carried by ring3 at its two poles
    m.rod(-A[4] * R[3], A[4] * R[3], .2, 'dark', 'ring3', segs=16)
    for s, g in ((1, 'door0'), (-1, 'door1')):  # polar collars grip the shaft
        m.cyl(.8, .3, f(A[4] * (s * 2.32), A[4], u_ref(A[4])), 'plate', g, segs=32, bevel=.04)
        m.cyl(.5, .3, f(A[4] * (s * 2.55), A[4], u_ref(A[4])), 'gold', g, segs=28, bevel=.03)
    for s in (1, -1): m.cyl(.2, .34, f(A[4] * (s * R[3]), A[4], wv(3)), 'gold', 'ring3', segs=14)

    m.cyl(.5, 1.3, f(Vector(), A[4], u_ref(A[4])), 'warm', 'ring3', segs=24, bevel=.08)  # what the halves protect

    # ---------- sealed core: two armoured halves split on the plane normal to A4 ----------
    u0 = (X - A[4] * X.dot(A[4])).normalized(); v0 = A[4].cross(u0)
    turn = Y.rotation_difference(A[4]).to_matrix().to_4x4()
    for sign, g in ((1, 'door0'), (-1, 'door1')):
        # twelve gores by two latitude bands per half (pole to 45, 45 to 90 degrees), hairline seams between
        for qa, qb in ((0, 45), (45, 90)):
            outer = [(2.3 * math.sin(math.radians(q)), sign * 2.3 * math.cos(math.radians(q))) for q in range(qa, qb + 1, 9)]
            inner = [(1.95 * math.sin(math.radians(q)), sign * 1.95 * math.cos(math.radians(q))) for q in range(qb, qa - 1, -9)]
            prof = outer + inner
            for w in range(12):
                a0 = math.radians(w * 30 + .8); a1 = math.radians((w + 1) * 30 - .8)
                m.sector(prof, a0, a1, 'silicon' if qa and w % 3 == 0 else 'hull', g, steps=3, bevel=.01, matrix=turn)
        band = [(2.36, 0.), (2.5, 0.), (2.5, sign * .22), (2.36, sign * .22)]
        for w in range(12):  # equatorial gold band in twelve arcs, each under 3 units
            m.sector(band, math.radians(w * 30 + .6), math.radians((w + 1) * 30 - .6), 'gold', g, steps=2, bevel=.01, matrix=turn)
        for th in range(0, 360, 30):  # bolt heads on the band
            d = radial(u0, v0, th)
            m.cyl(.06, .08, f(d * 2.5 + A[4] * (sign * .11), d, A[4]), 'dark', g, segs=8)
    # the one warm lamp: a bead on the seam, belonging to door0
    m.box((.36, .36, .4), f(u0 * 2.42 + A[4] * .34, u0, A[4]), 'dark', 'door0', bevel=.03)
    m.box((.16, .16, .26), f(u0 * 2.5 + A[4] * .34, u0, A[4]), 'warm', 'door0', bevel=.02)

    # ---------- static cradle: a bridge over each pole, carried by a braced spine and a service module behind ----------
    B, P = 8.5, 8.8  # bridge height, spine distance; the outer ring sweeps out to 8.0
    for z in (B, -B):
        for x in (-.32, .32): m.rod(Vector((x, -.6, z)), Vector((x, P, z)), .13, 'plate', 'static', segs=10)
        for y in range(0, 9, 2): m.box((.9, .14, .2), f(Vector((0, y, z)), Z, Y), 'dark', 'static')
        m.cyl(.55, .5, f(Vector((0, 0, z)), Z, X), 'gold', 'static', segs=32, bevel=.04)
        m.cyl(.7, .2, f(Vector((0, 0, z*1.03)), Z, X), 'dark', 'static', segs=32, bevel=.03)
        s = 1 if z > 0 else -1
        for x in (-.32, .32): m.rod(Vector((x, 4.5, z)), Vector((x, P, s*3.0)), .1, 'plate', 'static', segs=10)
    for x in (-.32, .32): m.rod(Vector((x, P, -B)), Vector((x, P, B)), .16, 'plate', 'static', segs=12)
    for k in range(-5, 6): m.box((.9, .2, .16), f(Vector((0, P, k*1.5)), Z, Y), 'dark', 'static')
    m.box((2.6, 1.3, 2.8), f(Vector((0, P+.9, 0)), Z, Y), 'hull', 'static', bevel=.14)
    m.box((2.0, .1, 2.0), f(Vector((0, P+.22, 0)), Z, Y), 'dark', 'static', bevel=.02)
    for x in (-.5, .5): m.box((.5, .06, .26), f(Vector((x, P+.15, .6)), Z, Y), 'window', 'static', bevel=.01)
    for s in (-1, 1):  # radiators either side of the module
        m.rod(Vector((s*1.2, P+.9, 0)), Vector((s*5.6, P+.9, 0)), .09, 'gold', 'static', segs=10)
        for n in range(3):
            for z in (-.95, .95): m.box((1.3, .06, 1.6), f(Vector((s*(2.2+n*1.42), P+.86, z)), Z, Y), 'radiator', 'static', bevel=.015)
