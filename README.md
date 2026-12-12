# Northbound

A third-person, semi-realistic, Viking-inspired open-world sandbox RPG for desktop browsers. Singleplayer first; co-op and mobile later.

Start in Ravnhavn, a coastal settlement in Hrafnfjord, and expand gradually. Exploration and seafaring, economy and ownership, and combat and influence are equally important. Mythic realism, no personal hunger or thirst, no aging.

## Development status
M0 is a desktop WebGL 2 rendering test. Drag over the fjord to orbit the pier, use the wheel to zoom and F3 to inspect frame and resource counters. The scenery is temporary. Character movement starts in M1.

## Run locally
Use Node 24 and npm. Run `npm ci`, then `npm run dev` and open the printed local URL.

## Verify
```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium --only-shell
npm run smoke
```
The smoke test serves the production build on port 4173. Set CHROMIUM_PATH to an installed Chromium executable to use it instead of the downloaded shell. CI uses software WebGL and uploads screenshots from test-results. Use a desktop GPU for performance measurements.

## Static deployment
Connect the repository to Cloudflare Pages, use the repository root, set NODE_VERSION to 24, build with `npm run build` and publish only `dist`. Use a branch preview first. Verify the sky, water, camera and F3 panel before promoting main. No server functions or secrets are needed by the game.

## Read first
- [AGENTS.md](AGENTS.md): development rules and workflow.
- [Game design](docs/GAME_DESIGN.md): approved mechanics and proposed details.
- [Roadmap](docs/ROADMAP.md): milestones and first Codex task.
- [Architecture](docs/ARCHITECTURE.md): proposed technical foundation.
- [Asset pipeline](docs/ASSET_PIPELINE.md): modular characters, equipment and animation requirements.
- [World design](docs/WORLD_LORE.md): starting settlement and expansion.
- [AI handoff](docs/AI_HANDOFF.md): current status and next action.

All game text, code and documentation in English; communicate with the owner in Norwegian.

