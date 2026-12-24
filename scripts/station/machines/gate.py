"""The Gate: a docking ring the visitor flies through. Ring axis is Y; angle 0 = +X, 90 degrees = up."""
import bmesh
from math import cos, sin, pi, hypot, radians as rad, tau
from mathutils import Matrix, Vector
# frame() is injected by build.py

FRONT = Vector((0, -1, 0))
# No two neighbours alike: the ring should read as hardware added over years, not as a pattern.
KINDS = ('hab', 'service', 'hab', 'tanks', 'control', 'hab', 'cargo', 'hab', 'tanks', 'hab', 'service', 'cargo')
SHAPE = {'hab': (7.35, 1.05), 'service': (7.12, .9), 'control': (7.3, .95), 'cargo': (7.62, 1.25)}  # outer radius, half depth

def polar(r, a, y=0): return Vector((r*cos(a), y, r*sin(a)))
def out(a): return Vector((cos(a), 0, sin(a)))
def along(a): return Vector((-sin(a), 0, cos(a)))

def skin(m, p, q, a0, a1, mat, t=.045, bolts=True):
    """One fitted panel over the outline segment p to q, with a fastener near each corner."""
    dr, dy = q[0]-p[0], q[1]-p[1]; n = hypot(dr, dy); dr, dy = dr/n, dy/n
    p, q = (p[0]+dr*.025, p[1]+dy*.025), (q[0]-dr*.025, q[1]-dy*.025)
    nr, ny = dy*t, -dr*t
    m.sector([p, q, (q[0]+nr, q[1]+ny), (p[0]+nr, p[1]+ny)], a0, a1, mat, steps=3, bevel=.01)
    if not bolts: return
    for a in (a0+rad(.45), a1-rad(.45)):
        for e, s in ((p, 1), (q, -1)):
            r, y = e[0]+dr*s*.07+nr, e[1]+dy*s*.07+ny
            m.cyl(.018, .02, frame(polar(r, a, y), out(a)*dy - Vector((0, dr, 0))), 'dark', segs=6)  # noqa: F821

def shell(m, c, h, kind):
    ro, d = SHAPE[kind]
    line = [(5.98, -d+.3), (6.22, -d), (ro-.35, -d), (ro, -d+.35), (ro, d-.35), (ro-.35, d), (6.22, d), (5.98, d-.3)]
    for a, b in ((c-h, c), (c, c+h)): m.sector(line, a, b, 'dark', steps=4, bevel=.02)
    # a raised service cover on the outer skin
    a = c + (.62 if kind == 'hab' else -.3)*h; at = polar(ro+.06, a, .08)
    m.box((.5, .62, .05), frame(at, out(a), FRONT), 'plate', bevel=.02)  # noqa: F821
    for x in (-.2, .2):
        for y in (-.25, .25): m.cyl(.022, .04, frame(at+along(a)*x+FRONT*y+out(a)*.03, out(a)), 'dark', segs=6)  # noqa: F821
    cuts = {'hab': (-1, -.3, .42, 1), 'service': (-1, -.55, 0, .55, 1), 'control': (-1, -.1, 1), 'cargo': (-1, -.62, .62, 1)}[kind]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        a0, a1 = c+a*h+rad(.12), c+b*h-rad(.12)
        main = 'hull' if (i + len(kind)) % 3 else 'plate'
        for k in (0, 1, 2, 4, 5): skin(m, line[k], line[k+1], a0, a1, main if k != 0 else 'plate')
        mid = (ro, (-.25, .2, 0)[i % 3])
        skin(m, line[3], mid, a0, a1, main); skin(m, mid, line[4], a0, a1, 'silicon' if kind == 'service' else main)
    return ro, d

def tank(m, at, axis, r, length):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r)
    for v in bm.verts: v.co.z += (length/2-r)*(1 if v.co.z > 1e-4 else -1 if v.co.z < -1e-4 else 0)
    m.add(bm, 'plate', matrix=frame(at, axis))  # noqa: F821
    for t in (-.28, .28): m.cyl(r+.025, .07, frame(Vector(at)+axis*length*t, axis), 'gold', segs=28, bevel=.01)  # noqa: F821

