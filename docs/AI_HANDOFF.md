# Northbound handoff — 2026-12-12

## Resume here

- Current work is M1.7 on codex/m17-world-polish, based on PR #4, codex/m16-cove-depth, based on #3 codex/m15-ravnhavn-cove, which depends on #2 codex/m1-character-lab. Character checkpoint 245b5f3. Fetch and check the PR bases before continuing. Keep the stack in order and preserve the user's changes. No deployment or merge performed in this pass.
- Read AGENTS.md, ROADMAP.md and docs/ARCHITECTURE.md. Reply to the owner in Norwegian. Use English in code, documentation and the game. Update this handoff at milestones with branch, tested state, risks and next action.
- Current priority is convincing depth and human movement on desktop browsers. Keep the original Nordic character usable without Meshy. Preserve the offline build. No Cloudflare setup is required to test.

## M1.7 progress

- Character checkpoint. animation.ts blends strides and idle weight transfer. steps.ts generates Web Audio impacts at gait contacts and landings. Sound follows surface zones, not individual stones. Typecheck and 15 tests passed.
- Environment checkpoint. world/ambience.ts adds shoreline crests, gulls, drifting smoke, lantern flames and sparks. vale.ts pauses the group on the course. Typecheck and portable build passed. Reviewed the pier and cabin in Chromium. Adjusted foam falloff and culled deep and dry grid triangles.

## Implemented in M1.6

- src/core/view.ts sweeps the pivot, shoulder offset and camera arm against Rapier. V cycles framing. View controls FOV, motion and effects. Reset view restores centre and 58 degrees.
- src/core/lighting.ts uses a depth texture, GTAO, screen-space shafts, glow, filmic mapping and FXAA. Disabling effects bypasses these passes. The main camera includes layer 1 for foliage omitted from water reflections.
- src/world has displaced mountains and groves, cutout pine branches, procedural surface maps, ferns, petals, trail stones and a detailed cabin exterior. Distant mountains are scenery. Playable land remains 300 m square.
- src/character/outfit.ts attaches accessories by joint. mantle.ts draws the raven on the existing spring-driven cape. The gait still uses distance and bounded foot placement. Review accessory fit if replacing the GLB.

## Previous M1.6 verification

Node 24, npm ci, npm run typecheck, npm test (13 passed), npm run portable and npm run smoke passed locally with Chromium software WebGL. Open dist/Northbound.html directly. The portable export was also tested offline at the cabin trail (H) and pier (R), rotating inland, switching shoulders, sprinting, jumping and landing. T opens the isolated collision course. Check the latest GitHub Actions result on #4 before integrating.

Next measure F3 stats on a desktop GPU, including Safari, with effects enabled and disabled. Check camera clearance by the porch, logs and trunks. Cabin collision is approximate and trim is decorative. Cloth may intersect limbs on quick turns. Compare foot contact on the 22-degree slope and stairs before further animation work. Software-rendered frames are visual checks only.
