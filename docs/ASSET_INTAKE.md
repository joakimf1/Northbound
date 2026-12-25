# Asset intake log

Findings from checking generated assets before they enter the game. Assets are committed only once their license is recorded (see ASSET_PIPELINE.md).

## Meshy traveller, male — 2026-12-12 (candidate player model)

Source: Meshy Text → AI image → Image to 3D, remeshed to 25,000 triangles, auto-rigged as humanoid, 15 library animations. Prompt in the Claude project doc `meshy-character-prompts.md`. **License:** generated on the owner's Meshy Premium plan (2026-12-12). Meshy's paid plans give the user full ownership of generated assets with commercial use, provided they are not published to the Meshy Community and source materials infringe no one's copyright (meshy.ai pricing and help pages, checked 2026-12-12). The source image was generated inside Meshy.

### Geometry and rig
- One skinned mesh, 25,000 triangles, 23,877 vertices, one PBR material (base colour, metal/roughness, normal).
- Height 1.80 m, Y up, metres in the mesh; the armature node carries a 0.01 scale (bones in centimetres). Feet rest at y = 0; hips at 0.835 m.
- **Faces +Z.** The game's convention is −Z (ARCHITECTURE.md), so the adapter must rotate the model 180° about Y.
- Mixamo-style skeleton, 24 joints: `mixamorig:Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Head`, `HeadTop_End`, `headfront`, left/right `Shoulder`, `Arm`, `ForeArm`, `Hand`, `UpLeg`, `Leg`, `Foot`, `ToeBase`. Mixamo clips should retarget directly.
- The source has no finger bones. The traveller got fingers on 2026-12-24, see "Hands".
- Sockets to define on this rig: right/left hand (`mixamorig:RightHand`/`LeftHand`), hip and back (`mixamorig:Hips`/`Spine2`).

### Animations (15 clips)
Natural ground speed estimated in Blender from the stance foot (approximate):

| Clip | Length | Root motion | Ground speed | Use |
| --- | --- | --- | --- | --- |
| Idle | 4.0 s | in place | – | idle |
| Idle_5 | 1.8 s | in place | – | idle variant |
| Walking | 1.03 s | in place | ≈1.25 m/s | walk (game 1.55 m/s → play ≈1.24×) |
| Running | 0.63 s | in place | ≈4.4 m/s | jog (game 3.35 m/s → ≈0.77×) or sprint |
| Lean_Forward_Sprint_inplace | 0.57 s | in place | ≈3.6 m/s (few samples) | sprint candidate; check visually |
| Walk_Backward_inplace | 0.87 s | in place | ≈1.0 m/s | backward |
| strafe_right | 2.97 s | moves 2.7 m right, 0.9 m back | – | strafe right; strip root XZ |
| strafe_left__right_walk | 2.97 s | moves 2.0 m right, 0.75 m back | – | **not a left strafe**; get a real one or mirror strafe_right |
| Walk_Turn_Left / Right | 2.0 / 2.2 s | walking turn with root motion | – | turns while walking, not in place |
| Jump_Run_inplace | 2.0 s | in place, hips rise 0.35 m | – | running jump; split into start/air/land |
| Right_Hand_Sword_Slash, Weapon_Combo_1, Sword_Judgment, Shield_Push_Left | 1.5–4.3 s | some forward root motion | – | M4 combat references |

Play rate should be game speed ÷ clip ground speed to avoid foot sliding. Root translation on X/Z must be removed or consumed by the motor; the capsule owns movement.

### Size
- As exported: 51.3 MB, mostly two 4096² PNG textures (≈23 and 21 MB). Uncompressed on the GPU that is roughly 64 MB per 4096² texture before mipmaps — too heavy for one character.
- Resized to 2048² and converted to WebP (quality 88) with `@gltf-transform/cli` (`resize`, then `webp`): **6.2 MB**. Loads in three.js r180 with all 15 clips, height 1.80 m, textures intact (checked in Chromium with software WebGL). KTX2/Basis would cut GPU memory further once a toktx build is available.
- Suggested budgets: player 2048² textures; NPCs 1024²–2048² and 10,000–15,000 triangles.

### Derived clips (tools/derive_meshy_clips.py)
Committed as `public/assets/characters/meshy-traveller-male.glb` (3.7 MB, 2048² WebP, 18 clips, height 1.80 m, checked in three.js r180).
- `Strafe_Right`: the original right strafe made in place by removing the linear horizontal drift from the whole skeleton (the sway stays).
- `Strafe_Left`: `Strafe_Right` mirrored across the character's left–right axis with left and right bones swapped. The rest pose is symmetric under this mirror (rotation difference ≤ 0.016). Checked: stance feet move the opposite way to the right strafe, legs stay attached.
- `Jump_Start` (frames 5→0 of the running jump, reversed: crouch, then extend), `Jump_Air` (held airborne pose), `Jump_Land` (frames 0–12: touch down, absorb, recover). These are approximations from a running jump; a standing jump from the Meshy library would look better. In place: the motor supplies the height, and the airborne pose's feet sit about 0.1 m below the root, so start lifting the body by the end of `Jump_Start`.
- Removed: `strafe_left__right_walk` (mislabeled, moved right) and the drifting `strafe_right`.

### Measured gait (tools/analyze-gait.mjs, 2026-12-12)
Median foot speed over the middle of each stance, sampled in three.js. These drive src/character/locomotion.ts.

