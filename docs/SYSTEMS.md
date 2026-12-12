# Simulation and data systems

Foundation modules built by Claude in parallel with Codex's M1 stack (PRs #2–#5). They are pure TypeScript with no rendering, input or asset dependencies, and nothing imports them yet. They touch no file that Codex's branches change, and their tests also pass on top of codex/m17-world-polish. Codex owns integration into the game; add a line to AI_HANDOFF.md when these are merged.

Numbers marked as proposals come from GAME_DESIGN.md or are estimates. They are not approved balance.

## World time — `src/simulation/calendar.ts`
- `WorldClock` holds game seconds since year 1, spring, day 1, 00:00, plus a time scale (0 pauses). Advance it from the fixed tick with real seconds. `skip()` jumps forward for sleep or time compression.
- Proposed: 48 real minutes per day, 30 days per season, 4 seasons, 120 days per year, new games start at 06:00 on spring day 1.
- `dateOf`, `secondsAt` and `formatDate` convert between seconds and calendar dates.
- `sunAt` gives a unit sun vector (+X east, +Y up, −Z north), elevation and a 0–1 daylight factor from a simple solar model at 61° N. The year starts at the spring equinox. Midsummer noon reaches 52° and midsummer midnight stays in twilight (−5.6°). Lighting can rotate the vector to match the map.

## Items — `src/items/`
- `ItemRegistry` holds frozen `ItemDefinition`s keyed by stable `namespace:name` IDs. Validation covers category, weight in kilograms, stack size, slot, layer, weapon family and variants.
- Slots from GAME_DESIGN.md: head, shoulders, torso, hands, legs, feet, cloak, belt, main and off hand, ranged, quiver and two accessories. Layers 0–3 let garments stack on one slot. Weapon families: sword, axe, two-handed axe, bow, shield, spear, seax, unarmed.
- `catalog.ts` is a proposed starter catalog with realistic weights and the `northbound-v1` rig. Values, stats and models are left out until approved.
- `Inventory` is slot-based for a grid UI. It merges and overflows stacks, reports what did not fit, takes all or nothing, and supports move, split and plain-data round trips. Items with condition or a cosmetic variant never merge with different ones.
- `Equipment` places items at `slot/layer` positions. Two-handed weapons clear the off hand, a shield clears a two-handed weapon, and ammunition equips as a whole stack. Equipping is atomic: if displaced items do not fit in the inventory, nothing changes. `mainHand()` exposes the weapon family for animation.

## Saves — `src/save/`
- `SaveFile` = summary (format, version, slot ID, label, saved time, play time, formatted game date) plus `SaveData`: calendar, player inventory, equipment, optional transform, and world deltas.
- `WorldDeltas` records changes to the deterministic base world by stable entity ID (`ravnhavn:tree/0042`). Values must be plain JSON; `null` means removed. Reverting a delta restores the base state.
- `parseSave` refuses foreign files and saves from newer versions, runs registered migrations one version at a time without mutating its input, and checks structure. `restoreSave` rebuilds live objects and rejects unknown items. When `SaveData` changes, bump `CURRENT_VERSION` and add a migration keyed by the old version.
- `IndexedDbSaveStore` (database `northbound`, store `saves`) validates before writing, lists newest first, and lists unreadable saves with an error instead of failing. `MemorySaveStore` serves tests and browsers without storage. `encodeSave`/`decodeSave` support export and import as JSON files. `requestPersistentStorage()` asks the browser not to evict saves.

## Tests
`tests/calendar.test.ts`, `items.test.ts` and `save.test.ts` run under `npm test`. `tests/save.spec.ts` bundles `tests/save-harness.ts` with Vite's esbuild and checks IndexedDB persistence across a reload in Chromium.

## Not done
No UI, no wiring into the game loop or lighting, no economy values, and no autosave policy. These need Codex's stack merged first.
