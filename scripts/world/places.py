"""The eight places. Each function fills a Place using the kit in build.py (passed as k)."""
import bmesh, math
from mathutils import Matrix, Vector, noise

TAU = math.tau

def T(x, y, z, s=1.0, rx=0.0, rz=0.0):
    return Matrix.LocRotScale(Vector((x, y, z)), Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(rx, 3, 'X'), Vector((s, s, s)))

def gate(p, k):
    p.island(9.5, depth=9, trees=12, seed_ang=.3)
    for sx in (-1, 1):
        x = sx*4.9
        for i, (w, d, h, z) in enumerate(((3.6, 3.4, 1.0, .5), (3.0, 2.8, 4.2, 3.1), (3.3, 3.1, .35, 5.35), (2.6, 2.4, 3.4, 7.2), (3.1, 2.9, .4, 9.1))):
            p.box((x, 0, z), (w, d, h), k.BONE if i in (2, 4) else k.SAND)
        for fx in (-.8, 0, .8):
            p.box((x+fx, -1.45, 3.1), (.28, .18, 3.6), k.SAND2)
            p.box((x+fx, -1.24, 7.2), (.24, .14, 2.8), k.SAND2)
        p.arcwall((x, -1.25, 7.55), .0, .55, .2, 0, math.pi, k.TEAL, plane='XZ', seg=16)
        p.cupola(x, 0, 9.3, 1.15)
        p.column(sx*7.2, -2.6, 0, 4.2, .26); p.ball((sx*7.2, -2.6, 4.45), .34, k.BRASS, mat='metal')
        p.lamp(sx*3.3, -3.4, 0); p.lamp(sx*3.3, -5.4, 0)
        p.cypress(sx*7.6, .6, 0, 4.6)
        p.box((sx*6.62, -.2, 6.2), (.08, .9, 3.2), k.TERRA, bevel=.02, node=f'bob_flag{int(sx > 0)}')
        p.pivot(f'bob_flag{int(sx > 0)}', (sx*6.6, -.2, 7.8))
    # arch and crown
    p.arcwall((0, 0, 7.2), 3.4, 4.25, 2.0, 0, math.pi, k.BONE, plane='XZ', seg=48)
    for i in range(13):
        a = math.pi*(i+.5)/13
        p.box((3.82*math.cos(a), -1.08, 7.2+3.82*math.sin(a)), (.36, .22, .66), k.SAND2, ry=math.pi/2-a, bevel=.04)
    p.torus((0, -1.05, 7.2), 3.42, .11, k.BRASS, a0=0, a1=math.pi, rx=math.pi/2, mat='metal', seg=48)
    p.box((0, 0, 11.75), (3.4, 1.7, .5), k.SAND); p.box((0, 0, 12.15), (2.4, 1.4, .35), k.BONE)
    for grp, node, s in (('outer', 'roll_sun0', .62), ('middle', 'spin_sun1', .62), ('inner', 'spin_sun2', .62), ('core', 'spin_sun3', .62)):
        p.sculta('core', grp, node, T(0, 0, 13.75, s), k.BRASS)
        p.pivot(node, (0, 0, 13.75))
    # doors: two leaves hinged at the pylons, filling the arched opening
    for sx, node in ((-1, 'door_l'), (1, 'door_r')):
        hinge = sx*3.42
        for i in range(6):
            x0, x1 = 3.4*i/6, 3.4*(i+1)/6
            xm = (x0+x1)/2
            h = 7.2 + math.sqrt(max(0, 3.38**2 - xm**2))
            p.box((sx*xm, 0, h/2+.1), (x1-x0-.03, .34, h), k.TEAL, node=node, mat='metal', bevel=.05)
            for z in (1.0, 3.0, 5.0, 7.0):
                if z < h-.4: p.ball((sx*xm, -.2, z), .09, k.BRASS, sub=1, node=node, mat='metal')
        for z in (.7, 4.0, 7.2):
            p.box((sx*1.72, -.21, z), (3.3, .12, .26), k.BRASS, node=node, mat='metal', bevel=.04)
        p.torus((sx*.1, -.3, 4.0), 1.15, .1, k.BRASS, a0=math.pi/2 if sx < 0 else -math.pi/2, a1=3*math.pi/2 if sx < 0 else math.pi/2, rx=math.pi/2, node=node, mat='metal', seg=32)
        p.torus((sx*.1, -.3, 4.0), .7, .05, k.SAFF, a0=math.pi/2 if sx < 0 else -math.pi/2, a1=3*math.pi/2 if sx < 0 else math.pi/2, rx=math.pi/2, node=node, mat='glow', seg=32)
        p.pivot(node, (hinge, 0, 0))
    p.stairs(0, -5.6, .1, 6.4, 7)

    # threshold, banners and plaques
    p.box((0, -5.3, .2), (7.6, 1.2, .2), k.BONE); p.box((0, -7.9, .12), (3.0, 3.2, .12), k.TERRA)
    for sx in (-1, 1):
        p.box((sx*3.95, -1.55, 6.0), (.95, .08, 3.4), k.TERRA, bevel=.02)
        p.torus((sx*3.95, -1.62, 6.6), .28, .05, k.BRASS, rx=math.pi/2, mat='metal')
        p.box((sx*3.95, -1.55, 7.8), (1.2, .12, .14), k.BRASS, mat='metal')
        p.box((sx*5.0, -1.82, 1.5), (1.3, .1, .9), k.BRASS, mat='metal', bevel=.03)
        for y in (-7.0, -8.6):
            p.ball((sx*2.4, y, .4), .42, k.BRASS, sub=2, mat='metal'); p.tree(sx*3.4, y, 0, .6, leaf=k.TERRA)

