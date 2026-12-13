# Ravnhavn starter layout

M3.1 extends the existing harbour uphill along the west bank of the creek. Coordinates are metres in the current cove. The pier is near z 0, and inland is increasing z. The distances and household uses below are first-pass design choices.

| Area | Built in this pass | Planned use |
| --- | --- | --- |
| Landing and market | Existing pier, boatyard and market kept. A sign marks the turn toward the smithy. | Landing, trade and a clear route into town. |
| Smithy, x -14.2 and z 19.5 | Walk-in east opening, stone paving, hearth and shelf. Walls, posts, furnace and anvil have individual colliders. | First usable workshop. Torstein keeps his existing working stop at the entrance. |
| Homes above the market, z 28–33 | Two compact cottages and a wider hearth house. | Small households such as fishers and crafters, with a larger shared household near the wood edge. |
| West-bank farms, z 46–57 | A small farmhouse with a narrow plot and a larger farmhouse with a wider plot and separate barn. | Contrasting smallholder and multi-worker farm layouts. Entrances face toward the harbour approach. |
| Gathering area and beyond the farms | The bench and established walking routes retain their space. The creek and the meadow remain open. | Continue the public lane inland. Site a hall and any new bridge once the next group of buildings and paths is planned. |

Buildings and field footprints feed land clearance. New lanes reuse the terrain path shading and vegetation clearance. House pads are blended into the original terrain, so the renderer and physics sample the same height. New houses and farm buildings have solid shells. The farm plots and crops are visual fixtures. Household assignment, NPC home schedules, crop jobs and additional interiors are future work.

Review the walk from the pier past the market into the smithy. The apron approaches the east opening from the south side of the anvil; the opposite side has a barrel. Follow the inland trail behind the market to the houses and take the west branch to the farms. Test daylight for landmarks and dusk for the workshop interior.

## Route materials and lighting

The visual pass tightens gaps between wall timbers and builds a rubble course against the sampled terrain around each home. Small stones with moss tones stay outside doors and the main lanes. Terrain tint separates compacted gravel lanes, door yards, forest edges and damp shore. The pier deck follows the plank grain and responds to rain, with separate roughness for wood, stone and earth. The forge retains the same walls, fixtures, colliders and entrance. It uses stone grain on paving and masonry, broken emissive charcoal and one smaller warm light.

Compared the same pier, smithy and upper farm views at 1000 × 630 in High and Medium, in clear noon, rainy noon and clear dusk. The stepped Chromium frames show 1–3 additional draw calls and at most 1.01% more triangles relative to PR #39. These are renderer counters, not hardware frame-time measurements. The fixed-step collision test verifies the pier–smithy route in both directions.

## Sigrid's market day

Sigrid lives at the lower farmstead. She uses the yard before 08:00, kneels with a basket near the crop rows from 08:00, heads to the market at 11:00 and returns to the yard at 16:00. The simulation follows authored waypoints along the existing lanes and yields to nearby bodies. Continue and large clock seeks place her at the saved hour's destination. Her passing position and walking phase are derived at runtime. The basket is a temporary prop and the work pose uses the existing kneel clip.

Press F to accept Sigrid's barley delivery, then bring her basket to Asmund. Press M to open the local map. It shows the terrain, lanes, landmarks and the active delivery at the market. A successful delivery trades the basket for four pennies once. Asmund has three portions of barley stew at two pennies each, with no restocking in this pass. Select stew in Belongings and choose Eat to move 8% faster for 90 seconds of play. Delivery progress, items, stock and the expiry time are saved with the existing format.

## The player's smallholding

Hallvard at the gathering place offers the vacant holding early through F dialogue. Accepting marks it on M. Follow the existing inland trail past the farms and take the west fork at z 54. The lane is graded for walking and leads to a furnished walk-in house, outdoor workbench and a damaged shed at the woodland edge.

F opens the 12-slot chest or workbench and interacts with the timber rack and shed. Gather storm-felled pine from the rack, plane each timber into two boards and use six boards on the shed. The missing shingles are replaced in the scene. Ownership, remaining timber, chest contents and the repaired roof use existing flags and world deltas. The first build adds one recipe and one repair. Crop production and livestock are future milestones.

### Smallholding visual pass

Terrain-fitted stones and a shaded plinth join the cabin to the yard. Carved lintel details mark the doorway. Fresh shingles identify the repaired portion of the shed. Sparse fern, heather, stones and roots are grouped off the lane and away from the work stations. The local lamp warms the chest area at dusk, and the traveller uses a soft, wider contact shadow.

The camera eases to a shorter boom near the house and keeps the existing collider sweeps. Meadow patches fade over the last seven metres of their range before culling. Trees retain their previous detail across a three-metre band to reduce repeated changes around a threshold.

