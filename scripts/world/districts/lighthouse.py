"""Lighthouse district: a small harbour quarter at the end of the route."""
import math
from places import house, tower, window

TAU = math.tau


def _stall(p, k, x, y, z, rz, awning):
    """Small harbour market stall with timber posts, counter, and striped awning."""
    c, s = math.cos(rz), math.sin(rz)
    for lx in (-.65, .65):
        for ly in (-.4, .4):
            wx = x + lx * c - ly * s
            wy = y + lx * s + ly * c
            p.cyl((wx, wy, z + .65), .05, 1.3, k.ROCK2, seg=6, mat='wood')
    p.box((x, y, z + .42), (1.45, .85, .12), k.ROCK, rz=rz, bevel=0, mat='wood')
    p.box((x, y, z + .2), (1.3, .7, .38), k.SAND2, rz=rz, bevel=0)
    p.box((x, y, z + 1.38), (1.6, 1.05, .08), awning, rz=rz, rx=.18, bevel=0)


def _crate(p, k, x, y, z, s=.45, rz=0):
    p.box((x, y, z + s / 2), (s, s, s), k.ROCK, rz=rz, bevel=0, mat='wood')


def _barrel(p, k, x, y, z, r=.24, h=.56):
    p.cyl((x, y, z + h / 2), r, h, k.ROCK2, seg=8, mat='wood')
    p.torus((x, y, z + h * .75), r * 1.02, .025, k.INK, seg=10, tube=4, mat='metal')


def _bollard(p, k, x, y, z):
    p.cyl((x, y, z + .24), .13, .48, k.INK, seg=8, mat='metal')
    p.ball((x, y, z + .5), .16, k.BRASS, sub=1, mat='metal')
    p.torus((x, y, z + .14), .18, .04, k.SAND2, seg=10, tube=4)


def build(p, k):
    # Harbourmaster's house on the east quay, facing the jetty and sky boat
    house(p, k, 4.8, -0.8, 0.0, 2.8, 2.2, 2.4, -0.25, wall=k.BONE)
    p.box((4.4, -2.05, 1.35), (1.5, .55, .1), k.ROCK2, rz=-0.25, bevel=0, mat='wood')
    for lx in (-.6, .6):
        p.cyl((4.4 + lx * math.cos(-0.25), -2.05 + lx * math.sin(-0.25), .68), .04, 1.35, k.INK, seg=6, mat='metal')

    # Northeast signal turret overlooking the harbour
    tower(p, k, 6.2, 3.6, 0.0, 1.05, 3.2, roof=k.VERD)
    p.lamp(5.0, 3.1, 0.0, h=1.1)

    # Chandler's house behind the keeper's cottage, forming a small courtyard
    house(p, k, -5.2, 4.4, 0.0, 2.6, 2.2, 2.2, 0.45, wall=k.SAND)
    window(p, k, -3.9, 4.4, 1.2, 0.45)

    # Courtyard paving and steps up to the east quay
    p.box((-3.8, -1.6, .06), (3.2, 2.8, .12), k.SAND2, rz=0.1, bevel=0)
    p.stairs(2.6, -3.2, .1, 1.8, 4)
    p.lamp(1.8, -3.4, 0.0, h=1.1)

    # Two harbour market stalls between the cottage and jetty
    _stall(p, k, -2.4, -3.5, 0.0, 0.35, k.TERRA)
    _stall(p, k, -3.8, -3.9, 0.0, -0.2, k.VERD)
    _crate(p, k, -1.6, -3.2, 0.0, .42, .2)
    _crate(p, k, -1.65, -3.25, .42, .32, .6)
    _barrel(p, k, -4.5, -3.4, 0.0)
    _barrel(p, k, -4.85, -3.7, 0.0)

    # Mooring bollards along the jetty and east quay
    for bx, by in ((-1.1, -4.4), (1.1, -4.4), (1.1, -7.2), (3.6, -3.8), (5.2, -3.4)):
        _bollard(p, k, bx, by, 0.2 if abs(bx) < 1.5 else 0.0)

    # Hanging lower terrace with vines under the southwest rim
    tx, ty, tz = -5.6, -4.8, -2.4
    p.box((tx, ty, tz), (3.4, 2.6, .24), k.SAND2, rz=-0.6, bevel=.04)
    p.box((tx, ty, tz + .16), (3.0, 2.2, .08), k.ROCK, rz=-0.6, bevel=0, mat='wood')
    for dx, dy in ((-1.0, .8), (1.0, .8)):
        p.box((tx + dx * .5, ty + dy * .5, tz + 1.1), (.14, .14, 2.2), k.ROCK2, rx=.35, bevel=0, mat='wood')
    p.lamp(tx - .9, ty - .5, tz + .2, h=1.0)
    _crate(p, k, tx + .7, ty + .2, tz + .2, .45, .3)
    _barrel(p, k, tx + 1.1, ty - .2, tz + .2)
    for vx, vy, vz in ((tx - 1.2, ty - .9, tz - .3), (tx, ty - 1.1, tz - .4), (tx + 1.1, ty - .8, tz - .3), (tx - .5, ty + .8, tz - .2)):
        p.clump(vx, vy, vz, .75, .95, k.LEAF)

    # 5 explorable spots
    p.spot(
        'The Beacon Tower',
        'At the end of the route stands the lighthouse of Mohamed Hasim H, an AI engineer in Chennai who ships the whole stack.',
        at=(0.0, 1.2, 8.5),
        eye=(0.0, -9.5, 10.5),
    )
    p.spot(
        'The Sky Boat',
        'Moored beside the jetty for the next crossing, targeting AI Engineering and Full-Stack Software Engineering roles.',
        at=(6.6, -5.0, 1.8),
        eye=(11.5, -10.5, 4.8),
    )
    p.spot(
        "Harbourmaster's House",
        'The quay office overlooking the berth: Backend Engineering Intern at Adroit Technologies and 1st Place at IBM Naan Mudhalvan Hackathon among 220 finalists.',
        at=(4.8, -0.8, 1.6),
        eye=(5.5, -8.2, 4.2),
    )
    p.spot(
        "Keeper's Courtyard",
        'Cottage, market stalls, and stone courtyard: B.Tech Information Technology at Aalim Muhammed Salegh College of Engineering, expected 2027, CGPA 8.21 / 10.',
        at=(-4.2, -0.6, 1.4),
        eye=(-7.8, -7.2, 4.5),
    )
    p.spot(
        'The Lower Quay',
        'A hanging terrace with vines beneath the rim, where the harbour log holds the Résumé PDF, GitHub, and LinkedIn.',
        at=(tx, ty, tz + .4),
        eye=(-10.5, -9.5, -0.5),
    )
