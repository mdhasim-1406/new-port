"""Aegis: a small warm reactor core inside a cage of eight thick curved shield segments.

Segments sit on the eight cube-corner directions. Each is a gnomonic patch of a sphere
(radius 6.85 outside) built from three layers: white ceramic, dark core, silicon tiles.
Each segment rides on an actuator: a static bracket and body, and a moving piston and clamp
that belong to the petal group and slide along the segment's outward direction.
The core turns about Z on a static axle carried by top and bottom hubs.
"""
import bmesh
import math
from mathutils import Matrix, Vector

# frame() is injected by build.py

CLOSE = ((-6.0, -10.5, 4.5), (0.0, 0.0, 0.0))
K = 1 / math.sqrt(3)
CORNERS = [Vector((sx * K, sy * K, sz * K)) for sz in (1, -1) for sy in (1, -1) for sx in (1, -1)]
E = .42        # gnomonic half-extent of one segment (about 23 degrees)
SEAM = .012    # gap between fitted plates
ROT_Y_TO_Z = Matrix.Rotation(math.pi / 2, 4, 'X')
LAYERS = (  # inner radius, outer radius, material, plates per side
    (5.90, 6.40, 'hull', 4),
    (5.45, 5.90, 'dark', 4),
    (5.20, 5.45, 'silicon', 4),
)


def gp(D, u, v, x, y, r):
    """Point on the sphere of radius r in the gnomonic patch around D."""
    return (D + u * x + v * y).normalized() * r


def slab(m, D, u, v, x0, x1, y0, y1, r0, r1, mat, grp, n=4):
    """A closed fitted plate: outer and inner grids joined by four side walls."""
    bm = bmesh.new()

    def grid(r):
        return [[bm.verts.new(gp(D, u, v, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / n, r))
                 for j in range(n + 1)] for i in range(n + 1)]
    O, I = grid(r1), grid(r0)
    for i in range(n):
        for j in range(n):
            bm.faces.new((O[i][j], O[i+1][j], O[i+1][j+1], O[i][j+1]))
            bm.faces.new((I[i][j], I[i][j+1], I[i+1][j+1], I[i+1][j]))
    for j in range(n):
        bm.faces.new((O[0][j], O[0][j+1], I[0][j+1], I[0][j]))
        bm.faces.new((O[n][j], I[n][j], I[n][j+1], O[n][j+1]))
    for i in range(n):
        bm.faces.new((O[i][0], I[i][0], I[i+1][0], O[i+1][0]))
        bm.faces.new((O[i][n], O[i+1][n], I[i+1][n], I[i][n]))
    m.add(bm, mat, grp)


def bolt(m, p, n, grp):
    """A hex-ish bolt head standing on the outer face at p, normal n."""
    m.cyl(.065, .07, frame(p + n * .02, n), 'dark', grp, segs=8)  # noqa: F821


def ring(m, R, rr, z, mat, arcs=8):
    """A torus-section ring about Z at height z, cut into arcs so no piece is over 3 units."""
    prof = [(R + rr * math.cos(t), rr * math.sin(t)) for t in [k * math.tau / 8 for k in range(8)]]
    M = Matrix.Translation((0, 0, z)) @ ROT_Y_TO_Z
    for k in range(arcs):
        m.sector(prof, k * math.tau / arcs, (k + 1) * math.tau / arcs, mat, 'core', steps=2, bevel=0, matrix=M)


