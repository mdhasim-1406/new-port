"""District layer for the AEGIS island: a small walled research town around the shielded sapling."""
import math
from places import house, tower

TAU = math.tau


def _stall(p, k, x, y, z, rz=0.0, awning=None):
    """Compact market/tool stall with timber posts, counter, and striped/tinted awning."""
    awning = awning or k.TERRA
    c, s = math.cos(rz), math.sin(rz)
    at = lambda lx, ly, lz: (x + lx * c - ly * s, y + lx * s + ly * c, z + lz)

    p.box(at(0, 0, 0.42), (1.7, 0.9, 0.84), k.SAND2, rz=rz, bevel=0.03)
    p.box(at(0, 0, 0.88), (1.85, 1.05, 0.1), k.ROCK, rz=rz, bevel=0.02, mat='wood')
    for sx in (-0.78, 0.78):
        for sy in (-0.38, 0.38):
            p.box(at(sx, sy, 1.45), (0.09, 0.09, 1.15), k.ROCK2, rz=rz, bevel=0, mat='wood')
    p.box(at(0, 0.05, 2.12), (2.0, 1.35, 0.12), awning, rz=rz, rx=0.18, bevel=0.02, mat='roof')
    # Small crates / codex stacks on the counter
    p.box(at(-0.42, 0.05, 1.04), (0.36, 0.28, 0.22), k.BONE, rz=rz + 0.15, bevel=0)
    p.box(at(0.35, -0.05, 1.02), (0.28, 0.24, 0.18), k.BRASS, rz=rz - 0.2, bevel=0, mat='metal')


def _bench(p, k, x, y, z, rz=0.0):
    """Simple stone-and-timber bench."""
    c, s = math.cos(rz), math.sin(rz)
    at = lambda lx, ly, lz: (x + lx * c - ly * s, y + lx * s + ly * c, z + lz)
    p.box(at(0, 0, 0.34), (1.35, 0.42, 0.1), k.ROCK, rz=rz, bevel=0.02, mat='wood')
    for sx in (-0.48, 0.48):
        p.box(at(sx, 0, 0.16), (0.16, 0.36, 0.32), k.SAND2, rz=rz, bevel=0)


