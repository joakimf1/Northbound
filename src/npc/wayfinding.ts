// PROTOTYPE, used by nothing in the game yet (docs/PATHFINDING.md): finds a
// way on foot between any two places in Ravnhavn, where residents now follow
// the walks written out in world/roster.ts. The ground becomes a navigation
// mesh, made with navcat (MIT, plain JavaScript). Pure: no rendering, no
// physics; tests/wayfinding.test.ts checks its ways against the real colliders.
import {
  ANY_QUERY_FILTER,
  BuildContext,
  ContourBuildFlags,
  FindPathResultFlags,
  WALKABLE_AREA,
  addTile,
  buildCompactHeightfield,
  buildContours,
  buildDistanceField,
  buildPolyMesh,
  buildPolyMeshDetail,
  buildRegions,
  buildTile,
  calculateGridSize,
  calculateMeshBounds,
  createHeightfield,
  createNavMesh,
  erodeWalkableArea,
  filterLedgeSpans,
  filterLowHangingWalkableObstacles,
  filterWalkableLowHeightSpans,
  findPath,
  getNodeByRef,
  markCylinderArea,
  markRotatedBoxArea,
  markWalkableTriangles,
  polyMeshDetailToTileDetailMesh,
  polyMeshToTilePolys,
  rasterizeTriangles,
  type NavMesh,
  type QueryFilter,
} from 'navcat'
import { creek, creekLevel, hut, radius as landRadius, trail, type Land } from '../world/cove.ts'
import { posts } from '../world/course.ts'
import { spring } from '../world/ecology.ts'
import { hall, hallBenches, hallBridge, hallHearth, hallLane, hallPosts, hallWalls } from '../world/hall-layout.ts'
import { bench, chest, house, houseWalls, shed, timberPile } from '../world/homestead-layout.ts'
import { camp, campYaw } from '../world/hunt-camp.ts'
import { litter, localTrees } from '../world/litter.ts'
import { dwellings, fields, forge, forgeFixtures, lanes } from '../world/ravnhavn-layout.ts'
import { furniture, furnitureSize } from '../world/roster.ts'
import { sites } from '../world/sites.ts'
import type { Point } from './agent.ts'

/** Something that stands in the way: a turned box, or a post when `r` is given. */
export interface Block {
  x: number
  z: number
  w: number
  d: number
  yaw?: number
  r?: number
}
/** A level floor above the ground, such as a pier or a bridge. */
export interface Floor {
  x: number
  z: number
  w: number
  d: number
  y: number
}
export interface Ground {
  positions: ArrayLike<number>
  indices: ArrayLike<number>
  blocks: readonly Block[]
  /** Beaten tracks, as lines; walkers prefer them to the grass. */
  tracks: readonly (readonly (readonly [number, number])[])[]
  /** Where one walks only for want of another way. */
  crops: readonly Block[]
}

/** PROPOSED. Metres, but for the slope; the traveller climbs up to 36° and is
 * 0.305 wide: the mesh may cut a corner by a cell. */
export const walker = { radius: 0.5, height: 1.9, step: 0.24, slope: 34 } as const
/** Half the width of a beaten track. */
const trackHalf = 0.9
/** Metres to a cell. Smaller finds narrower gaps and takes longer to make. */
const cell = { size: 0.2, height: 0.1 } as const
const areas = { grass: 1, track: 2, crop: 3 } as const
/** What a metre costs. Nothing may cost less than 1, or the search goes astray. */
const cost: Record<number, number> = { [areas.grass]: 1.5, [areas.track]: 1, [areas.crop]: 8 }

/** The parts of the village where residents go. */
export const village = { x0: -34, x1: 42, z0: -8, z1: 92 } as const

