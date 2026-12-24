"""HelpDesk Pro district: an explorable outer town, stalls, tower, and hanging terrace around the four-wall keep."""
import math
from places import house, tower

TAU = math.tau


def _stall(p, k, x, y, z, rz=0.0, awning=None):
    """Small timber-and-canvas support stall with counter and crates."""
    awning = awning or k.TERRA
    ca, sa = math.cos(rz), math.sin(rz)
    at = lambda lx, ly, lz: (x + lx * ca - ly * sa, y + lx * sa + ly * ca, z + lz)

    p.box(at(0, 0, 0.45), (1.7, 1.0, 0.9), k.ROCK2, rz=rz, bevel=0, mat='wood')
    p.box(at(0, -0.55, 0.95), (1.8, 0.25, 0.1), k.SAND2, rz=rz, bevel=0)
    for sx in (-0.75, 0.75):
        p.cyl(at(sx, -0.45, 1.45), 0.06, 1.9, k.ROCK2, seg=6, mat='wood')
    p.box(at(0, -0.1, 2.35), (1.95, 1.4, 0.12), awning, rz=rz, rx=0.18, bevel=0, mat='roof')
    # crates / ledgers
    p.box(at(-0.45, -0.85, 0.22), (0.42, 0.36, 0.44), k.SAND, rz=rz + 0.2, bevel=0)
    p.box(at(0.42, -0.82, 0.18), (0.36, 0.36, 0.36), k.BONE, rz=rz - 0.15, bevel=0)


def _vine_cluster(p, k, x, y, z, length=2.4):
    """Hanging vine clumps under a terrace rim."""
    steps = 4
    for i in range(steps):
        t = i / (steps - 1)
        p.clump(x, y, z - t * length, 0.38 - t * 0.12, 0.45, k.LEAF if i % 2 == 0 else k.LEAF2, cards=14)


def build(p, k):
    # --- 1. East Courtyard & Clerk's House (r > 9.4) ---
    p.box((10.9, 1.6, -0.05), (3.8, 4.4, 0.26), k.SAND2, bevel=0.04)
    house(p, k, 11.2, 2.2, 0.08, 2.2, 1.9, 2.1, -math.pi / 2)
    # Courtyard bench & notice board
    p.box((10.2, -0.1, 0.32), (1.2, 0.42, 0.14), k.ROCK2, rz=0.15, bevel=0, mat='wood')
    p.box((12.1, -0.2, 0.85), (0.12, 0.9, 1.1), k.ROCK2, bevel=0, mat='wood')
    p.box((12.02, -0.2, 0.95), (0.04, 0.7, 0.65), k.BONE, bevel=0)
    p.cypress(12.2, 4.0, 0.08, 3.2)

    # --- 2. West Support Stalls & Raised Balcony Terrace (r > 9.4) ---
    p.box((-10.9, -1.2, -0.05), (3.6, 5.2, 0.26), k.SAND2, bevel=0.04)
    _stall(p, k, -11.0, -2.5, 0.08, rz=math.pi / 2, awning=k.TERRA)
    _stall(p, k, -11.0, 0.1, 0.08, rz=math.pi / 2, awning=k.VERD)
    # Raised balcony overlooking the western street
    p.box((-11.6, 2.4, 0.55), (2.4, 2.2, 1.1), k.BONE, bevel=0.04)
    p.stairs(-10.1, 2.4, 1.1, 1.1, 5, color=k.SAND)
    p.rail(1.0, 1.12, a0=0.4, a1=math.pi * 1.6, gap=0.55, cx=-11.6, cy=2.4)

    # --- 3. North-West Archive Tower (r > 9.4) ---
    p.box((-9.8, 6.2, -0.05), (3.0, 3.0, 0.26), k.SAND2, rz=0.4, bevel=0.04)
    tower(p, k, -9.8, 6.2, 0.08, 1.05, 4.0, roof=k.VERD)
    p.tree(-11.8, 4.8, 0.08, s=0.75, leaf=k.LEAF2)

    # --- 4. North Overlook Terrace (r > 9.4) ---
    p.box((0.0, 10.8, 0.2), (4.8, 2.4, 0.45), k.BONE, bevel=0.05)
    p.stairs(0.0, 9.45, 0.42, 2.0, 3, color=k.SAND)
    for sx in (-1.8, 1.8):
        p.column(sx, 11.4, 0.42, 2.4, 0.16)
    p.box((0.0, 11.4, 2.9), (4.2, 0.5, 0.22), k.SAND2, bevel=0.03)
    p.box((0.0, 10.8, 0.65), (1.5, 0.45, 0.14), k.ROCK2, bevel=0, mat='wood')
    p.tree(3.2, 10.5, 0.0, s=0.8, leaf=k.LEAF)

    # --- 5. Hanging Lower Terrace with Vines (under the rim, z < 0) ---
    tx, ty, tz = 7.5, -7.5, -3.2
    p.box((tx, ty, tz), (3.4, 3.0, 0.32), k.BONE, rz=-0.6, bevel=0.05)
    # Stone brackets anchoring under the island rim
    for dx, dy in ((-0.9, 0.7), (0.7, -0.9)):
        p.box((tx + dx, ty + dy, tz + 1.45), (0.28, 0.28, 2.7), k.SAND2, bevel=0.02)
    p.rail(1.35, tz + 0.18, a0=-math.pi * 0.8, a1=math.pi * 0.35, gap=0.6, cx=tx, cy=ty)
    p.cypress(tx + 0.9, ty - 0.3, tz + 0.16, 2.6)
    _vine_cluster(p, k, tx - 1.2, ty - 0.8, tz - 0.1, length=2.2)
    _vine_cluster(p, k, tx + 0.4, ty - 1.3, tz - 0.1, length=2.6)
    _vine_cluster(p, k, tx + 1.3, ty + 0.2, tz - 0.1, length=1.9)

    # --- 6. Five Explore Spots ---
    p.spot(
        'Four Role Walls',
        'Four concentric rotating walls guard the central keep, each ring representing one of the four RBAC roles in HelpDesk Pro.',
        at=(0.0, 0.0, 2.2),
        eye=(0.0, -11.5, 6.5),
    )
    p.spot(
        'Nine Test Lamps',
        'Nine lamps ring the outer promenade, one for each Jest and Supertest integration test covering auth flows, role permissions, and payload validation.',
        at=(0.0, -9.35, 1.7),
        eye=(-5.2, -13.2, 4.2),
    )
    p.spot(
        'Ticket Stalls',
        'Timber stalls on the western street handle intake and triage, reflecting the REST API contracts and schema-level input sanitization.',
        at=(-10.8, -1.2, 1.2),
        eye=(-14.5, -6.5, 4.0),
    )
    p.spot(
        'Archive Tower',
        'The northern watchtower oversees the relational schema and JWT refresh-token rotation that keep internal support sessions secure.',
        at=(-9.8, 6.2, 3.0),
        eye=(-14.2, 0.5, 6.2),
    )
    p.spot(
        'Hanging Vine Terrace',
        'A lower stone terrace hangs beneath the rim, built during the three-day solo internship sprint for Adroit Technologies.',
        at=(7.5, -7.5, -2.8),
        eye=(12.2, -12.5, -0.5),
    )