| Clip | Loop | Ground speed | Metres per loop | Left strike |
| --- | --- | --- | --- | --- |
| Walking | 1.00 s | 1.23 m/s | 1.23 | 0.30 |
| Running | 0.63 s | 4.2 m/s | 2.64 | 0.30 |
| Walk_Backward_inplace | 0.83 s | 1.08 m/s | 0.90 | ≈0.12 |
| Strafe_Left / Right | 2.96 s (two cycles) | 0.99 m/s | 2.93 | ≈0.22 per cycle |
| Lean_Forward_Sprint_inplace | 0.54 s | 3.3 m/s | 1.79 | ≈0.42 |

Walking and Running strike on the same phase, so they blend without crossing feet. The sprint clip's stride is short; at the game's 5.6 m/s it would need 2.7 cycles per second, so sprint uses Running plus a procedural forward lean. NPC Walking (retargeted): 1.17 m per loop for most, 0.99 m for the farmer woman.

### Still missing (Meshy library requests)
Highest value first: turn in place 90° left and right (standing), fall loop, standing jump (start, air, land), hard landing, jog strafe left/right and jog backward (combat stance, M4), a long-stride sprint, walk start and stop. The game currently covers these with a sidestep shuffle for turns, the jump's air pose for falling and a procedural settle step on stopping.

### Integration steps (done by Claude in PR #13 unless noted)
1. Done: the optimized GLB is committed at public/assets/characters/meshy-traveller-male.glb. Add it to the model manifest with attribution "Meshy (Premium plan, owner-generated 2026-12-12)".
2. Add a `meshy-humanoid-v1` rig adapter: 180° Y rotation, bone mapping to the motor's needs, sockets above.
3. Drive Idle / Walking / Running / sprint / backward / strafe from gait and measured speed, with play rate matched to ground speed and root XZ removed.
4. Keep the procedural traveller as fallback until foot contact is verified at 30, 60 and uncapped fps.

## Meshy NPCs, first nine — 2026-12-12

Generated by the owner on the Meshy Premium plan (full ownership, commercial use), from the prompts in the Claude project doc `meshy-character-prompts.md`. Committed as `public/assets/characters/npc-*.glb`: 1024² WebP textures, 2.0–3.5 MB each, 10,000–15,600 triangles, the same 24-joint Mixamo-style rig as the traveller, all facing +Z with feet at y = 0. Not used by the game yet (NPCs arrive in M5).

| File | Height | Own clips | Shared clips |
| --- | --- | --- | --- |
| npc-chieftain | 1.90 m | Walking, Running, Sitting_Talk | base pack |
| npc-guard | 1.83 m | Walking, Running | base pack, Sword_Slash, Shield_Push, Weapon_Combo |
| npc-smith | 1.80 m | Walking, Running, Hammer, Wipe_Brow, Idle_Alt, Walk_Alt, Talk, Sit_Doze | base pack |
| npc-shipwright | 1.75 m | Walking, Running, Hammer, Sit_Down, Kneel | base pack, Wipe_Brow |
| npc-fisherman | 1.75 m | Walking, Running, Talk_Argue | base pack, Wipe_Brow |
| npc-hunter | 1.87 m | Walking, Running | base pack |
| npc-merchant | 1.83 m | Walking, Running | base pack |
| npc-farmer-woman | 1.63 m | Walking, Running | base pack, Wipe_Brow |
| npc-wise-woman | 1.60 m | Walking, Running | base pack |

Base pack on every NPC: Idle (from the traveller), Talk, Sit_Doze (smith), Talk_Argue (fisherman), Sit_Down, Kneel (shipwright), Sitting_Talk (chieftain). Sit_Down ends seated and can play backwards to stand up; the sitting clips need a seat at hip height. Still missing everywhere: Wave and the role work clips (digging, rope, nets, bellows), plus the female traveller and the deckhand.

### Sharing clips between characters (tools/retarget-clips.mjs)
Each Meshy rig has slightly different rest orientations (mean 6–14°, up to 60° on toes), so copying rotations directly bends limbs. The tool keeps each bone's armature-space rotation relative to its own rest pose, scales hip translation by rest hip height, and leaves other translations at the target's rest values. Compared with Meshy's own retargeted Walking on all nine NPCs, the mean bone difference is 3–5° (wise woman 9°), against 4–11° for a direct copy, and the worst bone drops from up to 60° to 11–38°. Visual checks in three.js r180 (walk side by side with Meshy's own, idle, talk, sit down, sitting) showed feet on the ground and no broken limbs. Recipe per NPC:

```sh
node tools/retarget-clips.mjs npc.glb tmp.glb traveller.glb:Idle smith.glb:Stand_and_Chat=Talk,... drop:Stand_and_Chat,...
npx @gltf-transform/cli resize tmp.glb tmp2.glb --width 1024 --height 1024
npx @gltf-transform/cli webp tmp2.glb npc-name.glb --quality 85
```

A new NPC therefore only needs rigging in Meshy (free); shared clips come from the existing files, and only new kinds of motion need downloading once.

## Residents in the game

The NPC files load at run time through src/character/residents.ts from src/world/roster.ts. The portable build leaves them as separate files (dist/assets/characters/), fetched by relative path; publish them next to Northbound.html when sharing the portable build. Opened as a bare file:// page the game runs without them.

