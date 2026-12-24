# Pathfinding: a prototype

State 2026-12-24. **Nothing in the game uses this yet.** The prototype is `src/npc/wayfinding.ts`, its tests `tests/wayfinding.test.ts`.

Residents follow walks written out by hand: straight legs between points in `src/world/roster.ts`, walked by `src/npc/agent.ts`. That is cheap and looks right, but every new post, house or stall needs new legs by hand, and nobody can go anywhere that was not written down. The prototype finds a way on foot between any two places in Ravnhavn.

## What was chosen, and why

| | Licence | Makes the mesh | Runs as | Last release |
|---|---|---|---|---|
| **[navcat](https://github.com/isaac-mason/navcat) 0.4.1** | MIT | yes | plain JavaScript | 0.4.1 on 2026-05-06, 0.5.0 on 2026-12-24 |
| [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) 0.44.0 | MIT | yes | WebAssembly, asynchronous start | 2026-10-30 (same author) |
| [three-pathfinding](https://github.com/donmccurdy/three-pathfinding) 1.3.0 | MIT | no, needs one made elsewhere | plain JavaScript | 2024-05-17 |
| [yuka](https://github.com/Mugen87/yuka) 0.7.8 | MIT | no, needs one made elsewhere | plain JavaScript | 2022-09-17 |

navcat follows Recast and Detour, as Recast Navigation JS does, but without WebAssembly. So it works in the single-file offline build as it is, and in Node for the tests. Recast Navigation JS is faster at making meshes; read that as the way out if the game ever needs to make large ones while it runs. Only the libraries' own documentation was compared, apart from navcat, which was run.

**Pinned to exactly 0.4.1, not 0.5.0.** 0.5.0 came out the same day as this was written and swaps its one dependency (`mathcat`) for a package published the day before (`math`). It is worth moving to once it has settled: queries are faster, and it lets bundlers drop more.

Known issues that matter here:

- 0.4.1 takes a node with reference 0 for "no link" in some queries ([#61](https://github.com/isaac-mason/navcat/issues/61), fixed in 0.5.0): walls that are not there at the edges between tiles, and crowds that stop at them. The prototype has one tile and uses neither tiles nor crowds. **Move to 0.5.0 before using either.**
- A saved mesh does not carry over between versions of navcat.
- It is below 1.0 and has one main author.

## How it works

`villageGround(land)` gathers what the physics has (`src/character/motor.ts`): the ground of the bay without fjord and stream, the pier, the footbridge and the longhouse floor, and 355 things in the way (walls, furniture, trees, rocks, logs). Beaten tracks cost less than grass, and crops a lot, so people keep to the lanes. `navigation(ground)` makes the mesh; `wayBetween(nav, from, to)` gives the points where the way bends, or `undefined`.

All numbers in it are PROPOSED. A walker is 0.5 m wide to each side on cells of 0.2 m, and slopes over 34° are closed.

## What was measured

In Node on a 4-core cloud machine, not in a browser or on a phone:

- All 870 pairs of the 30 posts have a way. None comes nearer to anything than 0.31 m, and the traveller's body is 0.305 m wide to each side. The real `Motor` walks from each post to the next without a jump.
- The written walks add up to 772 m; the found ways for the same legs to 784 m.
- Making the mesh takes 0.45–0.6 s. Finding a way takes about 0.1 ms, at worst 1 ms.
- Cells of 0.15 m took about twice as long, and cut corners closer (0.28 m).
- navcat adds 99 KB (34 KB compressed) if the game makes the mesh, or 38 KB (12 KB) if it only asks. The mesh itself is about 120 KB compressed as JSON.

## The farm lane is too steep

The mesh found no way up the last stretch of the lane to the upper farmhouse, from (-15.6, 51.9) to its door at (-18, 53.7). The bank there is 42–49° and the traveller climbs 36°. Walking the lane with the real `Motor` stops at (-15.7, 51.9); jumping gets up, and so does walking round the east side of the house. Ketil and Gunnar walk straight up it because residents are not stopped by slopes. This is in the game today and was not changed here: it wants a gentler bank in `src/world/cove.ts`, or a lane that bends.

## Before the game uses it

1. **Do not make the mesh on the main thread while playing**: half a second here is longer on a phone. Make it at build time, or in a worker behind the loading screen.
2. Ease the bank below the upper farmhouse, or let residents have steeper ground than the traveller.
3. Give `Agent` a way instead of a leg. It already waits and steps aside for others; keep that, and do not take navcat's crowds as well.
4. Decide what moves: market stalls and carts are not in the mesh. A market day could have a mesh of its own.
5. Try it on one resident first. The written walks are good; this earns its place where they cannot be written, such as going to a new building, to the player, or home from anywhere.

**Recommendation:** worth taking further, but only when a feature needs people to go where nobody wrote a walk. It does not make today's village better by itself.
