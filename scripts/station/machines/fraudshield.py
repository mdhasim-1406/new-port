"""FraudShield: an inspection line. Containers ride through two scanning rings; the flagged one is pulled aside into
a caged bay on +X. The throat runs along Y (front is -Y) and stays open, so the cargo is always the subject."""
from math import ceil, cos, sin, radians as rad, tau
from mathutils import Matrix, Vector
# frame() is injected by build.py

CLOSE = ((8.5, -11.5, 5.5), (1.4, -1.8, .2))
HW, HZ = 2.0, 1.75                              # half width and height of the throat frame
RIBS = (-7.4, -5.6, -1.7, 1.7, 5.4, 7.4)
CARGO = {'cargo0': -6.9, 'cargo1': -3.6, 'cargo2': 3.4, 'cargo3': 6.8}  # the empty place at 0 is the flagged one
RINGS = (('scan0', 4.1, -3.6), ('scan1', 3.5, 3.4))
BASE = -5.6                                     # top of the base girders
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

def T(x, y, z): return Matrix.Translation((x, y, z))
def polar(r, a, y=0): return Vector((r*cos(a), y, r*sin(a)))
def out(a): return Vector((cos(a), 0, sin(a)))

def along_y(m, x, z, w, h, y0, y1, mat):
    n = ceil((y1-y0)/2.7)
    for i in range(n):
        a, b = y0+(y1-y0)*i/n, y0+(y1-y0)*(i+1)/n
        m.box((w, b-a-.02, h), T(x, (a+b)/2, z), mat, bevel=.02)

def container(m, g, x, y, axis):
    """A big ribbed cargo box on a sled: 2.4 wide, 2.6 long, 2.3 high."""
    m.pivot(g, (x, y, 0), axis)
    m.box((2.2, 2.7, .16), T(x, y, -1.4), 'dark', g)
    for sx in (-1, 1): m.box((.22, 2.5, .12), T(x+sx*.8, y, -1.53), 'gold', g)
    m.box((2.24, 2.44, 2.14), T(x, y, -.2), 'hull', g, bevel=.04)
    for sx in (-1, 1):
        for k in range(9): m.box((.08, .13, 1.8), T(x+sx*1.14, y-1.0+k*.25, -.2), 'plate', g, bevel=.02)
        for sz in (-1, 1): m.box((.16, 2.6, .16), T(x+sx*1.1, y, -.2+sz*1.05), 'dark', g, bevel=.025)
        for sy in (-1, 1): m.box((.16, .16, 2.1), T(x+sx*1.1, y+sy*1.22, -.2), 'dark', g, bevel=.025)
    for k in range(6): m.box((1.9, .1, .07), T(x, y-1.0+k*.4, .91), 'plate', g, bevel=.015)
    for sx in (-1, 1):  # two doors with locking bars
        m.box((.98, .06, 1.86), T(x+sx*.51, y-1.24, -.2), 'plate', g, bevel=.02)
        for b in (.25, .7): m.rod((x+sx*b, y-1.31, -1.05), (x+sx*b, y-1.31, .65), .035, 'gold', g)
        m.box((.3, .05, .08), T(x+sx*.42, y-1.33, -.3), 'dark', g)

def rib(m, y):
    """A portal of the throat, with bolted corner blocks."""
    for s in (-1, 1):
        m.box((.34, .46, 2*HZ-.5), T(s*HW, y, 0), 'hull', bevel=.04)
        for e in (-1, 1): m.box((HW-.27, .46, .34), T(e*(HW-.25)/2, y, s*HZ), 'hull', bevel=.04)
        for t in (-1, 1):
            m.box((.62, .6, .62), T(s*HW, y, t*HZ), 'dark', bevel=.07)
            for a in (-.18, .18): m.cyl(.045, .05, frame((s*HW+a, y-.31, t*HZ+a), -Y), 'gold', segs=8)
        m.rod((s*HW, y, -HZ-.3), (s*2.3, y, BASE), .13, 'plate', segs=12)
        m.box((.6, .7, .16), T(s*2.3, y, BASE+.08), 'dark')

def ring(m, g, R, yc):
    """A heavy scan hoop: armoured outside, lit sensor blocks looking inward at the cargo."""
    m.pivot(g, (0, yc, 0), Y); n = 12
    for i in range(n):
        a, h = (i+.5)*tau/n, tau/n/2-rad(.35)
        m.sector([(R, yc-.36), (R+.1, yc-.46), (R+.4, yc-.46), (R+.5, yc-.36), (R+.5, yc+.36), (R+.4, yc+.46), (R+.1, yc+.46), (R, yc+.36)],
                 a-h, a+h, 'hull' if i % 3 else 'plate', g, steps=6, bevel=.02)
        for r0, r1 in ((R+.12, R+.24), (R+.27, R+.39)):
            m.sector([(r0, yc-.5), (r1, yc-.5), (r1, yc-.45), (r0, yc-.45)], a-h*.86, a+h*.86, 'silicon', g, steps=4, bevel=.01)
        m.sector([(R+.5, yc-.12), (R+.54, yc-.12), (R+.54, yc+.12), (R+.5, yc+.12)], a-h, a+h, 'gold', g, steps=6, bevel=.01)
        for e in (-.8, .8): m.cyl(.04, .05, frame(polar(R+.25, a+e*h, yc-.51), -Y), 'dark', g, 8)
        if i % 3 == 1:
            m.box((1.1, .74, .3), frame(polar(R-.12, a, yc), -out(a), Y), 'dark', g, bevel=.05)
            m.box((.72, .4, .16), frame(polar(R-.32, a, yc), -out(a), Y), 'silicon', g, bevel=.03)
            m.box((.5, .1, .04), frame(polar(R-.41, a, yc), -out(a), Y), 'cold', g, bevel=0)
    rc = R+.54+.24  # rollers ride the gold track
    for sx in (-1, 1): m.box((2.6, 1.5, .2), T(sx*1.32, yc, BASE+.1), 'plate', bevel=.03)
    for deg in (-90, -114, -66):
        p = polar(rc, rad(deg), yc)
        m.cyl(.24, .5, frame(p, Y), 'dark', segs=24, bevel=.02); m.cyl(.09, 1.1, frame(p, Y), 'gold', segs=14)
        for sy in (-1, 1): m.box((.4, .14, p.z-BASE-.1), T(p.x, yc+sy*.5, (p.z+BASE+.2)/2), 'plate', bevel=.03)