Walking residents stroll at 95% of their Walking clip's natural pace, from each NPC's measured `walkCycle` (metres per Walking loop, tools/analyze-gait.mjs): chieftain 1.18, wise woman 0.96, guard 1.17, smith 1.25, shipwright 1.16, fisherman 1.17, merchant 1.16, farmer 0.99, hunter 1.17, labourer (peasant) 1.44. The bench and bucket are TEMPORARY blockouts (the smith and shipwright work at the forge and boatyard from waterfront.ts) (src/world/props.ts, `userData.temporary`), sized by `furnitureSize` in roster.ts, which also sizes their colliders.

Clips that would make the residents read better (Meshy library requests, in priority order): sit down and stand up from a bench (so seated residents can come and go); a seated idle without talking; a hammer-on-anvil loop at anvil height (the current Hammer swings at waist height into the air); a look-around or shift-weight idle variant for each NPC; a listening idle with small nods for conversations; a short wave or nod greeting for when the player comes close; carrying a sack or log while walking (labourer); a crouched work loop for the shipwright at the trestle.

## Second batch: raider, peasant, armory, roundhouse — 2026-12-12

Optimized with the new `tools/optimize-asset.mjs`: textures resized and stored as WebP, data pruned, meshes optionally simplified, scaled and grounded. `meshoptimizer` 0.22.0 and `sharp` 0.35.6 are now pinned devDependencies; before this they were only transitive. Nothing is placed in the game yet.

**License.** The peasant was generated and rigged by the owner on the Meshy Premium plan (2026-12-12). The raider, armory and roundhouse models come from the Meshy Community; the owner rigged and animated the raider. The owner confirmed on 2026-12-12 that their licenses allow use in Northbound. **To do:** record each creator's name, page link and license text here. If a license is CC BY, show the credit in the game.

| File | Source | Triangles | Size | Notes |
| --- | --- | --- | --- | --- |
| `characters/npc-peasant.glb` | Owner, Meshy Premium | 15,000 | 2.9 MB, 1024² WebP | 1.73 m. 52-joint Mixamo rig with thumb, index and middle finger bones. Clips: Walking, Running, Idle_02, Discuss_While_Moving (talks while walking), Hit_Reaction ×2, brawling (Punch_Combo, Elbow_Strike, Boxing_*). Candidate wandering villager (task 3). |
| `characters/npc-frostfang-raider.glb` | Meshy Community; rigged and animated by the owner | 15,809 | 2.8 MB, 1024² WebP | 1.90 m. Same 52-joint rig. The axe and shield are part of the mesh and cannot be removed. The auto-rigger skinned them to fingers, arms and even the thigh, so they stretched in attacks; `tools/rigid-weapons.mjs` rebinds them rigidly: the axe (723 vertices) to RightHand, and the shield with its handle and straps (2,280 vertices) to LeftHand. Checked in eight poses from Double_Combo_Attack, Left_Slash, Simple_Kick, Alert, Running and Head_Down_Charge: both stay rigid and whole, and the shoulder fur stays in place. Clips: Walking, Running, Idle_12, Alert, Left_Slash, Double_Combo_Attack, Simple_Kick, Male_Head_Down_Charge, Shrug. Candidate M4 opponent. |
| `props/viking-armory.glb` | Meshy Community | 7,141 | 0.9 MB | 0.95 × 0.63 m and 3 cm deep: a flat relief sheet of swords, axes, shields, spears, bows and a horn. Wall decoration only, e.g. in the smithy or hall. **Not** separate weapon models. |
| `buildings/viking-roundhouse.glb` | Meshy Community | 1,841,040 → 80,000 | 5.1 MB, 2048² WebP | Hall with dragon-head gables and a curved, hull-like roof. Scaled to 6 m high (14.8 × 10.1 m) and stood on y = 0. The scale is a proposal. The simplified mesh holds up from 20 m; check it close up. |

The original raider export without animation was not committed; the animated file has the same mesh.

**Rig note.** The 52-joint rig has finger bones that the traveller lacks, which M4 needs for weapon grips. Its 24 base joints use the same Mixamo names as `meshy-humanoid-v1`, so `tools/retarget-clips.mjs` should be able to move clips between the two. Not tested yet.

## Packed resident files (gltfpack) — 2026-12-12

The eleven `characters/npc-*.glb` files are packed with `tools/pack-characters.mjs` (gltfpack 1.3, a dev dependency): meshopt compression, quantized vertices (14-bit positions, 8-bit normals, 12-bit UVs), 16-bit rotations and 30 Hz animation, keeping node, material and extras names. Together 30.3 → 9.9 MB; clip names and lengths unchanged (checked), triangles unchanged. src/assets/models.ts registers three's MeshoptDecoder (plain JS with the WebAssembly inlined). Checked side by side in Chromium at the market and close up on Brand: no visible difference. Packing is lossy and the script skips packed files; **tools/retarget-clips.mjs reads unpacked files only**, so to add clips start from the unpacked file (the commit before the packing, or the owner's export), retarget, then pack again. The traveller (`meshy-traveller-male.glb`) is not packed, so clip work on the player stays direct.

## Hand axe and round shield (Blender, made from code) — 2026-12-12

