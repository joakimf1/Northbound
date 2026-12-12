# AI handoff — 2026-12-12

M1.5 on codex/m15-ravnhavn-cove builds on M1 PR #2. Read AGENTS.md and ROADMAP.md first. README has controls and portable build instructions. See ARCHITECTURE.md for the cove, collision, gait and mantle. No external art or Cloudflare deployment.

Changed src/world, character, view, UI, tools/traveller.mjs and tools/portable.mjs. Local typecheck, 12 unit checks, production build and Chromium smoke passed. Reviewed pier and cabin views and rendered a separate rig sequence for walk, jog, sprint, jump and turns. No desktop GPU or Safari measurements. The cabin is exterior-only. The cloth can intersect limbs under abrupt motion. Foot placement is approximate and far scenery is decorative.

Next: review desktop pacing, slope contact and the camera around trunks. Profile shadows and reflections on target hardware before expanding into M2. Keep the cabin trail (H), pier (R) and isolated course (T) available during terrain work.
