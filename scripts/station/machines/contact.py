"""Contact: a deep-space relay. A tall lattice mast with one warm beacon at its head, a high-gain dish aimed out at the
visitor, long solar wings on a service module, and a counterweight below. Front is -Y."""
from math import cos, sin, tau
from mathutils import Matrix, Vector
# frame() is injected by build.py

CLOSE = ((-4.5, -10.5, 4.2), (.2, 0, .8))
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

def T(x, y, z): return Matrix.Translation((x, y, z))
def corners(z, w): return [Vector((sx*w, sy*w, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]

def lattice(m, z0, z1, w0, w1, n):
    """Square tapering truss with a bolted node at every joint."""
    for k in range(n):
        a = corners(z0+(z1-z0)*k/n, w0+(w1-w0)*k/n); b = corners(z0+(z1-z0)*(k+1)/n, w0+(w1-w0)*(k+1)/n)
        for i in range(4):
            j = (i+1) % 4
            m.rod(a[i], b[i], .085, 'plate', segs=12); m.rod(b[i], b[j], .05, 'plate')
            m.rod(*((a[i], b[j]) if k % 2 else (a[j], b[i])), .04, 'dark')
            m.box((.24, .24, .2), T(*b[i]), 'dark', bevel=.03)

def build(m):
    f = frame  # noqa: F821
    # ---------- service module: an eight-sided pressure hull at the foot of the mast ----------
    up = Matrix.Rotation(tau/4, 4, 'X')          # sector() sweeps round Y; stand it upright
    for i in range(8):
        a, h = (i+.5)*tau/8, tau/16-.012
        for y0, y1 in ((-1.5, -.52), (-.48, .48), (.52, 1.5)):
            m.sector([(1.45, y0), (1.75, y0), (1.75, y1), (1.45, y1)], a-h, a+h, 'hull' if (i+int(y0*2)) % 4 else 'silicon', steps=2, bevel=.025, matrix=T(0, 0, -1.4) @ up)
        for y in (-1.56, 1.56): m.sector([(1.2, y-.09), (1.86, y-.09), (1.86, y+.09), (1.2, y+.09)], a-h, a+h, 'dark', steps=2, matrix=T(0, 0, -1.4) @ up)
        for y in (-.5, .5): m.sector([(1.75, y-.04), (1.8, y-.04), (1.8, y+.04), (1.75, y+.04)], a-h, a+h, 'gold', steps=2, bevel=.01, matrix=T(0, 0, -1.4) @ up)
    for z in (-2.98, .18): m.cyl(1.45, .16, T(0, 0, z), 'plate', segs=40, bevel=.03)
    m.item('hatch', f((0, -1.78, -1.4), -Y) @ Matrix.Scale(1.15, 4))
    for s in (-1, 1): m.box((.34, .1, .2), f((s*1.0, -1.62, -.75), (s*.45, -1, 0)), 'window', bevel=.02)

    # ---------- mast ----------
    for p in corners(.4, .8): m.box((.5, .5, .34), T(*p), 'dark', bevel=.05)
    lattice(m, .4, 6.6, .8, .34, 7)
    for k in range(3): m.tube([(.12, 0, .3+k*2.05), (.12, 0, 1.3+k*2.05), (.12, 0, 2.3+k*2.05)], .06, 'copper')
    for k in range(3): m.tube([(-.12, .1, .3+k*2.05), (-.12, .1, 1.3+k*2.05), (-.12, .1, 2.3+k*2.05)], .05, 'gold')

    # ---------- beacon: a lantern head that sweeps ----------
    m.cyl(.72, .22, T(0, 0, 6.72), 'plate', segs=36, bevel=.03); m.cyl(.62, .1, T(0, 0, 6.88), 'gold', segs=36)
    m.pivot('sweep', (0, 0, 7.4), Z)
    m.cyl(.58, .14, T(0, 0, 7.02), 'dark', 'sweep', 36, bevel=.02)
    m.cyl(.24, .8, T(0, 0, 7.45), 'warm', 'sweep', 28, bevel=.04)
    for k in range(3): m.box((.95, .1, .95), T(0, .42, 7.45) if k == 0 else Matrix.Rotation((-1)**k*1.05, 4, 'Z') @ T(0, .42, 7.45), 'hull', 'sweep', bevel=.03)
    for s in (-1, 1): m.rod((s*.42, -.3, 7.05), (s*.42, -.3, 7.9), .04, 'gold', 'sweep')
    m.cyl(.6, .16, T(0, 0, 7.96), 'hull', 'sweep', 36, r2=.4, bevel=.02)
    m.rod((0, 0, 8.0), (0, 0, 9.2), .035, 'plate')

    # ---------- high-gain dish on a braced arm, low on the mast so it overlaps nothing ----------
    root = Vector((0, -.62, 2.7))
    m.box((1.5, .3, 1.3), T(0, -.68, 2.7), 'dark', bevel=.05)
    for s in (-.45, .45): m.rod(root+X*s, root+X*s*.6-Y*.95, .11, 'plate', segs=12); m.rod(root+X*s-Z*.5, root+X*s*.6-Y*.95, .08, 'plate')
    m.cyl(.5, .4, f(root-Y*1.05, -Y), 'gold', segs=32, bevel=.03)
    aim = f(root-Y*1.2, (-.28, -1, .22)); swept = aim @ T(0, 0, .75) @ up
    m.cyl(.45, .8, aim @ T(0, 0, .35), 'dark', segs=32, bevel=.04)
    bowl = lambda r: r*r/7.6
    for r0, r1, mat in ((.3, 1.05, 'plate'), (1.09, 1.8, 'hull'), (1.84, 2.5, 'hull')):
        rs = [r0+(r1-r0)*k/3 for k in range(4)]
        for i in range(16):
            a, h = (i+.5)*tau/16, tau/32-.012
            m.sector([(r, bowl(r)) for r in rs] + [(r, bowl(r)-.06) for r in reversed(rs)], a-h, a+h, mat, steps=3, bevel=0, matrix=swept)
    for i in range(16):
        a = i*tau/16; h = tau/32
        m.sector([(2.46, .78), (2.6, .78), (2.6, .92), (2.46, .92)], a-h, a+h, 'dark', steps=3, bevel=.02, matrix=swept)
        m.tube([swept @ Vector((r*cos(a), bowl(r)-.13, r*sin(a))) for r in (.35, 1.0, 1.7, 2.48)], .045, 'plate')
    for i in range(3):
        a = i*tau/3+.5
        m.rod(swept @ Vector((2.4*cos(a), .8, 2.4*sin(a))), swept @ Vector((.2*cos(a), 1.75, .2*sin(a))), .05, 'plate')
        m.cyl(.13, .14, swept @ T(2.4*cos(a), .8, 2.4*sin(a)) @ Matrix.Rotation(-tau/4, 4, 'X'), 'dark', segs=14)
    m.cyl(.28, .5, swept @ T(0, 1.85, 0) @ Matrix.Rotation(-tau/4, 4, 'X'), 'gold', segs=28, bevel=.03)

    # ---------- solar wings ----------
    for s in (-1, 1):
        o = X*s; hub = Vector((s*1.8, 0, -1.4))
        m.box((.5, 1.0, 1.0), T(*(hub+o*.1)), 'plate', bevel=.06)
        m.cyl(.42, .7, f(hub+o*.65, o, Z), 'hull', segs=32, bevel=.03); m.cyl(.47, .14, f(hub+o*.85, o, Z), 'gold', segs=32, bevel=.02)
        m.rod(hub+o*1.0, hub+o*8.0, .11, 'plate', segs=14)
        for k in range(5):
            for e in (-1, 1):
                at = hub + o*(1.95+k*1.35) + Z*e*1.2
                m.box((1.25, .1, 2.0), T(*at), 'plate', bevel=.015)
                for u in range(3):
                    for v in range(5): m.box((.36, .03, .35), T(*(at + X*(u-1)*.4 + Z*(v-2)*.385 - Y*.06)), 'silicon', bevel=.006)
                m.rod(hub+o*(1.95+k*1.35)+Y*.08, at+Z*e*.8+Y*.1, .035, 'dark')
            m.box((.3, .34, .34), T(*(hub+o*(1.95+k*1.35))), 'dark', bevel=.04)

    # ---------- below: tapering boom, tanks and thrusters as counterweight ----------
    for p in corners(-3.15, .8): m.box((.46, .46, .3), T(*p), 'dark', bevel=.05)
    lattice(m, -3.15, -6.2, .8, .5, 3)
    m.box((1.9, 1.9, .5), T(0, 0, -6.5), 'dark', bevel=.08)
    for i in range(4):
        a = i*tau/4+tau/8; at = Vector((cos(a)*1.0, sin(a)*1.0, -6.5))
        m.cyl(.44, 1.5, T(at.x, at.y, -7.45), 'hull', segs=28, bevel=.16)
        for z in (-7.0, -7.9): m.cyl(.47, .09, T(at.x, at.y, z), 'gold', segs=28, bevel=.01)
    m.cyl(.5, 1.3, T(0, 0, -7.3), 'plate', segs=28, bevel=.04); m.item('thruster', f((0, 0, -7.9), -Z) @ Matrix.Scale(2.6, 4))