def build(m):
    # ---------- base, throat and rails ----------
    for x in (-2.3, 2.3): along_y(m, x, BASE-.22, .5, .44, -8, 8, 'plate')
    for y in (-8, -4.8, -1.7, 1.7, 4.6, 8):
        for s in (-1, 1): m.box((2.1, .3, .3), T(s*1.05, y, BASE-.22), 'dark')
    for y in RIBS: rib(m, y)
    for sx in (-1, 1):
        for sz in (-1, 1): along_y(m, sx*HW, sz*HZ, .24, .24, -7.4, 7.4, 'silicon')
        along_y(m, sx*.8, -HZ+.1, .3, .12, -8.2, 8.2, 'plate')
    for y0, y1 in zip(RIBS, RIBS[1:]): along_y(m, 0, -HZ, .18, .12, y0+.25, y1-.25, 'dark')
    for g, y in CARGO.items(): container(m, g, 0, y, Y)
    for g, R, yc in RINGS: ring(m, g, R, yc)

    # ---------- the holding bay: a cage beside the gap in the line ----------
    x0, x1, h = 2.5, 5.7, 1.6
    for x in (x0+.8, x1-.8):
        for e in (-1, 1):
            m.box((1.56, 1.58, .2), T(x, e*.8, -HZ-.1), 'dark', bevel=.03); m.box((1.56, 1.58, .16), T(x, e*.8, HZ), 'hull', bevel=.03)
    for y in (-.8, .8): m.box((2.98, .3, .12), T((x0+x1)/2, y, -HZ+.1), 'plate')
    for y in (-h, h):
        for x in (x0, x1): m.box((.26, .26, 3.0), T(x, y, 0), 'plate', bevel=.04)
        for k in range(1, 6): m.rod((x0+k*(x1-x0)/6, y, -1.6), (x0+k*(x1-x0)/6, y, 1.6), .055, 'gold', segs=10)
        for k in range(1, 6):
            for e in (-1, 1): m.cyl(.12, .16, frame((x0+k*(x1-x0)/6, y, e*1.58), Z), 'dark', segs=14)  # collars
        for x in (x0, x1): m.rod((x, y, -HZ-.2), (2.3 if x == x0 else 3.6, y, BASE), .11, 'plate', segs=12)
        m.box((1.7, .5, .3), T(3.0, y, BASE-.2), 'plate', bevel=.03)
    m.box((.2, 2.9, 2.9), T(x1+.02, 0, 0), 'hull', bevel=.05)
    m.item('hatch', frame((x1+.12, 0, .1), X, Z) @ Matrix.Scale(1.1, 4))
    m.box((.5, .2, .24), T(x0+.5, -h-.1, HZ-.25), 'dark'); m.box((.3, .06, .12), T(x0+.5, -h-.21, HZ-.25), 'warm', bevel=0)
    container(m, 'held0', 4.05, 0, X)

    # ---------- the control cabin, seated on the throat between the rings ----------
    top = HZ+.2
    for y in (-1.0, 1.0): m.box((2.9, .3, .24), T(0, y, top+.12), 'dark')
    m.box((2.8, 2.5, 1.35), T(0, 0, top+.95), 'hull', bevel=.16)
    m.box((2.3, .1, .6), T(0, -1.26, top+1.1), 'dark', bevel=.03)
    for k in range(3): m.box((.62, .05, .4), T((k-1)*.72, -1.32, top+1.1), 'window', bevel=.02)
    for s in (-1, 1):
        for k in range(6): m.box((.08, .24, .9), T(s*1.44, -.8+k*.32, top+.9), 'radiator', bevel=.02)
    m.box((1.3, 1.1, .2), T(.4, .3, top+1.7), 'plate', bevel=.04)
    m.item('dish', frame((-.75, .3, top+1.6), (-.2, -.6, 1)) @ Matrix.Scale(.75, 4))
    for x in (.3, .7): m.rod((x, .5, top+1.8), (x, .5, top+3.0+x), .03, 'gold', segs=6)
    for s in (-1, 1):  # data conduits from the cabin down to each ring carriage
        m.tube([(-1.3, s*1.0, top+.3), (-2.4, s*1.0, top), (-2.5, s*1.2, .4)], .06, 'copper')
        m.tube([(-2.5, s*1.2, .4), (-2.5, s*1.6, -1.2), (-2.5, s*2.2, -2.2)], .06, 'copper')
        m.tube([(-2.5, s*2.2, -2.2), (-2.45, s*2.5, -3.2), (-2.4, s*2.7, -4.0)], .06, 'copper')
        m.tube([(-2.4, s*2.7, -4.0), (-2.3, s*2.85, -4.8), (-2.2, s*2.9, BASE+.1)], .06, 'copper')
