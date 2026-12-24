"""Kreatiq: an orbital shipyard. A C-gantry holds a half-plated hull while four robot arms work on it.

The hull lies along X. The finished half (x < 0) carries eight sliding ceramic panels over a dark shell;
the open half (x > 0) shows circular ribs, stringers and tanks. Hull angle a: 0 = front (-Y), 90 = top (+Z).
The gantry is a C in the YZ plane, open to the front: t = 0 is the back (+Y), 90 the top, -90 the bottom.
Each arm stands on a pedestal at one mouth of the C (t = +-125) and reaches inward to the hull.
"""
import math
from mathutils import Matrix, Vector

# frame() is injected by build.py
CLOSE = ((7.5, -11.5, 4.5), (1.6, 0.0, 1.5))

HR = 1.75                                    # hull radius
RG = 6.2                                     # gantry ring centre-line radius
XA, XB = -4.4, 5.2                           # the two gantry end rings
ROT = Matrix.Rotation(-math.pi / 2, 4, 'Z')  # sector profile (radius, x) -> hull along X
T_ARC = [-125 + i * 250 / 16 for i in range(17)]  # the C runs from the bottom mouth, over the back, to the top mouth
MOUTH = 125
ARM_R = RG + 2.2                             # turret pivot radius: the arm sweep plane clears the end ring
# name, shoulder x, on top, tool x, holds a hull plate
ARMS = (('arm0', .8, True, 2.2, True), ('arm1', 3.6, True, 4.0, False),
        ('arm2', .8, False, 2.2, True), ('arm3', 3.6, False, 4.0, False))


def hx(x, a, r=HR):
    a = math.radians(a)
    return Vector((x, -r * math.cos(a), r * math.sin(a)))


def radial(a):
    a = math.radians(a)
    return Vector((0, -math.cos(a), math.sin(a)))


def gp(x, t, r=RG):
    t = math.radians(t)
    return Vector((x, r * math.cos(t), r * math.sin(t)))


def rad_t(t):
    t = math.radians(t)
    return Vector((0, math.cos(t), math.sin(t)))


def xsec(m, prof, a0, a1, mat, group='static', steps=4, bevel=.02):
    m.sector(prof, math.radians(a0), math.radians(a1), mat, group, steps=steps, bevel=bevel, matrix=ROT)


def bar(m, p, q, w, h, mat, group='static', up=(0, 0, 1), pad=.04, seg=2.6):
    """A square-section bar from p to q, cut into pieces of at most `seg`, each shortened by `pad` at both ends."""
    p, q = Vector(p), Vector(q); L = (q - p).length; n = max(1, math.ceil(L / seg))
    for i in range(n):
        a = p.lerp(q, i / n + pad / L); b = p.lerp(q, (i + 1) / n - pad / L)
        m.box((w, h, (b - a).length), frame((a + b) / 2, b - a, up), mat, group, bevel=min(.03, w * .3))  # noqa: F821


def bolt(m, at, normal, group='static', r=.045, h=.04):
    m.cyl(r, h, frame(Vector(at) + Vector(normal).normalized() * h / 2, normal), 'dark', group, segs=10)  # noqa: F821


def ik3(S, T, L1, L2, hint=Vector((0, -1, 0))):
    """Elbow of a two-link arm from S to T, bent toward `hint`."""
    d = (T - S).length; u = (T - S).normalized()
    v = (hint - u * hint.dot(u)).normalized()
    c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d); s = math.sqrt(max(0.0, 1 - c * c))
    return S + (u * c + v * s) * L1


