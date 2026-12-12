# Northbound handoff — 2026-12-12

## Resume here

- main (22d100e) contains M1 to M1.7, the simulation systems (#7), the portable export fix (#9), asset intake notes (#10), the Meshy traveller asset (#11), the Meshy traveller as the playable character (#13) and nine Meshy NPCs with shared clips (#14). CI passed on main after #14. On owner request, Claude merged PRs #2, #3, #4 and #5 in stack order, then #7; all are closed. main matched codex/m17-world-polish exactly before #7. GitHub Actions passed on main after the stack merge (c6e51a8) and after #7 (301afa7). The codex/* branches are kept but no longer needed. Start new work from main. Cloudflare is not in use yet; the Pages step only runs if NORTHBOUND_PAGES_PROJECT is set. For owner playtests, Claude publishes the portable build (npm run portable) as a private claude.ai artifact; the latest build uses the Meshy traveller.
- Read AGENTS.md, ROADMAP.md and docs/ARCHITECTURE.md. Reply to the owner in Norwegian. Use English in code, documentation and the game. Update this handoff at milestones with branch, tested state, risks and next action.
- Current priority is convincing depth and human movement on desktop browsers. Keep the original Nordic character usable without Meshy. Preserve the offline build. No Cloudflare setup is required to test.

## Meshy player character (Claude, PRs #10, #11 and #13, merged)

The owner generated a Meshy traveller (25k triangles, Mixamo-style 24-joint rig, 15 clips) on the Meshy Premium plan; paid plans give the owner full ownership and commercial use. Findings, clip speeds and integration steps are in docs/ASSET_INTAKE.md. The export is 51 MB; a 6.2 MB version (2048² WebP) loads in three.js. Faces +Z, no finger bones. Claude added a mirrored Strafe_Left, an in-place Strafe_Right and approximate Jump_Start/Air/Land with tools/derive_meshy_clips.py, and committed the optimized model (3.7 MB, 18 clips) at public/assets/characters/meshy-traveller-male.glb. On the owner's request Claude wired it in (PR #13, merged): src/character/meshy.ts loads it, turns it 180°, and blends Idle, Walking, Running, Jump_Air and Jump_Land by speed and grounded state. Walk and run are driven by travelled distance (cycle lengths from ASSET_INTAKE.md), so feet keep pace at any speed or frame rate; footsteps use its phase. main.ts uses it by default and falls back to the procedural fixture if it fails to load; #procedural in the URL forces the fixture. Outfit, mantle and the pose inspector apply only to the fixture. models.ts loads embedded textures of inline models through <img> because sandboxed pages block fetch() of blob: URLs; tools/portable.mjs inlines the Meshy model too (8.1 MB). Checked: typecheck, 36 tests, both smoke tests, and idle/jog/sprint/jump screenshots of the portable build under a strict content security policy. Not yet checked: foot contact on a real GPU, stairs and slopes with this rig, strafe and turn clips (the motor always faces its movement, so they are unused). Still missing: turn in place, standing jump, fall.

## Meshy NPCs (Claude, PR #14, merged)

Nine owner-generated NPCs (chieftain, guard, smith, shipwright, fisherman, hunter, merchant, farmer woman, wise woman) are in public/assets/characters/npc-*.glb with a shared base pack of clips (Idle, Talk, Talk_Argue, Sit_Down, Sitting_Talk, Sit_Doze, Kneel) plus role clips. tools/retarget-clips.mjs moves clips between Meshy rigs with rest-pose compensation (3–5° from Meshy's own retarget); details and recipe in docs/ASSET_INTAKE.md. New devDependencies: @gltf-transform/core, extensions and functions 4.5.1. Not wired into the game: NPC placement, schedules and animation state belong to M5. Missing: female traveller, deckhand, Wave, role work clips.

## Portable export fix (Claude, PR #9, merged)

The portable Northbound.html failed in sandboxed previews such as the Claude app, because their content policy blocks fetch() of the inlined data: URL ("Cannot load traveller"). src/assets/models.ts now decodes base64 data URLs and calls GLTFLoader.parseAsync without fetching; normal URLs are unchanged. Added a unit test (36 pass) and checked the rebuilt file under connect-src 'none' in Chromium. Rapier 0.19.3 still logs a deprecated init-parameters warning; harmless.

## Simulation systems (Claude, PR #7)

New pure modules, not yet imported by the game: src/simulation/calendar.ts (world clock, seasons, sun direction and daylight), src/items/ (item registry, proposed starter catalog, slot inventory, layered equipment) and src/save/ (versioned saves, migrations, world deltas, IndexedDB store). See docs/SYSTEMS.md. 20 unit tests and an IndexedDB browser test; also verified on top of M1.7. Integration next: drive the clock from the fixed tick and the sun from sunAt, and wire save/load once a menu exists. Proposed numbers need owner approval.

## M1.7 progress

- Character checkpoint. animation.ts blends strides and idle weight transfer. steps.ts generates Web Audio impacts at gait contacts and landings. Sound follows surface zones, not individual stones. Typecheck and 15 tests passed.
- Environment checkpoint. world/ambience.ts adds shoreline crests, gulls, drifting smoke, lantern flames and sparks. vale.ts pauses the group on the course. Typecheck and portable build passed. Reviewed the pier and cabin in Chromium. Adjusted foam falloff and culled deep and dry grid triangles.
- Interface checkpoint. ui/preferences.ts and core/view.ts persist framing, FOV, effects, motion and audio when localStorage is available. View offers fullscreen and Hide UI. U toggles controls. Escape can restore them.

## Verification and next task

Node 24 typecheck, all 15 tests, portable build and Chromium smoke passed. GitHub Actions run 48960364593 passed for a0981de. Check the latest run before integration. Open dist/Northbound.html directly. Offline Chromium retained FOV and motion after reload, entered and exited fullscreen, and emitted six Web Audio starts during a sprint, jump and landing sequence. Audio quality needs listening on real hardware. Reviewed the trail (H), pier (R), sprint, jump and landing. T opens the isolated course.

Pier sample with effects enabled had 93 draws and about 1.93 million triangles across passes. The automated clock is stepped, so its FPS is not a benchmark.

## Proposed M1.8 performance pass

Start by profiling shadows, reflections and vegetation on a desktop GPU, including Safari when available. Compare the same camera framing, resolution and effects at H and R before and after each change. Use F3 with the real-time clock and check screenshots for lost detail. Preserve the offline build. Check foot contact on the course and camera clearance at the cabin. Cabin trim is decorative and the cape may clip during quick turns. See ARCHITECTURE.md for the render layers and rig.