def aircast(p, k):
    """Weather observatory: a forecast court in front (ribbons are drawn in the browser), tower behind."""
    p.island(10.5, trees=13, seed_ang=1.0)
    p.box((0, -2.6, .25), (11.4, 5.6, .3), k.BONE, bevel=.12)
    p.box((0, -2.6, .44), (10.6, 4.8, .1), k.TEAL, bevel=.03, mat='slate')
    for i in range(23):
        p.box((-5.0+i*10/22, -5.32, .46), (.07, .3 if i % 5 == 0 else .16, .14), k.BRASS, mat='metal', bevel=.01)
    for sx in (-6.3, 6.3):
        p.column(sx, -4.8, 0, 2.2, .2); p.lamp(sx, -4.8, 2.2, h=.3)
    # tower
    for r, h, z, c in ((3.3, .7, .35, k.SAND2), (2.5, 3.6, 2.5, k.SAND), (2.85, .35, 4.45, k.BONE), (2.05, 3.0, 6.1, k.SAND), (2.5, .35, 7.75, k.BONE)):
        p.cyl((0, 4.2, z), r, h, c, seg=32, smooth=False)
    for i in range(12):
        a = TAU*i/12
        p.column(2.62*math.cos(a), 4.2+2.62*math.sin(a), 4.6, 2.9, .13)
        p.box((2.52*math.cos(a), 4.2+2.52*math.sin(a), 2.3), (.14, .62, 1.5), k.TEAL, rz=a, bevel=.04)
    p.rail(2.4, 7.9, cy=4.2, gap=.5)
    p.dome((0, 4.2, 7.9), 1.75, k.VERD, mat='metal', squash=.9)
    p.torus((0, 4.2, 7.95), 1.78, .09, k.BRASS, mat='metal')
    for grp, node in (('outer', 'roll_arm0'), ('middle', 'spin_arm1'), ('inner', 'spin_arm2')):
        p.sculta('core', grp, node, T(0, 4.2, 11.3, .78), k.BRASS); p.pivot(node, (0, 4.2, 11.3))
    p.cyl((0, 4.2, 9.7), .08, 1.4, k.BRASS, mat='metal', seg=10)
    # anemometers
    for n, (x, y, h) in enumerate(((-6.6, 2.2, 4.6), (6.8, 1.4, 3.6), (4.6, 6.4, 5.6))):
        p.cyl((x, y, h/2), .11, h, k.INK, seg=8, mat='metal')
        node = f'spin_cups{n}'
        for i in range(3):
            a = TAU*i/3
            p.box((x+.55*math.cos(a), y+.55*math.sin(a), h+.1), (1.1, .07, .07), k.BRASS, rz=a, node=node, mat='metal', bevel=.01)
            p.ball((x+1.1*math.cos(a), y+1.1*math.sin(a), h+.1), .28, k.TERRA, sub=2, node=node, mat='metal', smooth=True, scale=(1, 1, .8))
        p.pivot(node, (x, y, h+.1))
    # weather balloons
    for n, (x, y, z) in enumerate(((-7.6, 5.0, 9.0), (7.8, 4.4, 10.5))):
        node = f'bob_balloon{n}'
        p.ball((x, y, z), 1.15, k.BONE if n else k.TERRA, sub=4, node=node, smooth=True, scale=(1, 1, 1.18))
        p.torus((x, y, z), 1.16, .05, k.BRASS, node=node, mat='metal')
        p.box((x, y, z-2.0), (.55, .55, .45), k.SAND2, node=node)
        for dx in (-.24, .24):
            p.cyl((x+dx, y, z-1.45), .018, .75, k.INK, seg=5, node=node)
        p.pivot(node, (x, y, z))
        for dx in (-1.0, 1.0):
            L = Vector((-dx, 0, z-2.2)); mid = Vector((x+dx/2, y, (z-2.2)/2))
            p.cyl(mid, .02, L.length, k.INK, seg=4, ry=math.atan2(L.x, L.z))
    # wind vane and radar dish on the terrace
    p.cyl((-4.6, 3.8, 1.4), .09, 2.8, k.INK, seg=8, mat='metal')
    p.dome((-4.6, 3.8, 2.9), 1.25, k.BONE, squash=.32, node='spin_dish', mat='metal')
    p.cyl((-4.6, 3.8, 3.5), .05, 1.0, k.BRASS, seg=8, node='spin_dish', mat='metal'); p.pivot('spin_dish', (-4.6, 3.8, 3.0))

