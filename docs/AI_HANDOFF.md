# AI handoff — 2026-12-12

M0 merged in #1. M1 on codex/m1-character-lab adds a temporary rig, third-person camera, movement and lab. See README for controls, checks and optional Cloudflare setup. Read AGENTS.md, ARCHITECTURE.md and ROADMAP.md before editing. No Meshy dependency.

Source: tools/traveller.mjs generates the GLB, src/character owns input, motor, rig and animation, core/view.ts handles camera collision, world/course.ts and training.ts define fixtures. Tests cover GLB binding, traversal, gait math and keyboard interaction. Local Node 24 typecheck, nine unit tests, production build and Chromium software WebGL smoke passed. Reviewed pier, course and pose screenshots. Rapier compat increases the JS bundle to about 990 kB gzip. No hardware FPS validation or Cloudflare deployment.

Next: review movement feel on desktop before M2. Check sharp turns, foot slip and stair contact. No per-foot terrain IK yet. Use a shared height source for M2 terrain and collision, keep the course accessible for regression checks. Defer custom character creation.
