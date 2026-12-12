# AI handoff — 2026-12-12

M0 is merged to main (PR #1). Claude started M1 on `claude/m1-character-lab` while Codex was paused, as assigned by the owner. Read AGENTS.md, ROADMAP.md and the M1 section of ARCHITECTURE.md first.

## Done in this branch (M1, first part)
- Character lab at `/lab/` (`lab/index.html`, `src/lab/main.ts`), a second Vite entry in `vite.config.ts`. The M0 fjord page is unchanged.
- Rapier collision, lazy-loaded (`src/physics/rapier.ts`). Kinematic capsule controller with autostep, snap to ground and a slope limit.
- Pure locomotion rules (`src/characters/locomotion.ts`) and a fixed-step controller with interpolation and respawn (`src/characters/controller.ts`).
- Desktop input with physical key codes (`src/input/desktop.ts`). Third-person camera with collision (`src/core/follow-camera.ts`).
- Course data shared by colliders and meshes (`src/world/lab-layout.ts`, `lab-scene.ts`): 15, 20 and 30 cm stairs, a 45 cm ledge, 15°, 30°, 40° and 50° slopes, pillars and a covered passage.
- Temporary capsule avatar (`src/characters/placeholder-avatar.ts`), character HUD and a frame cap button for 30 and 60 fps checks.

## Checks run
Node 22.23 here (CI uses 24): clean install, typecheck, 15 unit tests (12 new, for stairs, the ledge, slopes, jump, respawn, diagonal input and render-rate agreement) and build all passed. Both Playwright smoke tests passed with Chrome for Testing 158 via CHROMIUM_PATH and software WebGL, because the Playwright browser download is blocked here. Inspected screenshots of the start view, stairs, camera drag and passage, including camera collision.

## Known issues
- No rigged humanoid or animation yet. The capsule is a stand-in.
- The Rapier chunk is 4.3 MB (1.6 MB gzip); see ARCHITECTURE.md. Vite warns about it and about the existing 494 kB three.js chunk.
- Stair climbing slows horizontal speed, partly by sliding over step edges rather than clean autostep. It reads acceptably with a capsule, but check it with foot contact.
- Software WebGL is slow, so the fixed clock's six-step cap made the smoke-test simulation run slower than real time. Not measured on GPU hardware. No Cloudflare deployment.
- Up close the avatar can fill the view; consider fading it when the camera is very near.

## Next task
Pick a temporary rigged humanoid whose license allows redistribution (needs the owner's choice), record source and attribution, and document scale, facing, bones and sockets. Load it through `Models`, drive idle, walk, jog and sprint blends plus jump and land from `gait` and `groundSpeed`, and check stride and foot contact at 30, 60 and uncapped fps in the lab.
