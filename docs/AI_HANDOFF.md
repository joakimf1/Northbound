# Northbound handoff — 2026-12-12

## Resume here

M2.8 codex/m28-forest-floor on #34 → #33 → #31. Adds seeded moss, stumps, fallen wood and fern clusters beside the trail and in streamed woodland. Both ends of fallen trunks are checked for clearances and grade. Deadwood is decorative and uses existing detail visibility. Inspected the cove and #uplands, including storm weather, in Chromium. Typecheck, 51 unit tests and the portable build passed. Round 2 priorities complete through M2.8. M2.9 wildlife and M3.1 waterfront details remain. Coordinate integration with Claude. No merge or deployment.

M2.7 codex/m27-wind on M2.6. Cove and streamed trees share a world-space gust field with grass and ferns. Tree shadow passes use the same deformation. This is a visual wind field. Typecheck and portable build passed, and the cove rendered in Chromium without shader errors. Next M2.8 forest floor.

M2.6 codex/m26-water on #31 adds a wind-driven swell shared by the fjord and shoreline foam. The near mesh is subdivided and joins a flat perimeter. The reflection is planar with angle-dependent strength. Typecheck, portable build and Chromium day/night inspection completed. Foam remains limited to the cove. Next M2.7 vegetation wind.

M2.5.2 codex/m252-atmosphere on #30 → #28 → #27. Round 1 adds drifting ground mist, cloud shade, depth-masked shafts and dawn/dusk colours. Typecheck, 51 tests, production and portable builds and both Chromium tests passed locally. Reviewed the offline nine-resident export at 00:00, 07:45, 12:00, 18:00 and 23:00. Check Safari, GPU performance and audio on hardware. Preserve Claude’s #29 fixed-tick village during future integration. No merge or deployment.

M2.5.1 codex/m251-night on #28. The clock now drives lunar phases, moonlit terrain and water, stars and aurora. Check the pier around 23:00. Typecheck and 50 tests passed. Reviewed Chromium night, dawn and noon. Listen to the owl on hardware. The lunar orbit is stylized.

M2.5 codex/m25-daylight on #27. One fixed-step WorldClock drives the sun, weather seasons and lamps. View includes time, speed and season previews. Typecheck and 49 tests passed. Reviewed four times in Chromium and reduced excessive stream and smoke brightness at night. Clock state stays local to the session.

M3 first waterfront on codex/m3-waterfront, stacked on #26, #25 and #21. Review #market, #forge, #uplands, H and R. New site footprints in sites.ts drive cove clearances and motor.ts collision. Keep Claude resident and animation changes during integration. 48 tests, typecheck, production and portable builds passed. Both Chromium smoke tests passed before final headwater smoothing. Inspected offline trail, market and forge. Next align work clips with props, add interaction and roof shelter. No interiors or economy in this pass. No merge or deployment.

M2.4 codex/m24-weather builds on #25. View selects Auto or seven weather states. climate.ts advances a local calendar, weather.ts drives precipitation, wind, fog and surface shading. storm-sound.ts starts on interaction. Typecheck and 47 tests passed. Inspected weather in Chromium. Check audio on hardware. Snow is transient, rain rings approximate ground contact and precipitation does not detect roofs. Coordinate the clock with future M2.5.

M2.3 codex/m23-nature builds on #21. ecology.ts shapes ridges and the upper stream, wilds.ts adds tile-local vegetation and decorative trail markers. #uplands starts by the cairns. Typecheck, 45 tests and Chromium forest view checked. Check steep banks and props on slopes, decorative stones and arch have no collision. Keep Claude PRs #20 and #22–24 separate.

M2.1 and M2.2 prototype on codex/m2-region, stacked on #19 and #18. See ARCHITECTURE.md. Test #uplands, H and R. Region physics in motor.ts uses an independent collider map. Preserve resident collision changes when integrating. Local typecheck, 44 tests, both Chromium smoke tests and portable build passed. Reviewed the forest start in Chromium. Original cove stays loaded. Next measure tile transition latency and GPU frame time, add ground cover and connect the upstream water. PRs #18 and #19 passed CI.