def hull(m):
    for a0 in (0, 90, 180, 270):  # dark structural shell under the plates, in two lengths
        for xa, xb in ((-4.9, -2.45), (-2.45, -.1)):
            xsec(m, [(1.40, xa), (HR, xa), (HR, xb), (1.40, xb)], a0 + 1, a0 + 89, 'dark', steps=6)
    for a0 in (0, 90, 180, 270):  # stern cap as four quarter discs, so no piece is wider than 3 units
        xsec(m, [(0, -4.96), (HR, -4.96), (HR, -4.86), (0, -4.86)], a0, a0 + 90, 'hull', steps=4, bevel=0)
    for k in range(16):  # stern bolt ring
        bolt(m, hx(-4.86, k * 22.5 + 11, 1.5), (-1, 0, 0), r=.04, h=.05)

    # eight sliding ceramic panels, each in two pieces, each with four bolts
    for k in range(8):
        a0, a1 = k * 45 + 2, k * 45 + 43; am = (a0 + a1) / 2; g = f'fit{k}'
        m.pivot(g, hx(-2.4, am, HR + .1), radial(am))
        for xa, xb in ((-4.7, -2.52), (-2.48, -.3)):
            mat = 'plate' if (k + (xa > -3)) % 3 == 0 else 'hull'
            xsec(m, [(HR + .02, xa), (HR + .14, xa), (HR + .14, xb), (HR + .02, xb)], a0, a1, mat, g, steps=3, bevel=.02)
            for a in (a0 + 3, a1 - 3):
                for x in (xa + .2, xb - .2):
                    bolt(m, hx(x, a, HR + .14), radial(a), g)
            for x in (xa + .2, xb - .2):  # a mid-panel bolt row on the seam
                bolt(m, hx(x, am, HR + .14), radial(am), g)

    # open half: circular ribs, bolted, with stringers on top and tanks inside
    for i, x in enumerate((.35, 1.25, 2.15, 3.05, 3.95, 4.85)):
        mat = 'hull' if i % 2 == 0 else 'plate'
        for k in range(8):
            xsec(m, [(1.40, x - .07), (1.78, x - .07), (1.78, x + .07), (1.40, x + .07)], k * 45 + 1, k * 45 + 44, mat, steps=2, bevel=.012)
        for k in range(16):
            bolt(m, hx(x, k * 22.5, 1.78), radial(k * 22.5))
            if k % 2: bolt(m, hx(x, k * 22.5, 1.78), radial(k * 22.5), r=.03, h=.06)
    for k in range(0, 16, 2):
        a = 11.25 + 22.5 * k
        m.rod(hx(.1, a, 1.835), hx(4.9, a, 1.835), .05, 'plate', segs=8)
    for a, x0, x1 in ((60, 1.2, 3.4), (200, 2.2, 4.4), (290, .5, 2.7)):
        c = hx(0, a, .92)
        m.cyl(.48, x1 - x0, frame(((x0 + x1) / 2, c.y, c.z), (1, 0, 0)), 'plate', segs=24, bevel=.03)  # noqa: F821
        for x in (x0 + .06, x1 - .06):
            m.cyl(.5, .08, frame((x, c.y, c.z), (1, 0, 0)), 'gold', segs=24, bevel=.01)  # noqa: F821


def gantry(m):
    T = T_ARC
    near = lambda t: min(abs(t - 90), abs(t + 90)) < 9
    sweep = lambda t: 25 < abs(((t + 180) % 360) - 180) < 155  # arm sweep zone: no braces, the girders at +-90 stay
    for xr in (XA, XB):  # end rings: box beams with bolt rows
        for i in range(16):
            tm = (T[i] + T[i + 1]) / 2
            bar(m, gp(xr, T[i]), gp(xr, T[i + 1]), .5, .9, 'dark', up=rad_t(tm), pad=.04)
            for x in (xr - .14, xr + .14):
                bolt(m, gp(x, tm, RG + .47), rad_t(tm), r=.05)
    for i in range(16):  # inner stiffener ring, on the inside of each end ring, with rivets
        bar(m, gp(-4.0, T[i]), gp(-4.0, T[i + 1]), .22, .4, 'plate', up=rad_t((T[i] + T[i + 1]) / 2), pad=.05)
        bar(m, gp(4.6, T[i]), gp(4.6, T[i + 1]), .22, .4, 'plate', up=rad_t((T[i] + T[i + 1]) / 2), pad=.05)
    for t in T:  # cross braces between the rings, left out across the arms' sweep zone
        if not near(t) and not sweep(t):
            bar(m, gp(XA, t), gp(XB, t), .3, .3, 'plate', up=rad_t(t))
    for i in range(16):  # one diagonal per cell, alternating
        t0, t1 = T[i], T[i + 1]
        if near(t0) or near(t1) or sweep(t0) or sweep(t1): continue
        p, q = (gp(XA, t0), gp(XB, t1)) if i % 2 == 0 else (gp(XB, t0), gp(XA, t1))
        bar(m, p, q, .22, .22, 'dark', up=rad_t((t0 + t1) / 2))
    for t in (90, -90):  # top and bottom girders
        bar(m, gp(XA, t), gp(XB, t), 1.2, 1.0, 'plate', up=(0, 1, 0))
        for x in range(-3, 6):
            bolt(m, gp(x * .9 + .3, t, RG + .35), (0, 0, 1 if t > 0 else -1), r=.04)


