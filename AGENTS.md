# Northbound agent instructions
Codex is the implementation owner. Read README, docs/AI_HANDOFF.md and the relevant design/architecture sections before editing. Owner communication in Norwegian; code, comments, documentation and game text in English.
- One scoped milestone or task at a time; work on a branch and open a PR. No force pushes, unrelated refactors, or concurrent edits to the same modules. Preserve existing behavior.
- Desktop browser first. Mobile and co-op are future goals; don't sacrifice desktop quality.
- Semi-realistic, cohesive art, natural human proportions; temporary assets explicitly labeled. No final low-poly placeholders or generic AI-looking UI.
- Keep simulation, rendering, input, character rig, equipment and animation separate. No monolithic game file or base64 asset blobs.
- Use stable entity IDs, meters, versioned saves, and extensible item definitions. Never hardcode one character or weapon model.
- Run build, typecheck, unit and browser smoke tests as available; report actual results and limitations. Visual checks are essential for animation and environment work.
- Update docs/AI_HANDOFF.md at the end of every task, merge or pause, whichever agent did the work. Keep it concise: scope, changed files, checks, known issues, next task. Do not claim unrun tests passed. Read only relevant files to conserve tokens.
- Do not implement all future mechanics at once. Distinguish owner-approved design from proposed balance and implementation details.
- Research before building unfamiliar features from scratch. Search GitHub for comparable, actively maintained open-source projects with clear licenses; compare their architecture, dependencies, maintenance, known issues and fit for Northbound. Adapt proven design patterns without copying incompatible or untraceable code/assets. Record findings, source links, license checks and the build/adapt/reuse decision in the task's PR and AI handoff. If research is unavailable or inconclusive, document that limitation rather than inventing findings. See docs/DEVELOPMENT_WORKFLOW.md.
