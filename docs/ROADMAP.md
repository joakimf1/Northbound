# Roadmap — The First Fjord

Status 2026-12-24, checked against main (5214b25, PR #136). M0 to M7 are built at a first pass; none of them is closed, because no one has recorded a play-through on real hardware. docs/AI_HANDOFF.md says what was done last and what is under way, and docs/FIRST_PLAYABLE_AUDIT.md holds the evidence. **The order of what is left is the owner's to choose.**

| Milestone | Goal | In the game | Left of the goal |
|---|---|---|---|
| M0 Foundation | TypeScript, Vite, Three.js, modular loop, physics boundary, asset loader, debug and performance tools, tests, CI, deployment | All of it. Tests and a build on every push, 44 browser tests in four parts | — |
| M1 Character | Rigged humanoid, third-person camera, walk, jog, sprint, jump, auto-run, blending, collision, slopes and stairs, sockets, a character lab | All of it, and creation with face, hair, beard, clothes and cloak, sneaking, crawling, climbing, wading and resting | Camera feel on real hardware |
| M2 World | One height source, fjord, shore, mountains, forest, streams, paths, light, day and night, streaming, levels of detail, about 2 × 2 km | 4 × 4 km of ground in streamed tiles, seasons, weather, winter ice in one bight | Frame times on a real GPU |
| M3 Ravnhavn | Harbour settlement with 10–15 buildings, key interiors, farms, smithy, hall, market, shipyard; room for 25–35 buildings | Eleven buildings, the market and the boatyard. The longhouse, the smithy and the smallholding’s cabin can be entered | Interiors for ordinary homes, a bank on the farm lane that can be walked, growth past eleven |
| M4 Equipment and combat | Inventory, visible clothing and armour, sword, axe, bow, shield, clips per weapon, hits, an opponent, defeat | All of it, and seax, Dane axe, spears, guards and parries, throws, strings of strokes. Opponents: Brand, the outlaw, road raiders, wolves, a bear and the barrow's warden. Defeat costs silver or a ransom, never life | Fines and other defeats that depend on who won |
| M5 Living village | 5–10 named residents with home and work, later 20–50; trade, relationships, work animation | Ten residents in Ravnhavn and 21 named people along the roads, homes, beds, evenings in the hall, friendship, rumours, market days, the Thing | People who move in, or go where no walk was written for them |
| M6 Seafaring | Rowing boat, small sailing boat, boarding, navigation, fishing, passage with others | All of it, and the East Landing ferry with freight, ice fishing, a trading knarr that sails out of sight | Larger ships to sail oneself |
| M7 First adventure | Authored and changing jobs, saves, map, settings, progress, a loop that holds together | Story and village quests, daily requests, freight, road jobs, hunting, property up to a longhouse and the hersir's oath, four skills, export of saves | Playing it for hours and balancing after that |

Of what was planned for later:

- **Built:** ownership of land, boats and shares, hunting with several species, seasons, trade between regions (Vikstrand, Ironwood, East Landing and 18 stops on the roads), touch controls for phones.
- **Not begun:** workshops and making goods beyond drying, smoking and tanning, felling and regrowth of trees, companions and forces, diplomacy, crime and fines, free building, ships larger than the sailing boat under the player's own hand, and co-op.

docs/GAME_DESIGN.md has the direction for all of these.

## First playable acceptance

Browser launch, stable camera and movement with no obvious sliding, interchangeable temporary avatar, fjord and traversable terrain, coherent village and key interiors, NPC schedules, visible equipment swapping, inventory/map/settings, save/load, verified browser smoke tests. Do not call it finished until checked.

docs/FIRST_PLAYABLE_AUDIT.md goes through the list. Two things stand between it and "finished": a person at real hardware, and the gaps named there.
