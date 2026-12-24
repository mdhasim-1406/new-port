# Districts: the explorable layer of each island

One file per island, `districts/<name>.py`, defining `build(p, k)`. It runs after the base island (places.py) and only adds.
Visitors enter "explore" mode, orbit and zoom the island, and fly to the spots you declare.

## Kit (p = Place, k = build module)
Colours: k.BONE (ashlar stone texture) k.SAND k.SAND2 (block stone) k.TERRA (plaster; roof tiles on cones/domes) k.VERD (roof tiles)
k.TEAL (dark glass) k.BRASS k.INK (metal) k.ROCK k.ROCK2 (wood planks) k.SAFF with mat='glow' (lit), k.WATER. Photo textures are chosen from the colour.
Primitives: p.box(c,(sx,sy,sz),colour,rz=,ry=,rx=,bevel=,node=,mat=)  p.cyl(c,r,h,colour,r2=,seg=,rx=,ry=,rz=)  p.dome(c,r,colour,squash=)
p.ball(c,r,colour,sub=,rough=,scale=)  p.torus(c,R,r,colour,a0=,a1=,rx=)  p.arcwall(c,ri,ro,h,a0,a1,colour,plane='XY'|'XZ')
p.column(x,y,z,h,r)  p.cupola(x,y,z,r)  p.lamp(x,y,z,h=)  p.tree(x,y,z,s)  p.cypress(x,y,z,h)  p.clump(x,y,z,rx,rz,k.LEAF) (hedge/vine/bush)
p.stairs(x,y,z,width,n)  p.rail(R,z,a0,a1,cx=,cy=)  p.extra['falls'].append([x,y,z,width,length])
From places: house(p,k,x,y,z,w,d,h,rz)  tower(p,k,x,y,z,r,h)  window(p,k,x,y,z,angle)  (from places import house, tower, window)
p.spot(title, text, at=(x,y,z), eye=(x,y,z))

## Rules
- Blender axes, Z up. The island top is z=0, radius about 10. The visitor arrives from -Y, so keep the main landmark visible from there.
- Keep everything within radius 14 and below z=17 (camera flights pass outside). Lower hanging terraces under the island (z -1 to -9) are welcome.
- Do not rename, move or cover the existing animated nodes (spin_ roll_ orbit_ bob_ door_ lock_ lamp_ petal_ build_ gear_).
- At most 22,000 added triangles per island (it must stay fast on an integrated GPU). Leave open space; do not fill every gap. Small props use bevel=0 and low segment counts.
- 5 or 6 spots per island. Titles of 2 to 4 words. Text of one or two plain sentences about what is here and, where it fits, the real project
  fact it stands for, taken only from src/data/portfolio.ts. Never invent numbers, features or achievements.
- The build prints SPOT BLOCKED or SPOT TOO CLOSE: fix every one. Eye should be 4 to 14 units from `at`.

## Build and check (from scripts/world)
    blender -b --factory-startup -P build.py -- <name> --preview      # preview: previews/<name>.png
Review the preview with: agy -p "View <abs path>. What looks broken, floating or empty?" --effort low --add-dir <abs dir> < /dev/null
- Gate island only: the camera flies through it. Keep a clear tube of radius 2.8 around (0,-13,4.6) -> (0,-1,4.8) -> (0.5,7,5.6) -> (9,45,4).
