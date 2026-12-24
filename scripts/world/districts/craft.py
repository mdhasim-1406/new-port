"""District layer for the Craft island: a working mill town with streets, stalls, terraces and a hanging lower deck."""
import math
from places import house, tower


def build(p, k):
    # --- Streets & courtyards ---
    # Main arrival street leading into the mill courtyard
    p.box((0, -7.2, .06), (2.4, 4.4, .12), k.BONE, bevel=.02, mat='paving')
    p.box((0, -3.2, .05), (6.4, 3.6, .1), k.SAND2, bevel=.02, mat='paving')
    # East lane toward the craftmaster's house
    p.box((4.4, -1.0, .05), (4.2, 1.8, .1), k.BONE, bevel=.02, mat='paving')

    # --- Craftmaster's house (east side, facing -X into the courtyard) ---
    house(p, k, 6.4, -.4, 0.0, 2.8, 2.4, 2.8, -math.pi / 2)
    # Small balcony on the house's south-west corner
    p.box((4.8, -.4, 1.75), (.9, 1.5, .14), k.ROCK, bevel=.02, mat='wood')
    for dy in (-.65, .65):
        p.box((4.42, -.4 + dy, 2.08), (.08, .08, .55), k.ROCK2, bevel=0, mat='wood')
    p.box((4.42, -.4, 2.36), (.08, 1.42, .08), k.ROCK2, bevel=0, mat='wood')

    # --- Rear drafting tower & raised terrace ---
    tower(p, k, -6.2, 6.0, 0.0, 1.35, 4.8, roof=k.VERD)
    p.box((.2, 6.2, .22), (7.6, 2.8, .44), k.SAND2, bevel=.04)
    p.box((.2, 6.2, .47), (7.0, 2.2, .08), k.BONE, bevel=.02, mat='paving')
    p.stairs(2.2, 4.9, .45, 1.8, 3, color=k.BONE)
    for sx in (-3.2, 3.6):
        p.lamp(sx, 5.1, .45, h=1.0)

    # --- Blueprint & tool stall (south-west of the courtyard) ---
    p.box((-3.8, -6.4, .45), (2.2, 1.1, .9), k.ROCK2, bevel=.02, mat='wood')
    p.box((-3.8, -6.4, .95), (2.4, 1.3, .12), k.ROCK, bevel=.02, mat='wood')
    for sx in (-4.85, -2.75):
        for sy in (-6.9, -5.9):
            p.cyl((sx, sy, 1.55), .06, 1.3, k.ROCK2, seg=6, mat='wood')
    p.box((-3.8, -6.4, 2.25), (2.6, 1.6, .1), k.TERRA, rx=.22, bevel=.02, mat='roof')
    # Rolled blueprints and brass calipers on the stall counter
    for i in range(3):
        p.cyl((-4.3 + i * .26, -6.35, 1.08), .06, .62, k.BONE, seg=8, rx=math.pi / 2)
    p.box((-3.2, -6.35, 1.06), (.42, .24, .06), k.BRASS, bevel=0, mat='metal')

    # --- Water sluice feeding the wheel on the left ---
    p.box((-8.0, 2.8, 4.2), (.9, 3.4, .35), k.SAND2, bevel=.02)
    p.box((-8.0, 2.8, 4.42), (.62, 3.2, .12), k.WATER, bevel=0, mat='water')
    p.cyl((-8.0, 4.2, 2.1), .18, 4.2, k.SAND2, seg=8)

    # --- Spare gear rack & timber crates ---
    p.box((-4.8, -2.2, .35), (.8, .8, .7), k.ROCK, bevel=.02, mat='wood')
    p.box((-4.0, -2.4, .25), (.6, .6, .5), k.ROCK2, bevel=.02, mat='wood')
    for i in range(3):
        p.torus((4.2 + i * .28, 1.8, .65), .42, .08, k.BRASS, ry=math.pi / 2, seg=16, tube=6, mat='metal')

    # --- Hanging lower terrace with vines under the south-east rim ---
    p.box((4.8, -6.6, -2.6), (3.4, 2.6, .35), k.SAND2, bevel=.04)
    p.box((4.8, -6.6, -2.38), (3.0, 2.2, .08), k.BONE, bevel=.02, mat='paving')
    for sx in (3.4, 6.2):
        p.box((sx, -5.6, -1.35), (.28, .28, 2.5), k.ROCK2, rx=-.35, bevel=.02, mat='wood')
    p.stairs(4.8, -5.1, -.15, 1.3, 6, color=k.BONE, rise=.38, run=.36)
    p.lamp(3.5, -7.5, -2.35, h=1.0)
    # Vines draping under the rim
    for vx, vy, vz in ((3.6, -7.9, -1.2), (4.4, -8.0, -1.8), (5.3, -7.9, -1.4), (6.1, -7.7, -2.1), (4.9, -8.1, -2.9)):
        p.clump(vx, vy, vz, .45, .75, k.LEAF, cards=18)

    # --- Five explorable spots ---
    p.spot(
        'The Five-Gear Wall',
        'Five meshing gears turn together on the mill face, like benchmarking a simple deterministic baseline before adding an LLM.',
        at=(0.0, 2.0, 4.8),
        eye=(0.0, -5.2, 5.2),
    )
    p.spot(
        'The Water Wheel',
        'A timber wheel driven by an overhead sluice, standing for full-stack delivery from relational schemas to containerized deployment.',
        at=(-7.8, 0.0, 2.2),
        eye=(-11.5, -5.5, 4.2),
    )
    p.spot(
        'The Smithy Courtyard',
        'Anvil, workbench and brass fittings in the open court, where failure modes, latency budgets and automated evaluations are scoped first.',
        at=(1.2, -3.6, 1.0),
        eye=(-2.5, -8.5, 3.6),
    )
    p.spot(
        'The Blueprint Stall',
        'Rolled plans and calipers at the market stall, representing schema-first API contracts, FAISS retrieval and deterministic tool calling.',
        at=(-3.8, -6.4, 1.2),
        eye=(-6.8, -10.6, 3.4),
    )
    p.spot(
        'The Hanging Terrace',
        'A quiet stone deck tucked beneath the vine-draped rim, for observable, CI-gated deployment backed by automated data-quality checks.',
        at=(4.8, -6.6, -2.2),
        eye=(9.2, -11.4, -0.4),
    )