`public/assets/items/hand-axe.glb` (43 KB, 692 triangles) and `round-shield.glb` (148 KB, 2,796 triangles) are built by `tools/axe_shield_model.py` (`python3 tools/axe_shield_model.py public/assets/items`, same Blender module as the seax; shared helpers in `tools/blender_kit.py`). Original work, no outside art. Rerun the script to change them.
- Hand axe (node `hand-axe`): 66 cm oval ash haft with a swelling at the butt, darker where the hand holds it; a bearded iron head with a short poll, thinning to a slightly convex honed edge. Grip at the origin, haft along +Y, edge toward −Z.
- Round shield (node `round-shield`): 84 cm, seven butted planks, slightly dished, painted in four whirling red and ochre segments worn through to the wood (512² colour and normal maps), rawhide rim, iron boss with four rivets, grip bar behind. On the Meshy rigs the left hand's +X points at the body, so the face looks along −X, 4 cm out and 12 cm along the fingers; checked in game from both sides.
- Both are loaded by src/items/item-assets.ts, fitted to the Meshy rigs in the catalog and inlined in the portable build; without the files the blockouts in gear.ts show. The axe is held, not sheathed: it has no draw clips or strike yet.

## Seax and sheath (Blender, made from code) — 2026-12-12

`public/assets/items/seax.glb` (283 KB, 6,762 triangles) is built by `tools/seax_model.py` with Blender 5.3.1 as a Python module (`pip install bpy==5.3.1`, then `python3 tools/seax_model.py public/assets/items/seax.glb`). Original work, no outside art. Rerun the script to change it; do not edit the GLB by hand.
- Knife (node `seax`): 30 cm broken-back blade with a fuller along the back, a ground edge bevel and a pattern-welded band (steel colour and roughness maps, metal). Wooden grip, 12.5 cm, with grain texture and normal map. Brass ferrule and cap.
- Sheath (node `seax_sheath`, with the empty `seax_seat`): folded leather that also covers the lower grip, as finds do, riveted along the edge side. Tooled border lines and a zigzag band (colour and normal maps). Brass mouth binding, chape and rivets, and two leather carrying bands.
- Frame: metres, grip at the origin, blade along +Y, edge toward −Z (src/character/sockets.ts). The sheath shares the knife's frame, so a sheathed knife sits on `seax_seat` with no offset.
- Textures are 512 × 128 (steel), 256 × 128 (wood) and 512 × 256 (leather), JPEG, made with numpy in the script.
- Loaded by src/items/item-assets.ts and inlined in the portable build. If the file is missing, src/items/seax-model.ts (the earlier code-built stand-in) is used.

## Seax draw, sheathe and fighting stance (Meshy text-to-motion) — 2026-12-12

The owner generated these on the 24-joint traveller and the 106-joint NPC rig. Added to `meshy-traveller-male.glb` with `tools/retarget-clips.mjs` (3.66 → 3.78 MB): `Seax_Draw` (from `draw`), `Seax_Sheathe` (from `sheate`) and `Fight_Idle` (from `Kampstilling`).
- Stroke timing measured from the right hand's path (src/character/draw.ts `seaxStrokes`). Draw: play 1.05–2.97 s at 1.45×, the hand closes on the grip at 1.78 s; the clip reaches twice, so playback starts at the second reach. Sheathe: 0–2.97 s at 1.6×, the hand lets go at 1.35 s.
- At the grip moment the arm is pulled onto the real grip with two-bone IK (meshy.ts `reach`). Measured hand error when the knife changes parent: 0.04–0.10 cm and 0.23–0.48°.
- Sheath holster: across the small of the back on `Hips`, level, edge up, grip toward the right hand. Grip socket for the seax family solved so that the blade points forward and up with the edge down in `Fight_Idle`.
- Review of the other uploads: usable later are block, both hit reactions, surrender, `stab3`, `losing` (ends face down) and `go_with_knife` (root drift). Rejected: the stand-alone fight idle, `stab`, `stab_2`, the side dodge and `unnvikelse2` (both dodges spin). The owner dropped the dodge.

## Seax stab and flinch (Meshy text-to-motion) — 2026-12-12

