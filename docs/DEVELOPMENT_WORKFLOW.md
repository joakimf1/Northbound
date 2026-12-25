# Northbound — development workflow

## Research-first development (owner-approved, 2026-12-23)

This is a mandatory engineering rule for every implementing agent (ChatGPT, Codex, Claude and future contributors). It complements AGENTS.md and CLAUDE.md; it does not replace the existing scope, branch, testing or design requirements.

Before implementing an unfamiliar feature or architecture from scratch, **look for existing solutions first**. This applies especially to rendering, procedural terrain and vegetation, streaming, animation and inverse kinematics, combat, navigation, simulation, saves, networking and browser performance.

### Before implementation

1. Read Northbound's relevant code, current handoff and design/architecture documents. Avoid duplicating existing functionality.
2. Search GitHub for comparable open-source projects and established libraries. Prefer actively maintained projects with clear licenses, working examples, documentation and relevant issue history. Check recent releases/commits and open or resolved issues; popularity alone is not evidence of suitability.
3. Compare practical alternatives where available: architecture and algorithms, dependencies and versions, known bugs/limitations, maintenance, integration effort, security, and tests. Evaluate compatibility with our TypeScript/Three.js/Vite stack, desktop-browser performance, offline portable build, modular architecture and original visual identity.
4. Decide explicitly whether to implement an original solution, adapt a proven design pattern, or reuse a compatible dependency/component. Choose the simplest maintainable approach that meets Northbound's requirements. Do not add dependencies merely because they exist; avoid unnecessary bundle size and runtime costs.
5. Verify provenance and licensing before importing any third-party code, shaders, assets or dependencies. Read the source's actual license and applicable notices, verify compatibility with Northbound's intended distribution and preserve required notices/attribution. Public GitHub availability is not a reuse license. Never copy code or assets if the license is absent, incompatible or uncertain, or the origin cannot be traced. If compatibility is uncertain, keep the implementation independent and consult the owner before reuse. Learn from general techniques, not proprietary game-specific content, exact UI, artwork, names, maps or levels.

### Record and verify

- In the task PR and docs/AI_HANDOFF.md, record the references inspected (repository/link, relevant version or commit and license where applicable), alternatives considered, known issues, decision and reason. For reused material, record its origin and any required notices/attribution in the appropriate project records.
- Validate the chosen approach with the relevant typecheck, build, unit/browser tests and visual or performance measurements; compare before/after where applicable. Do not claim unrun checks passed.
- If access to GitHub/research is unavailable or no suitable example can be found, state what was checked, what remains uncertain and why proceeding independently is appropriate. Do not fabricate references, licenses or results.
- Keep research proportionate. Routine changes in familiar existing code do not require a full survey; unfamiliar or consequential features do. Follow the existing one-task/branch/PR and handoff rules.

The goal is to reduce reinvention and rework while keeping Northbound original, maintainable, legally traceable and performant.