def fraud(p, k):
    """Toll bridge over a gap: parcels cross a great lens and a gate; flagged ones are dropped (browser)."""
    p.island(10.5, trees=12, seed_ang=2.0)
    p.box((0, -1.0, .2), (19, 3.4, .25), k.WATER, mat='metal', bevel=.02)
    for y in (-2.9, .9):
        p.box((0, y, .42), (19, .42, .42), k.BONE)
    p.box((0, -1.0, 1.05), (16.5, 1.7, .26), k.SAND)
    for i in range(9):
        x = -8+i*2
        p.box((x, -1.0, .55), (.45, 1.5, .8), k.SAND2)
        if i < 8:
            p.arcwall((x+1, -1.0, .25), .6, .82, 1.5, 0, math.pi, k.BONE, plane='XZ', seg=12)
    for y in (-1.78, -.22):
        p.box((0, y, 1.26), (16.5, .12, .16), k.BRASS, mat='metal', bevel=.02)
    # intake house
    p.box((-7.6, -1.0, 2.5), (1.9, 2.9, 2.6), k.SAND); p.box((-7.6, -1.0, 4.0), (2.3, 3.3, .35), k.BONE)
    p.dome((-7.6, -1.0, 4.15), 1.05, k.TERRA, mat='metal')
    p.box((-6.66, -1.0, 2.0), (.1, 1.3, 1.5), k.INK)
    # the lens (reading)
    for sx in (-3.4,):
        p.torus((sx, -1.0, 3.3), 2.0, .24, k.BRASS, ry=math.pi/2, mat='metal', seg=64, tube=10)
        p.torus((sx, -1.0, 3.3), 1.62, .09, k.VERD, ry=math.pi/2, mat='metal')
        for y in (-3.3, 1.3):
            p.column(sx, y, 0, 3.6, .24)
    # the memory drum (recall)
    for grp in ('vault', 'vaultrima', 'vaultrimb', 'vaultcore'):
        p.sculta('fraud', grp, 'roll_drum' if grp != 'vaultcore' else 'static', T(.6, -1.0, 3.3, 1.45), k.BONE)
    p.pivot('roll_drum', (.6, -1.0, 3.3))
    for y in (-3.2, 1.2):
        p.column(.6, y, 0, 3.4, .3)
    # the verdict gate
    for y in (-2.9, .9):
        p.box((4.6, y, 2.7), (1.3, .95, 5.0), k.SAND); p.box((4.6, y, 5.35), (1.6, 1.2, .35), k.BONE)
        p.cupola(4.6, y, 5.5, .5, roof=k.TERRA, posts=6)
    p.box((4.6, -1.0, 4.95), (1.0, 3.0, .6), k.BONE)
    p.box((4.6, -1.0, 4.5), (.3, 2.3, .5), k.TEAL, mat='metal', node='bob_shutter'); p.pivot('bob_shutter', (4.6, -1.0, 4.5))
    p.ball((4.05, -1.0, 5.0), .24, k.SAFF, mat='glow', smooth=True, jitter=0)
    # holding yard for flagged cases
    p.box((7.4, -4.6, .25), (3.4, 2.4, .3), k.TERRA)
    for i in range(9):
        p.box((6.0+i*.36, -5.75, .9), (.08, .08, 1.3), k.INK, mat='metal', bevel=.01)
    p.box((7.45, -5.75, 1.55), (3.2, .12, .12), k.INK, mat='metal', bevel=.01)
    for sx in (-8.2, -5.4, 2.6, 8.6):
        p.lamp(sx, 1.7, 0, h=1.6)
    for x, y in ((-5, 5), (-2.6, 6.2), (.4, 6.4), (3.4, 5.6)):
        h = p.rng.uniform(2.2, 3.6)
        p.box((x, y, h/2), (2.0, 1.7, h), k.BONE); p.cyl((x, y, h+.55), 1.5, 1.1, k.TERRA, r2=.05, seg=4, rz=math.pi/4, smooth=False)
        p.box((x, y-.87, .7), (.5, .08, 1.2), k.TEAL)

    # crates, ledgers and a toll booth in the forecourt
    for i in range(16):
        x, y = p.rng.uniform(-7.4, -2.4), p.rng.uniform(-7.2, -4.4); h = p.rng.uniform(.4, .8)
        p.box((x, y, h/2), (h*1.2, h, h), p.rng.choice((k.TERRA, k.BONE, k.SAND)), rz=p.rng.uniform(0, 3))
    p.box((1.2, -5.6, 1.0), (1.8, 1.5, 1.9), k.BONE); p.cyl((1.2, -5.6, 2.45), 1.5, 1.0, k.VERD, r2=.05, seg=4, rz=math.pi/4, smooth=False, mat='metal')
    p.box((1.2, -6.37, 1.2), (.9, .08, .7), k.SAFF, mat='glow', jitter=0)
    p.box((3.3, -5.6, .9), (2.6, .12, .14), k.TERRA, mat='metal')

