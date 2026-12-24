"""craft: five coupled drums on one long truss, each turning about its own Y axis.
Drum centres (X, Z) and pitch radii, metres (Blender axes; visitor looks toward +Y):
  drum0 centre (-6.09, -0.74) pitch 2.6   (flywheel, motor driven)
  drum1 centre (-2.35,  0.93) pitch 1.5   (wafer carousel)
  drum2 centre ( 0.94, -0.54) pitch 2.1   (turbine)
  drum3 centre ( 3.96,  0.81) pitch 1.2   (ribbed tank)
  drum4 centre ( 6.79, -0.46) pitch 1.9   (instrument wheel)
Neighbour centre distances equal the sum of pitch radii, so the drive rings touch.
Speed ratio: w(i+1) / w(i) = -R(i) / R(i+1); drum0 turns slowest, drum3 fastest.
"""
from math import cos, sin, radians as rad, tau
from mathutils import Matrix, Vector
# frame() is injected by build.py

CLOSE = ((-8.5, -12.5, 5.0), (-3.0, 0.0, -0.8))
DRUMS = [(-6.09, -0.74, 2.6, 'flywheel'), (-2.35, 0.93, 1.5, 'wafers'), (0.94, -0.54, 2.1, 'turbine'),
         (3.96, 0.81, 1.2, 'tank'), (6.79, -0.46, 1.9, 'instruments')]
Y0, Y1 = -1.0, 1.0      # drum depth along Y (front face at -1)
TOOTH = .22             # tooth pitch on the pitch circle
YAX = (0, 1, 0)


def dirxz(a): return Vector((cos(a), 0, sin(a)))
def pt(c, a, r, y=0.0): return c + Vector((r*cos(a), y, r*sin(a)))


def ycyl(m, c, r, y0, y1, mat, g, segs=24):
    m.cyl(r, y1-y0, frame(Vector((c.x, (y0+y1)/2, c.z)), YAX), mat, g, segs)


def seg_ring(m, c, r0, r1, y0, y1, mat, g, n=6, gap=.8, steps=1):
    """Annulus cut into n separate segments, so each segment is its own loose piece."""
    for k in range(n):
        a = k*tau/n
        m.sector([(r0, y0), (r1, y0), (r1, y1), (r0, y1)], a+rad(gap), a+tau/n-rad(gap), mat, g,
                 steps=steps, bevel=.015, matrix=Matrix.Translation(c))


def ring(m, c, R, g):
    """Drive ring: thick segmented rim with fine teeth on the pitch circle."""
    for k in range(24):  # rim bolts on the outer face, one pair per segment
        a = (k+.5)*tau/24
        for y in (-.7, .7):
            m.cyl(.045, .08, frame(pt(c, a, R-.17, y), dirxz(a)), 'dark', g, segs=8)
    seg_ring(m, c, R-.34, R, Y0, Y1, 'hull', g, n=24, gap=.8)
    teeth = round(tau*R/TOOTH)
    for k in range(teeth):
        a = k*tau/teeth
        m.box((.1, .6, .14), frame(pt(c, a, R+.05), dirxz(a), YAX), 'gold' if k % 6 == 0 else 'plate', g, bevel=.015)


