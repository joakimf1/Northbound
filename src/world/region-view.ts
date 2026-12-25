import { stone as roughStone } from './fjord-forms.ts'
import { cartTracks } from './cart-tracks.ts'
import { coarseGrid, regionRanges } from './terrain-lod.ts'

import { wornGround } from './outpost-ground.ts'
import { routeDistance } from './routes.ts'
import { exposed } from './weather.ts'
import { soils as soilKinds, soilSet, sortSoil } from './soil.ts'
import { late } from '../core/draw-order.ts'
import { wilds } from './wilds.ts'
import { fellCover, habitat } from './ecology.ts'
import * as T from 'three'
import { keysAt, regionTile, span } from './region.ts'
import type { StandingTrees } from './standing-trees.ts'
import { projectGround, surface } from './grain.ts'
import { smooth, trail, type Land } from './cove.ts'
import { horizon } from './horizon.ts'

const trodden = new T.Color(0x745a43),
  granite = new T.Color(0x665755),
  gravel = new T.Color(0x7c6c69),
  bent = new T.Color(0x787046),
  heath = new T.Color(0x555434),
  fell = new T.Color()
const soils = Object.fromEntries(
  Object.entries({
    shore: 0x958456,
    marsh: 0x465832,
    grove: 0x667731,
    pine: 0x52633b,
  }).map(([kind, colour]) => [kind, new T.Color(colour)]),
)
/** Ground colour from habitat, slope and the settlements' worn yards. */
function groundTint(x: number, z: number, y: number, up: number, into: T.Color) {
  into.copy(soils[habitat(x, z, Math.min(y, 93))]!)
  // Up on the fell lie heath, dry grass and gravel in patches.
  if (y > 86) {
    const cover = fellCover(x, z)
    fell.copy(gravel).lerp(bent, smooth(cover * 2)).lerp(heath, smooth(cover * 2 - 0.9))
    into.lerp(fell, smooth((y - 86) / 12))
  }
  into.lerp(granite, smooth((0.96 - up) / 0.4))
  return into.lerp(trodden, 0.8 * wornGround(x, z))
}

export function regionView(renderer: T.WebGLRenderer, land: Pick<Land, 'trees'>, woods: StandingTrees) {
  const populate = wilds()
  const root = new T.Group()
  const soil = soilSet((kind) => {
    const material = new T.MeshStandardMaterial({
      ...surface('earth'),
      vertexColors: true,
      roughness: .95,
    })
    exposed(material, { terrain: kind })
    return material
  })
  const stone = new T.MeshStandardMaterial({
    roughness: 0.94,
    color: 0x756f63,
  })
  exposed(stone, { rock: true })
  const rock = roughStone(17,true),
    plainRock = roughStone(17)
  const far = horizon(
    renderer,
    // Too far off for the stones of the stream.
    soil[soilKinds.indexOf('crag')]!,
    (x, z, y, up, into) => groundTint(x, z, y, up, into).multiplyScalar(0.85),
    woods.species,
    land.trees,
  )
  root.add(far.root)
  const dummy = new T.Object3D()
  const coarse = coarseGrid(span)
  const fullCount = span * span * 6
  let ranges = regionRanges(42)
  function load(key: string) {
    const tile = regionTile(key)
    const group = new T.Group(),
      geo = new T.BufferGeometry()
    const pos = new T.BufferAttribute(tile.positions, 3)
    geo.setAttribute('position', pos)
    geo.setIndex(new T.BufferAttribute(tile.indices, 1))
    geo.computeVertexNormals()
    cartTracks(geo)
    const tint = new T.Color()
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      groundTint(x, z, pos.getY(i), geo.attributes.normal!.getY(i), tint)
      if (z > 0)
        tint.lerp(
          trodden,
          1 -
            smooth(
              (Math.min(Math.abs(x - trail(z)), routeDistance(x, z)) - 0.72) /
                0.9,
            ),
        )
      tint
        .multiplyScalar(0.85 + 0.1 * Math.sin(x * 0.36 + z * 0.22))
        .toArray(colors, i * 3)
    }
    // Calculate normals only from the original topology. A single GPU
    // index buffer per tile makes LOD changes allocation-free.
    // The sorting differs from tile to tile, so each has a list of its own.
    const indices = new Uint16Array(fullCount + coarse.length)
    sortSoil(geo, tile.indices, indices)
    sortSoil(geo, coarse, indices, fullCount)
    geo.setIndex(new T.BufferAttribute(indices, 1))
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    const ground = new T.Mesh(projectGround(geo), soil)
    ground.renderOrder = late.ground
    ground.receiveShadow = true
    group.add(ground)
    const plantsInTile = populate(tile, group)
    woods.add(key, tile.trees)
    const stones = new T.InstancedMesh(rock, stone, tile.rocks.length)
    tile.rocks.forEach(({ x, y, z, size }, i) => {
      dummy.position.set(x, y, z)
      dummy.rotation.set(0.24 * Math.sin(z * 7), x * 27 + z, 0.2 * Math.cos(x * 5))
      dummy.scale.set(size, size * 0.79, size)
      dummy.updateMatrix()
      stones.setMatrixAt(i, dummy.matrix)
    })
    group.add(stones)
    // Small stones never show in the rippled water reflection.
    stones.layers.set(1)
    root.add(group)
    return {
      update(distance: number) {
        plantsInTile.update(distance, ranges)
        if (distance > ranges.terrain) geo.setDrawRange(fullCount, coarse.length)
        else geo.setDrawRange(0, fullCount)
        stones.visible = distance < ranges.forest
        const shape = distance < ranges.floor ? rock : plainRock
        if (stones.geometry !== shape) {
          stones.geometry = shape
          stones.boundingSphere = null
        }
        stones.castShadow = stones.receiveShadow = distance < ranges.floor
      },
      dispose() {
        root.remove(group)
        plantsInTile.dispose()
        geo.dispose()
        woods.remove(key)
        stones.dispose()
      },
    }
  }
  const live = new Map<string, ReturnType<typeof load>>()
  let lastX = Infinity,
    lastZ = Infinity
  // Outer tiles wait here with their edge distance, built one per frame.
  let pending: [string, number][] = []
  let lastTrees = 0
  function update(x: number, z: number, trees: number) {
    let changed = false
    if (trees !== lastTrees) {
      lastTrees = trees
      ranges = regionRanges(trees)
      lastX = Infinity
    }
    if (Math.hypot(x - lastX, z - lastZ) > 8) {
      lastX = x
      lastZ = z
      changed = true
      const wanted = new Set<string>()
      pending = []
      for (const key of keysAt(x, z, 4)) {
        const [i, j] = key.split(',').map(Number) as [number, number]
        const d = Math.hypot(
          Math.max(0, Math.abs(x - (i + 0.5) * span) - span / 2),
          Math.max(0, Math.abs(z - (j + 0.5) * span) - span / 2),
        )
        if (d > 165) continue
        wanted.add(key)
        if (!live.has(key)) {
          if (d < 65) live.set(key, load(key))
          else pending.push([key, d])
        }
        live.get(key)?.update(d)
      }
      for (const [key, tile] of live)
        if (!wanted.has(key)) {
          tile.dispose()
          live.delete(key)
        }
    }
    // Construct at most one noncritical patch per frame.
    // Apply the real distance: a fixed placeholder showed trees and rocks
    // beyond their 115 m cutoff until the player next moved 8 m.
    const next = pending.shift()
    if (next) {
      const [key, d] = next
      const tile = load(key)
      tile.update(d)
      live.set(key, tile)
      changed = true
    }
    far.update(x, z, changed, live)
  }
  return { root, update }
}