Added to `meshy-traveller-male.glb` with `tools/retarget-clips.mjs` from the 106-joint upload (3.78 → 3.84 MB): `Seax_Stab` (from `stab3`) and `Hit_React` (from `Hit_Reaction`, used when the player is struck).
Later added the same way (3.84 → 3.88 MB): `Block` (retargeted from the owner's combat-clip upload): the left forearm rises across the head between about 0.2 and 0.75 s, stays up until about 1.5 s and comes down. The game plays it on the upper body except the weapon arm, rises from 0.2 s at 1.6× and holds at 1.1 s while the guard is held (src/character/guard.ts `blockClip`).
- `Seax_Stab` is a lunge with a strong body twist: the point travels about a metre between 0.55 and 0.9 s, 47° left of the starting facing, and the hips step 0.6 m forward and come back. The game plays 0.15–2.45 s at 1.7× (about 1.35 s), counts hits from 0.56 to 1.2 s, locks movement until 1.7 s and turns the body 0.82 rad right during the lunge (eased in over 0.3–0.62 s and out over 1.5–2.3 s while the feet move), so the lunge goes where the player aims (src/character/strike.ts `seaxStab`).

## Training dummy (Blender, made from code) — 2026-12-12

`public/assets/props/training-dummy.glb` (187 KB, 2,988 triangles) is built by `tools/dummy_model.py` (same setup as the seax). An oak post with braces on crossed feet, a straw-bundle body bound with rope, a straw-wrapped crossbar and a sackcloth head. Textures: straw, oak and sackcloth (colour and normal maps, made with numpy). Node `dummy_swing` pivots 0.12 m above the ground; the game tilts it on a spring (src/world/dummy.ts). It stands on the course (T) and is inlined in the portable build.

## Sparring partner: raider clips — 2026-12-12

Added to `characters/npc-frostfang-raider.glb` with `tools/retarget-clips.mjs` from the owner's 106-joint upload (2.76 → 3.11 MB): `Block` (from `block_with_shield_or_underarm`), `Hit_React`, `Hit_React_2` (from `Hit_Reaction_1`), `Surrender` and `Fight_Idle` (from `Kampstilling`). Checked in three.js on the raider: the shield comes up in Block, he crouches behind it in Fight_Idle, both reactions recoil in place, and in Surrender he raises his arms (with the axe and shield, which are part of the mesh). He plays Brand, the sparring partner (src/character/sparring-partner.ts). His own `Left_Slash` is the attack: the axe crosses in front of him between about 0.66 and 0.9 s, so a touch counts in that window when the player is within 2.05 m and 66° of his facing (src/combat/sparring.ts `raiderTiming`). `Double_Combo_Attack` travels too far to use in place. After a bout he plays `Shrug` if he won.


## Hands — 2026-12-24

Every figure but two has hands with fifteen finger joints each, `mixamorigRightHandThumb1` to `…Pinky3`, added to its file by `tools/rig-hands.ts`. The generated figures had coarse hands with fingers grown together and no joints beyond the wrist. From the wrist on they have MakeHuman's hand instead, as large as their own, in the same place and in the skin or gloves they had. `npc-frostfang-raider.glb` (fists closed round an axe) and `npc-peasant.glb` (fingers of his own) are left as they were.

```sh
node tools/rig-hands.ts figure.glb out.glb
```

- Run it once, last of all the steps for a new figure. A figure that has finger joints already is left alone. `--mittens` is for hands modelled without fingers to lay the new ones on; only `npc-raider-chief.glb` needed it.
- `tools/hand-fit.ts` finds the wrist, the palm and the tips of the modelled hand and lays the pattern on them, both hands together; `tools/hand-mesh.ts` cuts the old hand off, joins the new one to the cuff and carries the colours over.
- The hand bones are turned so that they mean the same in every figure: +y from the wrist to the middle knuckle, +z out of the back of the hand, thumb at −x on a right hand and at +x on a left one. `userData.palm` on the hand and `long` and `thick` on each joint are the measures the fingers close by (`src/character/fingers.ts`).
- Look at both hands afterwards, empty and closed round something thin and something thick, from the thumb's side, the palm and the back. `tests/fingers.test.ts` measures every figure in `public/assets/characters` by itself.
- The pattern, `tools/hand-template.json`, is the right hand of **MakeHuman**'s base mesh with its default rig and weights: CC0 1.0, © Data Collection AB, Joel Palmius, Jonas Hauquier, https://github.com/makehumancommunity/makehuman (`makehuman/data/3dobjs/base.obj`, `makehuman/data/rigs/default.mhskel` and `default_weights.mhw`). Only the program's code is AGPL, and none of it is used. `tools/hand-template.mjs` makes it from those three files and refuses files that do not say CC0.

## Third batch: 31 unrigged Meshy models, reviewed 2026-12-22

Eleven are in the game: the outlaw, the three road raiders and the seven settlers (below). The rest are not committed. The names are Meshy's file names. The buildings and ships are in the release `mostly_buildings_and_other_stuff_1.zip`; the owner holds the originals of the rest. All uses below are proposals.

**License.** Meshy Community models. The owner confirmed on 2026-12-22 that they are free to use for anything.

**State.** One mesh and one PBR material each, no skeleton, no clips. 4,500 to 8 million triangles, 2048² to 8192² textures. Characters face +Z and are 0.95 or 1.9 units tall, so scale each to its height.

| Verdict | Models and proposed use |
| --- | --- |
| Use first | bandit_n (the outlaw), Bandit_L (leader of the road raiders), Patchwork_Wanderer and ninja_level_1 (road raiders), Arms_Outstretched_Artisan (Stein), The_Spearman_of_Ashwood (Haki; he carries no spear), Medieval_Peasant (Toke), The_Weathered_Matriarch (Bera), Ironclad_Matron (Liv), Full_body_character_reference (Vigdis; warm the skin), The_Weathered_Wanderer (new: a wandering storyteller), Dragonship_at_Dusk (an empty hull with an open deck, for the pier) |
| Adapt | one of the two monks (a traveller from the south), Medieval_Blacksmith_Workshop_Tools and Rustic_Medieval_Workshop_Props (split into single props), Rustic_Butcher_s_Stall (market day; replace the white trays), Viking_Armory (already in public/assets/props; split off shields), Ragged_Mantle and Viking_Woodsman_Attire (player clothing; the outfit has no head or hands), Blacksmith_Forge_Hut, Dragonroof_Longhall, Thatched_Log_Cabin and Realistic_Vikingstyle (new places, not replacements), Long_Ship (its crew is part of the mesh: far out on the fjord only), Dire_Wolf (a rare beast of folklore; needs a four-legged rig and calmer eyes) |
| Skip | Wasteland_Sun_Pilgrim (modern kit, hands fused in prayer), Peasant_Girl_with_Wooden_Bucket (painted light, doll-like face, bucket fused), Medieval_Armory_Stall (high medieval), Viking_Roundhouse (a version is already in public/assets/buildings, unused), Vikingstyle (near copy of Realistic_Vikingstyle) |

### In the game: the outlaw and the road raiders

| File | Source model | Triangles | Packed | Height | Holds |
| --- | --- | --- | --- | --- | --- |
| `characters/npc-outlaw.glb` | bandit_n | 19,105 | 2.18 MB | 1.80 m | hand axe, round shield |
| `characters/npc-raider-chief.glb` | Bandit_L | 30,406 | 2.49 MB | 1.90 m | broad axe |
| `characters/npc-raider-hooded.glb` | Patchwork_Wanderer | 19,041 | 1.08 MB | 1.78 m | bearded axe |
| `characters/npc-raider-masked.glb` | ninja_level_1 | 19,082 | 1.72 MB | 1.74 m | hand axe |

The 24 joints of `meshy-humanoid-v1` at the traveller's rest rotations. Colour 2048², normal 1024², roughness 512², WebP. Clips: Idle, Walking and Running (the traveller's, unarmed); Idle_12, Alert, Armed_Walk, Axe_Chop, Block, Hit_React, Hit_React_2, Surrender and Shrug (Brand's, turned over bone by bone). The weapons are the game's own item models, not part of the figures. `Axe_Chop` is no longer played: the strokes are told in the game (`src/character/stroke-poses.ts`).

### In the game: the settlers of the outposts

The 21 residents of Vikstrand, Ironwood and the small sites (`src/world/outpost-roster.ts`), each dressed differently. Three wear raider or outlaw bodies in everyday clothes, without weapons.

| File | Source model | Triangles | Packed | Height | Worn by |
| --- | --- | --- | --- | --- | --- |
| `characters/npc-settler-smith.glb` | Arms_Outstretched_Artisan | 33,340 | 1.47 MB | 1.80 m | Stein, Aslak |
| `characters/npc-settler-woodsman.glb` | The_Spearman_of_Ashwood | 10,325 | 1.54 MB | 1.79 m | Haki, Sigurd, Dag |
| `characters/npc-settler-hand.glb` | Medieval_Peasant | 10,235 | 1.56 MB | 1.76 m | Toke, Odd |
| `characters/npc-settler-elder.glb` | The_Weathered_Wanderer | 18,994 | 1.84 MB | 1.76 m | Egil |
| `characters/npc-settler-widow.glb` | The_Weathered_Matriarch | 9,095 | 1.17 MB | 1.63 m | Bera, Aud, Yrsa |
| `characters/npc-settler-wife.glb` | Ironclad_Matron (4,542, rounded) | 18,168 | 1.28 MB | 1.66 m | Liv, Runa, Rannveig |
| `characters/npc-settler-maid.glb` | Full_body_character_reference | 13,071 | 1.36 MB | 1.64 m | Vigdis, Eydis, Inga |

Clips: Idle, Walking, Talk_Argue, Kneel and Wipe_Brow. Kneeling at work (`ground-work.ts`), hammering (`hammer-work.ts`) and the stances (`stances.ts`) are made in the game from the body itself, so they fit every figure.

### Rigging a figure
Add the figure to `tools/figures.json` (source file, height, where the chin is, joints read off front and side views; `fights` for the armed clips, `shield` if the figure carries one), then:
1. `node tools/reduce-figure.mjs figure source.glb reduced.glb`. The body first with the head locked, then the head with the body locked. About 8,000 triangles in the head keeps a face; 15,000 spread evenly over the figure tore faces along the UV seams. `hands` gives the two hands their own number of triangles, for a figure whose hands are seen at work; `smooth` (degrees) is for a source shaded triangle by triangle; `rounded` cuts each triangle of a source with too few in four and lifts the new corners onto the curve; `complexion` evens out odd skin.
2. `node tools/assemble-figure.mjs rest rest.json`, then `python3 tools/rig_figure.py figure reduced.glb rest.json out` (Blender as a module, bpy 5.3.1). `beside` in the recipe is a line of [y, x] points that keeps a skirt out of the hand and the cuff; `skirt` hangs the skirt from the hips and lets the thighs push it; `stride` shortens the steps under it. Finds the wrists and palms from the model, weighs a voxel shell when heat fails on the mesh itself, and turns limbs and palms to the traveller's rest pose so every grip and clip fits.
3. `node tools/assemble-figure.mjs figure reduced.glb out figure.glb` puts it on the skeleton, makes the clips and sets the lowest sole on the ground in every frame. Then `tools/pack-characters.mjs`, once.
4. `node tools/rig-hands.ts figure.glb`, once, for hands with fingers (see "Hands").

Outfits (`src/character/outfits.ts`): five people per figure, dyed, woven, bearded and muddied in the shader from the one texture. A new figure needs its two garments described in `wardrobe`: share of red and green, spread, lightness and heights.

Whoever holds something closes the hand round it by itself (`grasp.ts`). Look at the grip up close, from the front, the side and the back, before calling a clip done; tests/hammer-work.test.ts measures the wrists and where the head lands.

Limits: legs can show through long skirts, and the source models are not in the repository.

## Helmets, shields and guards — 2026-12-25

`public/assets/items/war-gear.glb` (3.3 MB, 14 items sharing their pictures) is made by `node tools/war-gear/build.mjs`, about 20 s in Node without Blender. The same code gives the same file, byte for byte. `--only nasal-helmet,ship-shield --to try.glb` builds some of it somewhere else while trying things out.
- `helmets.mjs`, `shields.mjs` and `guards.mjs` hold the shapes, built from sheets, sweeps, lathes and rivets in `mesh.mjs`, which also bakes shade and grime into the vertex colours. `materials.mjs` and `faces.mjs` draw the surfaces. `items.mjs` lists the items and says which picture each material uses.
- Sources: the textures `brown_leather`, `oak_veneer_01` and `rough_wood` from Poly Haven, all CC0, fetched to a temporary folder by the build. Everything else is drawn in code. No other model, texture or picture is used.
- To add one: write a function that returns `{ model, extras }`, list it in `all`, add the item to `src/items/war-gear.ts` and its pose to `lays` in `src/items/picture-light.ts`, then run the build and `tools/item-pictures.mjs`. tests/war-gear.test.ts tries every item in the list: hair through a helmet, cloth through a guard, every stroke with every shield.
- Materials called `shield_face`, `shield_back`, `shield_iron` and `shield_brass` are repainted by finishes. A face lists its own `paints`, so that wear and grain survive a new colour. The leathers are called `tanned` because finishes would repaint anything named leather.
- The picture sheet now has 62 pictures (2048 × 2048, 0.5 MB). The 48 older ones are unchanged to the eye.

What the shapes follow, from search results rather than the full pages: the four plates, bands and eye guard of the [Gjermundbu helmet](https://sagy.vikingove.cz/en/the-helmet-from-gjermundbu/) ([museum page](https://www.khm.uio.no/english/visit-us/viking-ship-museum/viking-age/weapons-and-golden-treasures/weapons/gjermundbu.html)); [conical one-piece helmets with a nose guard](https://sagy.vikingove.cz/en/scandinavian-helmets-of-the-10th-century/); thin planks, iron boss, a rawhide edge and yellow and black paint on the [Gokstad shields](https://archaeology.org/news/2023/04/04/230405-norway-combat-shields/) (Warming 2023, doi 10.1080/17416124.2023.2187199). The crested helmet, the targe, the iron-bound shield and the guards are free designs. None has horns.

Looked for and not used: no maintained open-source generator for mail or armour turned up. [tsl-textures](https://github.com/boytchev/tsl-textures) needs WebGPU and has no mail. Hence the project's own generator.

## Weapons, shield and item pictures — 2026-12-22

One-off changes to the item models. Each tool writes over its file and says how to run it; those marked "once" refuse or must not be repeated on their own result.
- `round-shield.glb`: `tools/shield-grip.mjs` (once, after the Blender script) opens the board behind the boss for the knuckles and lays a long tapering bar across it, riveted to the planks. The bar lies 11.5 mm out from the board. `src/character/shield-grip.ts` has the same number.
- `sword.glb`: `tools/sword-hilt.mjs` (once) brings the guard from 23 to 11.5 cm with a thinner pommel and grip, like the finds. It also turns the sword a quarter about its length: every weapon has its edge along z, and the game strikes with −z. The scabbard is turned in `src/character/gear.ts`.
- `spear.glb`: `tools/edge-forward.mjs` turns it a quarter for the same reason. Safe to run again, on any weapon.
- `quiver.glb`: `tools/quiver-model.mjs`, no longer a part of `bow.glb` (see the next section).
- `npc-frostfang-raider.glb`: `tools/split-long-triangles.mjs` splits triangles that stretched across his skin in the strokes.
- `meshy-traveller-male.glb`: `Front_Kick` is the only recorded stroke left in use.

`items/pictures.webp` (2048 × 2304, 66 pictures) is drawn by `tools/item-pictures.mjs` with the light in `src/items/picture-light.ts`: weapons, shield and helmet are the game's models, clothes are cut from the figures without neck and hands, food and goods are modelled in `tools/item-pictures/goods.ts`. Run it again after changing an item model. It uses these from Poly Haven, all CC0, as sources only: the textures `hessian_230`, `brown_leather`, `pine_bark` and `rough_wood`, and the models `wooden_bowl_02` and `garden_gloves_01` (given other colours). Nothing from the owner's reference picture is used.

## Huldra of the grove, 2026-12-25

Original Northbound character. The mesh, skin weights, colours, tiled textures and poses were authored for this project. No external models, textures or clips are included. The asset follows the project's terms. Rebuild from the repository root with `node tools/huldra/build.mjs` after installing the existing dependencies. The script uses millimetres, exports metres facing +Z and packs the GLB with meshopt.

`public/assets/characters/huldra.glb` is 2,138,732 bytes with 219,417 triangles, seven material groups and 16 joints. The pose controller in `src/hollows/huldra.ts` drives the joints at runtime. Load the file only for a manifestation in the grove. The model is detailed for close encounters and currently has one level of detail. See [character study](review/huldra/README.md).

## Clothes, hair and beards for the traveller — 2026-12-25

Nothing new has come from outside. All of it is cut from figures that were in the game already, on the terms they came on (see the tables above), and moved to the traveller's body at rest. The files hold meshes with weights to his joints by name, and no skeleton. The figures themselves are not changed.

| File (`characters/`) | Cut from | What | Size |
| --- | --- | --- | --- |
| `garment-work-tunic.glb` | npc-peasant | Work tunic, work trousers with boots | 0.5 MB |
| `garment-jerkin.glb` | npc-settler-woodsman | Leather jerkin, leather trousers | 0.8 MB |
| `garment-hunter.glb` | npc-hunter | Hunter's jacket, hunter's trousers | 0.6 MB |
| `garment-coat.glb` | npc-outlaw | Winter coat | 1.0 MB |
| `garment-mail.glb` | npc-guard | Mail shirt | 0.5 MB |
| `garment-feast.glb` | npc-chieftain | Feast tunic, feast trousers with riding boots | 0.7 MB |
| `garment-merchant.glb` | npc-merchant | Woven trousers, the hood of the wool cloak | 0.3 MB |
| `garment-traveller.glb` | himself | What his own model lacks where something comes off: shoulders, throat and chest, wrists, thighs; the yoke of the long cloaks and the line they fall from (`fall`); the map of his own parts (`own-*`) | 0.4 MB |
| `head-bare.glb` | himself | A scalp and a shaven jaw, with where hair grows on them | 0.3 MB |
| `hair-*.glb`, 11 files | shipwright, hunter, smith, merchant, wise-woman, peasant, frostfang-raider, settler-hand, -smith, -elder and -widow | One head of hair each, in shades of grey | 25 to 298 KB |
| `beard-*.glb`, 8 files | chieftain, raider-chief, settler-elder, smith, frostfang-raider | One beard each, in shades of grey | 12 to 158 KB |

- `node --experimental-strip-types tools/garments.ts [name …]` and `tools/hair.ts [name …]` make them again, without names all of them. Each has a recipe per file: where the figure's belt, shoulders and hem are, what is skin or stray, how it is taken in. After a change to a figure, or to `meshy-traveller-male.glb`, run them again.
- A tunic has three more sets of positions, `_UNDER_FUR`, `_UNDER_YOKE` and `_UNDER_HOOD`: how it gives way under each cloak. `flat`, `lined` and `hood` in the recipes are for collars that need more care there.
- Look at the result from the front, behind and close up at the neck, the cuffs and the hem, with every cloak over it, standing and walking. Holes, slivers of skin and collars that come through do not show in the numbers.
- `items/quiver.glb` (0.5 MB) is made from code by `tools/quiver-model.mjs`: an oval body of tooled leather with a ring chain in relief, a woven band like the hem of his tunic, and brass at the mouth, the middle and the foot. No outside sources. The owner's reference pictures were only looked at.
- `items/clothes.webp` (2048 × 768, 18 pictures, 0.2 MB) has the clothes for the inventory: `node tools/item-pictures.mjs --sheet clothes`.

## Music — 2026-12-24
`public/assets/music/players.bin` (70 notes in one file, 1.7 MB) and its list `src/music/players.json`, both written by `node tools/players.mjs <VCSL folder> <VSCO-2-CE folder>` (needs ffmpeg with libmp3lame).

**Sources.** VCSL, the Versilian Community Sample Library (https://github.com/sgossner/VCSL, commit c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e) and VSCO 2 CE, the VS Chamber Orchestra: Community Edition (https://github.com/sgossner/VSCO-2-CE, commit 440300901dfe9275fd84e0b7763af1f8443ae62e). **License:** both CC0 1.0 by their LICENSE files. VSCO 2 CE asks for credit without demanding it: Versilian Studios (Sam Gossner) and Ivy Audio (Simon Dalzell); the README gives it. The samples are not to be sold as samples.

| Player | Recording | Notes |
| --- | --- | --- |
| lyre | VCSL, Strumstick, fingers, second and third loudness | 12 soft (A3–A5), 8 hard (G3–A4) |
| harp | VCSL, Folk Harp, third loudness | 17 (D2–E5) |
| flute | VCSL, Baroque Alto Recorder, with vibrato | 8 (A♭4–C6) |
| bow | VSCO 2 CE, Solo Contrabass, without vibrato | 8 (D2–B3) |
| shiver | VSCO 2 CE, Cello Section, tremolo | 3 |
| horn | VSCO 2 CE, F Horn, sustained | 4 |
| drum | VCSL, Frame Drum, large and small, open and with a hand on the skin; Bass Drum 2 | 10 strokes |

The tool takes the louder channel (the harp's two cancel each other when added), cuts each note at its beginning, fades its end, raises all to the same loudness as the ear weighs it and measures the true pitch (held notes: the middle of many short stretches, for they waver; plucked ones: where the overtones lie). MP3, one channel, since every browser can decode it; Safari has not always taken Ogg Opus. The files name their octaves one lower than usual (C4 is C5).

## Lettering of the maps — 2026-12-24

`src/ui/map/type/`: IM Fell English (roman and italic) and IM Fell English SC, the Fell types digitised by Igino Marini, SIL Open Font License 1.1 (`OFL.txt` beside them). The Latin woff2 files of the npm packages `@fontsource/im-fell-english` and `@fontsource/im-fell-english-sc` 5.3.1, unchanged. Used for names on the maps only; figures are set in Georgia, since the Fell 1 reads as a letter I.
