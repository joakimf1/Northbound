# Northbound handoff — 2026-12-12

## Resume here

- M1.7 is in open PR #5 on codex/m17-world-polish, based on PR #4, codex/m16-cove-depth, based on #3 codex/m15-ravnhavn-cove, which depends on #2 codex/m1-character-lab. Checkpoints are 245b5f3 (character), 84f3248 (environment) and a0981de (interface and tests). Fetch and check the PR bases before continuing. Keep the stack in order and preserve the user's changes. No deployment or merge performed in this pass.
- Read AGENTS.md, ROADMAP.md and docs/ARCHITECTURE.md. Reply to the owner in Norwegian. Use English in code, documentation and the game. Update this handoff at milestones with branch, tested state, risks and next action.
- Current priority is convincing depth and human movement on desktop browsers. Keep the original Nordic character usable without Meshy. Preserve the offline build. No Cloudflare setup is required to test.

## M1.7 progress

- Character checkpoint. animation.ts blends strides and idle weight transfer. steps.ts generates Web Audio impacts at gait contacts and landings. Sound follows surface zones, not individual stones. Typecheck and 15 tests passed.
- Environment checkpoint. world/ambience.ts adds shoreline crests, gulls, drifting smoke, lantern flames and sparks. vale.ts pauses the group on the course. Typecheck and portable build passed. Reviewed the pier and cabin in Chromium. Adjusted foam falloff and culled deep and dry grid triangles.
- Interface checkpoint. ui/preferences.ts and core/view.ts persist framing, FOV, effects, motion and audio when localStorage is available. View offers fullscreen and Hide UI. U toggles controls. Escape can restore them.

## Verification and next task

Node 24 typecheck, all 15 tests, portable build and Chromium smoke passed. GitHub Actions run 48960364593 passed for a0981de. Check the latest run before integration. Open dist/Northbound.html directly. Offline Chromium retained FOV and motion after reload, entered and exited fullscreen, and emitted six Web Audio starts during a sprint, jump and landing sequence. Audio quality needs listening on real hardware. Reviewed the trail (H), pier (R), sprint, jump and landing. T opens the isolated course.

Pier sample with effects enabled had 93 draws and about 1.93 million triangles across passes. The automated clock is stepped, so its FPS is not a benchmark.

## Proposed M1.8 performance pass

Start by profiling shadows, reflections and vegetation on a desktop GPU, including Safari when available. Compare the same camera framing, resolution and effects at H and R before and after each change. Use F3 with the real-time clock and check screenshots for lost detail. Preserve the offline build. Check foot contact on the course and camera clearance at the cabin. Cabin trim is decorative and the cape may clip during quick turns. See ARCHITECTURE.md for the render layers and rig.