def face_detail(m, c, R, g, bolts=16, plate_n=12):
    """Front (-Y) face: a segmented panel ring and a bolt circle, so the drum reads as built, not moulded."""
    seg_ring(m, c, R*.42, R-.5, -1.06, -.98, 'plate', g, n=plate_n, gap=1.2)
    for k in range(bolts):
        a = k*tau/bolts + rad(5)
        m.cyl(.05, .08, frame(pt(c, a, R-.27, -1.0), YAX), 'dark', g, segs=8)
    for k in range(bolts // 2):
        a = k*tau/(bolts//2) + rad(20)
        m.box((.2, .05, .2), frame(pt(c, a, R*.66, -1.02), dirxz(a), YAX), 'silicon', g, bevel=.01)


def flywheel(m, c, R, g):
    seg_ring(m, c, .6, R-.36, -.55, .55, 'silicon', g, n=6, gap=1.5)
    for k in range(6):
        a = k*tau/6 + rad(30)
        m.box((.3, 1.2, R-1.0), frame(pt(c, a, (R+.2)/2), dirxz(a), YAX), 'dark', g, bevel=.02)
        m.cyl(.08, .06, frame(pt(c, a, .35, 1.0), YAX), 'dark', g, segs=6)
    ycyl(m, c, .6, -.95, .95, 'hull', g, segs=32)
    for k in range(6):  # spoke hub bolts
        a = k*tau/6 + rad(30)
        m.cyl(.09, .08, frame(pt(c, a, .95, -1.0), YAX), 'gold', g, segs=8)
    face_detail(m, c, R, g, bolts=20, plate_n=10)


def wafers(m, c, R, g):
    seg_ring(m, c, .45, R-.36, -.3, .3, 'dark', g, n=4, gap=1.5)
    for k in range(6):
        a = k*tau/6
        m.cyl(.3, .08, frame(pt(c, a, .8, .34), YAX), 'silicon', g, segs=28)
    ycyl(m, c, .4, -.95, .95, 'hull', g, segs=28)
    face_detail(m, c, R, g, bolts=12, plate_n=8)


def turbine(m, c, R, g):
    ycyl(m, c, .55, -.95, .95, 'hull', g, segs=28)
    for k in range(12):
        a = k*tau/12
        m.box((.2, 1.6, 1.0), frame(pt(c, a, 1.15), dirxz(a), YAX), 'hull', g, bevel=.02)
        m.box((.1, 1.7, .1), frame(pt(c, a+rad(3), 1.7), dirxz(a), YAX), 'silicon', g, bevel=.01)
    face_detail(m, c, R, g, bolts=18, plate_n=12)


def tank(m, c, R, g):
    ycyl(m, c, .8, -.95, .95, 'plate', g, segs=28)
    for y in (-.8, -.4, 0, .4, .8):
        seg_ring(m, c, .76, .84, y-.04, y+.04, 'hull', g, n=12, gap=.6)
    for k in range(4):
        a = k*tau/4 + rad(45)
        m.box((.18, .5, .2), frame(pt(c, a, .8), dirxz(a), YAX), 'dark', g, bevel=.02)
    face_detail(m, c, R, g, bolts=10, plate_n=8)


def instruments(m, c, R, g):
    ycyl(m, c, .4, -.95, .95, 'hull', g, segs=24)
    seg_ring(m, c, .5, R-.36, -.5, .5, 'dark', g, n=4, gap=1.5)
    for k in range(6):
        a = k*tau/6 + rad(10)
        m.box((.42, .24, .5), frame(pt(c, a, 1.1, -.62), dirxz(a), YAX), 'window' if k % 2 else 'plate', g, bevel=.02)
    face_detail(m, c, R, g, bolts=14, plate_n=10)


KIND = {'flywheel': flywheel, 'wafers': wafers, 'turbine': turbine, 'tank': tank, 'instruments': instruments}


def build(m):
    # ---------- five drums, each with its drive ring, core and axle ----------
    for i, (cx, cz, R, kind) in enumerate(DRUMS):
        g = f'drum{i}'
        c = Vector((cx, 0, cz))
        m.pivot(g, c, YAX)
        ring(m, c, R, g)
        KIND[kind](m, c, R, g)
        m.cyl(.26, 1.3, frame(Vector((cx, 1.55, cz)), YAX), 'gold', g, segs=20)  # axle through the bearing
        m.cyl(.34, .12, frame(Vector((cx, 2.25, cz)), YAX), 'dark', g, segs=20)  # axle nut, outboard of bearing

    # ---------- static bearing blocks, one per drum, bolted to the truss ----------
    for cx, cz, R, kind in DRUMS:
        m.box((1.3, 1.5, 1.3), Matrix.Translation(Vector((cx, 1.85, cz))), 'dark', bevel=.05)
        for sx in (-.45, .45):
            for sz in (-.45, .45):
                m.cyl(.06, .08, frame(Vector((cx+sx, 1.15, cz+sz)), (0, -1, 0)), 'gold', segs=8)
        for fx in (-.6, .6):  # cooling fins on the block sides
            for k in range(4):
                m.box((.06, 1.1, .16), Matrix.Translation(Vector((cx+fx, 1.85, cz-.4+k*.27))), 'plate', bevel=.01)
        # strut from the block down to the bottom chord, clear of the rims (y 1.85 is above drums at |y|<=1)
        m.rod((cx, 1.85, cz-.75), (cx, 1.85, -3.9), .2, 'hull')
        m.box((.8, .8, .3), Matrix.Translation(Vector((cx, 1.85, -3.9))), 'plate', bevel=.04)

    # ---------- deep box truss behind the drums (Y 2.6 to 4.0) ----------
    ZB, ZT, YF, YB = -3.9, 2.4, 2.6, 4.0
    xs = [-8.6] + sorted(d[0] for d in DRUMS) + [8.6]
    for Y in (YF, YB):
        m.rod((-8.6, Y, ZB), (8.6, Y, ZB), .16, 'plate')
        m.rod((-8.6, Y, ZT), (8.6, Y, ZT), .16, 'plate')
        for x in xs: m.rod((x, Y, ZB), (x, Y, ZT), .14, 'hull')
        for k in range(len(xs)-1):
            a, b = xs[k], xs[k+1]
            if k % 2: m.rod((a, Y, ZB), (b, Y, ZT), .09, 'dark')
            else: m.rod((a, Y, ZT), (b, Y, ZB), .09, 'dark')
    for x in xs:
        for z in (ZB, ZT): m.rod((x, YF, z), (x, YB, z), .14, 'plate')
    # central spine: a deep dark keel box under the drums, with a front access panel and warm light
    for xc in (-7.0, -4.2, -1.4, 1.4, 4.2, 7.0):  # spine: six 2.8-unit boxes, each piece under 3 units
        m.box((2.8, .9, .9), Matrix.Translation(Vector((xc, 3.3, ZB+.1))), 'dark', bevel=.05)
    m.box((2.8, .05, .6), Matrix.Translation(Vector((0, 2.84, ZB+.1))), 'plate', bevel=.02)
    m.box((.22, .06, .12), Matrix.Translation(Vector((0, 2.82, ZB+.42))), 'warm')

    # ---------- motor housing behind drum0, shaft and pinion meshing its drive ring ----------
    mx, mz = -10.4, -.74
    m.cyl(.55, 1.5, frame(Vector((mx, 1.1, mz)), YAX), 'hull', segs=28)
    m.cyl(.62, .1, frame(Vector((mx, 1.9, mz)), YAX), 'dark', segs=28)  # flanged end
    for k in range(6):
        a = k*tau/6
        m.cyl(.07, .12, frame(Vector((mx+.4*cos(a), 2.6-.02, mz+.4*sin(a))), YAX), 'dark', segs=8)
    # pinion sits outboard of drum0's teeth (drum outer edge at 2.95 from its centre; pinion centre at 3.95)
    px = DRUMS[0][0] - 3.95
    m.cyl(.14, 1.2, frame(Vector((px, .2, mz)), YAX), 'gold', segs=14)   # shaft
    m.cyl(.85, .5, frame(Vector((px, 0, mz)), YAX), 'gold', segs=40)  # pinion
    for k in range(18):
        a = k*tau/18
        m.box((.1, .5, .14), frame(Vector((px+.85*cos(a), 0, mz+.85*sin(a))), dirxz(a), YAX), 'gold', bevel=.01)
    for k in range(10):  # bolt ring on the drum-side face of the housing
        a = k*tau/10
        m.cyl(.05, .08, frame(Vector((mx+.5*cos(a), 2.2, mz+.5*sin(a))), YAX), 'dark', segs=8)
    m.box((1.25, .25, 1.25), Matrix.Translation(Vector((-9.6, 2.45, mz))), 'plate', bevel=.04)  # bracket to truss end

    # ---------- cabin on the top chord ----------
    m.box((2.4, 1.2, 1.1), Matrix.Translation(Vector((-2.75, 3.3, 3.0))), 'hull', bevel=.04)
    m.box((.9, .04, .5), Matrix.Translation(Vector((-2.75, 2.68, 3.0))), 'window')

    # ---------- radiator on the back plane, two halves with fins ----------
    for sx in (-1.1, 1.1):
        m.box((1.1, .5, 1.7), Matrix.Translation(Vector((7.5+sx, 4.25, -1.6))), 'radiator', bevel=.02)
        m.box((1.1, .5, 1.7), Matrix.Translation(Vector((7.5+sx, 4.25, .6))), 'radiator', bevel=.02)
    for k in range(8):
        for z in (-1.6, .6):
            m.box((.12, .05, 1.5), Matrix.Translation(Vector((6.6+k*.25, 4.52, z))), 'plate')

    # ---------- conduit from cabin to radiator (split so no piece is long) ----------
    m.tube([(-1.55, 3.6, 3.0), (-1.2, 4.12, 2.2), (.4, 4.12, 2.2)], .05, 'copper')
    m.tube([(.4, 4.12, 2.2), (2.2, 4.12, 2.2)], .05, 'copper')
    m.tube([(2.2, 4.12, 2.2), (4.0, 4.2, 1.0)], .05, 'copper')
    m.tube([(4.0, 4.2, 1.0), (5.6, 4.2, 1.0)], .05, 'copper')

    # ---------- dark back deck and rear equipment bay: gives the truss a back face ----------
    for xc in (-7.25, -4.35, -1.45, 1.45, 4.35, 7.25):  # deck: 6 x 2 panels, each piece under 3 units
        for zc in (-2.45, .45):
            m.box((2.85, .2, 2.85), Matrix.Translation(Vector((xc, 4.45, zc))), 'silicon', bevel=.04)
    for k in range(18):
        x = -8.5 + k*1.0
        for z in (-3.5, 1.9):
            m.cyl(.035, .05, frame(Vector((x, 4.6, z)), YAX), 'gold', segs=6)  # deck bolts
