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