def helpdesk(p, k):
    """A keep behind four walls, one per role. Gates line up as you scroll. Nine lamps, nine tests."""
    p.island(10.5, trees=0)
    for i, (R, h, col) in enumerate(((8.2, 1.0, k.SAND), (6.4, 1.7, k.BONE), (4.6, 2.4, k.SAND), (2.9, 3.1, k.BONE))):
        node = f'lock_{i}'
        gap = .62/(R/4.6)
        a0, a1 = -math.pi/2+gap/2, 3*math.pi/2-gap/2
        p.arcwall((0, 0, .05), R-.32, R+.32, h, a0, a1, col, seg=72, node=node)
        p.arcwall((0, 0, .05+h), R-.42, R+.42, .16, a0, a1, k.SAND2, seg=72, node=node)
        n = int(R*3.6)
        for j in range(n):
            a = a0 + (a1-a0)*(j+.5)/n
            p.box((R*math.cos(a), R*math.sin(a), h+.42), (.6, .34, .36), col, rz=a, node=node, bevel=.04)
        for a in (a0, a1):
            x, y = R*math.cos(a), R*math.sin(a)
            p.cyl((x, y, (h+.9)/2), .55, h+.9, k.SAND2, seg=16, node=node)
            p.dome((x, y, h+.9), .62, (k.VERD, k.TERRA, k.VERD, k.TERRA)[i], node=node, mat='metal')
            p.ball((x, y, h+1.58), .12, k.BRASS, node=node, mat='metal')
        p.pivot(node, (0, 0, 0))
    p.cyl((0, 0, .5), 2.1, 1.0, k.SAND2, seg=32, smooth=False)
    p.cyl((0, 0, 3.0), 1.5, 4.2, k.SAND, seg=8, smooth=False)
    for i in range(8):
        a = TAU*(i+.5)/8
        p.box((1.42*math.cos(a), 1.42*math.sin(a), 3.6), (.1, .42, 1.1), k.SAFF, rz=a, mat='glow', jitter=0)
    p.cyl((0, 0, 5.3), 1.9, .4, k.BONE, seg=32)
    p.cupola(0, 0, 5.5, 1.25, roof=k.BRASS)
    for i in range(9):
        a = -math.pi/2 + TAU*(i+.5)/9
        p.lamp(9.35*math.cos(a), 9.35*math.sin(a), 0, node=f'lamp_{i}', h=1.7)

    # radial stairs up to each wall and a lit reception kiosk
    p.stairs(0, -8.55, .5, 1.8, 4)
    for x in (-3.0, 3.0):
        p.box((x, -9.3, .8), (1.3, 1.1, 1.5), k.BONE); p.cyl((x, -9.3, 1.95), 1.1, .8, k.TERRA, r2=.05, seg=4, rz=math.pi/4, smooth=False)
        p.box((x, -9.87, .9), (.7, .06, .55), k.SAFF, mat='glow', jitter=0)

