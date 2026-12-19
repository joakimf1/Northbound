# The first day in Ravnhavn

The owner, 2026-12-19: "Jeg får veldig lite info når jeg starter spillet. Ikke noe info om quest, hvem jeg skal snakke med, forhistorie etc… veldig vanskelig for en nybegynner å forstå sammenhengen". The owner approved the premise: you arrive by boat with a letter to Hallvard.

## Premise
You come north on a trader's boat with a sealed letter from your kinsman Ragnar to Hallvard, the chieftain. Ragnar writes that you are honest, stubborn and in want of land. Ravnhavn owes you nothing yet. Find Hallvard, earn your keep, make a home. After that the game is open: the long road (docs/LONG_TERM.md), the missing boat, trade, the hunt.

## The arrival card (src/ui/arrival.ts)
A plain New Game, with no test or review hash in the address, starts on the pier looking up at the village. The card tells the premise in two short paragraphs and lists the seven keys a newcomer needs. **Step ashore** (or Enter) starts the guide. **I know Ravnhavn: no guide** skips it: the letter goes and Hallvard gives land as before. Esc does nothing while the card is open. Hash starts (`#market` and the rest) never show the card, so tests and review views are unchanged.

## Five steps (src/npc/first-day.ts)
| # | Step | Teaches | Done when |
|---|---|---|---|
| 1 | Ask Ulf where to find Hallvard | F to talk | Ulf's new topic, or the letter given |
| 2 | Give Ragnar's letter to Hallvard | finding someone by the compass | Hallvard's new topic takes the letter (+5 friendship) |
| 3 | Carry Sigrid's barley to Asmund | a job, the market | the existing barley delivery is done |
| 4 | Catch a cod and sell it to Asmund | the skiff, fishing, trade | fishing and trade experience above zero |
| 5 | Earn your home from Hallvard | the smallholding | the smallholding is yours |

- Every step is read from state the game already keeps, so steps can be done in any order and a step done early is skipped.
- One thing is held back while the guide runs: Hallvard gives the smallholding only after steps 3 and 4. Asked earlier, he says what is still to do. A lost letter does not lock the land away.
- Step 4 asks Ottar for a line only if the bag has none; a new game carries a starter line.

## On screen
- **Objective line** under the compass (src/ui/objective.ts): "1 of 5" and what to do. It hides in panels, on the course, with the interface hidden (U) and when Settings → Objective line is Off.
- **Compass**: a red quest marker on the person to see, following them live, or the cod grounds.
- **Toasts**: "Done: … Next: …" as each step completes, and "Ravnhavn is your home now. The journal (L) has ideas for what to do next." at the end.
- **Journal (L)**: a **Now** section above everything on hand while the guide runs, and under **People** where each person you have met is usually found.

## State and saves
- World delta `ravnhavn:guide/first-day`: `on`, `skipped` or `done`. Absent in old saves and hash starts: no guide.
- Standing flags `first-day:asked-ulf` and `first-day:letter`; the item `northbound:letter-to-hallvard`.
- No save format change.

## Not done
- Backgrounds at New Game (fisher, hunter, warrior, trader, wanderer) from docs/GAME_DESIGN.md: on the owner's night list.
- First-time tips (night, winter, full bag, wolves): next on the night list.
- The key names in the step text are the defaults (F, W A S D); rebound keys are not reflected yet.