Compared fixed trail, yard and interior views in clear daylight, rain and dusk at High and Medium (1000 × 630). Walked through the doorway and back on each profile. The scripted doorway samples gained a mean 3.6 draws and 0.52% triangles on High, and 2.8 draws and 0.35% triangles on Medium. These are Chromium renderer counters on software WebGL. Physical GPU frame times remain unmeasured.

## The barley plot

After claiming the holding, ask Sigrid once for seed barley. Press F at the tilled strip southwest of the player's house to sow. The saved WorldClock determines the stage. Green shoots appear after two game hours and gold heads after six. The normal calendar rate makes six game hours twelve real minutes. The View clock is a preview control and can seek the crop forward or backward before harvest.

A harvest moves three measures of barley and one seed into the bag, then replaces the plants with stubble. If both items cannot fit, the crop remains ripe. The retained seed can sow the next crop. Barley can be stored in the existing chest or sold by F dialogue with Asmund for two silver pennies per measure. Payment and inventory are exchanged together. Growth, the gift and the harvested state use existing version 2 save data. The time, yield and price are proposals for playtesting.

The local map shows a field marker and the current crop status for the owner. The nearby field prompt repeats the status and the remaining game time. Asmund's dialogue shows the live amount of harvested barley in the bag, with options to sell one measure or the whole amount at the same unit price.

## Pier to holding rendering check, 2026-12-13

The cove now uses smooth ground normals. A 128 × 320 single-channel mask samples the existing trail and lanes every 25 cm, with irregular grass margins, gravel and stronger pooling on compacted soil. The height grid, colliders, vegetation seed sequence and routes are unchanged. Capped eight-sided timbers replace rectangular wall courses in the existing material batches. The holding has a shutter, stone footing and a continuous lintel. The verge limits plant size against the house.

The renderer checks the current camera after the boom sweep. Ten-metre strips bound the highest inland reach of the sea on the cove grid, including the neighbouring triangle at each low vertex. The test also checks sightlines over the cove boundary. Possible visibility keeps the ordinary water and reflection pass. Training bypasses the terrain test. Keep the 0.23 m crest bound above the largest displacement in waves.ts. Rebuild the bounds if the cove ever supports terrain edits.

### Repeatable views

Compare against 8bfc507 at 1000 × 630, pixel ratio 1, centred camera, default zoom, paused noon, Clear and Rain on High and Medium. Reset the camera and traveller for each view. Angles are radians. Count all passes with renderer.info after drawing. The following High clear frames use a cold route start, so tile warm-up can affect the totals.

| View | Player x, z | Yaw, pitch | Draws before → after | Triangles before → after |
| --- | --- | --- | --- | --- |
| Pier | 0, 3 | π, 0.21 | 274 → 274 | 2,049,090 → 2,066,274 |
| Market | 0, 9 | −2.53, 0.25 | 208 → 208 | 1,863,000 → 1,874,344 |
| Holding | −5.9, 63.85 | 2.76, 0.25 | 150 → 105 | 1,559,219 → 1,009,836 |

Across all twelve static comparisons, visible-water views at the pier and market added at most 0.86% triangles with unchanged draw counts. Holding views dropped 30–33% in draws and 35–39% in triangles. Looking directly inland at the market can also skip the sea. Turn back to verify the fjord reappears immediately.

For a separate High clear run, start at (0.24, 2.9), jog between the residents, follow the main trail from z 26 to 52, take holdingLane and enter the house at (−9, 67). The scripted Chromium run sampled one frame per nine 100 ms simulation advances. Player and camera x/z matched before and after at all 25 samples. The sea was culled at 23 samples. Mean draws fell from 208.44 to 146.44 and triangles from 1.881 million to 1.289 million. These are software WebGL submission counts for the inland direction. Check physical GPU frame times with F3 in both directions before generalising.

A separate movement check held W for 12 stepped frames at each of the pier, market and fork (−3.9, 60.3). Toggle C for the first six frames and return to jog for the next six. Face inland at the first two and use yaw 2.32 at the fork. Across each set of 36 frames the mean draws and triangles dropped by 21.9% and 22.9% on High in clear weather, and 21.7% and 22.9% on Medium in rain.

## Route graphics pass, 2026-12-13 (Claude)

The three repeatable views above can now be opened directly: `#view-pier`, `#view-market` and `#view-holding` place the traveller and aim the camera (yaw and pitch as in the table), and also apply after New Game. Captures: 1000 × 630, pixel ratio 1, noon (time slider 720), clock paused, Clear and Rain on High and Medium, 30 stepped frames before reading the counters. Software WebGL counters, main c64bdac → this branch:

