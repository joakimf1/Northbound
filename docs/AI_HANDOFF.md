# AI handoff — 2026-12-12

M0 implemented on codex/m0-fjord-foundation. Read AGENTS.md and ROADMAP.md first. README covers startup and Cloudflare Pages. ARCHITECTURE.md records decisions. See src/core for clock and camera, world for temporary scenery and physics interface, ui for counters, assets for the model loader. Tests and .github/workflows/checks.yml cover the build.

Local Node 24 clean install, typecheck, 3 unit tests, build and 1 Playwright production smoke test passed. Inspected the 1080×680 screenshot. Used Chromium 158 via CHROMIUM_PATH and software WebGL because the default browser download failed. Vite warns about a 515 kB JS chunk (131 kB gzip). No hardware performance claim, Cloudflare deployment or real rig validation. Model tests use a stub. No player or terrain collisions yet.

Next PR (M1): verify redistribution of a temporary rig, document scale, facing, bones and sockets, and exercise the loader with a real GLB. Build a character lab with an independent capsule controller, flat ground, stairs and slopes. Add third-person camera, WASD, walk/jog/sprint blends, jump and auto-run. Check stride and foot contact at multiple frame rates. Defer custom creation until Meshy assets are available.
