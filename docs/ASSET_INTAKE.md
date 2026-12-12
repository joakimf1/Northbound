# Asset intake log

Findings from checking generated assets before they enter the game. Assets are committed only once their license is recorded (see ASSET_PIPELINE.md).

## Meshy traveller, male — 2026-12-12 (candidate player model)

Source: Meshy Text → AI image → Image to 3D, remeshed to 25,000 triangles, auto-rigged as humanoid, 15 library animations. Prompt in the Claude project doc `meshy-character-prompts.md`. **License:** generated on the owner's Meshy Premium plan (2026-12-12). Meshy's paid plans give the user full ownership of generated assets with commercial use, provided they are not published to the Meshy Community and source materials infringe no one's copyright (meshy.ai pricing and help pages, checked 2026-12-12). The source image was generated inside Meshy.

### Geometry and rig
- One skinned mesh, 25,000 triangles, 23,877 vertices, one PBR material (base colour, metal/roughness, normal).
- Height 1.80 m, Y up, metres in the mesh; the armature node carries a 0.01 scale (bones in centimetres). Feet rest at y = 0; hips at 0.835 m.
- **Faces +Z.** The game's convention is −Z (ARCHITECTURE.md), so the adapter must rotate the model 180° about Y.
- Mixamo-style skeleton, 24 joints: `mixamorig:Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Head`, `HeadTop_End`, `headfront`, left/right `Shoulder`, `Arm`, `ForeArm`, `Hand`, `UpLeg`, `Leg`, `Foot`, `ToeBase`. Mixamo clips should retarget directly.
- **No finger bones.** Hands stay open, so weapon grips (M4) need finger bones, a closed-hand pose baked in, or a rig upgrade before sword and shield work looks right.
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

### Still missing
Turn in place (a mirrored or library clip is needed; the walking turns carry root motion), a proper standing jump, fall loop.

### Integration steps (for Codex, after the license is recorded)
1. Done: the optimized GLB is committed at public/assets/characters/meshy-traveller-male.glb. Add it to the model manifest with attribution "Meshy (Premium plan, owner-generated 2026-12-12)".
2. Add a `meshy-humanoid-v1` rig adapter: 180° Y rotation, bone mapping to the motor's needs, sockets above.
3. Drive Idle / Walking / Running / sprint / backward / strafe from gait and measured speed, with play rate matched to ground speed and root XZ removed.
4. Keep the procedural traveller as fallback until foot contact is verified at 30, 60 and uncapped fps.
