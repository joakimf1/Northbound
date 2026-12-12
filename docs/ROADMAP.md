# Roadmap — The First Fjord
M0 Foundation: TypeScript/Vite/Three.js, modular render loop, physics boundary, asset loader, debug/performance tools, test/build CI and deployment preparation. Document decisions. Start with a minimal visible test scene, not an empty architecture.
M1 Character: temporary licensed rigged humanoid, third-person camera, WASD, walk/jog/sprint, blending, collision, slope and stair tests, auto-run and jump. Character lab with animation inspection. Define equipment sockets and rig adapter. Full custom creation waits for assets.
M2 World: coherent terrain height source, fjord, shoreline, mountains, forest, streams, paths, light, day/night, chunk streaming and LOD. Start around 2x2 km (proposal), visible wider landscape. Test collision, slopes and streaming.
M3 Ravnhavn: believable harbor settlement, 10–15 initial buildings, key interiors, farms, smithy, hall, market and shipyard. Design for 25–35 buildings later. Add meaningful surroundings, not empty distances.
M4 Equipment/combat: inventory, visible modular clothing/armor, sword, axe, bow, shield; weapon-specific clips and attachment, hit detection, basic opponent and defeat.
M5 Living village: 5–10 initial named NPCs with home/work routes and interactions, expand to 20–50; trade, basic relationships and work animations.
M6 Seafaring: rowboat and small sailing boat, boarding, navigation, fishing, NPC transport.
M7 First adventure: authored and dynamic jobs, save/load, map, settings, progression and cohesive gameplay loop.
Later: full production/ownership, hunting and ecology, seasons, regional settlements, diplomacy/forces, wider world, co-op and optional mobile.
## First playable acceptance
Browser launch, stable camera and movement with no obvious sliding, interchangeable temporary avatar, fjord and traversable terrain, coherent village and key interiors, NPC schedules, visible equipment swapping, inventory/map/settings, save/load, verified browser smoke tests. Do not call it finished until checked.
## First Codex task — M0
Inspect current repository. Create implementation branch, initialize project and minimal visible scene. Establish documented module boundaries and asset interfaces, test scripts (typecheck/build/unit/browser smoke), CI and Cloudflare static deployment configuration or instructions. Do not require unavailable Meshy assets or implement full gameplay. Run available checks, open PR and update handoff with M1 tasks. If no browser/deploy access, explicitly report it. No deployment credentials in repository.