def kreatiq(p, k):
    """A tower still being built: blocks settle into place as you scroll, cranes work above."""
    p.island(10.5, trees=9, seed_ang=.6, top=k.SAND)
    p.cyl((0, 0, .45), 4.6, .8, k.SAND2, seg=8, smooth=False)
    p.cyl((0, 0, 1.0), 4.1, .35, k.BONE, seg=8, smooth=False)
    n_block = 0
    for level in range(6):
        R = 3.1 - level*.33
        z = 1.55 + level*1.25
        for i in range(6):
            a = TAU*i/6 + (level % 2)*TAU/12
            col = (k.BONE, k.SAND)[(i+level) % 2]
            later = level >= 3
            node = f'build_{n_block}' if later else 'static'
            x, y = R*math.cos(a), R*math.sin(a)
            p.box((x, y, z), (.8, R*1.0, 1.15), col, rz=a, node=node, bevel=.1)
            p.box((x*1.14, y*1.14, z), (.08, R*.34, .66), k.TEAL, rz=a, node=node, mat='metal', bevel=.02)
            if later:
                p.pivot(node, (x, y, z)); n_block += 1
        if level < 3:
            p.cyl((0, 0, z+.64), R+.55, .14, k.SAND2, seg=6, rz=TAU/12*(level % 2), smooth=False)
    p.dome((0, 0, 9.2), 1.2, k.VERD, node=f'build_{n_block}', mat='metal'); p.pivot(f'build_{n_block}', (0, 0, 9.2))
    p.ball((0, 0, 3.0), .9, k.SAFF, mat='glow', smooth=True, jitter=0)
    # scaffolding
    for a in [TAU*i/8 for i in range(8)]:
        x, y = 4.3*math.cos(a), 4.3*math.sin(a)
        if y < -2: continue
        p.cyl((x, y, 3.6), .07, 6.0, k.ROCK2, seg=6)
    for z in (2.6, 4.6, 6.4):
        p.torus((0, 0, z), 4.3, .06, k.ROCK2, a0=-.3, a1=math.pi+.3, tube=5)
    # cranes
    for n, (x, y, h) in enumerate(((-6.4, 2.6, 10.5), (6.6, 1.0, 8.6))):
        p.box((x, y, .4), (1.5, 1.5, .7), k.SAND2)
        for dx, dy in ((-.3, -.3), (.3, -.3), (-.3, .3), (.3, .3)):
            p.box((x+dx, y+dy, h/2), (.12, .12, h), k.TERRA, mat='metal', bevel=.01)
        for i in range(int(h/.9)):
            p.box((x, y-.3, .9+i*.9), (.85, .07, .07), k.TERRA, ry=.75 if i % 2 else -.75, mat='metal', bevel=.01)
        node = f'orbit_crane{n}'
        d = -1 if x > 0 else 1
        p.box((x+d*2.0, y, h+.2), (6.4, .28, .34), k.TERRA, node=node, mat='metal')
        p.box((x-d*1.0, y, h-.1), (.9, .7, .6), k.INK, node=node, mat='metal')
        p.box((x, y, h+.85), (.2, .2, 1.1), k.TERRA, node=node, mat='metal')
        p.cyl((x+d*4.4, y, h-1.1), .025, 2.4, k.INK, seg=5, node=node)
        p.box((x+d*4.4, y, h-2.6), (.9, .9, .6), k.BONE, node=node)
        p.pivot(node, (x, y, h))
    for i in range(7):
        x, y = p.rng.uniform(-7.5, -3), p.rng.uniform(-6.5, -4)
        p.box((x, y, .35), (.9, .65, .55), p.rng.choice((k.BONE, k.SAND)), rz=p.rng.uniform(0, 3))
    for sx in (-4.6, 4.6):
        p.lamp(sx, -5.4, 0)

    # planks, ladders and timber
    for z, a0 in ((2.6, .3), (4.6, 1.5), (6.4, .8)):
        for i in range(9):
            a = a0 + i*.16
            p.box((4.3*math.cos(a), 4.3*math.sin(a), z+.1), (.75, .66, .09), k.ROCK, rz=a, bevel=.02)
    for i in range(10):
        p.box((4.5, .4, .6+i*.3), (.08, .55, .06), k.BRASS, mat='metal', bevel=.01)
    for dy in (-.3, .3):
        p.box((4.5, .4+dy, 2.0), (.08, .08, 3.4), k.ROCK2, bevel=.01)
    for i in range(3):
        for j in range(5-i):
            p.cyl((4.6+j*.38+i*.19, -4.6, .3+i*.33), .17, 2.4, k.ROCK2, seg=10, rx=math.pi/2)

