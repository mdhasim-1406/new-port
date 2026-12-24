"""Writes the Sculta sources. Face-on mechanisms are drawn in XY and turned to face the camera (rot 90 X).
Part names are <group>__<material>; the web scene assigns materials and animation from them."""
import math, pathlib
OUT = pathlib.Path(__file__).parent / 'sculta'
F = '| rot(90,0,0)'
def w(name, lines): (OUT / f'{name}.sculta').write_text('\n'.join(lines) + '\n')
def pts(seq): return '[' + ','.join(f'({x:.4f},{y:.4f})' for x, y in seq) + ']'
def arc(r, a0, a1, n=24): return [(r*math.cos(math.radians(a0+(a1-a0)*i/n)), r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def sector(ri, ro, a0, a1): return arc(ro, a0, a1) + arc(ri, a1, a0)

# hero / contact: armillary instrument
L = []
for name, ro, ri, h, mat, ticks in [('outer', 2.05, 1.86, .16, 'silver', 72), ('middle', 1.66, 1.53, .14, 'red', 36), ('inner', 1.30, 1.14, .20, 'silver', 24)]:
    L.append(f'_t = box(0.022,{(ro-ri)*.55:.3f},0.06) | move(0,{ro-(ro-ri)*.3:.3f},{h/2:.3f}) | radial({ticks})')
    L.append(f'{name}__{mat} = pipe({ro},{ri},{h},segs=128) | cut(_t) {F}')
    for i, a in enumerate((0, 180)):
        L.append(f'{name}__dark{i} = cyl(0.09,0.26,segs=40,axis=x) | move({(ro+.02)*math.cos(math.radians(a)):.3f},0,0) {F}')
    L.append(f'{name}__glow = pipe({ri+.03},{ri+.012},{h+.012},segs=128) {F}')
L += [f'core__ceramic = icosphere(0.5,subdiv=1) {F}', f'cagea__red = torus(0.74,0.018,segs=96,rings=10) {F}',
      'cageb__red = torus(0.74,0.018,segs=96,rings=10) | rot(0,0,0)', 'cagec__red = torus(0.74,0.018,segs=96,rings=10) | rot(0,90,0)']
w('core', L)

# AirCast: instrument table (stays horizontal; data ribbons are built in the browser on top of it)
L = ['_b = box(5.2,3.2,0.22) | bevel(vertical,0.28,segs=6)',
     '_pocket = box(4.8,2.8,0.1) | bevel(vertical,0.16,segs=6) | move(0,0,0.11)',
     'table__silver = _b | cut(_pocket) | move(0,0,-0.11)',
     'deck__dark = box(4.78,2.78,0.05) | bevel(vertical,0.15,segs=6) | move(0,0,-0.135)']
L.append('lanes__red = union([' + ','.join(f'box(4.5,0.012,0.012,at=(0,{y:.2f},-0.104))' for y in (-1.02,-.51,0,.51,1.02)) + '])')
L.append('ticks__red = union([' + ','.join(f'box(0.012,{.14 if i%5==0 else .08},0.014,at=({-2.25+i*.15:.3f},-1.5,0.004))' for i in range(31)) + '])')
for i,(x,y) in enumerate([(-2.3,-1.3),(2.3,-1.3),(-2.3,1.3),(2.3,1.3)]):
    L.append(f'foot{i}__dark = cyl(0.16,0.34,segs=40) | move({x},{y},-0.38)')
w('aircast', L)

# FraudShield: lens (FinBERT), case vault (FAISS), verdict gate (schema)
L = ['lens__silver = pipe(0.95,0.76,0.24,segs=96) | rot(0,90,0) | move(-2.3,0,0)',
     'lens__red = pipe(0.78,0.73,0.3,segs=96) | rot(0,90,0) | move(-2.3,0,0)',
     'lensglass__glass = cyl(0.73,0.04,segs=96) | rot(0,90,0) | move(-2.3,0,0)',
     '_slot = box(0.17,0.34,0.66) | move(0,1.18,0) | radial(16)',
     'vault__silver = pipe(1.2,0.98,0.9,segs=128) | cut(_slot) | rot(0,90,0)',
     'vaultcore__glow = pipe(1.0,0.965,0.62,segs=96) | rot(0,90,0)',
     'vaultrima__red = pipe(1.26,1.14,0.08,segs=128) | rot(0,90,0) | move(-0.47,0,0)',
     'vaultrimb__red = pipe(1.26,1.14,0.08,segs=128) | rot(0,90,0) | move(0.47,0,0)']
oct_o = [(1.05*math.cos(math.radians(22.5+45*i)), 1.05*math.sin(math.radians(22.5+45*i))) for i in range(8)]
oct_i = [(x*.72, y*.72) for x, y in oct_o]
L.append(f'gate__ceramic = extrude2d({pts(oct_o)},-0.13,0.13,holes=[{pts(oct_i)}]) | rot(0,90,0) | move(2.3,0,0)')
for i, a in enumerate((45, 135, 225, 315)):
    L.append(f'jaw{i}__dark = box(0.42,0.2,0.34) | move(0,1.12,0) | rot({a},0,0) | move(2.3,0,0)')
for i, y in enumerate((-.34, .34)):
    L.append(f'rail{i}__red = cyl(0.028,7.0,segs=20,axis=x) | move(0,{y},-1.45)')
w('fraud', L)

# HelpDesk: four role rings and nine test pins
L = ['back__dark = cyl(2.42,0.14,segs=128) | move(0,0,-0.22) ' + F,
     'bezel__silver = pipe(2.5,2.34,0.3,segs=128) | move(0,0,-0.12) ' + F]
for i, (ro, mat) in enumerate([(2.02,'silver'), (1.62,'red'), (1.22,'ceramic'), (.82,'silver')]):
    L.append(f'_n = box(0.2,0.3,0.6) | move(0,{ro},0)')
    L.append(f'_h = cyl(0.045,0.6,segs=20) | move(0,{ro-.17:.3f},0) | radial({20-i*4})')
    L.append(f'role{i}__{mat} = pipe({ro},{ro-.32:.3f},{.14+i*.05:.2f},segs=128) | cut(_n) | cut(_h) ' + F)
L.append('_key = cyl(0.11,0.8,segs=32) | move(0,0.07,0) | add(box(0.09,0.24,0.8,at=(0,-0.09,0)))')
L.append('hub__red = cyl(0.42,0.42,segs=96) | cut(_key) ' + F)
L.append('hubglow__glow = cyl(0.3,0.1,segs=64) ' + F)
for i in range(9):
    a = math.radians(90 - i*40)
    L.append(f'pin{i}__glow = cyl(0.075,0.16,segs=32) | move({2.2*math.cos(a):.3f},{2.2*math.sin(a):.3f},0.02) ' + F)
w('vault', L)

# AEGIS: six policy gates around a small model
L = []
for i in range(6):
    a0, a1 = 60*i+3, 60*i+57
    L.append(f'petal{i}__ceramic = extrude2d({pts(sector(1.18,1.98,a0,a1))},-0.11,0.11) ' + F)
    L.append(f'petal{i}__silver = extrude2d({pts(sector(1.34,1.82,a0+5,a1-5))},0.1,0.17) ' + F)
    L.append(f'petal{i}__glow = extrude2d({pts(sector(1.08,1.13,a0+6,a1-6))},-0.04,0.04) ' + F)
L += ['ring__red = pipe(2.26,2.16,0.12,segs=128) ' + F, 'model__silver = icosphere(0.46,subdiv=2) ' + F,
      'halo__red = torus(0.72,0.022,segs=96,rings=10) | rot(65,20,0)']
w('aegis', L)

# Craft: five meshing gears, one per working principle
m, teeth = .085, [22, 14, 26, 16, 18]
angles = [None, -35, 38, -42, 30]
x = y = 0; centres = [(0, 0)]
for i in range(1, 5):
    d = m*(teeth[i-1]+teeth[i])/2
    x += d*math.cos(math.radians(angles[i])); y += d*math.sin(math.radians(angles[i])); centres.append((x, y))
cx = (min(c[0] for c in centres)+max(c[0] for c in centres))/2
L = []
for i, ((x, y), z, mat) in enumerate(zip(centres, teeth, ['silver','red','ceramic','red','silver'])):
    spoke = f'_s = cyl({m*z*.11:.3f},1,segs=24) | move(0,{m*z*.26:.3f},0) | radial({5 if z<20 else 6})'
    L += [spoke, f'gear{i}__{mat} = gear({z},m={m},h=0.24,bore={m*z*.18:.3f}) | cut(_s) | move({x-cx:.4f},{y:.4f},0) ' + F,
          f'axle{i}__dark = cyl({m*z*.075:.3f},0.42,segs=32) | move({x-cx:.4f},{y:.4f},0) ' + F]
w('craft', L)
print('teeth', teeth, 'centres', [(round(x-cx,3), round(y,3)) for x, y in centres])
