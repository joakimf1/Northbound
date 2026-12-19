# First playable: audit (2026-12-18)

Claude checked main plus the trade branch (`claude/happy-maxwell-dldu4m`) against the "First playable acceptance" list in ROADMAP.md and the M7 goals. "Checked" means a test or a browser run exercised it. "Hardware" means it still needs a person at a real GPU, screen or speakers. Codex's open PRs #85–#89 are not included.

## Acceptance list

| Item | State | Evidence and gaps |
|---|---|---|
| Browser launch | Checked | scene.spec and touch.spec on Chromium (SwiftShader), CI on every PR. The portable build (`npm run portable`) also builds. |
| Stable camera and movement, no obvious sliding | Partly checked | locomotion, foot-IK, camera-clearance and character-motion unit tests, plus Codex's visual reviews. Sliding and camera feel need **hardware** review. #85 (camera recovery) is still open. |
| Interchangeable temporary avatar | Checked | Character creation and cloaks (#74, #77), appearance tests. |
| Fjord and traversable terrain | Checked | region, route-surface, collision and fjord-visibility tests, and the walk tests along the east deck. Seasonal terrain (#89) is open. |
| Coherent village and key interiors | Partly | Longhouse, smithy workshop, smallholding cabin and shed. Most dwellings are solid shells, and RAVNHAVN_LAYOUT.md lists more interiors as future work. |
| NPC schedules | Checked | village, roster, market-day and hall-evening tests: day posts, Sigrid's market round, evenings in the hall, beds and the guard's watch. |
| Visible equipment swapping | Checked | gear, items and inventory tests, with weapon and shield props on the back and in hand. |
| Inventory, map, settings | Checked | Inventory (I), map (M) with markers, View settings, the journal (L), the trade panel, and the pause menu with the economy preset. trade.spec covers the trade panel and journal on desktop and a phone. |
| Save and load | Checked | save.spec (IndexedDB across reloads) and session and save tests. Everything added since (market stock, requests, skills, freight, feast, preset) lives in world deltas, so the save format is unchanged. Each of those has a save round-trip test. |
| Verified browser smoke tests | Checked | Six Chromium smoke tests passed locally on 2026-12-18: scene, combat, save, touch, and two trade tests. |

## M7: first adventure

| Goal | State |
|---|---|
| Authored jobs | Sigrid's barley basket, Hallvard's smallholding (roof, plot), Ketil's archery contest and the elk hunt (offered only; hunting does not exist yet). Update 2026-12-19: hunting exists, and the elk hunt is playable (src/npc/elk-hunt.ts). |
| Dynamic jobs | Daily shortage requests from five residents, daily two-way freight across the fjord, and a feast after Hallvard's request. |
| Save/load, map, settings | Done (see above). |
| Progression | Silver, friendship (now with price effects), and four skills that improve with use. No global level, as designed. |
| Cohesive gameplay loop | **Yes, at a first pass.** Fish, farm or carry goods, sell in a market that reacts, take on requests, cross the fjord for better prices, and build friendship that lowers prices and earns a feast. The numbers are untested by real play. |

## Gaps, in suggested order

1. **Play the loop on hardware for an hour** with the journal open. Note where money piles up or runs short (docs/ECONOMY_BALANCE.md has the expected rates).
2. **Hunting.** The elk hunt is offered but cannot be done. It needs tracks, a deer or elk with flee behaviour, and hides and meat for Ketil. Footprints from #89 could carry the tracks. This needs animal assets and animation, so Codex goes first on the visual side.
3. **An East Landing trader model.** The harbour is a K interaction on the pier. Giving it a person needs an NPC asset and placement (graphics, Codex first).
4. **Defeat and consequences.** Partly closed on claude/happy-maxwell-dldu4m. The outlaw on the holding lane (src/combat/outlaw.ts) is a first hostile encounter. Losing means robbery scaled by the preset, and you come to at the trailhead. Winning recovers what he took and earns a bounty and a rumour. Escape and paying are the other answers. Still open: capture and ransom, fines, and a model of his own (he reuses Brand's raider).
5. **More interiors** for ordinary homes (RAVNHAVN_LAYOUT.md).
6. **Hardware checks still listed in AI_HANDOFF.md:** boarding at the pier, audio on speakers, and GPU timings.
