# Proposed architecture
TypeScript + Vite + Three.js, WebGL2 first; evaluate WebGPU later. Rapier proposed for physics. GLB/glTF assets; PBR, compressed textures (KTX2 when appropriate), mesh optimization and LOD. IndexedDB versioned saves, workers for expensive simulation later, Cloudflare static hosting, GitHub Actions. Verify dependency compatibility before pinning.

## Research-first engineering
Before choosing an unfamiliar implementation or dependency, compare maintained, clearly licensed open-source alternatives on GitHub. Inspect architecture, dependency footprint, known issues and browser/offline performance fit. Prefer independently implemented, proven design patterns or compatible, traceable reuse; document the decision, source and license checks in the PR and AI handoff. Follow [the development workflow](DEVELOPMENT_WORKFLOW.md).
Suggested modules under src/: core, world, characters, animation, equipment, combat, npc, economy, seafaring, simulation, ui, save. public/assets, tests, docs. Create modules as needed rather than empty scaffolding.
Use meters, consistent axis convention (Three.js Y-up), stable IDs, fixed-step simulation separate from render interpolation. Authoritative world height queries shared by terrain, collision and placement. Chunk streaming (64m candidate, tune), instancing, terrain LOD and eventual floating origin. Persist changes as deltas to deterministic base world (trees, structures, inventories, ownership). Nearby NPCs full simulation; distant aggregate state. Separate input commands/state from presentation for later co-op; no networking now.
Asset registry maps IDs to models, rig adapters and animation clips; character controller owns collision independent of mesh. Equipment data declares slots, compatible rig, sockets, grip offsets, animation family, stats, cosmetic variants. Version save schema and migrations; avoid embedding large binary models in source. Use asset attribution manifest.
Performance: desktop target first; proposed 60fps at 1080p on reasonable modern hardware, measure rather than promise; track frame time, draw calls, triangles, memory, load time, active NPCs/chunks. Add quality settings and debug overlay; avoid premature GPU/backend complexity. Browser smoke tests plus visual animation and traversal checks; test unloaded/reloaded chunks and saved state. No credentials committed.


## M0 decisions
- Vite builds a static site. Three.js WebGL 2 renders in meters, Y up, with the initial view towards negative Z. The renderer owns the display loop. The orbit controls in src/core/view.ts are an inspection tool and must give way to separate input and camera controllers in M1.
- FixedClock runs at 60 Hz with up to six steps per frame. Excess wall time is discarded after stalls. FloatTest implements PhysicsWorld with a deterministic bobbing marker to test interpolation. It provides no collision or buoyancy solver. Evaluate Rapier in the character lab before committing to a backend.
- src/world/fjord.ts and pier.ts provide original procedural test scenery. The ridges have no collision or authoritative terrain data. Replace them in M2. The F3 panel counts both the reflection and main pass. Resource counts are not GPU memory bytes.
- src/assets/models.ts takes a manifest keyed by stable ID. Record URL, unit scale, attribution and optional rig ID. Keep source, license and redistribution terms with each future asset. No third-party art is bundled. GLTFLoader caches per Models instance, retries failed loads and clones skeletons. Treat shared resources as read-only and add lifetime management before streaming. Leave the loader outside the startup bundle until the first model is needed.

## M1 decisions
- The fixed tick consumes camera-relative commands and advances a kinematic Rapier capsule (radius 0.305 m, total height 1.8 m). Motor owns the world and exports interpolated foot poses. The floating marker remains independent. The camera sphere-casts against the same obstacles. Training geometry uses src/world/course.ts. Replace the temporary box deck with terrain colliders in M2.
- npm predev, pretest and prebuild regenerate the original temporary traveller from tools/traveller.mjs. The GLB is build output. No external model, textures or animations were imported. Third-party library licenses remain with their packages.
- The northbound-v1 rig faces -Z in meters, Y up, arms down, local axes aligned with the world at rest. Hips at 0.99 m parent Chest → Head and ThighL/R → ShinL/R → FootL/R. Chest parents ArmL/R → ForeL/R → HandL/R. Upper and lower legs each measure 0.45 m. Hand, hip and back anchors are provisional. Add a manifest entry and adapt bindRig for different axes, lengths or bone names before using another skeleton.
- Animator uses a distance-driven procedural cycle, two-link leg solution and blended jump/landing poses. Inspect mode freezes translation. No baked clips or per-foot terrain projection yet. The contact shadow is a horizontal approximation.

