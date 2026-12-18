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

## Economy (`src/economy/`)
Added later by Claude (owner request, 2026-12-18, M7 groundwork). It is wired into the game.
- `market.ts` is pure. Each `TraderDefinition` lists goods with a local value, a normal stock (`target`), a starting stock, a daily `restock` toward the target, `buys`/`sells` and an optional cap (default 3 × target). `scarcity` is √(target/stock), clamped to 0.6–1.8. The trader pays 0.8 × value × scarcity and asks 1.2 × value × scarcity, recomputed for each unit, so bulk sales fetch less. A finite purse limits payouts and refills at `purseRate` per game day. `settle` brings stock and purse forward from the world clock lazily, so no tick is needed.
- `traders.ts` defines the Ravnhavn traders: Asmund (cod, barley, dried fish, salt, stew, seed), Ottar (wants salt; sells dried fish and lines), Torstein (wants timber; sells iron), Eirik (wants boards, timber and iron) and Ketil (sells arrows). Every number is PROPOSED balance. The values leave small profitable routes while stocks are unbalanced (salt to Ottar, iron to Eirik, boards rather than timber).
- `trade.ts` applies trades to the bag all or nothing and stores each trader as a world delta (`ravnhavn:market/<name>`: at, purse, stock). The save format did not change. Asmund's old stew pot (`ravnhavn:market/barley-stew`) carries over into his stock and is then removed.
- `ui/trade.ts` (+ `trade.css`) is the panel. It opens from a conversation topic with the `trade` effect (event `northbound:trade`).

## Quests — `src/npc/quests.ts`, `src/npc/missing-boat.ts`
Authored quests are data: stages with journal notes, and steps tied to a resident's dialogue topic or to a place (K). A step is open in its stages, needs some clues and lacks others, and may have a date condition. Taking it may refuse (for example, not enough silver), run effects, learn clues and move to a stage. The stage is a world delta, clues are standing flags (`missing-boat:burner`), and the standing quest state follows (active, then done). `questBook` gives `offers` (hides quest topics with no open step), `reply`, `placePrompt`, `placeWork` and `notes`. Main's talk chain and offers predicate use it. The ferry's K at East Landing asks `placePrompt` for the reeve: delivery, then story, then freight acceptance, then trade. "The new boat" (from day 2) runs search → cross → found → returning → done. Ulf's clue and Torstein's name let the player name the thief and get the boat back free; otherwise the reeve wants 10 silver, which Eirik repays with his 15 reward. Eirik +12 and Ottar +6 friendship.

## Improvements — `src/economy/improvements.ts`
A silver sink. Each improvement is a dialogue topic with its maker, offered until bought (the gift until given that season), and priced in the prompt through `improvementPrompt`. Iron hooks (Torstein, 25): bite +0.8 s, rest ×0.85. Plough share (Torstein, 30 + 2 iron, needs the smallholding): +2 barley a harvest. Salt barrel (Asmund, 20): cod keeps +2 days. Own boat (Eirik, 120 + 10 boards, after "The new boat"): rest ×0.6. Gift to the hall (Hallvard, 50, once a season): +4 friendship with everyone. Owned ids live in `ravnhavn:player/improvements`. The journal lists owned improvements and, under ideas, any you can afford. All PROPOSED.

## Rumours — `src/npc/rumours.ts`
`tell(game, kind, origin)` starts a rumour: `boat` (+2, the quest's end), `helped` (+1, a delivered need), `let-down` (−2, a missed need) or `rude` (−2, "Mind your own business" to Ulf). It reaches the origin's household and workmates after 12 game hours and, for kinds with reach 2, everyone else after 24. Small kindnesses (`helped`) stay close. `spread` runs every two seconds of play and applies each hearer's friendship change once. The 12 newest rumours are kept in `ravnhavn:village/rumours`. Every conversation ends with a "What is the talk in the village?" topic, shown only when the resident has heard someone else's news. All values are PROPOSED.

## The village at work — `src/economy/village.ts`
Each store heads each day toward `target × supplyLevel(trader, item, day)`, not just back to its target. The level comes from the day's weather pattern (PROPOSED factors). Cod landed at Asmund and East Landing: fair 1.3, storm 0.25. Fish dried at Ottar's, Asmund's and the harbour: wet 0.8. Timber felled at Gunnar's and Torstein's: storm 0.5. Boards and timber Eirik builds with: fair 0.8, storm 1.25, because in dry weather he uses them and wants more. `settle` takes the level and integrates a day at a time over at most the last 30 days. With no level it is the old closed form, which the balance simulator still uses. Prices still measure scarcity against the plain target, so a short store pays more. `marketNews` gives the trader's line about it in the trade panel. `shortageOn` makes Asmund certainly ask for cod on a gale day and the day after, and Torstein for timber on a gale day (requests.ts `needOn`).

## Curing and spoilage — `src/economy/curing.ts`
Fresh cod spoils after `spoilDays` game days, set by the economy preset: 3 on normal, 2 on hard, never on easy. A catch log in world deltas (`ravnhavn:player/catch`, [day, count]) follows the cod held in the bag and the chest every two seconds of play. New cod counts from today, and cod that leaves is taken from the oldest first, so spoilage takes the oldest. Spoiled cod leaves the bag first, then the chest. Ottar's racks (`ravnhavn:pier/ottar-racks`, [hung at, count, salted] batches, 30 cod at most) take all fresh cod through the "Could I hang cod on your racks?" topic. Salt covers 10 cod a sack. A batch is dry after 8 three-hour watches without rain or snow (4 salted), counting only watches that begin after it was hung. "Is my fish dry?" returns the dry batches as dried fish, and Ottar keeps one in six. All values are PROPOSED.

## Weather — `src/simulation/weather.ts`
A pure function of the world clock, so it needs no save state. Each game day draws a pattern (fair, mist, changeable, wet, storm) from proposed seasonal odds. A day repeats yesterday's pattern 30% of the time, but never a storm, and day 0 is always fair. Each pattern names one of the renderer's skies (src/world/climate.ts) for each three-hour watch, shifted 0–2 watches by day. In winter, rain is snow; on high ground the renderer also shows snow (`skyAbove`). `weatherAt` gives the sky, wind, wet and gale. The rendered sky in Auto mode follows it, while the View selector still overrides only the picture. Effects (proposed): in a gale the ferry finishes a crossing under way and then waits at its berth (`galeSchedule`), and nobody may board the ferry, Ottar's skiff or the sailboat. Casting is refused at sea. Bites come at 0.75× the wait in rain or snow and 0.9× under cloud or mist. Ottar's "Will the weather hold?" reads the forecast, and the journal shows the sky now and tomorrow's outlook.

## Tests
`tests/calendar.test.ts`, `items.test.ts`, `save.test.ts` and `economy.test.ts` run under `npm test`. `tests/save.spec.ts` bundles `tests/save-harness.ts` with Vite's esbuild and checks IndexedDB persistence across a reload in Chromium.

## Not done
The foundation modules above have since been wired in. Economy values are proposals.