def build(m):
    # ---------- the reactor core: turns about Z ----------
    m.pivot('core', (0, 0, 0), (0, 0, 1))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=.78)
    m.add(bm, 'warm', 'core')
    prof = [(1.0, -.9), (1.1, -.9), (1.1, .9), (1.0, .9)]
    for k in range(8):
        m.sector(prof, k * math.tau / 8, (k + 1) * math.tau / 8, 'dark', 'core', steps=2, bevel=0,
                 matrix=ROT_Y_TO_Z)
    ring(m, 1.3, .2, 1.0, 'dark')
    ring(m, 1.3, .2, -1.0, 'dark')
    ring(m, 1.25, .1, .55, 'gold')
    ring(m, 1.25, .1, -.55, 'gold')

    # ---------- the static frame: axle, hubs, keel, spine ----------
    m.rod((0, 0, -3.0), (0, 0, 3.0), .12, 'hull')
    m.cyl(.9, .8, frame((0, 0, 3.4), (0, 0, 1)), 'gold', segs=24)     # noqa: F821
    m.cyl(.9, .8, frame((0, 0, -3.4), (0, 0, 1)), 'gold', segs=24)    # noqa: F821
    m.rod((0, 7.4, -6.6), (0, 7.4, 6.6), .4, 'hull', segs=12)
    for z in (6.6, -6.6):
        m.cyl(1.0, .7, frame((0, 7.4, z), (0, 0, 1)), 'gold', segs=28)  # noqa: F821
    m.rod((0, 0, 3.4), (0, 7.4, 3.4), .12, 'hull')
    m.rod((0, 0, -3.4), (0, 7.4, -3.4), .12, 'hull')
    m.box((1.6, 1.2, 1.2), Matrix.Translation((0, 8.1, -2.6)), 'silicon')  # service module
    m.box((1.62, .2, .3), Matrix.Translation((0, 8.1, -2.6)), 'gold')
    for s in (-1, 1):  # two radiators on arms
        m.box((1.8, 2.4, .1), frame((s * 2.4, 7.9, 0), (0, 1, 0)), 'radiator')  # noqa: F821
        m.rod((0, 7.4, 0), (s * 1.5, 7.9, 0), .06, 'plate')
        m.box((.12, 2.2, .3), frame((s * 2.4, 7.95, 0), (0, 1, 0)), 'dark')  # noqa: F821
    m.tube([(0, 7.4, 1.6), (1.0, 7.6, 1.9), (2.4, 7.7, 1.9)], .05, 'copper')
    m.tube([(0, 7.4, -1.6), (-1.0, 7.6, -1.9), (-2.4, 7.7, -1.9)], .05, 'copper')

    # ---------- eight shield segments, each with its own actuator ----------
    for i, D in enumerate(CORNERS):
        grp = f'petal{i}'
        m.pivot(grp, (0, 0, 0), D)
        u = D.orthogonal().normalized(); v = D.cross(u).normalized()
        hub = Vector((0, 0, 3.4 if D.z > 0 else -3.4))
        anchor = D * 2.6
        # static actuator: spoke to hub, bracket, body
        m.rod(hub, anchor, .14, 'plate')
        m.box((1.3, 1.3, .7), frame(anchor, D), 'dark')  # noqa: F821
        m.cyl(.42, 1.6, frame(D * 3.5, D), 'hull', segs=20)  # noqa: F821 static body, 2.7 to 4.3
        m.cyl(.5, .16, frame(D * 4.36, D), 'gold', segs=24)  # noqa: F821 static gland collar
        # moving actuator: piston rod and clamp on the petal, clamp touching the silicon face
        m.rod(D * 4.2, D * 5.1, .22, 'plate', grp, segs=12)
        m.box((.9, .9, .2), frame(D * 5.14, D), 'dark', grp)  # noqa: F821
        # the shield layers, fitted plates with a seam between each
        for r0, r1, mat, k in LAYERS:
            step = 2 * E / k
            for a in range(k):
                for b in range(k):
                    x0 = -E + a * step + SEAM; x1 = -E + (a + 1) * step - SEAM
                    y0 = -E + b * step + SEAM; y1 = -E + (b + 1) * step - SEAM
                    slab(m, D, u, v, x0, x1, y0, y1, r0, r1, mat, grp)
                    if mat == 'hull':  # four bolts per plate, at the corners only
                        for x, y in ((x0 + .1, y0 + .1), (x1 - .1, y0 + .1), (x0 + .1, y1 - .1),
                                     (x1 - .1, y1 - .1)):
                            p = gp(D, u, v, x, y, r1)
                            bolt(m, p, p.normalized(), grp)