| View | Profile | Draws | Triangles |
| --- | --- | --- | --- |
| Pier | High clear | 283 → 287 | 2,097,893 → 2,114,593 (+0.8%) |
| Pier | Medium rain | 284 → 286 | 2,044,541 → 2,057,475 (+0.6%) |
| Market | High clear | 219 → 223 | 1,915,347 → 1,934,439 (+1.0%) |
| Market | Medium rain | 220 → 223 | 1,863,585 → 1,880,457 (+0.9%) |
| Holding | High clear | 116 → 122 | 1,121,972 → 1,157,192 (+3.1%) |
| Holding | Medium rain | 116 → 118 | 1,058,044 → 1,069,270 (+1.1%) |

The extra cost is the grass patches at the edge of the range, now drawn while any part of them is in range. Images: docs/review/2026-12-13/.

## Draw-call pass, 2026-12-13 (Claude)

Counted every draw call of one frame at `#view-pier` (High clear): 287, of which 117 were the 512 × 384 water reflection, nearly as many as the main view (123). Three changes, no visual change in the fixed views (five of six identical to the pixel; the pier differs only where residents stood at another moment of their walk):

- Cove trees are one instanced batch per detail level instead of 12 cells × 4 levels (forest.ts). Trees are 54–160 triangles, so drawing the ones outside the view costs less than the draw calls.
- All dwellings share one mesh per material, and so do the fields (settlement.ts); before, each house was two or three draws in every pass.
- The holding, barley plot, farm fields and small props are drawn in the main view only (layer 1), like the meadow and understory already were. They still cast shadows (three.js tests shadow casters against the main camera's layers).

| View | Profile | Draws | Triangles |
| --- | --- | --- | --- |
| Pier | High clear | 287 → 203 (−29%) | 2.11 M → 2.21 M (+4.7%) |
| Pier | Medium rain | 286 → 203 | 2.06 M → 2.15 M |
| Market | High clear | 223 → 161 (−28%) | 1.93 M → 2.06 M (+6.7%) |
| Market | Medium rain | 223 → 159 | 1.88 M → 1.99 M |
| Holding | High clear | 122 → 98 (−20%) | 1.16 M → 1.24 M (+7.3%) |
| Holding | Medium rain | 118 → 94 | 1.07 M → 1.15 M |

Draws are the main cost on the CPU side of WebGL; the extra triangles are off-screen trees. Check both on a physical GPU with F3 before tuning further. The next big group is the region tiles beyond the cove (ground, trunks, crowns, stones and wilds per tile), which stream and are left as they are.

## The longhouse, 2026-12-13 (Claude)

The hall stands on the meadow east of the creek, opposite the market, at x 24, z 15: 20 × 8 m, eaves 2.4 m, ridge 5.4 m, floor at 2.45 m, long axis east–west. The meadow there falls only about 1.7 m across the footprint, and grading eases the pad into the slope over 4 m. A footbridge (deck at 1.74 m) crosses the creek at z 14.6, and a lane runs from the market over it to the west gable door. A side door in the south wall faces the harbour. Inside: raised benches along both long walls (the south one stops at the side door), eight roof posts with tie beams, a 4.2 m long hearth, a high seat on the north bench and painted shields on the walls.

All numbers live in src/world/hall-layout.ts and feed terrain grading (cove.ts), vegetation clearance (sites.ts), the lane (pathDistance, the track mask, now 60 m wide) and the colliders (motor.ts: a floor at exactly floor height, walls with the two doorways, benches, hearth, posts, bridge deck). tools/longhouse_model.py builds the model from the same numbers in Blender and bakes the hearth's light with Cycles into a light map (UV1). The game (src/world/hall.ts) puts its own wood finish on the model, applies the light map, damps sky light under the roof so the fire lights the hall, and adds one flickering point light at the hearth (off beyond 40 m). Review starts: `#view-hall` (from the market) and `#view-hall-inside`.

## Beyond the village, 2026-12-13 (Claude)

Two places worth the walk, both in src/world/routes.ts with their routes:

- **Burial mound and ship setting** on the bluff east of the hall, about 21 m above the fjord: a 2.2 m grassy mound at (86, 2) with a 2.6 m memorial stone at its west foot, and an 18-stone ship setting (15 × 4.6 m, tall stem and stern stones) at (84, 13). The **coast path** leaves the hall's south door and climbs the slope above the fjord in five legs (17–27° on average). It is cut into the hillside as a level bench, rising steadily between waypoints, so the traveller never slides sideways on the slope.
- **Falls ledge** at the lip of the existing upland waterfall (the 4.8 m step in the river at z 224–227): a stone slab at (8.4, 228.2) that the traveller can stand on, about 3.4 m above the pool below, with a cairn beside it, reached by a short spur from the inland trail at z 231.

Routes added after the first village are kept apart from the settled paths: trees and rocks on them are removed after generation, so the forest's random sequence is unchanged (this also now holds for the hall lane). The worn-path mask now covers x −24 to 100 and z −8 to 80. The map shows the coast path and arrows at its edge toward both places. Review starts: `#view-mound`, `#view-falls`.
