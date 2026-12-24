"""District layer for the Gate island: arrival forecourt, flanking quarters, and hanging terrace."""
import math


def _stall(p, k, x, y, z, rz=0, awning=None):
    """Small wooden travel stall with two posts, counter, and sloped awning."""
    awning = awning or k.TERRA
    c, s = math.cos(rz), math.sin(rz)
    for dx in (-0.75, 0.75):
        px, py = x + dx * c, y + dx * s
        p.cyl((px, py, z + 0.95), 0.06, 1.9, k.ROCK2, seg=6, mat='wood')
    p.box((x, y, z + 0.45), (1.7, 0.75, 0.9), k.ROCK2, rz=rz, bevel=0, mat='wood')
    p.box((x, y, z + 1.95), (1.9, 1.1, 0.12), awning, rz=rz, rx=0.18, bevel=0)
    p.box((x - 0.35 * c, y - 0.35 * s, z + 1.02), (0.42, 0.32, 0.24), k.BONE, rz=rz + 0.2, bevel=0)
    p.box((x + 0.38 * c, y + 0.38 * s, z + 1.04), (0.32, 0.28, 0.28), k.SAND2, rz=rz - 0.3, bevel=0)


def _house(p, k, x, y, z, w, d, h, rz=0, roof=None):
    """Compact stone-and-plaster town house with pitched roof and lit window."""
    roof = roof or k.TERRA
    p.box((x, y, z + h / 2), (w, d, h), k.BONE, rz=rz, bevel=0.05)
    p.box((x, y, z + h + 0.12), (w + 0.28, d + 0.28, 0.24), k.SAND2, rz=rz, bevel=0.03)
    p.cyl((x, y, z + h + 0.72), max(w, d) * 0.72, 1.0, roof, r2=0.08, seg=4, rz=rz + math.pi / 4, smooth=False)
    c, s = math.cos(rz), math.sin(rz)
    wx, wy = x + (d * 0.5 + 0.03) * s, y - (d * 0.5 + 0.03) * c
    p.box((wx, wy, z + h * 0.55), (0.55, 0.08, 0.75), k.SAFF, rz=rz, mat='glow', bevel=0, jitter=0)


def build(p, k):
    # Inner boulevard paving (kept low so the camera flight tube z ~ 4.6..5.6 stays clear)
    p.box((0, 3.6, 0.06), (3.4, 7.6, 0.12), k.SAND, bevel=0.04)
    p.box((0, 3.6, 0.13), (2.2, 7.2, 0.04), k.BONE, bevel=0.02)
    for sx in (-1.85, 1.85):
        p.box((sx, 3.6, 0.16), (0.28, 7.4, 0.2), k.SAND2, bevel=0.03)
        p.lamp(sx * 1.15, 6.4, 0.0, h=1.2)

    # West quarter: stepped terrace, wayfarer house, and travel stalls
    p.box((-6.0, 4.4, 0.18), (4.6, 4.8, 0.36), k.SAND2, bevel=0.06)
    p.stairs(-3.2, 3.4, 0.36, 1.5, 2, color=k.BONE)
    _house(p, k, -6.9, 5.4, 0.36, 2.5, 2.3, 2.8, rz=0.28, roof=k.TERRA)
    _stall(p, k, -4.6, 4.6, 0.36, rz=-0.35, awning=k.TERRA)
    _stall(p, k, -5.6, 2.2, 0.36, rz=0.45, awning=k.VERD)
    p.tree(-8.2, 3.0, 0.0, 0.75, leaf=k.LEAF2)

    # East quarter: guild house, balcony, and courtyard well
    p.box((6.0, 4.4, 0.16), (4.6, 4.8, 0.32), k.SAND, bevel=0.06)
    _house(p, k, 6.8, 5.1, 0.32, 2.7, 2.5, 3.4, rz=-0.25, roof=k.VERD)
    # Projecting balcony on the west face of the guild house
    p.box((5.2, 5.1, 2.25), (0.95, 1.6, 0.16), k.SAND2, rz=-0.25, bevel=0.03)
    p.box((4.78, 5.1, 2.65), (0.1, 1.5, 0.65), k.BONE, rz=-0.25, bevel=0.02)
    # Courtyard well
    p.cyl((4.8, 3.0, 0.58), 0.62, 0.52, k.BONE, seg=12)
    p.cyl((4.8, 3.0, 0.82), 0.46, 0.08, k.WATER, seg=12, mat='water')
    p.cypress(8.2, 2.8, 0.0, 3.8)

    # Hanging lower terrace under the south-west rim with vines
    p.box((-5.2, -4.8, -3.55), (3.4, 2.8, 0.34), k.SAND2, rz=0.4, bevel=0.06)
    p.box((-5.2, -4.8, -3.34), (2.9, 2.3, 0.08), k.ROCK2, rz=0.4, bevel=0, mat='wood')
    p.rail(1.35, -3.3, a0=math.pi * 0.6, a1=math.pi * 1.9, gap=0.65, cx=-5.2, cy=-4.8)
    p.lamp(-4.3, -5.6, -3.3, h=1.0)
    # Support struts and draping vines under the rim
    for dx, dy in ((-1.1, 0.7), (1.1, -0.7)):
        p.box((-5.2 + dx, -4.8 + dy, -1.8), (0.28, 0.28, 3.2), k.ROCK2, bevel=0, mat='wood')
    for vx, vy, vz, rx, rz in (
        (-6.4, -4.2, -2.5, 0.85, 1.1),
        (-5.5, -5.8, -3.9, 0.95, 1.3),
        (-4.0, -5.2, -3.2, 0.75, 1.0),
        (-6.0, -3.6, -1.9, 0.8, 0.9),
    ):
        p.clump(vx, vy, vz, rx, rz, k.LEAF)

    # Spots (5)
    p.spot(
        'The Sun Gate',
        'Twin cupola pylons and opening brass-trimmed doors mark the entrance to the route. '
        'The world is modelled in Blender and Sculta and rendered with three.js.',
        at=(0, 0, 7.2),
        eye=(0, -10.5, 5.2),
    )
    p.spot(
        'Mohamed Hasim',
        'Mohamed Hasim H is an AI engineer in Chennai, India who ships the whole stack: '
        'LLM agents, retrieval, and calibrated forecasting paired with schemas, APIs, and interfaces.',
        at=(0, -2.5, 3.2),
        eye=(-5.2, -9.2, 4.4),
    )
    p.spot(
        'Wayfarer Stalls',
        'Timber stalls and a stepped stone terrace line the west quarter beside the arrival street. '
        'From here the route leads onward to the four project islands.',
        at=(-5.4, 4.2, 1.4),
        eye=(-1.5, -2.5, 3.8),
    )
    p.spot(
        'The Guild House',
        'A two-story stone house with a projecting balcony and courtyard well anchors the east side. '
        'It stands for end-to-end delivery from database schemas to containerized deployment.',
        at=(6.2, 4.8, 2.2),
        eye=(1.2, -2.2, 4.2),
    )
    p.spot(
        'Hanging Terrace',
        'A timber-decked lower terrace clings beneath the south-west rim, draped in hanging vines. '
        'Orbiting below the island reveals its supporting struts and lantern.',
        at=(-5.2, -4.8, -3.2),
        eye=(-10.5, -10.0, -1.2),
    )