def build(m):
    f = frame  # noqa: F821

    # ---------- twelve modules ----------
    for i, kind in enumerate(KINDS):
        c = i*tau/12 + tau/24; h = rad(12)
        o, s = out(c), along(c)
        face = lambda r, a, y: f(polar(r, a, y), FRONT, out(a))
        if kind == 'tanks':  # open bay: a spine, a cradle and propellant tanks
            m.sector([(5.98, -.5), (6.25, -.62), (6.25, .62), (5.98, .5)], c-h, c+h, 'dark', steps=6)
            for r, y in ((6.72, -.48), (6.72, .48), (7.22, 0)): tank(m, polar(r, c, y), s, .33, 2.3)
            for t in (-.28, .28):
                for y in (-.48, .48):
                    foot = polar(6.25, c, y)+s*2.3*t
                    m.box((.16, .5, .2), f(foot+o*.08, o, FRONT), 'plate', bevel=.03)
                    m.rod(foot+FRONT*(.1 if y > 0 else -.1), polar(6.95, c, y*.35)+s*2.3*t, .035, 'plate')
            m.box((.34, .3, .26), f(polar(6.36, c, 0), o, FRONT), 'gold', bevel=.04)
            for y in (-.48, .48): m.tube([polar(6.4, c, 0), polar(6.45, c, y*.4), polar(6.72, c, y*.4)+s*1.2, polar(6.72, c, y)+s*1.12], .03, 'copper')
            for e in (-.62, .62):
                a = c+e*h
                m.box((.1, 1.5, .1), f(polar(6.32, a), out(a), FRONT), 'plate')
                for y in (-.72, .72): m.rod(polar(6.3, a, y), polar(7.3, a, y*.35), .04, 'plate')
            m.tube([polar(6.3, c-.9*h, -.2), polar(6.5, c-.8*h, -.1), polar(6.5, c, 0), polar(6.3, c+.85*h, .1)], .035, 'copper')
            ro, d = 7.0, .8
        else:
            ro, d = shell(m, c, h, kind)
        for e in (-1, 1):  # end frame, then a short dark tunnel to the next module
            m.sector([(5.9, -d-.07), (ro+.07, -d-.07), (ro+.07, d+.07), (5.9, d+.07)], c+e*h-rad(.35), c+e*h+rad(.35), 'plate', steps=1, bevel=.03)
        g = c + tau/24
        m.sector([(6.15, -.62), (6.95, -.62), (6.95, .62), (6.15, .62)], g-rad(2.4), g+rad(2.4), 'dark', steps=3, bevel=.05)
        m.sector([(6.1, -.68), (7.0, -.68), (7.0, .68), (6.1, .68)], g-rad(.4), g+rad(.4), 'plate', steps=1, bevel=.02)

        front = -d-.05
        if kind == 'hab':
            for k in range(3):
                a = c + (.02+k*.145)*h*(1 if i % 4 else -1)
                m.sector([(6.42, front-.05), (6.78, front-.05), (6.78, front), (6.42, front)], a-rad(.75), a+rad(.75), 'dark', steps=1, bevel=.015)
                m.sector([(6.48, front-.065), (6.72, front-.065), (6.72, front-.05), (6.48, front-.05)], a-rad(.55), a+rad(.55), 'window' if k != 1 else 'glass', steps=1, bevel=0)
            if i % 4 == 0: m.item('hatch', f(polar(6.6, c+.66*h, front), FRONT, o) @ Matrix.Scale(.6, 4))
        elif kind == 'cargo':  # one large door on two rails, with a lever and grab bars
            m.box((1.5, .84, .07), face(6.78, c, front-.03), 'plate', bevel=.04)
            m.box((1.3, .64, .05), face(6.78, c, front-.08), 'hull', bevel=.03)
            for r in (6.3, 7.24): m.box((1.9, .05, .08), face(r, c, front-.04), 'gold')
            m.box((.34, .07, .06), face(6.78, c, front-.13), 'dark')
            for e in (-1, 1):
                b = polar(6.78, c, front)+s*e*.96
                m.tube([b-o*.32, b-o*.32+FRONT*.15, b+o*.32+FRONT*.15, b+o*.32], .02, 'gold')
        elif kind == 'service':  # louvred radiator set into a frame
            m.box((1.7, .62, .06), face(6.55, c, front-.02), 'dark', bevel=.02)
            for k in range(9): m.box((.13, .52, .03), face(6.55, c, front-.09) @ Matrix.Translation((-.72+k*.18, 0, 0)) @ Matrix.Rotation(.5, 4, 'Y'), 'radiator', bevel=.006)
        else:  # control: a wide window and a sensor cluster on a bolted base
            m.box((1.25, .4, .09), face(6.7, c+.35*h, front-.03), 'dark', bevel=.04)
            for k in range(3): m.box((.35, .27, .03), face(6.7, c+.35*h, front-.085) @ Matrix.Translation(((k-1)*.4, 0, 0)), 'window', bevel=.01)
            base = polar(ro+.05, c-.4*h, -.2)
            m.box((.7, .6, .08), f(base, o, FRONT), 'plate')
            m.rod(base, base+o*.75, .05, 'plate'); m.item('dish', f(base+o*.75, FRONT+o*.4) @ Matrix.Scale(.42, 4))
            for e in (-.22, .22): m.rod(base+s*e, base+s*e+o*(1.3+e), .02, 'gold', segs=6)

    # ---------- thrusters, each pair on a visible angled bracket ----------
    for deg in (30, 150, 210, 330):
        a = rad(deg); o, s = out(a), along(a); foot = polar(7.0, a, 0)
        m.box((.5, .7, .1), f(foot+o*.05, o, FRONT), 'plate', bevel=.02)
        for e in (-.2, .2): m.rod(foot+s*e, foot+o*.62+s*e*.5, .05, 'plate')
        m.box((.42, .34, .24), f(foot+o*.7, o, FRONT), 'dark', bevel=.04)
        for e in (-1, 1): m.item('thruster', f(foot+o*.7+s*e*.2, s*e+o*.35))

    # ---------- the docking collar: what the camera passes through ----------
    collar = [(5.22, -.8), (5.34, -.98), (5.46, -.98), (5.46, -.8), (5.62, -.8), (5.62, -.98), (5.86, -.98), (5.96, -.82), (5.96, .72), (5.22, .72)]
    for i in range(24):
        a = (i+.5)*tau/24
        m.sector(collar, a-rad(7.3), a+rad(7.3), 'plate' if i % 6 else 'hull', steps=4, bevel=.018)
        rails = ((-7.4, -2), (2, 7.4)) if i % 3 == 0 else ((-7.4, 7.4),)
        for r0, r1 in rails: m.sector([(5.51, -.86), (5.57, -.86), (5.57, -.78), (5.51, -.78)], a+rad(r0), a+rad(r1), 'plate', steps=3, bevel=.01)
        if i % 3 == 0: m.sector([(5.49, -.82), (5.59, -.82), (5.59, -.79), (5.49, -.79)], a-rad(1.4), a+rad(1.4), 'warm', steps=1, bevel=0)
        for y in (-.55, -.1, .35): m.sector([(5.17, y), (5.21, y), (5.21, y+.36), (5.17, y+.36)], a-rad(6.8), a+rad(6.8), 'silicon' if y > -.5 else 'hull', steps=3, bevel=.01)
        for e in (-5, 0, 5): m.cyl(.028, .04, f(polar(5.75, a+rad(e), -.99), FRONT), 'dark', segs=6)
    for i in range(4):  # guide petals on bolted feet
        a = i*tau/4; o, s = out(a), along(a); lean = (FRONT - o*.32).normalized()
        foot = polar(5.6, a, -1.02)
        m.box((1.2, .66, .08), f(foot, FRONT, o), 'dark', bevel=.02)
        for x in (-.5, .5):
            for y in (-.22, .22): m.cyl(.045, .06, f(foot+s*x+o*y+FRONT*.05, FRONT), 'gold', segs=6)
        for x in (-.34, .34): m.box((.09, .4, .5), f(foot+s*x+FRONT*.26, FRONT, o), 'plate', bevel=.02)
        m.rod(foot-s*.46+FRONT*.36, foot+s*.46+FRONT*.36, .07, 'gold', segs=14)
        m.box((.52, .12, 1.15), f(foot+FRONT*.36+lean*.55, lean, o), 'hull', bevel=.04)
        m.box((.3, .04, .8), f(foot+FRONT*.36+lean*.55-o*.08, lean, o), 'silicon', bevel=.01)
        m.box((.22, .06, .06), f(foot+FRONT*.36+lean*1.16, lean, o), 'cold')

    # ---------- the turning ring ----------
    m.pivot('spin0', (0, 0, 0), (0, 1, 0))
    for i in range(30):
        a = (i+.5)*tau/30
        m.sector([(4.62, .1), (4.7, 0), (5.0, 0), (5.08, .1), (5.08, .5), (4.62, .5)], a-rad(5.8), a+rad(5.8), 'dark', 'spin0', steps=3, bevel=.02)
        for r in (4.71, 4.86): m.sector([(r, -.03), (r+.13, -.03), (r+.13, .01), (r, .01)], a-rad(5), a+rad(5), 'silicon', 'spin0', steps=3, bevel=.01)
        if i % 5 == 0: m.box((.5, .16, .3), f(polar(4.58, a, .3), -out(a), FRONT), 'gold', 'spin0', bevel=.03)

    # ---------- the truss behind ----------
    n = 24; A = [polar(6.25, i*tau/n, 2.3) for i in range(n)]; B = [polar(7.1, (i+.5)*tau/n, 2.3) for i in range(n)]
    for i in range(n):
        j = (i+1) % n
        for p, q in ((A[i], A[j]), (B[i], B[j]), (A[i], B[i]), (B[i], A[j])): m.rod(p, q, .045, 'plate')
        if i % 2 == 0: m.rod(A[i], polar(6.3, i*tau/n, .8), .04, 'plate')

    # ---------- the keel: a heavy boom off one side, so the ring has a right way up ----------
    a = rad(-105); o, s = out(a), along(a); root = polar(7.5, a, .3)
    for e in (-1, 1): m.box((.8, 1.7, .34), f(root+s*e*1.05-o*.1, o, FRONT), 'plate', bevel=.06)
    legs_at = lambda k: [v*(1+1.1*(1-k/5)**2) for v in (s*.5+FRONT*.45, s*-.5+FRONT*.45, FRONT*-.55)]
    for e in (-.12, .12): m.tube([root+s*e+o*x for x in (0, 1.2, 2.4)], .045, 'copper'); m.tube([root+s*e+o*x for x in (2.4, 3.6, 4.8)], .045, 'copper')
    for k in range(5):
        p, q, L, N = root+o*k*.95, root+o*(k+1)*.95, legs_at(k), legs_at(k+1)
        for j in range(3):
            m.rod(p+L[j], q+N[j], .065, 'plate'); m.rod(p+L[j], q+N[(j+1) % 3], .034, 'plate')
            m.rod(q+N[j], q+N[(j+1) % 3], .038, 'dark')
    end = root+o*5.1
    m.box((1.7, 1.7, .7), f(end, o, FRONT), 'dark', bevel=.1)
    for x in (-.42, .42): m.box((.78, .05, .6), f(end+s*x+FRONT*.87, o, FRONT), 'hull', bevel=.015)
    m.item('hatch', f(end+s*.42+FRONT*.89, FRONT, o) @ Matrix.Scale(.5, 4))
    for k in range(5): m.box((.6, .05, .05), f(end-s*.42+o*(k-2)*.1+FRONT*.92, FRONT, o), 'radiator', bevel=.01)
    for e in (-1, 1): tank(m, end+s*e*1.25, o, .42, 1.9); m.box((.5, .3, .3), f(end+s*e*.95, s), 'dark')
    m.box((1.3, 1.3, .1), f(end+o*.4, o, FRONT), 'dark'); m.item('thruster', f(end+o*.44, o) @ Matrix.Scale(2.1, 4))

    # ---------- solar wings on gimbals ----------
    for deg, count in ((0, 4), (180, 5)):
        a = rad(deg); o, s = out(a), along(a); root = polar(7.0, a, .2)
        m.box((.8, .8, .16), f(root+o*.1, o, FRONT), 'plate', bevel=.03)
        m.cyl(.3, .55, f(root+o*.45, o), 'hull', segs=28, bevel=.03); m.cyl(.34, .1, f(root+o*.6, o), 'gold', segs=28, bevel=.02)
        m.rod(root+o*.7, root+o*(1.3+count*1.1), .08, 'plate', segs=12)
        for k in range(count):
            for e in (-1, 1):
                at = root + o*(1.75+k*1.1) + s*e*1.0
                m.box((1.7, 1.02, .05), f(at, FRONT, o), 'plate', bevel=.01)
                for x in range(4):
                    for y in range(2): m.box((.38, .44, .02), f(at+s*(x-1.5)*.41+o*(y-.5)*.48+FRONT*.035, FRONT, o), 'silicon', bevel=.005)
            m.box((.3, .2, .16), f(root+o*(1.75+k*1.1)+FRONT*.08, FRONT, o), 'gold', bevel=.02)

    # ---------- the high-gain dish ----------
    a = rad(60); o = out(a); base = polar(7.0, a, -.1)
    m.box((.7, .8, .1), f(base+o*.05, o, FRONT), 'plate')
    for e in (-.25, .25): m.rod(base+along(a)*e, base+o*1.2, .055, 'plate')
    m.box((.3, .3, .3), f(base+o*1.25, o, FRONT), 'gold', bevel=.05)
    m.item('dish', f(base+o*1.35, Vector((-.35, -1, .55))) @ Matrix.Scale(1.15, 4))