## M1.5 visual prototype
- src/world/cove.ts generates a deterministic 300 m square at one metre resolution. Ground rendering, placement interpolation and Rapier use the same triangles. The cabin has a box collider. Trunks and large stones use simple colliders. The course has its own physics world. Crossing the test boundary or falling into deep water resets the traveller to the pier.
- vale.ts coordinates grass patches, two instanced pine detail levels, the lodge and animated creek. The skyline is a distant backdrop. The creek surface runs downhill over the carved bed. Only the fjord has planar reflections. Shadow coverage follows the player.
- Live gait phase uses travelled horizontal distance. Each leg samples the world with a downward ray for a bounded height correction. The mantle uses a shoulder transform and 40 damped links for lift and yaw lag. A clearance envelope approximates contact. This is not a general cloth solver.
- The standalone export is generated from the built Vite page. Its packager expects a single entry, stylesheet and generated GLB. Revisit it before adding split chunks or external textures.

## M1.6 depth and camera
- Eleven displaced mountain meshes and two distant groves are decorative. The playable ground and colliders remain in cove.ts. Near and distant trees share a cutout branch atlas. Layer 1 excludes meadow patches and ground clutter from water reflections.
- grain.ts caches tileable generated colour, roughness and normal maps, and lays them: `projectTimber` and `projectRound` along a board or a pole, `projectGround` over the land. `thirds` gives the lines on which a sheet must be folded to lie on the ground. outfit.ts batches accessories by joint for northbound-v1 and draws the mantle embroidery. Refit or omit these when switching skeletons. Four local floor samples tilt the contact shadow.
- The follow rig sweeps the lag, shoulder offset and boom separately. Centre, right and left are camera-relative. Reset view restores 58 degrees and centre framing. Teleports clear spring state.
- lighting.ts uses a depth texture, half-float colour when available and a 60% resolution GTAO pass. Halo works out mip glow and screen-space sun shafts at a quarter of the size. Composite uses depth-weighted sampling, adds the halo and applies `exposure` and a filmic curve. The View effects toggle bypasses all of this but the exposure and the curve. brightest.ts caps bright surfaces before the glow pass. Off-screen sources cannot produce shafts.
- `draw` in lighting.ts places everything once, then draws the fjord's mirror if any sea shows (core/sighted.ts), then the picture. core/draw-order.ts has the order: what hides the rest first and nearest first, sea and sky last.

## M1.7 world polish
- Character speed blends use smoothstep at gait boundaries. Gait phase crossings and grounded landings trigger generated Web Audio impacts after user input. The bank holds at most four variants per surface. Surface selection approximates wood, soil and stone using the pier footprint, shore and creek zones.
- The cove group owns layered chimney smoke, instanced gulls, flame and ember batches and a waterline grid trimmed by seabed height. Smoke and embers share a wind signal. All pause on the separate course.
- northbound.view.v1 in localStorage holds framing, FOV, camera motion, post-processing and footstep preferences when storage is permitted. Fullscreen and UI visibility are session-only. U restores the UI. Escape also restores it when the browser forwards the key.

## M2.1 and M2.2 regional prototype
- The original 300 m square remains resident. region.ts extends the one-metre grid to ±1000 m on X and Z, including the fjord. Region keys name 50 m squares using floor division. Height, diagonal, tree and rock placement are deterministic across physics and visual loads.
- Motor preloads a 3 by 3 neighbourhood for movement and camera sweeps. region-view.ts builds nearby patches immediately and one queued outer patch per frame, removes remote groups and disposes their instance buffers and terrain geometry. The maximum visual load radius is 165 m. The sea is hidden beyond Z 230. The decorative mountain backdrop follows the player horizontally.
- Outer terrain has a trail, trees and rocks. Rich ground cover, a continuous upstream channel and settlements outside the cove are future work. Tile generation is synchronous. Profile hitches before increasing density.

## Daylight and atmosphere

- dayControls owns the session WorldClock. Advance it on the fixed simulation tick only. The View panel (Esc → View) seeks by game minute and preserves the day within a season. Pausing the calendar leaves weather, audio and character motion running.
- daylight.ts rotates the simulation sun toward the opening view. weather.ts derives the directional key, shadow direction, lamps, water and fog from this clock. night.ts approximates a 29.53-day lunar cycle. The sky shader draws stars, the Milky Way and aurora in both the main and reflected view.
- mist.ts gives the ground mist its height and drift, and air.ts adds it to the fog of every material, so it thins out against the ground, houses and people instead of ending in an edge. The 49 flat banks it replaces cut sharply through whatever they met. Screen-space shafts sample clear depth and change colour with solar elevation. Cloud shadows are a moving approximation on exposed surfaces.