def build(p, k):
    # ---------- Ring street & approach landing ----------
    # Curved stone paving slabs around the outer ward (skipping the -Y archway approach)
    for i in range(22):
        a = -0.78 + (TAU - 1.56) * i / 21
        if abs(math.sin(a) + 1) < 0.08:
            continue
        p.box((7.15 * math.cos(a), 7.15 * math.sin(a), 0.05), (1.15, 0.95, 0.1), k.BONE, rz=a, bevel=0.02, mat='paving')

    # Approach steps & landing outside the south archway
    p.stairs(0, -9.3, 0.08, 3.2, 4, color=k.BONE)
    p.lamp(-2.1, -9.4, 0, h=1.2)
    p.lamp(2.1, -9.4, 0, h=1.2)

    # ---------- West Ward: Harness Workshop & Watchtower ----------
    house(p, k, -8.1, 2.5, 0, 2.8, 2.4, 2.8, math.pi / 2, wall=k.BONE)
    # Small courtyard & policy-slate lectern in front of the workshop
    p.box((-6.4, 2.5, 0.06), (1.6, 2.6, 0.12), k.SAND2, bevel=0.02, mat='paving')
    p.box((-6.2, 1.7, 0.55), (0.14, 0.5, 1.0), k.INK, bevel=0, mat='metal')
    p.box((-6.15, 1.7, 1.05), (0.08, 0.72, 0.52), k.TEAL, ry=-0.35, bevel=0.01, mat='window')
    _bench(p, k, -6.5, 3.4, 0.1, rz=math.pi / 2)
    p.lamp(-6.1, 0.9, 0, h=1.25)

    # Southwest watchtower overlooking the approach
    tower(p, k, -7.8, -3.5, 0, 1.05, 4.5, roof=k.VERD)
    p.cypress(-9.3, -1.6, 0, 4.2)

    # ---------- North Ward: Evaluation Terrace & Study Cupola ----------
    p.box((0, 8.3, 0.24), (5.6, 3.4, 0.48), k.SAND2, bevel=0.06)
    p.box((0, 8.3, 0.5), (5.2, 3.0, 0.08), k.BONE, bevel=0.02, mat='paving')
    p.stairs(0, 6.55, 0.48, 2.2, 3, color=k.BONE)
    p.cupola(0, 8.4, 0.52, 1.25, roof=k.VERD, posts=6)
    # Central brass-ringed evaluation plinth inside the cupola
    p.cyl((0, 8.4, 0.9), 0.36, 0.72, k.SAND2, seg=10)
    p.torus((0, 8.4, 1.32), 0.28, 0.04, k.BRASS, seg=16, tube=6, mat='metal')
    _bench(p, k, -2.0, 8.2, 0.54, rz=math.pi / 2)
    _bench(p, k, 2.0, 8.2, 0.54, rz=-math.pi / 2)
    p.lamp(-2.5, 6.8, 0.48, h=1.1)
    p.lamp(2.5, 6.8, 0.48, h=1.1)

    # ---------- East Ward: Tool-Gate House, Balcony & Stalls ----------
    house(p, k, 8.1, 2.4, 0, 2.6, 2.2, 3.2, -math.pi / 2, wall=k.SAND)
    # Cantilevered balcony on the west face of the east house
    p.box((6.45, 2.4, 1.95), (0.85, 2.0, 0.14), k.ROCK, bevel=0.02, mat='wood')
    for dy in (-0.85, 0.85):
        p.box((6.55, 2.4 + dy, 1.6), (0.65, 0.1, 0.65), k.ROCK2, ry=0.5, bevel=0, mat='wood')
    p.box((6.06, 2.4, 2.32), (0.08, 2.0, 0.6), k.BONE, bevel=0.02)

    # Tool-gate stalls on the southeast flank
    _stall(p, k, 7.6, -2.2, 0, rz=-2.25, awning=k.TERRA)
    _stall(p, k, 6.1, -4.4, 0, rz=-2.55, awning=k.VERD)
    p.cypress(9.4, -0.4, 0, 4.4)
    p.lamp(5.8, -2.6, 0, h=1.2)

    # ---------- Hanging Lower Terrace with Vines under the Rim ----------
    tx, ty, tz = 6.8, -5.2, -2.2
    p.box((tx, ty, tz), (3.4, 2.8, 0.34), k.SAND2, rz=-0.65, bevel=0.06)
    p.box((tx, ty, tz + 0.2), (3.0, 2.4, 0.08), k.BONE, rz=-0.65, bevel=0.02, mat='paving')
    # Diagonal support struts anchoring into the island cliff
    for dx, dy in ((-0.9, 0.6), (0.7, 0.9)):
        p.box((tx + dx * 0.5, ty + dy * 0.5, tz + 1.0), (0.22, 0.22, 2.3), k.ROCK2, rx=0.45, ry=-0.35, bevel=0, mat='wood')
    # Outer railing, bench, and lantern
    p.rail(1.45, tz + 0.24, a0=-1.9, a1=0.6, gap=0.55, color=k.BONE, cx=tx, cy=ty)
    _bench(p, k, tx - 0.35, ty + 0.25, tz + 0.24, rz=-0.65)
    p.lamp(tx + 0.9, ty - 0.6, tz + 0.24, h=1.1)
    # Hanging vines draping under the terrace rim
    for vx, vy, vz, rx, rz_v in (
        (tx + 1.2, ty - 0.8, tz - 0.5, 0.55, 0.9),
        (tx + 0.3, ty - 1.2, tz - 0.9, 0.45, 1.3),
        (tx - 0.9, ty - 0.7, tz - 0.6, 0.5, 1.0),
        (tx + 0.8, ty + 0.4, tz - 0.8, 0.42, 1.1),
    ):
        p.clump(vx, vy, vz, rx, rz_v, k.LEAF)
    p.clump(tx + 0.1, ty - 1.1, tz - 1.7, 0.35, 0.8, k.LEAF2)

    # ---------- 5 Explorable Spots ----------
    p.spot(
        'The Shielded Sapling',
        'A sapling grows inside six opening shield petals, representing a small language model guarded by deterministic execution boundaries.',
        at=(0, 0, 2.2),
        eye=(0, -11.5, 5.2),
    )
    p.spot(
        'Archway & Policy Gate',
        'The south archway marks the entry to AEGIS, a final-year research project in progress on reliable tool use for small language models.',
        at=(0, -8.0, 2.4),
        eye=(-5.2, -13.0, 4.6),
    )
    p.spot(
        'Harness Workshop',
        'The west workshop and slate courtyard stand for context-budget managers and explicit tool-execution policy gates.',
        at=(-8.0, 2.6, 1.8),
        eye=(-13.2, -2.5, 4.5),
    )
    p.spot(
        'Evaluation Terrace',
        'A raised north terrace and cupola overlooking the ward, echoing the reproducible evaluation harnesses and failure-recovery loops underway.',
        at=(0, 8.4, 2.0),
        eye=(5.5, 13.5, 4.8),
    )
    p.spot(
        'Hanging Vine Terrace',
        'A lower stone-and-timber terrace suspended beneath the southeast rim with draping vines and a quiet view over the island edge.',
        at=(6.8, -5.2, -2.0),
        eye=(12.2, -9.8, -0.4),
    )
