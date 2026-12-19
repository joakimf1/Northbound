# Splitting main.ts: a proposal

Status: **PROPOSED**. Nothing here is approved. Step 0 has been done, because it only moved Claude's own dialogue wiring. Every other step waits for the owner and for Codex, who owns rendering and most of the frame loop.

## Where it stands

`src/main.ts` is 1,269 lines with 103 imports. Nearly all of it is one `async function start()`. Every system is a closure over shared locals: `game`, `motor`, `outside`, `meshy`, `blade`, `bow`, `menu`, `talking`, the panels and more. That makes adding a feature quick. It has four costs:

1. **Merge conflicts.** Each feature PR touches main.ts. Codex's open PRs #85 and #89 both touch it, and so does Claude's PR #90. The hunks are small, but they sit in the same few regions: the imports, the hash starts and the frame loop.
2. **The "is anything open?" test is copied seven times.** A new panel must be added to `canPause`, the map, the boat controls, the fixed-tick `held` test, the attack gate and more. The copies are at lines 308, 626, 676, 695, 735, 931 and 945, and they already differ slightly.
3. **The fixed tick and the render frame are mixed.** `clock.advance(dt, step => …)` (lines 726–800) runs simulation: the calendar, physics, play time, saving, spoilage, rumours, boats and the motor. Everything after it (about lines 800–1259) is per-frame rendering, animation, combat input and camera work. Read on its own, it is hard to tell which code runs at a fixed rate.
4. **Untestable glue.** The order in which a save is restored (`continueGame`: the load, then sailing, the ferry, the skiff, the blade and the outside reset) only runs in a browser. The dialogue chains were in the same state before step 0.

## Target shape

`main.ts` becomes a short composition root (about 200 lines). It creates the renderer and the game, then calls the modules below in order and starts the loop. Each module receives what it needs as arguments and returns a small handle. No module imports `main.ts`.

| Module | Holds | Pure? | Suggested owner |
|---|---|---|---|
| `src/npc/topics.ts` | The dialogue respond, prompt and offers chains | yes | Claude, **done** |
| `src/ui/panels.ts` | A registry of modal panels: `register(panel)`, `anyOpen(except?)`, `blocksPlay()` | DOM-free | Claude |
| `src/simulation/play-tick.ts` | Per-step game time: play seconds, autosave tick, the 2 s spoil and rumour beat | yes | Claude |
| `src/boot/hash-starts.ts` | `#market`, `#sailboat`, `#yard` and the rest; today lines 435–495 | mostly | either |
| `src/boot/saving.ts` | Store choice, `Saver`, the capture lambda, and `continueGame` restore order as a function with tests | mostly | Claude |
| `src/combat/wiring.ts` | Blade, strike, guard, bow, impact, hit-stop, sweep hits, dummy, and the bouts with Brand and the outlaw | no | Claude, who wrote the sparring wiring; Codex agrees |
| `src/boot/loaders.ts` | Background loads: longhouse, residents, animals, archery and the sparring partner | no | Codex |
| `src/boot/frame.ts` | The per-frame half of the loop: animation, cloth, shadows, camera, residents' clearance | no | Codex |

## Steps

Each step is one PR with no behaviour change. Each runs the typecheck, unit tests, build and the full Playwright suite, and touches nothing outside its rows. Do one step at a time and rebase open PRs between them.

0. **Dialogue chains → `src/npc/topics.ts`.** Done on `claude/happy-maxwell-dldu4m`. main.ts is 26 lines shorter and imports 15 fewer names. The save fuzz test now runs the same chains the game uses.
1. **Panel registry.** Each panel (`talking`, `belongings`, `menu`, `map`, `holding`, `trading`, `notebook`) registers once. The seven predicates become `panels.anyOpen()`, or `panels.anyOpen('map')` where one panel may stay open. Risk: low. A unit test lists every registered panel, so a new panel cannot be forgotten.
2. **Play tick.** Move the `else { game.playSeconds += step; saver.tick(step); … }` block into `playTick(game, step, { saver, say, refresh })`, with unit tests for the 2 s beat.
3. **Hash starts.** Move them into a table of `{ hash, run }`. Small and mechanical.
4. **Saving and restore order.** `restoreInto(game, file, parts)` returns the outside pose to reset to. A unit test drives it with fake boats, which locks down the order bugs already fixed (the ferry restored only when not sailing, the skiff only when not aboard).
5. **Combat wiring.** For Claude, with Codex's agreement. It is the largest step, because blade, strike, bow and the foes share `aimAt`, `hitStop` and the sweep log. The per-foe part already sits in two helpers in main.ts: `duel` (the bout and the axe sweep) and `aftermath` (sounds, flinches and remarks). Brand and the outlaw both use them.
6. **Loaders and frame.** For Codex. These are rendering-heavy, and Codex has first priority on graphics.

Steps 1–4 shrink main.ts by about 250 lines and remove the most common conflict sites. Steps 5–6 matter less for conflicts and touch Codex's work, so they should wait until #85–#89 are merged.

## Rules while it happens

- No step changes saves, entity IDs, URLs or test hooks such as `northbound:trade`.
- Modules take plain arguments (game, store, panels, callbacks), not a global context object. A context bag would bring back the coupling this split removes.
- If a step conflicts with an open Codex PR, the Codex PR merges first and the step rebases.