def aegis(p, k):
    """A sapling (the small model) inside a ward of six shields that open and close."""
    p.island(10.5, trees=15, seed_ang=.2, top=k.SAND)
    p.cyl((0, 0, .2), 6.2, .3, k.BONE, seg=6, rz=TAU/12, smooth=False)
    p.cyl((0, 0, .4), 4.8, .14, k.LEAF, seg=48)
    p.torus((0, 0, .46), 3.0, .26, k.WATER, mat='metal', tube=8, seg=72)
    p.tree(0, 0, .45, 2.0, leaf=k.LEAF2)
    for i in range(14):
        a = TAU*i/14
        p.ball((4.0*math.cos(a), 4.0*math.sin(a), .65), .26, (k.TERRA, k.SAFF, k.BONE)[i % 3], sub=2, rough=.3)
    for i in range(6):
        a = TAU*i/6 + TAU/12
        x, y = 5.2*math.cos(a), 5.2*math.sin(a)
        node = f'petal_{i}'
        for level, (w, z, lean) in enumerate(((3.2, 1.5, 0), (2.7, 3.2, .18), (1.8, 4.7, .5), (.9, 5.8, .95))):
            rr = 5.2 - level*level*.2
            p.box((rr*math.cos(a), rr*math.sin(a), z), (.3, w, 1.75 if level < 3 else 1.1), (k.BONE, k.SAND, k.BONE, k.VERD)[level],
                  rz=a, ry=-lean, node=node, bevel=.12)
            p.box(((rr+.19)*math.cos(a), (rr+.19)*math.sin(a), z), (.08, w*.55, .9), k.TEAL, rz=a, ry=-lean, node=node, mat='metal', bevel=.02)
        p.ball((5.45*math.cos(a), 5.45*math.sin(a), 2.4), .24, k.SAFF, node=node, mat='glow', smooth=True, jitter=0)
        p.pivot(node, (x, y, .5))
        p.column(7.6*math.cos(a+TAU/12), 7.6*math.sin(a+TAU/12), 0, 3.0, .24)
        p.ball((7.6*math.cos(a+TAU/12), 7.6*math.sin(a+TAU/12), 3.25), .28, k.BRASS, mat='metal')
    for grp in ('halo',):
        p.sculta('aegis', grp, 'spin_halo', T(0, 0, 3.4, 4.2), k.BRASS)
    p.pivot('spin_halo', (0, 0, 3.4))

    # gated archway on the approach and brass sigils
    for sx in (-1.7, 1.7):
        p.column(sx, -8.0, 0, 3.4, .28)
    p.arcwall((0, -8.0, 3.4), 1.45, 1.95, .6, 0, math.pi, k.BONE, plane='XZ', seg=24)
    p.torus((0, -8.35, 5.1), .42, .07, k.BRASS, rx=math.pi/2, mat='metal')
    p.ball((0, -8.35, 5.1), .2, k.SAFF, mat='glow', smooth=True, jitter=0)