## Nature, weather and the waterfront
- ecology.ts shapes the shared height samples. river(z) extends the creek to z=354 with a steep cascade around z=225. wilds.ts batches decorative vegetation per tile, reuses geometry and releases instance buffers on eviction. Existing tree positions drive both canopy types and collision.
- climate.ts blends seven presets. Auto advances every 85 seconds and uses the local WorldClock season and player elevation. weather.ts controls sky, mist, cloud shade, wet surfaces and nearby precipitation. Wind, rain and delayed thunder start on input. Integrate the clock with a future shared simulation before persisting weather.
- ecology.ts `fellCover` spreads heath and gravel over the fell above 93 m; soil.ts `bareTops` turns the mountain tops above it to bare rock. outpost-ground.ts `wornGround` says where feet have worn the grass away.
- roofs.ts lists the rooms a traveller can walk into. Rain, snow, wet and moss stop at them, so every new enterable house belongs in that list. homestead-room.ts furnishes the player's house with joinery.ts.
- sites.ts owns waterfront footprints and stable IDs. cove.ts removes intersecting vegetation. motor.ts adds solid boxes only outside the training course. waterfront.ts generates exterior props. No trading or crafting logic yet.

## M2.6 to M2.8 living landscape

- waves.ts shares wind-driven displacement between the near-water mesh and the cove foam. The reflection camera remains planar and the wave normal controls its distortion and viewing-angle response.
- vegetation-wind.ts applies the weather gust field to foliage and tree shadow materials. Grass is weighted from root to tip. Tree placement and physical collision use the static roots.
- forest-floor.ts seeds small moss-covered stones, stumps and fallen trunks around trees. The placement checks samples at both ends of a trunk against trail, creek, building and slope constraints. Regional batches follow the existing near-detail streaming distance. These are decorative props.

## M2.9 wildlife

- wildlife.ts renders a near-player insect batch in seeded 9 m cells, plus a recurring fish rise and surface ripple in the cove. Whole cells are recycled beyond the fade radius. All three effects skip the planar reflection pass.
- The existing instanced gull flock moves farther into the fjord at night and in rough weather. Insects respond to daylight, season, rain and cloud cover.
- storm-sound.ts uses a single user-activated AudioContext for weather, shore and stream loops and synthesized bird calls. Shore and creek gain follow listener position. Calls become quieter as visibility falls and change with day and night. The View toggle controls the full ambient mix. These effects are scenery. Fishing and wildlife simulation remain separate milestones.
- src/music/ makes the music. notation, tunes, perform, battle, conductor, scene and room are pure; recordings and library read the instruments' recordings; stage plays on any audio context, an offline one too; music.ts owns the AudioContext and is called once a frame. See SYSTEMS.md, "Music".
- src/ui/first-sign.ts is the one place that knows which signs from the player let a page make sound. Every module with an AudioContext uses it.

## M6 first fishing trip

The skiff travels within 44 metres of its mooring. A fixed tick handles stroke cadence, thrust, steering and drag. Hull samples use the cove height grid and leave clearance around the pier. W and S row forward or back, A and D steer, and releasing the oars lets the hull coast. Board from the west side of the pier and approach the same slip at low speed to tie up. The map marks the mooring and the cork buoy.

Casting requires a fishing line, low speed and a position near the buoy. Reeling during the dip lands one fresh cod. A full pack leaves the catch on the line until the player makes space or moves. Successful catches rest the fishing ground for nine seconds of play. Asmund pays three silver pennies per cod and transfers catch and payment together. The radius, timings and price are first playtest values.

The id `ravnhavn:boat/ottar-skiff` stores the occupied boat's x, z and heading in version 3 world deltas. The player transform points to the dry landing as a fallback. Continue restores the seat and location at rest, including bag contents and the fishing cooldown. A cast in progress is cleared on load. The original 3D hull and seated pose are procedural. The oar handles drive arm placement, the feet brace inside the hull and a Blender-baked shape closes the Meshy traveller’s hands around the oars. Boarding and landing blend the seated and standing poses while moving across the gunwale. Docking brings the skiff to the mooring before the traveller steps ashore. Casting parks the oars and animates the float from the hand. The animation clock pauses with the menu and the transition holds movement until the traveller is seated or ashore.
