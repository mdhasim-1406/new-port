"""Explorable district for the AirCast island: weather observatory, forecast court, and hanging terrace."""
import math
from places import house, tower, window


def build(p, k):
    """Add streets, terraces, stalls, a hanging lower terrace, and 5 spots to the AirCast island."""
    # Forecourt steps leading up to the forecast court
    p.box((0, -6.4, .1), (4.4, 2.0, .2), k.SAND2, bevel=.05)
    p.stairs(0, -5.5, .25, 3.4, 2, color=k.BONE, rise=.14, run=.42)

    # Five city marker stelae along the forecourt edge (representing the 5 Indian cities)
    for i, x in enumerate((-3.8, -1.9, 0.0, 1.9, 3.8)):
        y = -5.75 if i % 2 == 0 else -5.95
        p.box((x, y, .35), (.32, .32, .7), k.SAND2, bevel=.03)
        p.cyl((x, y, .82), .11, .24, k.BRASS, seg=8, mat='metal')
        p.ball((x, y, .98), .07, k.SAFF, sub=1, mat='glow', jitter=0)

    # West weather-station terrace & instrument house
    p.box((-6.6, -1.4, .2), (3.4, 3.8, .4), k.SAND2, bevel=.06)
    house(p, k, -6.8, -1.2, .4, 2.2, 2.0, 2.1, .22, wall=k.BONE)
    p.lamp(-5.2, -3.0, .4, h=1.1)

    # Barometer stall on the west side
    p.box((-5.6, -3.6, .45), (1.3, .7, .9), k.ROCK2, bevel=.02, mat='wood')
    p.box((-5.6, -3.6, 1.55), (1.5, .9, .08), k.TERRA, rx=.12, bevel=.01, mat='roof')
    for sx in (-6.2, -5.0):
        p.cyl((sx, -3.9, 1.0), .04, 1.1, k.ROCK2, seg=6, mat='wood')
    p.cyl((-5.6, -3.55, 1.12), .12, .38, k.BRASS, seg=8, mat='metal')

    # East calibration row: house, chart stall, and watch-turret
    p.box((6.7, -1.6, .15), (3.6, 4.4, .3), k.SAND2, bevel=.06)
    house(p, k, 6.8, -1.0, .3, 2.3, 2.1, 2.3, -.32, wall=k.SAND)
    p.lamp(5.4, -3.2, .3, h=1.1)

    # Chart & logbook stall
    p.box((6.4, -3.4, .75), (1.5, .8, .9), k.ROCK2, rz=-.2, bevel=.02, mat='wood')
    p.box((6.4, -3.4, 1.85), (1.7, 1.0, .08), k.VERD, rz=-.2, rx=.1, bevel=.01, mat='roof')
    for dx in (-.68, .68):
        p.cyl((6.4 + dx, -3.7, 1.3), .04, 1.1, k.ROCK2, seg=6, mat='wood')
    p.cyl((6.2, -3.35, 1.32), .09, .45, k.BONE, seg=8, rz=.3, ry=math.pi / 2)

    # East watch-turret (clear of the anemometer at (6.8, 1.4) and balloon at (7.8, 4.4))
    tower(p, k, 7.6, 3.0, 0, .92, 3.0, roof=k.VERD)

    # Rear courtyard behind the observatory tower
    p.box((0, 7.8, .12), (4.6, 2.4, .24), k.BONE, bevel=.05)
    p.arcwall((0, 7.8, .24), 1.7, 2.0, .48, .2, math.pi - .2, k.SAND2, seg=18)
    p.cypress(-2.6, 7.8, .24, 3.2)
    p.cypress(2.6, 7.8, .24, 3.2)
    p.lamp(0, 8.6, .24, h=1.0)

    # Hanging lower terrace slung under the front-west rim with vines
    tx, ty, tz = -5.6, -7.4, -3.4
    p.cyl((tx, ty, tz), 2.35, .36, k.SAND2, seg=16)
    p.cyl((tx, ty, tz + .22), 2.05, .1, k.BONE, seg=16)
    p.rail(2.15, tz + .27, a0=math.pi * .65, a1=math.pi * 2.15, gap=.55, color=k.BONE, cx=tx, cy=ty)
    for a in (.7, 1.5, 2.3):
        bx, by = tx + 1.6 * math.cos(a), ty + 1.6 * math.sin(a)
        p.cyl((bx, by, tz + 1.7), .14, 3.2, k.SAND, seg=8)
    p.box((tx + .4, ty + .3, tz + .52), (1.1, .45, .35), k.ROCK2, rz=.4, bevel=.02, mat='wood')
    p.lamp(tx - 1.2, ty - .8, tz + .27, h=1.0)

    # Hanging vines draped under the terrace rim
    for i in range(6):
        a = math.pi * .8 + i * .42
        vx, vy = tx + 2.25 * math.cos(a), ty + 2.25 * math.sin(a)
        p.clump(vx, vy, tz - .35 - (i % 2) * .35, .42, .55, k.LEAF if i % 2 == 0 else k.LEAF2, cards=18)

    # 5 explorable spots
    p.spot(
        'Forecast Court',
        'The calibrated forecast court where five Indian cities are tracked together. AirCast models 7,095 daily CAMS-derived atmospheric records with quantile regression and conformal prediction intervals.',
        at=(0, -2.6, .8),
        eye=(0, -9.2, 3.2),
    )
    p.spot(
        'Observatory Tower',
        'The central weather observatory crowned by a copper dome and spinning armillary. Deterministic statistical baselines and gradient-boosted LightGBM models are benchmarked here.',
        at=(0, 4.2, 7.2),
        eye=(-5.2, -3.5, 9.6),
    )
    p.spot(
        'Calibration Row',
        'East-side instrument house and chart stall overlooking the court. Chronological train and validation splits, MLflow experiment tracking, and Pandera data checks keep the pipeline honest.',
        at=(6.8, -1.5, 1.4),
        eye=(12.2, -6.2, 3.8),
    )
    p.spot(
        'Windward Terrace',
        'The western terrace housing the radar dish and spinning anemometer. Automated GitHub Actions checks validate incoming atmospheric data before each forecast run.',
        at=(-6.2, 1.2, 2.2),
        eye=(-11.8, -3.2, 4.8),
    )
    p.spot(
        'Hanging Rim Terrace',
        'A quiet stone terrace slung beneath the island rim with hanging vines. From here the live Streamlit deployment serves calibrated PM2.5 intervals to the world.',
        at=(-5.6, -7.4, -3.0),
        eye=(-10.6, -12.4, -1.4),
    )