def craft(p, k):
    """A mill where five gears drive each other, with a water wheel and a falling stream."""
    p.island(10.5, trees=11, seed_ang=1.6)
    p.box((0, 2.6, .5), (13.6, 2.6, .9), k.SAND2)
    p.box((0, 3.1, 4.6), (12.6, 1.2, 7.4), k.SAND)
    p.box((0, 3.1, 8.5), (13.4, 1.8, .45), k.BONE)
    for i in range(6):
        x = -5.5+i*2.2
        p.box((x, 2.4, 4.4), (.34, .3, 7.0), k.BONE)
        p.arcwall((x+1.1, 2.55, 6.6), .7, .95, .35, 0, math.pi, k.BONE, plane='XZ', seg=16) if i < 5 else None
    centres = [(-2.585, 0), (-1.332, -.878), (.008, .169), (1.334, -1.025), (2.585, -.303)]
    s = 1.75
    for i, (cx, cy) in enumerate(centres):
        node = f'gear_{i}'
        at = (cx*s, 1.95, 5.1 + cy*s)
        p.sculta('craft', f'gear{i}', node, T(0, 1.95, 5.1, s), (k.BRASS, k.TERRA, k.BONE, k.VERD, k.BRASS)[i])
        p.sculta('craft', f'axle{i}', 'static', T(0, 1.95, 5.1, s), k.INK)
        p.pivot(node, at)
    for x, r in ((-6.0, 1.9),):
        node = 'roll_wheel'
        for y in (-.7, .7):
            p.torus((x-2.0, y, 2.2), 2.4, .16, k.TERRA, rx=math.pi/2, node=node, mat='metal')
        for i in range(14):
            a = TAU*i/14
            p.box((x-2.0+2.4*math.cos(a), 0, 2.2+2.4*math.sin(a)), (.12, 1.5, .62), k.ROCK, ry=-a+math.pi/2, node=node, bevel=.02)
            p.box((x-2.0+1.2*math.cos(a), -.7, 2.2+1.2*math.sin(a)), (2.4, .1, .1), k.BRASS, ry=-a, node=node, mat='metal', bevel=.01)
        p.pivot(node, (x-2.0, 0, 2.2))
    p.box((-8, 0, .16), (3.8, 2.6, .2), k.WATER, mat='metal')
    p.cupola(-5.6, 3.1, 8.7, 1.0, roof=k.TERRA); p.cupola(0, 3.1, 8.7, 1.35); p.cupola(5.6, 3.1, 8.7, 1.0, roof=k.TERRA)
    for sx in (-6.6, 6.6):
        p.lamp(sx, -4.6, 0); p.cypress(sx*1.14, 2.4, 0, 5.0)

    # drive shaft from the wheel, workbench, anvil and barrels
    p.cyl((-6.2, .9, 2.2), .14, 4.6, k.INK, seg=12, ry=math.pi/2, mat='metal')
    p.cyl((-4.0, 1.45, 2.2), .55, .3, k.BRASS, seg=16, rx=math.pi/2, mat='metal')
    p.box((2.4, -3.6, 1.0), (2.8, 1.1, .18), k.ROCK)
    for sx in (-1.2, 1.2):
        p.box((2.4+sx, -3.6, .5), (.18, .9, .9), k.ROCK2)
    p.box((-.9, -4.4, .5), (.7, .7, .9), k.ROCK2); p.box((-.9, -4.4, 1.15), (1.5, .55, .4), k.INK, mat='metal')
    for i in range(6):
        x, y = 4.6+(i % 3)*.85, -3.0-(i//3)*.95
        p.cyl((x, y, .55), .38, 1.0, k.TERRA, seg=14); p.torus((x, y, .85), .39, .04, k.BRASS, seg=16, tube=5, mat='metal')
    for i in range(9):
        p.cyl((-2.6+i*.55, -2.0, .2), .22, .22, k.BRASS, seg=10, rx=math.pi/2, mat='metal')

def lighthouse(p, k):
    """The end of the road: a lighthouse whose beam turns (beam drawn in the browser), a jetty and a sky boat."""
    p.island(9.5, trees=9, seed_ang=2.4)
    p.ball((0, 1.2, .3), 3.6, k.ROCK, sub=4, rough=.28, scale=(1, 1, .42))
    r0, z = 2.3, 1.3
    for i in range(6):
        r1 = r0 - .2
        p.cyl((0, 1.2, z+.85), r0, 1.7, k.BONE if i % 2 == 0 else k.TERRA, r2=r1, seg=32)
        p.box((0, 1.2-(r0+r1)/2+.02, z+.9), (.45, .14, .8), k.TEAL, bevel=.04)
        z += 1.7; r0 = r1
    p.cyl((0, 1.2, z+.2), 1.8, .4, k.SAND2, seg=32)
    p.rail(1.62, z+.4, cy=1.2, gap=.42, color=k.INK)
    p.ball((0, 1.2, z+1.35), .72, k.SAFF, mat='glow', smooth=True, jitter=0)
    for i in range(8):
        a = TAU*i/8
        p.cyl((1.02*math.cos(a), 1.2+1.02*math.sin(a), z+1.35), .07, 1.9, k.BRASS, mat='metal', seg=8)
    p.dome((0, 1.2, z+2.3), 1.35, k.VERD, mat='metal')
    p.ball((0, 1.2, z+3.72), .2, k.BRASS, mat='metal')
    p.box((0, -5.6, .2), (2.2, 6.0, .24), k.SAND2)
    for i in range(12):
        p.box((0, -3.0-i*.5, .35), (2.0, .36, .1), k.ROCK)
    for sx in (-.95, .95):
        for y in (-3.2, -5.6, -8.2):
            p.lamp(sx, y, .2, h=.9)
    node = 'bob_boat'
    p.ball((6.6, -5.0, .9), 1.5, k.TERRA, sub=3, node=node, scale=(.62, 1.35, .42), smooth=True)
    p.cyl((6.6, -5.0, 2.9), .07, 3.6, k.ROCK2, seg=8, node=node)
    p.box((6.6, -4.72, 3.2), (.05, 1.7, 2.3), k.BONE, node=node, bevel=.02)
    p.pivot(node, (6.6, -5.0, 1))
    # keeper's cottage and a sea wall around the rim
    p.box((-4.6, .6, 1.1), (2.6, 2.2, 2.0), k.BONE); p.cyl((-4.6, .6, 2.8), 2.1, 1.4, k.TERRA, r2=.05, seg=4, rz=math.pi/4, smooth=False)
    p.box((-4.6, -.55, .8), (.6, .08, 1.3), k.TEAL)
    for x in (-5.45, -3.75):
        p.box((x, -.53, 1.3), (.5, .06, .55), k.SAFF, mat='glow', jitter=0)
    p.box((-5.4, 1.1, 3.0), (.4, .4, 1.1), k.ROCK)
    for i in range(46):
        a = TAU*i/46
        if -1.95 < math.atan2(math.sin(a), math.cos(a)) < -1.2: continue
        p.box((8.8*math.cos(a), 8.8*math.sin(a), .42), (.6, 1.05, p.rng.uniform(.6, .85)), k.SAND2, rz=a)

# ---------- architecture shared by every island ----------
def window(p, k, x, y, z, a, w=.42, h=.66):
    """Framed, lit window on a wall whose outward direction is angle a."""
    c, s = math.cos(a), math.sin(a)
    p.box((x, y, z), (.07, w, h), k.SAFF, rz=a, mat='glow', bevel=0, jitter=0)
    p.box((x+.03*c, y+.03*s, z), (.05, .04, h), k.INK, rz=a, bevel=0)
    p.box((x+.03*c, y+.03*s, z), (.05, w, .04), k.INK, rz=a, bevel=0)
    for dz, t, d in ((h/2+.07, .12, .2), (-h/2-.06, .1, .26)):
        p.box((x+.05*c, y+.05*s, z+dz), (d, w+.2, t), k.BONE, rz=a, bevel=.02)

def house(p, k, x, y, z, w, d, h, rz, wall=None):
    wall = wall or p.rng.choice((k.BONE, k.SAND, k.BONE))
    R = Matrix.Rotation(rz, 3, 'Z')
    at = lambda lx, ly, lz: Vector((x, y, z)) + R @ Vector((lx, ly, lz))
    p.box((x, y, z+h/2), (w, d, h), wall, rz=rz)
    p.box((x, y, z+.16), (w+.18, d+.18, .32), k.SAND2, rz=rz)
    p.box((x, y, z+h), (w+.3, d+.3, .16), k.BONE, rz=rz)
    rise = d*.42
    half = w/2+.22
    verts = [at(sx*half, sy*(d/2+.3), h+.06) for sx in (-1, 1) for sy in (-1, 1)] + [at(sx*half, 0, h+rise) for sx in (-1, 1)]
    p.add(verts, [[0, 2, 5, 4], [3, 1, 4, 5], [1, 0, 4], [2, 3, 5], [0, 1, 3, 2]], k.TERRA, mat='roof')
    p.box(tuple(at(0, 0, h+rise)), (w+.55, .16, .14), k.TERRA, rz=rz, mat='roof')
    p.box(tuple(at(w*.28, d*.22, h+rise*.75)), (.3, .3, .9), k.SAND2, rz=rz)
    front = rz - math.pi/2
    p.box(tuple(at(-w*.18, -d/2-.02, .55)), (.5, .08, 1.0), k.ROCK2, rz=rz, mat='wood')
    p.arcwall(tuple(at(-w*.18, -d/2-.03, 1.05)), .25, .37, .12, 0, math.pi, k.BONE, plane='XZ', seg=8) if abs(rz) < .05 else None
    for lz in ([h*.68] if h < 2.6 else [h*.4, h*.74]):
        for lx in (-w*.26, w*.24):
            if lz < 1.3 and lx < 0: continue
            q = at(lx, -d/2-.01, lz); window(p, k, q.x, q.y, q.z, front)
        q = at(w/2+.01, 0, lz); window(p, k, q.x, q.y, q.z, rz)

def tower(p, k, x, y, z, r, h, roof=None):
    p.cyl((x, y, z+h/2), r, h, k.BONE, r2=r*.9, seg=16)
    for zz in (z+.2, z+h*.5, z+h):
        p.cyl((x, y, zz), r*1.14, .2, k.SAND2, seg=16)
    for i in range(10):
        a = math.tau*i/10
        p.box((x+r*1.12*math.cos(a), y+r*1.12*math.sin(a), z+h+.22), (.2, .24, .26), k.SAND, rz=a, bevel=.02)
    p.cyl((x, y, z+h+.3+r*.95), r*1.1, r*1.9, roof or k.TERRA, r2=.03, seg=16, mat='roof')
    p.cyl((x, y, z+h+.3+r*2.1), .03, r*.8, k.BRASS, seg=6)
    for level in (.3, .72):
        for a in (-math.pi/2, -math.pi/2+1.1, -math.pi/2-1.1):
            rr = r*(1 - level*.1)
            window(p, k, x+rr*math.cos(a), y+rr*math.sin(a), z+h*level, a, w=r*.34, h=r*.62)

def dress(p, k):
    """Balustrades and waterfalls. Negative space around each island is deliberate."""
    if p.name != 'helpdesk':
        p.rail(10.05, .05, a0=.15, a1=math.pi-.15, gap=.75)
        p.rail(10.05, .05, a0=math.pi+.2, a1=math.pi*1.36, gap=.75)
        p.rail(10.05, .05, a0=math.pi*1.64, a1=math.tau-.2, gap=.75)
    for a in (-.35, math.pi+.3):
        p.extra['falls'].append([10.3*math.cos(a), 10.3*math.sin(a), -.3, 1.5, 22])

PLACES = {'gate': (gate, 11), 'aircast': (aircast, 11), 'fraud': (fraud, 11), 'helpdesk': (helpdesk, 11),
          'kreatiq': (kreatiq, 11), 'aegis': (aegis, 11), 'craft': (craft, 11), 'lighthouse': (lighthouse, 11)}
