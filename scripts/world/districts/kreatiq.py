"""District layer for the 'kreatiq' island: a small, explorable builder's town around the assembling tower."""
import math
from places import house, tower


def _stall(p, k, x, y, z, rz=0.0, awning=None):
    """Small open-air market/tool stall with counter, posts and pitched awning."""
    awning = awning or k.TERRA
    c, s = math.cos(rz), math.sin(rz)
    p.box((x, y, z + .45), (1.7, .9, .9), k.SAND2, rz=rz, bevel=.04)
    p.box((x, y, z + .94), (1.85, 1.05, .1), k.ROCK, rz=rz, bevel=.02)
    for sx in (-.75, .75):
        for sy in (-.38, .38):
            px = x + sx * c - sy * s
            py = y + sx * s + sy * c
            p.cyl((px, py, z + 1.45), .05, 1.9, k.ROCK2, seg=6, mat='wood')
    p.box((x, y, z + 2.35), (1.95, 1.25, .12), awning, rz=rz, rx=.16, bevel=.02, mat='roof')
    # Small crates / tool props on the counter
    p.box((x - .35 * c, y - .35 * s, z + 1.12), (.32, .28, .24), k.BONE, rz=rz + .2, bevel=0)
    p.cyl((x + .38 * c, y + .38 * s, z + 1.14), .12, .28, k.BRASS, seg=8, mat='metal')


def build(p, k):
    """Add streets, stalls, houses, a north terrace, a soundscape pavilion, and a hanging lower terrace."""
    # 1. South approach street & inlaid soundwave medallion
    p.box((0, -6.8, .08), (2.4, 4.4, .16), k.BONE, bevel=.04)
    for sx in (-1.3, 1.3):
        p.box((sx, -6.8, .14), (.18, 4.4, .22), k.SAND2, bevel=.02)
    p.cyl((0, -6.6, .18), .85, .06, k.TEAL, seg=16, mat='metal')
    p.torus((0, -6.6, .2), .88, .04, k.BRASS, seg=24, tube=6, mat='metal')

    # 2. Tool & skill stalls flanking the forecourt
    _stall(p, k, 2.6, -6.4, 0, rz=-.35, awning=k.TERRA)
    _stall(p, k, -2.6, -6.8, 0, rz=.35, awning=k.VERD)

    # 3. West workshop quarter
    house(p, k, -6.2, -2.0, 0, 2.4, 2.2, 2.4, rz=.25)
    p.box((-4.6, -2.2, .12), (1.4, 1.8, .2), k.BONE, rz=.25, bevel=.03)
    p.cypress(-7.8, -3.6, 0, 4.2)

    # 4. East memory archive quarter (below crane 1 at (6.6, 1.0, 8.6))
    house(p, k, 6.2, -3.0, 0, 2.3, 2.0, 2.6, rz=-.3)
    tower(p, k, 7.6, -.8, 0, .85, 3.8, roof=k.VERD)
    p.lamp(5.0, -4.0, 0, h=1.2)

    # 5. North-west raised terrace & house
    p.box((-3.0, 6.4, .3), (4.4, 3.4, .6), k.SAND2, bevel=.06)
    p.stairs(-2.8, 4.7, .6, 1.8, 3)
    house(p, k, -3.2, 6.8, .6, 2.2, 1.8, 2.2, rz=.1)
    p.rail(1.6, .6, a0=-math.pi * .15, a1=math.pi * .55, cx=-1.4, cy=6.0, gap=.55)
    p.lamp(-1.2, 5.2, .6, h=1.1)

    # 6. North-east soundscape pavilion (headless console & open colonnade)
    p.box((3.4, 5.8, .25), (3.4, 3.0, .5), k.BONE, bevel=.06)
    p.stairs(3.4, 4.3, .5, 1.6, 3)
    for dx in (-1.1, 1.1):
        for dy in (-.9, .9):
            p.column(3.4 + dx, 5.8 + dy, .5, 2.2, .14)
    p.box((3.4, 5.8, 2.82), (2.7, 2.3, .22), k.SAND2, bevel=.04)
    p.dome((3.4, 5.8, 2.93), .95, k.VERD, squash=.75, seg=20, mat='metal')
    # Brass console / lectern in the pavilion
    p.box((3.4, 5.8, .95), (.7, .45, .9), k.SAND2, bevel=.02)
    p.box((3.4, 5.8, 1.44), (.76, .5, .08), k.BRASS, rx=-.2, mat='metal', bevel=.01)
    p.ball((3.4, 5.8, 1.62), .12, k.SAFF, sub=1, mat='glow', smooth=True, jitter=0)
    p.lamp(4.8, 4.8, .5, h=1.1)

    # 7. Hanging lower terrace with vines under the south-east rim
    tx, ty, tz = 3.8, -7.8, -3.2
    p.cyl((tx, ty, tz - .2), 2.4, .4, k.SAND2, seg=14, smooth=False)
    p.cyl((tx, ty, tz + .02), 2.1, .08, k.BONE, seg=14, smooth=False)
    # Stone brackets anchoring the terrace to the island cliff
    for dx in (-1.1, 1.1):
        p.box((tx + dx, ty + 1.4, tz + 1.1), (.42, 1.8, .42), k.SAND2, rx=-.65, bevel=.03)
    p.rail(2.15, tz + .04, a0=-math.pi * .85, a1=math.pi * .15, cx=tx, cy=ty, gap=.6)
    p.stairs(tx - 1.5, ty + 1.5, 0.0, 1.2, 10, rise=.32, run=.34)
    p.lamp(tx + 1.0, ty - .6, tz + .04, h=1.0)
    # Hanging vines under the rim
    for vx, vy, vz, rx, rz in (
        (tx - 1.8, ty - 1.2, tz - .6, .65, .9),
        (tx, ty - 2.2, tz - .8, .75, 1.1),
        (tx + 1.7, ty - 1.1, tz - .6, .6, .85),
    ):
        p.clump(vx, vy, vz, rx, rz, k.LEAF, cards=28)

    # 8. Five explorable spots
    p.spot(
        'Assembling Tower',
        'A tower still being built by cranes above. KREAT-IQ runs a coding agent loop inside a project folder with tools, skills, and memory.',
        at=(0, 0, 5.2),
        eye=(0, -10.5, 7.2),
    )
    p.spot(
        'Tool & Skill Stalls',
        'Stalls along the south court. Workspace-scoped tools and reusable skills persist between sessions.',
        at=(2.6, -6.4, 1.0),
        eye=(-1.5, -10.8, 3.2),
    )
    p.spot(
        'Memory Archive',
        'The east workshop and archive tower. KREAT-IQ keeps what it learned across runs, with an execution policy.',
        at=(6.4, -2.4, 2.2),
        eye=(10.8, -7.8, 4.8),
    )
    p.spot(
        'Soundscape Pavilion',
        'A quiet pavilion on the north-east terrace. KREAT-IQ wrote this world’s soundscape and supports headless, terminal, and web interfaces.',
        at=(3.4, 5.8, 1.6),
        eye=(8.4, 9.2, 4.2),
    )
    p.spot(
        'Hanging Terrace',
        'A lower stone terrace suspended under the south-east rim with hanging vines and a view of the sky.',
        at=(3.8, -7.8, -2.6),
        eye=(7.8, -12.2, -.8),
    )
