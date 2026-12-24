# Guide: machines of World B ("Silicon")

Recruiters see these on a portfolio site. The camera flies through dark space; each machine assembles itself
from its loose pieces on screen. Reference feel: the Endurance in Interstellar, NASA flight hardware. Dark
silicon and white ceramic lead, gold is rare. NOT: platforms, trays, desk gadgets, toy shapes, neon, clutter.

## Files
- build.py: the kit (read it first). Do not edit.
- machines/gate.py: the finished example. Match its level of detail and its way of working.
- machines/<name>.py: yours. Defines build(m); frame(at, normal, up) is injected.
- sculta/<name>.sculta: your own precise parts, named <item>__<material>, placed with m.item(item, matrix, file='<name>').
  sculta/common.sculta has hatch, thruster and dish. Language reference: SCULTA_SPEC.md. Do not edit common.sculta.
- Optional in your module: CLOSE = ((camera x, y, z), (look x, y, z)) for the close preview.

Build: blender -b --factory-startup -P scripts/station/build.py -- <name> --preview
Previews: scripts/station/previews/<name>.png and <name>_close.png

## Rules
- About 16 units across, centred on the origin, Z up, front is -Y. A distinct silhouette with real negative space.
- Every connected piece is a loose piece that flies in alone. 500 to 2200 pieces, none longer than 3 units.
- 40k to 100k triangles, under 1.2 MB.
- Every part is visibly carried by something: brackets, feet, trusses, flanges, bolts. Nothing floats.
- Big calm surfaces next to dense detail. Vary modules; do not repeat one motif all the way round.
- warm, cold and window are small lights only.
- Moving parts go in a named group with m.pivot(group, at, axis, parent=None). Groups that slide use axis as the direction.
  `parent` is the group that carries this one (a ring hung in another ring).
- The kit's group argument defaults to 'static'. Pass the group for EVERY part that belongs to a moving assembly,
  including ribs, bolts and trim, or it stays behind when the assembly turns.
- The build prints HIT lines when a turning group strikes something. Fix every one (touching drive rings are fine).
- No part may poke through another part's visible face. Work out the clearance before placing it.
- The machine must say what it does at a glance: one large, obvious subject, with everything else supporting it.
- Bearings, hubs and brackets must be large enough to read from 30 units away (at least 5% of the machine).

## The machines
| name | what it is | groups the browser moves |
|------|------------|--------------------------|
| aircast | orbital weather observatory: one great parabolic dish (8 to 9 units) on a yoke, a short truss behind, five different instrument pods on booms | aim (dish, turns about Z at its yoke); lamp0 to lamp4 (one small warm light per pod, no motion) |
| fraudshield | inspection station: a long open throat along Y made of ribs and rails, two scanning rings around it, a side bay on +X where flagged cargo is held | scan0, scan1 (rings, turn about Y); cargo0 to cargo3 (containers, slide along Y); held0 (container, slides along +X) |
| helpdesk | four nested gimbal rings of different section and thickness, a sealed core in the middle; each ring has one clear gap | ring0 (outer) to ring3 (inner), each about its own axis through the origin; door0, door1 (core halves, slide apart) |
| kreatiq | orbital shipyard: an open C-shaped gantry with four robot arms around a half-plated hull whose ribs are visible | arm0 to arm3 (turn about their base); fit0 to fit7 (hull plates, slide outward from the hull) |
| aegis | a small bright reactor core inside a heavy cage of thick curved shield segments | core (turns about Z); petal0 to petal7 (shield segments, slide outward) |
| craft | five rotating drums of different sizes on one long truss, coupled by drive rings that touch | drum0 to drum4 (turn about their own axis; neighbours must mesh or touch) |
| contact | deep-space relay: a tall lattice mast, long solar wings, a dish, one warm beacon at the top | sweep (beacon head, turns about Z) |

## Review
After building, get an outside look, because you may not be able to see images yourself:
  timeout 170 codex exec --skip-git-repo-check -i <name>.png -i <name>_close.png -- "<question>" < /dev/null
Ask what looks broken, floating, toy-like or cluttered, and for the three most valuable changes. Do two rounds.
Copy the previous previews to $TMPDIR before rebuilding. Report the real numbers, scores and remaining defects.