def cradles(m):
    for xc in (-3.4, -.9):  # two cradle arms: a saddle clamped over the plates, carried by a strut from the girder
        xsec(m, [(1.96, xc - .5), (2.12, xc - .5), (2.12, xc + .5), (1.96, xc + .5)], 228, 312, 'plate', steps=5, bevel=.03)
        bar(m, (xc, 0, -RG + .45), (xc, 0, -2.12), .7, .7, 'plate', up=(0, 1, 0))
        for a in (232, 260, 280, 308):
            bolt(m, hx(xc - .3 if a < 270 else xc + .3, a, 2.12), radial(a), r=.05)


def pedestal(m, xs, t):
    """A static mount on the ring's mouth: a block bolted to the ring end, with a column that carries the turret."""
    base = gp(xs, t, RG + .25)
    m.box((.6, .6, .6), frame(base, rad_t(t), (1, 0, 0)), 'dark', bevel=.05)  # noqa: F821
    for x in (xs - .3, xs + .3):
        for side in (-1, 1):
            bolt(m, gp(x, t, RG + .56) + Vector((0, side * .3 * -math.sin(math.radians(t)), side * .3 * math.cos(math.radians(t)))), rad_t(t), r=.05)


def arm(m, g, xs, top, xh, hold):
    t = MOUTH if top else -MOUTH
    sz = 1 if top else -1
    P = gp(xs, t, ARM_R)                            # turret pivot, lifted on a column so the sweep clears the ring
    S = P + Vector((0, 0, 0))
    W = Vector((xh, -.3, sz * 3.2))                 # tool centre
    m.pivot(g, P, (0, 0, 1))
    m.cyl(.5, .42, frame(P, (0, 0, 1)), 'dark', g, segs=28, bevel=.04)      # turret, rotates about Z
    m.cyl(.36, .7, frame(P + Vector((0, 0, sz * .32)), (1, 0, 0)), 'plate', g, segs=24, bevel=.05)  # shoulder housing
    for k in range(6):  # bolt ring on the turret flange
        a = k * math.tau / 6
        bolt(m, P + Vector((math.cos(a) * .44, math.sin(a) * .44, 0)), (0, 0, sz), g, r=.035, h=.03)
    E = ik3(S, W, 3.1, 2.7, hint=Vector((0, 1, 0)))  # elbow bends inward, toward the hull, clear of the mouth pedestal
    bar(m, S, E, .5, .4, 'plate', g, up=(1, 0, 0))                          # upper arm, 0.4 thick
    m.cyl(.3, .6, frame(E, (1, 0, 0)), 'dark', g, segs=24, bevel=.04)       # elbow
    for k in range(3):
        a = k * math.tau / 3
        bolt(m, E + Vector((0, math.cos(a) * .31, math.sin(a) * .31)), (1, 0, 0), g, r=.04)
    bar(m, E, W, .38, .34, 'hull', g, up=(1, 0, 0))                         # forearm
    m.cyl(.22, .4, frame(W, (0, 1, 0)), 'dark', g, segs=16, bevel=.03)      # wrist
    m.rod(W, W + Vector((0, 0, sz * -.3)), .09, 'dark', g, segs=10)
    m.box((.6, .9, .52), frame((xh, -.3, sz * 2.6), (0, 0, 1)), 'gold', g, bevel=.04)  # tool block
    if hold:  # the tool holds a hull plate, lifted clear of the ribs
        a0, a1 = (62, 118) if top else (242, 298)
        xsec(m, [(2.2, xh - .7), (2.36, xh - .7), (2.36, xh + .7), (2.2, xh + .7)], a0, a1, 'hull', g, steps=3, bevel=.02)
        for a in (a0 + 4, a1 - 4):
            for x in (xh - .45, xh + .45):
                bolt(m, hx(x, a, 2.36), radial(a), g, r=.04)
    else:  # welding head
        m.cyl(.1, .44, frame((xh, -.3, sz * 2.12), (0, 0, 1)), 'gold', g, segs=14, bevel=.02)
        m.cyl(.2, .14, frame((xh, -.3, sz * 1.9), (0, 0, 1)), 'dark', g, segs=14, bevel=.02)


def build(m):
    hull(m)
    gantry(m)
    cradles(m)
    for xs in (.8, 3.6):
        pedestal(m, xs, MOUTH)
        pedestal(m, xs, -MOUTH)
    for g, xs, top, xh, hold in ARMS:
        arm(m, g, xs, top, xh, hold)
