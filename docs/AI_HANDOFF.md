# AI handoff — 2026-12-12

M1.6 on codex/m16-cove-depth builds on M1.5 PR #3, which depends on #2. Read AGENTS.md and ROADMAP.md first. No Meshy dependency or deployment. README covers controls and portable builds.

Changed lighting, mountain meshes, cove vegetation, cabin exterior, traveller accessories and camera. See ARCHITECTURE.md for rendering and collision constraints. Typecheck, 13 unit checks and portable build passed locally. The Chromium test covers orbit, shoulder switching, FOV, effects, movement and inspection. Review trail (H), pier (R) and training course (T) after changes.

Next profile reflections, shadow maps and GTAO on a desktop GPU and test Safari. The cabin collider is approximate, trim and stacked logs are decorative, the cape can clip during abrupt turns and the playable cove is still 300 m square.
