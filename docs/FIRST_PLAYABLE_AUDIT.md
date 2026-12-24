# First playable: audit (2026-12-24)

Claude checked main (5214b25, after PR #136) against the "First playable acceptance" list and M7 in ROADMAP.md. It replaces the audit of 2026-12-18, which was made before hunting, property, the roads, market days and the new fighting were merged.

"Checked" means a test or a browser run exercised it. On 5214b25 GitHub's own checks passed: typecheck, unit tests, build and all 44 browser tests in Chromium. "Hardware" means it still needs a person at a real GPU, screen or speakers: no such review is recorded anywhere in the repository.

## Acceptance list

| Item | State | Evidence and gaps |
|---|---|---|
| Browser launch | Checked | scene, tour and touch specs in Chromium. The portable single-file build was made and opened again for this audit: New Game starts, without residents, as README.md says of the bare file. Safari and Firefox are not tested. |
| Stable camera and movement, no obvious sliding | Partly checked | locomotion, foot-IK, camera-clearance, character-motion and traversal unit tests. Camera recovery (#85) is merged. Sliding and camera feel need **hardware** review. |
| Interchangeable temporary avatar | Checked | Character creation with face, hair, beard, clothes and cloak; appearance, travel-wear and settlers tests. |
| Fjord and traversable terrain | Checked, two faults | region, route-surface, collision, fjord-visibility and long-road tests; tour.spec visits every place. **The farm lane cannot be walked to its end:** the bank below the upper farmhouse is 42–49° and the traveller climbs 36°, so they stop at (-15.7, 51.9). Jumping or walking round the east side of the house gets up. **On the main trail** a ledge by the smallholding, at (-0.9, 70.1), stops whoever walks inland along the middle or the west side; the east side is clear. The other lanes were walked end to end with the real `Motor`. |
| Coherent village and key interiors | Partly | The longhouse, the smithy and the smallholding's cabin can be entered, and so can the adit at Ironwood. The five homes, the barn and the lodge are solid shells. |
| NPC schedules | Checked | village, roster, night, market-day, hall-evening, fair and thing tests: posts by day, homes and beds, the hall in the evening, market days and the Thing. |
| Visible equipment swapping | Checked | gear, items, armoury and draw tests; armoury.spec. |
| Inventory, map, settings | Checked | Inventory (I), map (M) with people and markers, journal (L), trade, settings with keys, captions and size. trade, whereabouts and settings specs; touch.spec on a phone's screen. |
| Save and load | Checked, with gaps | save and save-files specs; session, transfer and save-fuzz tests. **On main two tabs can overwrite each other's saves, and full storage fails without a word.** Fixed on `claude/save-robustness`, not merged. |
| Verified browser smoke tests | Checked | 44 tests in 27 files, in four parts on GitHub. |

## M7: first adventure

| Goal | State |
|---|---|
| Authored jobs | Sigrid's barley, Hallvard's smallholding, Ketil's contest and elk hunt, "The new boat", Torstein's bog iron, Asmund's tally and Gunnar's trade, and Ravnebitt in the barrow. |
| Dynamic jobs | Requests from residents, freight across the fjord, jobs and ambushes on the roads, market days three times a season, a dispute at the Thing each season. |
| Save/load, map, settings | Done, but for the gaps above. |
| Progression | Silver, friendship, rank from traveller to hersir, property, and four skills that improve with use. No global level, as designed. |
| Cohesive gameplay loop | **Yes, at a first pass.** A scripted player has lived 120 days in it (docs/SOAK_REPORT.md). The numbers are still untested by real play. |

## What has been closed since 2026-12-18

- **Hunting:** deer, boar, elk, wolves, a bear, small game, a snare, meat and hides (#101, #103, #111, #133).
- **Defeat:** robbery, and capture with ransom (#117). The outlaw has a body of his own (#135).
- **Getting started:** the first day, tips, quest marks and where to find people (#108–#110, #120).

## Gaps, in suggested order

1. **Play the loop on hardware for an hour** with the journal open. Note where money piles up or runs short (docs/ECONOMY_BALANCE.md has the expected rates), and how camera, sound and frame rate are. This was first on the list on 2026-12-18 as well.
2. **Merge the repair of the saves** (`claude/save-robustness`).
3. **Ease the bank on the farm lane and the ledge on the trail** (`grade` of the upper farmhouse in src/world/ravnhavn-layout.ts, and the pads in src/world/cove.ts), and add a test that walks every lane.
4. **More interiors** for ordinary homes (docs/RAVNHAVN_LAYOUT.md).
5. **A person at East Landing.** The harbour and its reeve are still a K prompt on the pier.
6. **Fines and other defeats** that depend on who won, as in docs/GAME_DESIGN.md.