/** Ravnhavn as its colliders have it (character/motor.ts), but for people. */
export function villageGround(land: Land): Ground {
  const positions: number[] = [], indices: number[] = []
  const p = land.positions, wide = 2 * landRadius + 1
  const quad = (corners: readonly (readonly [number, number, number])[]) => {
    const at = positions.length / 3
    for (const c of corners) positions.push(...c)
    indices.push(at, at + 1, at + 2, at + 2, at + 1, at + 3)
  }
  for (let z = village.z0; z < village.z1; z++)
    for (let x = village.x0; x < village.x1; x++) {
      const corners = ([[0, 0], [0, 1], [1, 0], [1, 1]] as const).map(([dx, dz]) => {
        const k = ((z + dz + landRadius) * wide + x + dx + landRadius) * 3
        return [p[k]!, p[k + 1]!, p[k + 2]!] as const
      })
      // Nobody wades: not in the fjord, nor in the stream.
      const wet = ([x, y, z]: readonly [number, number, number]) =>
        y < 0.12 || (z > 0 && z < spring && Math.abs(x - creek(z)) < 2.4 && y < creekLevel(z) + 0.05)
      if (!corners.some(wet)) quad(corners)
    }
  const floor = ({ x, z, w, d, y }: Floor) =>
    quad([[x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2]])
  floor({ x: 0, z: -0.965, w: 2.65, d: 10.23, y: 0.9 })
  floor(hallBridge)
  floor({ ...hall, y: hall.floor })

  const logs = litter(localTrees(land), land.height, 79).logs
  const { smoke, tan } = camp
  const blocks: Block[] = [
    ...posts.map(({ x, z }) => ({ x, z, w: 0, d: 0, r: 0.156 })),
    { x: hut.x, z: hut.z, w: 6.26, d: 7.12 },
    ...sites.slice(1), ...dwellings,
    ...forgeFixtures.map(({ x, z, w, d }) => ({ x: forge.x + x, z: forge.z + z, w, d })),
    ...houseWalls, chest, shed, bench, timberPile,
    ...hallWalls(), ...hallBenches, hallHearth,
    ...hallPosts.map(({ x, z, radius: r }) => ({ x, z, w: 0, d: 0, r })),
    { ...smoke, yaw: campYaw.smoke, w: 2.1, d: 1 },
    { ...tan, yaw: campYaw.tan, w: 1.9, d: 0.4 },
    ...furniture.map((f) => ({ x: f.x, z: f.z, yaw: f.yaw, w: furnitureSize[f.kind].w, d: furnitureSize[f.kind].d })),
    ...([[-2.25, 6], [2.45, 16]] as const).map(([x, z]) => ({ x, z, w: 0, d: 0, r: 0.11 })),
    ...land.trees.map(({ x, z, size }) => ({ x, z, w: 0, d: 0, r: 0.019 * size })),
    // The traveller steps over anything lower.
    ...land.rocks.filter((rock) => rock.size > 0.35).map(({ x, z, size }) => ({ x, z, w: 0, d: 0, r: 0.86 * size })),
    ...logs.map((l) => ({ x: l.x, z: l.z, yaw: Math.atan2(l.dx, l.dz), w: 2 * l.radius, d: Math.hypot(l.dx, l.dz) })),
  ]
  const near = ({ x, z }: Block) => x > village.x0 - 5 && x < village.x1 + 5 && z > village.z0 - 5 && z < village.z1 + 5
  return {
    positions, indices, blocks: blocks.filter(near), crops: fields,
    tracks: [...lanes, hallLane, Array.from({ length: 45 }, (_, i) => [trail(4 + 2 * i), 4 + 2 * i] as const)],
  }
}