M1.9 on codex/m19-quality builds on #18. View saves Low through Ultra locally. Profiles cap resolution, shadow size, stationary mirror frequency, meadow distance and fine trees. High preserves the previous pixel cap. Typecheck, build and both Chromium smoke tests passed including switching all profiles. GPU timing still needed.

- main (d6e9bfc) contains M1 to M1.7, the simulation systems (#7), the portable export fix (#9), asset intake notes (#10), the Meshy traveller asset (#11), the Meshy traveller as the playable character (#13) nine Meshy NPCs with shared clips (#14) and the NPCs placed in Ravnhavn (#16). CI passed on main after #14 and on the #16 branch; check main after #16 before starting. On owner request, Claude merged PRs #2, #3, #4 and #5 in stack order, then #7; all are closed. main matched codex/m17-world-polish exactly before #7. GitHub Actions passed on main after the stack merge (c6e51a8) and after #7 (301afa7). The codex/* branches are kept but no longer needed. Start new work from main. Cloudflare is not in use yet; the Pages step only runs if NORTHBOUND_PAGES_PROJECT is set. For owner playtests, Claude publishes the portable build (npm run portable) as a private claude.ai artifact; the latest build (after #16) shows the Meshy traveller and the residents; Codex tasks should avoid main.ts/models.ts/residents.ts conflicts by branching from the current main.
- Read AGENTS.md, ROADMAP.md and docs/ARCHITECTURE.md. Reply to the owner in Norwegian. Use English in code, documentation and the game. Update this handoff at milestones with branch, tested state, risks and next action.
- Current priority is convincing depth and human movement on desktop browsers. Keep the original Nordic character usable without Meshy. Preserve the offline build. No Cloudflare setup is required to test.

## M1.8 rendering review (Codex)

Follow-up on PR #18. Beyond 76 m the cove uses a third canopy LOD. The water mirror refreshes at up to 30 Hz while stationary and immediately on view or projection changes. Browser GPU timing remains unverified.

Branch codex/m18-rendering from efb4744. landscape.ts uses shared vertex attributes and 75 m indexed patches. forest.ts batches trees by 75 m cell, refreshes wind-padded bounds after LOD changes and reduces trunk subdivisions. No changes to collision, NPCs or lighting.
Typecheck, 42 unit tests, production build, portable packaging and two Chromium smoke tests passed locally. tests/rendering.test.ts checks triangle coverage, shared positions and bounds.

Chromium software WebGL, 1080 × 680 with effects on, nine resident requests and the Meshy traveller. At H, triangles fell from 2,495,837 to 2,038,155 and draws rose from 154 to 198. At R, triangles fell from 2,351,863 to 1,947,041 and draws rose from 102 to 144. Smaller cells cut more triangles but reached 224 and 157 draws. Screenshots reviewed at both locations. This measures submitted geometry. The clock was stepped, so ignore FPS. Compare real frame times on a desktop GPU before merging.

Proposed parallel Claude work, pending owner coordination. Start on current main. Prioritize resident collision and pier clearance, then routine timing and a seated scene. Keep changes separate from the renderer. Update this file after each task and retain both agents' notes.

## Ravnhavn residents (Claude, PR #16, merged)

The nine Meshy NPCs now stand in Ravnhavn and loop a short routine. src/world/roster.ts is the pure data (stable ids like ravnhavn:npc/smith, position, facing target, routine of clip + seconds; the fisherman stands on the pier deck, y 0.9). src/character/residents.ts loads each npc-*.glb in the background after the game has started (a failed file is logged and skipped, #procedural skips them), turns them 180°, crossfades between routine steps (0.4 s, offset per id so they do not move in lockstep), freezes animation beyond 45 m and hides beyond 90 m. They are hidden on the training course. Routines: chieftain and wise woman talk to each other, merchant and farmer talk to each other, smith and shipwright hammer and wipe their brow, fisherman and guard idle (guard pushes his shield now and then), hunter idles. models.ts now always loads embedded textures through <img>, so fetched models also work under a connect-src policy. tools/portable.mjs keeps the NPC files out of the HTML (26 MB) and points the loader at relative assets/characters/; they show wherever dist/assets is served next to the page (vite preview, an artifact published from files) and are skipped on a bare file:// page. Artifacts cannot serve .glb beside the page, so the published copy uploads the NPC files as artifact assets and injects window.__northboundAssets (file name to /_blob/ URL) before the module script; residents.ts uses that map when present. Tests: tests/roster.test.ts (ids, terrain and obstacle clearance, yaw maths, routine wrapping, every routine clip exists in the GLB) brings the total to 41. Checked: typecheck, 41 unit tests, both smoke tests, screenshots in vite preview and of the portable build under a strict CSP serving the GLBs from the same origin. Not done: NPCs are not colliders (the player walks through them), no sitting (no seats or props yet), no walking routines or schedules, no dialogue; the clip lengths are not synced to the routine step, so a step cuts the clip wherever it is. Next: colliders or push-away, a bench so Sit_Down/Sitting_Talk can be used, patrol routes from Walking, then the real M5 schedule system.

## Meshy player character (Claude, PRs #10, #11 and #13, merged)

The owner generated a Meshy traveller (25k triangles, Mixamo-style 24-joint rig, 15 clips) on the Meshy Premium plan; paid plans give the owner full ownership and commercial use. Findings, clip speeds and integration steps are in docs/ASSET_INTAKE.md. The export is 51 MB; a 6.2 MB version (2048² WebP) loads in three.js. Faces +Z, no finger bones. Claude added a mirrored Strafe_Left, an in-place Strafe_Right and approximate Jump_Start/Air/Land with tools/derive_meshy_clips.py, and committed the optimized model (3.7 MB, 18 clips) at public/assets/characters/meshy-traveller-male.glb. On the owner's request Claude wired it in (PR #13, merged): src/character/meshy.ts loads it, turns it 180°, and blends Idle, Walking, Running, Jump_Air and Jump_Land by speed and grounded state. Walk and run are driven by travelled distance (cycle lengths from ASSET_INTAKE.md), so feet keep pace at any speed or frame rate; footsteps use its phase. main.ts uses it by default and falls back to the procedural fixture if it fails to load; #procedural in the URL forces the fixture. Outfit, mantle and the pose inspector apply only to the fixture. models.ts loads embedded textures of inline models through <img> because sandboxed pages block fetch() of blob: URLs; tools/portable.mjs inlines the Meshy model too (8.1 MB). Checked: typecheck, 36 tests, both smoke tests, and idle/jog/sprint/jump screenshots of the portable build under a strict content security policy. Not yet checked: foot contact on a real GPU, stairs and slopes with this rig, strafe and turn clips (the motor always faces its movement, so they are unused). Still missing: turn in place, standing jump, fall.

## Meshy NPCs (Claude, PR #14, merged)

Nine owner-generated NPCs (chieftain, guard, smith, shipwright, fisherman, hunter, merchant, farmer woman, wise woman) are in public/assets/characters/npc-*.glb with a shared base pack of clips (Idle, Talk, Talk_Argue, Sit_Down, Sitting_Talk, Sit_Doze, Kneel) plus role clips. tools/retarget-clips.mjs moves clips between Meshy rigs with rest-pose compensation (3–5° from Meshy's own retarget); details and recipe in docs/ASSET_INTAKE.md. New devDependencies: @gltf-transform/core, extensions and functions 4.5.1. Placed in Ravnhavn by the residents change below; schedules and dialogue still belong to M5. Missing: female traveller, deckhand, Wave, role work clips.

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
