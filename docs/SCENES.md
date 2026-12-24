# Two worlds, one handful of sand

Rule 1: nothing happens without a sign first. Every event is caused by the one before it.
Rule 2: matter is never lost. What is left of one world is what the next one is built from, on screen, with no
cut to black between them.
Not used, by the owner's decision: black hole, supernova, earthquake.

World A, **The Sky** (live today, approved, do not change its look): warm, open, organic floating islands of stone.
World B, **Silicon**: deep space, precise, vast. Eight machines of dark silicon, glass, white ceramic and gold.
Stone is mostly silica. Worn to sand and ordered, silica becomes glass and silicon. That is the link.

## World B at rest

Black space with fine stars, one warm key light, a cold rim. No neon, no violet, no floating platforms.

What holds it together is gravity, not metal bridges. Everything orbits one giant ringed planet, and the ring is
the sand of World A. Each machine is a shepherd moon: it clears a gap in the ring and raises waves along the edges
of that gap (as Daphnis does at Saturn). Scrolling is travelling along the orbit; the planet stays in view, turns
slowly, and its phase changes from chapter to chapter.

This also carries both crossings:
- A to B: the sand of the islands is stretched by gravity into the ring, and the machines form out of the ring.
- B to A: the machines come apart into the ring, then the ring clumps, faster and faster, into an island.
  (This replaces plates stacking directly into the island in steps 2 and 3 of "Machine to mountain".)

One machine per chapter, each with its own silhouette and a lot of empty space around it:

| chapter | machine | what moves |
|---------|---------|------------|
| Gate | docking ring you fly through | segments unlock in turn |
| AirCast | observatory with one great dish, five instrument pods | dish aims, a pod per city lights |
| FraudShield | long inspection throat with two scanning rings | cargo passes, some is pulled aside |
| HelpDesk Pro | four nested gimbal rings, one per role, sealed core | gaps line up, core opens |
| KREAT-IQ | orbital shipyard, robot arms around a half-built hull | arms place plates |
| AEGIS | small core in a heavy segmented shield cage | shield closes, reopens |
| Craft | five coupled drums on one truss | turn one, all turn |
| Contact | deep-space relay: mast, solar wings, one warm beacon | beacon sweeps |

## A to B: "Sand to silicon" (order out of disorder)

| # | what you see | why |
|---|--------------|-----|
| 1 Sign | the wind rises: grass flattens, birds leave, the first grains lift off the edges | time speeds up |
| 2 Erosion | the island wears away from its windward side in long streams of sand; the core goes last | wind takes the loose matter first |
| 3 Night | the sky thins to stars; the wind stops; the sand hangs where the island was | no air left to carry it |
| 4 Entropy | the sand churns at random, then a few grains stop and line up; the order spreads outward | a seed crystal: order spreads by contact |
| 5 Lattice | grains lock into a grid in the outline of the machine, digits flicker on them as they lock | disorder counted down to zero |
| 6 Nano-build | the grid fuses into plates, fast at first, then slow and exact; joints cool from amber | ordered grains become material |
| 7 Alive | lights come on in sequence, the first mechanism turns | power reaches the finished machine |

The same grains run through steps 2 to 6: they start on the island's surface and end on the machine's surface.

## B to A: "Machine to mountain" (life out of order)

| # | what you see | why |
|---|--------------|-----|
| 1 Sign | the mechanism slows and stops; lights go out one by one; one warm light stays in the core | the machine lets go of its power |
| 2 Unfold | bolts release, plates open along their seams and drift out in a slow bloom | nothing holds them together |
| 3 Settle | plates turn, sink and stack from the keel up into the outline of the island | the warm core draws them in |
| 4 Petrify | metal dulls to rock from the bottom up, the seams close | the plates weather back to stone |
| 5 Dawn | the sky fills from the horizon; the core light becomes the sun | there is air again |
| 6 Life | water runs, grass spreads outward from it, trees and buildings rise, birds return | water, then everything else |

Different on purpose: A leaves as fine grains and B arrives by precision; B leaves as whole plates and A arrives
by growth.

## How it stays smooth

- No cutting of geometry in the browser. The island erodes by a noise threshold in its shader; machine pieces
  are separated in Blender, each vertex carrying the centre of its piece.
- Only the island or machine in view takes part. The others are swapped while hidden.
- Sand is one GPU particle buffer with a start and an end position per grain; fewer grains on phones.
- Target: 50 fps or better on the Intel laptop GPU, or no worse than the island at rest, measured during the
  sequence itself.

## Always

A Skip control during any sequence. Reduced motion: an instant cut. Sound only if the visitor turned it on.

## Order of work

1. Gate machine to a finished standard, judged in the browser.
2. The other seven machines, then World B scrolling end to end on desktop and phone.
3. A to B, then B to A.