/** Turns the ground into a mesh of the places where a walker has room. */
export function navigation(ground: Ground): NavMesh {
  const { positions, indices } = ground, ctx = BuildContext.create()
  const cells = (metres: number) => Math.ceil(metres / cell.size)
  const climb = Math.ceil(walker.step / cell.height), headroom = Math.ceil(walker.height / cell.height)

  const triangles = new Uint8Array(indices.length / 3)
  markWalkableTriangles(positions, indices, triangles, walker.slope)
  const bounds = calculateMeshBounds([0, 0, 0, 0, 0, 0], positions, indices)
  const [w, d] = calculateGridSize([0, 0], bounds, cell.size)
  const field = createHeightfield(w, d, bounds, cell.size, cell.height)
  rasterizeTriangles(ctx, field, positions, indices, triangles, climb)
  filterLowHangingWalkableObstacles(field, climb)
  filterLedgeSpans(field, headroom, climb)
  filterWalkableLowHeightSpans(field, headroom)
  const open = buildCompactHeightfield(ctx, headroom, climb, field)

  // Whatever its height, a block bars the way; so a wall needs no top.
  const mark = (b: Block, area: number) =>
    b.r === undefined
      ? markRotatedBoxArea([b.x, 0, b.z], [b.w / 2, 60, b.d / 2], b.yaw ?? 0, area, open)
      : markCylinderArea([b.x, -60, b.z], Math.max(b.r, cell.size * 0.75), 120, area, open)
  for (const line of ground.tracks)
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1]!, [bx, bz] = line[i]!
      mark({ x: (ax + bx) / 2, z: (az + bz) / 2, w: 2 * trackHalf, d: Math.hypot(bx - ax, bz - az) + trackHalf, yaw: Math.atan2(bx - ax, bz - az) }, areas.track)
    }
  for (const crop of ground.crops) mark(crop, areas.crop)
  for (const block of ground.blocks) mark(block, 0)
  erodeWalkableArea(cells(walker.radius), open)

  buildDistanceField(open)
  buildRegions(ctx, open, 0, 60, 200)
  const contours = buildContours(ctx, open, 1, cells(9), ContourBuildFlags.CONTOUR_TESS_WALL_EDGES)
  const mesh = buildPolyMesh(ctx, contours, 6)
  for (let i = 0; i < mesh.nPolys; i++) {
    if (mesh.areas[i] === WALKABLE_AREA) mesh.areas[i] = areas.grass
    mesh.flags[i] = mesh.areas[i] ? 1 : 0
  }
  const detail = buildPolyMeshDetail(ctx, mesh, open, 6 * cell.size, cell.height)
  const nav = createNavMesh(), polys = polyMeshToTilePolys(mesh)
  nav.tileWidth = mesh.bounds[3] - mesh.bounds[0]
  nav.tileHeight = mesh.bounds[5] - mesh.bounds[2]
  nav.origin = [mesh.bounds[0], mesh.bounds[1], mesh.bounds[2]]
  addTile(nav, buildTile({
    bounds: mesh.bounds, ...polys, ...polyMeshDetailToTileDetailMesh(polys.polys, detail),
    tileX: 0, tileY: 0, tileLayer: 0, cellSize: cell.size, cellHeight: cell.height,
    walkableHeight: walker.height, walkableRadius: walker.radius, walkableClimb: walker.step,
  }))
  return nav
}

const filter: QueryFilter = {
  passFilter: ANY_QUERY_FILTER.passFilter,
  getCost: (a, b, nav, _previous, ref) =>
    Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * (cost[getNodeByRef(nav, ref).area] ?? 1),
}

/** How far a post may lie from open ground: a bench, a stall, a boat's side. */
const reach = 1.1

/**
 * The way from one place to another as the points where it bends, both ends
 * included, or undefined if there is none. `y` is the height of a floor.
 */
export function wayBetween(nav: NavMesh, from: Point & { y: number }, to: Point & { y: number }): Point[] | undefined {
  const found = findPath(nav, [from.x, from.y, from.z], [to.x, to.y, to.z], [reach, 1.2, reach], filter)
  if (!found.success || !(found.flags & FindPathResultFlags.COMPLETE_PATH)) return undefined
  const way: Point[] = [{ x: from.x, z: from.z }]
  for (const { position: [x, , z] } of [...found.path, { position: [to.x, to.y, to.z] as const }]) {
    const last = way.at(-1)!
    if (Math.hypot(x - last.x, z - last.z) > 0.05) way.push({ x, z })
  }
  return way
}

export const wayLength = (way: readonly Point[]) =>
  way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - way[i]!.x, p.z - way[i]!.z), 0)
