"""FraudShield AI district: analyst courtyard, stalls, watchtower, and hanging rim terrace."""
import math
from places import house, tower, window


def build(p, k):
    # --- North-side street & Analyst Courtyard (behind the bridge) ---
    p.box((-1.5, 3.8, .08), (7.6, 4.2, .16), k.BONE, bevel=.04)
    p.box((-1.5, 3.8, .18), (6.6, 3.2, .06), k.SAND, bevel=.02)

    # Graph-evidence pedestal in the courtyard center
    p.cyl((-1.5, 3.8, .45), .75, .5, k.SAND2, seg=12)
    p.cyl((-1.5, 3.8, 1.05), .28, .7, k.BONE, seg=10)
    p.ball((-1.5, 3.8, 1.6), .32, k.TEAL, sub=2, mat='metal', smooth=True)
    p.torus((-1.5, 3.8, 1.6), .46, .04, k.BRASS, seg=24, tube=6, rx=math.pi / 3, mat='metal')

    # Courtyard benches
    for x in (-3.6, .6):
        p.box((x, 4.8, .38), (1.3, .45, .14), k.ROCK2, bevel=0, mat='wood')
        for dx in (-.48, .48):
            p.box((x + dx, 4.8, .18), (.16, .38, .28), k.SAND2, bevel=0)

    # --- Analyst stalls along the street ---
    for sx, sy, roof_col in ((-4.8, 2.5, k.TERRA), (2.2, 2.6, k.VERD)):
        p.box((sx, sy, .45), (1.6, .9, .7), k.ROCK2, bevel=0, mat='wood')
        for dx in (-.7, .7):
            for dy in (-.35, .35):
                p.cyl((sx + dx, sy + dy, 1.1), .05, 1.4, k.ROCK2, seg=6, mat='wood')
        p.box((sx, sy, 1.85), (1.85, 1.15, .12), roof_col, rx=.15, bevel=0)
        p.box((sx - .25, sy, .85), (.42, .32, .1), k.BONE, bevel=0)
        p.box((sx + .3, sy, .86), (.32, .28, .14), k.SAFF, bevel=0, mat='glow', jitter=0)

    # --- Rule & Schema Archive (NW) with balcony ---
    house(p, k, -7.2, 4.4, 0, 2.4, 2.0, 2.6, .25)
    p.box((-6.1, 3.7, 1.45), (1.1, 1.4, .14), k.BONE, rz=.25, bevel=.03)
    p.box((-5.6, 3.5, 1.75), (.1, 1.3, .5), k.ROCK2, rz=.25, bevel=0, mat='wood')
    window(p, k, -6.2, 3.6, 2.0, .25)

    # --- Investigation Hall & Watchtower (NE) ---
    house(p, k, 6.2, 3.8, 0, 2.5, 2.1, 2.4, -.2)
    tower(p, k, 6.6, 6.3, 0, 1.05, 4.0)
    p.lamp(4.8, 4.4, 0, h=1.4)
    p.lamp(-5.6, 3.0, 0, h=1.4)

    # --- Trees & cypresses framing the town ---
    p.cypress(-8.2, 2.2, 0, 4.0)
    p.cypress(8.2, 2.6, 0, 4.2)
    p.tree(-6.4, 6.8, 0, .85, leaf=k.LEAF)
    p.tree(4.4, 7.2, 0, .9, leaf=k.LEAF2)

    # --- Stairs down to the Hanging Rim Terrace (South) ---
    p.stairs(-2.5, -8.3, 0, 1.8, 6)
    p.box((-2.5, -8.9, -1.35), (2.0, 1.1, .22), k.SAND2, bevel=.03)
    p.stairs(-2.5, -9.1, -1.45, 1.8, 8)

    # Hanging lower terrace under the island rim
    tx, ty, tz = -2.5, -10.2, -3.0
    p.box((tx, ty, tz), (4.2, 2.6, .28), k.BONE, bevel=.05)
    p.box((tx, ty, tz + .16), (3.8, 2.2, .06), k.SAND, bevel=.02)
    # Stone struts anchoring the terrace back into the cliff
    for dx in (-1.5, 1.5):
        p.box((tx + dx, ty + 1.1, tz + .85), (.32, .32, 1.8), k.SAND2, rx=-.45, bevel=.02)
    # Railing along the outer edge
    p.rail(2.0, tz + .15, a0=-math.pi * .88, a1=-math.pi * .12, gap=.55, cx=tx, cy=ty + .2)
    p.lamp(tx + 1.5, ty - .7, tz + .15, h=1.2)
    p.box((tx - 1.1, ty + .2, tz + .42), (1.2, .42, .12), k.ROCK2, bevel=0, mat='wood')

    # Vines hanging under the rim and around the lower terrace
    for vx, vy, vz, rx, rz in (
        (-4.8, -8.6, -.6, .65, 1.2),
        (-3.6, -9.2, -1.4, .55, 1.4),
        (-1.2, -9.0, -.8, .6, 1.3),
        (.4, -8.8, -1.1, .55, 1.1),
        (-4.2, -10.4, -3.4, .5, 1.3),
        (-.8, -10.5, -3.5, .5, 1.2),
    ):
        p.clump(vx, vy, vz, rx, rz, k.LEAF)

    # --- 5 Explorable Spots ---
    p.spot(
        'The Great Lens',
        'Every transaction crosses the toll bridge through the great lens. '
        'Point-in-time velocity features feed Isolation Forest and LightGBM, explained with TreeSHAP.',
        at=(-3.4, -1.0, 3.3),
        eye=(-3.4, -8.5, 5.2),
    )
    p.spot(
        'The Memory Drum',
        'Behind the lens, the memory drum recalls similar prior cases with FAISS. '
        'Graph evidence over shared device, IP, and merchant tokens raises shadow alerts.',
        at=(.6, -1.0, 3.3),
        eye=(.6, -8.5, 5.5),
    )
    p.spot(
        'The Verdict Gate',
        'The verdict gate weighs rules alongside model scores and recommends an action. '
        'FraudShield AI is observe-only and never moves money.',
        at=(4.6, -1.0, 4.2),
        eye=(10.5, -6.5, 6.2),
    )
    p.spot(
        'Analyst Courtyard',
        'A quiet stone courtyard behind the bridge with stalls and ledgers. '
        'Built with FastAPI, Pydantic schemas, and a Gradio analyst console.',
        at=(-1.5, 3.8, 1.2),
        eye=(-1.5, 11.2, 4.8),
    )
    p.spot(
        'Hanging Rim Terrace',
        'A lower terrace suspended beneath the island rim, draped in vines. '
        'The project won first place of 220 finalists at IBM Naan Mudhalvan.',
        at=(-2.5, -10.2, -2.5),
        eye=(-8.5, -13.5, -.5),
    )
