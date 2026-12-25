# Oaths of the Drowned Halls

These changes build on the two shafts, farm clues and first audiences from [the Drowned Halls](../hidden-vales/README.md). The first encounters keep their old schedule. The new challenges are optional and never lock a way out.

## The stone troll

Start New Game at `#stone-duel` with a sword equipped. Press X to draw. When the challenge prompt appears, press N. Keep the blade sheathed to hear his story. If you have already heard it, come back between 19:00 and 21:00 to challenge him.

The troll stands his ground beside the pool. Watch which hand he draws back. His wide sweep comes first. Both arms overhead mean a slower hammer blow that you can sidestep. The return stroke with the other hand comes sooner. Each attack commits to one direction. You can roll, step out of reach, turn a guard toward the strike or time a parry. Strike during recovery for an extra wound.

- Nine wounds make him yield. Press N at his ledge for 47 silver. You can come back for it later if your pack is full.
- Three unguarded blows leave you at the eastern ladder four hours later with your belongings.
- Back away six metres to leave the fight. A bout restarts after retreat or reloading. Victory and collection are separate saved events.

![The troll raises both arms before the hammer blow](hammer.jpg)

<details>
<summary>Compare the two one-handed attacks</summary>

![The troll winds up for the opening sweep](wind.jpg)
![The return stroke starts on the opposite side](backhand.jpg)

</details>

## Huldra

These earlier frames show the first version of the grove. See the [current character and her turn](../huldra/README.md).

At `#view-huldra`, watch the lights between the trees. Run at her or draw a weapon and she slips away. Put it away, step clear of the lights and stand still for just over three seconds. Walk softly to hear her. Watch where the lights drift.

![Huldra appears with the lights at dawn](lights.jpg)
![The lights drift away when the player equips a bow](vanish.jpg)

## The two locks

Look along the southwest and northeast walls for three carved stones and a banded coffer. Read its inscription with N or consult the journal. Touch the stones in the order suggested by the verse. A lit rune holds its place across saves. A mistake extinguishes only that row. The lid lifts when all three are lit. The treasure remains until there is room for it. Try `#fox-lock`, `#whale-lock` and `#view-coffer`.

<details>
<summary>Solutions and rewards</summary>

- Fox Howe uses Thorn, Ice, Sun. Wear Foxfire to see Huldra at every dawn from 05:00 to 07:00.
- Whale Howe uses Ice, Sun, Thorn. Wear Whalebone to meet the drowned draug every midnight from 00:00 to 02:00.

The rings fit either accessory slot. Later visits give a clue without duplicating the first gift.

</details>

![One of three stones lit in Fox Howe](lit.jpg)
![The banded coffer at the end of the row](coffer.jpg)

## Implementation

The troll uses the existing raider chief skeleton. A continuous granite face with recessed eyes, folds and weathering follows the head joint. The new unarmed poses layer joint targets, torso turns and planted feet over its breathing clip. The three strikes share their timing with the combat simulation. The rings reuse the existing inventory band with amber and blue silver finishes. The stones use a continuous mesh with worn edges, mineral grain, a recessed carving and interwoven copper strands. The coffers use curved timber lids, riveted bindings and metal pulls. No new external art or libraries are needed.

These frames were captured at 900 × 540 in Chromium with SwiftShader, the Low graphics preset and effects off. Only the captured frames were drawn. These are visual checks, not a frame rate measurement.
