import { pineStem, pineBark } from './tree-bark.ts'
import { stone as roughStone } from './fjord-forms.ts'
import { cartTracks } from './cart-tracks.ts'
import { coarseGrid, regionRanges } from './terrain-lod.ts'

import { vik, iron } from './hrafnfjord.ts'
import { routeDistance } from './routes.ts'
import { vegetationWind, vegetationDepth } from './vegetation-wind.ts'
import { exposed } from './weather.ts'
import { wilds } from './wilds.ts'
import { habitat } from './ecology.ts'
import * as T from 'three'
import { keysAt, regionTile, span } from './region.ts'
import { canopy, shoots } from './boughs.ts'
import { project, surface } from './grain.ts'
import { smooth, trail, type Land } from './cove.ts'
import { horizon } from './horizon.ts'

const trodden = new T.Color(0x825838),
  granite = new T.Color(0x665755)
const soils = Object.fromEntries(
  Object.entries({
    shore: 0x958456,
    alpine: 0x838589,
    marsh: 0x465832,
    grove: 0x667731,
    pine: 0x52633b,
  }).map(([kind, colour]) => [kind, new T.Color(colour)]),
)
/** Ground colour from habitat, slope and the settlements' worn yards. */
function groundTint(x: number, z: number, y: number, up: number, into: T.Color) {
  into.copy(soils[habitat(x, z, y)]!).lerp(granite, smooth((0.96 - up) / 0.4))
  const yard = Math.min(Math.hypot(x-vik.x,z-vik.z),Math.hypot(x-iron.x,z-iron.z))
  if(yard<30) into.lerp(trodden,.62*(1-smooth((yard-14)/16)))
  return into
}

export function regionView(renderer: T.WebGLRenderer, land: Pick<Land, 'trees'>) {
  const populate = wilds()
  const root = new T.Group()
  const soil = new T.MeshStandardMaterial({
    ...surface('earth'),
    vertexColors: true,
    roughness: .95,
  })
  const stone = new T.MeshStandardMaterial({
    ...surface('rock'),
    color: 0x756f63,
  })
  exposed(soil, { terrain: true })
  exposed(stone)
  const needles = new T.MeshLambertMaterial({
    map: shoots(),
    alphaTest: 0.34,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const wood = pineBark()
  vegetationWind(needles, 0.034)
  vegetationWind(wood, 0.034)
  const needleDepth = vegetationDepth(0.034, needles.map!)
  const woodDepth = vegetationDepth(0.034)
  const bark = pineStem()
  const branches = canopy(9, 6),
    distant = canopy(5, 4),
    rock = project(roughStone(17,true))
  const far = horizon(
    renderer,
    soil,
    (x, z, y, up, into) => groundTint(x, z, y, up, into).multiplyScalar(0.85),
    [
      [
        [branches, needles],
        [bark, wood],
      ],
      populate.birch,
    ],
    land.trees,
  )
  root.add(far.root)
  const dummy = new T.Object3D()
  const coarse = coarseGrid(span)
  const fullCount = span * span * 6
  const indices = new Uint16Array(fullCount + coarse.length)
  indices.set(coarse, fullCount)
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
    indices.set(tile.indices)
    geo.setIndex(new T.BufferAttribute(indices, 1))
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    const ground = new T.Mesh(project(geo), soil)
    ground.receiveShadow = true
    group.add(ground)
    const plantsInTile = populate(tile, group)
    function objects(g: T.BufferGeometry, m: T.Material, plants: boolean) {
      const points = plants ? plantsInTile.conifers : tile.rocks
      const mesh = new T.InstancedMesh(g, m, points.length)
      points.forEach(({ x, y, z, size }, i) => {
        dummy.position.set(x, y - (plants ? 0.22 : 0), z)
        dummy.rotation.y = x * 27 + z
        dummy.scale.set(size, plants ? size : size * 0.79, size)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      group.add(mesh)
      return mesh
    }
    const trunks = objects(bark, wood, true),
      crowns = objects(branches, needles, true),
      stones = objects(rock, stone, false)
    // Small stones never show in the rippled water reflection.
    stones.layers.set(1)
    trunks.customDepthMaterial = woodDepth
    crowns.customDepthMaterial = needleDepth
    root.add(group)
    return {
      get trees() {
        return trunks.visible
      },
      update(distance: number) {
        plantsInTile.update(distance, ranges)
        if (distance > ranges.terrain) geo.setDrawRange(fullCount, coarse.length)
        else geo.setDrawRange(0, fullCount)
        for (const mesh of [trunks, crowns, stones])
          mesh.visible = distance < ranges.forest
        const lod = distance < ranges.fine ? branches : distant
        if (crowns.geometry !== lod) {
          crowns.geometry = lod
          crowns.boundingSphere = null
        }
        for (const mesh of [trunks, crowns, stones])
          mesh.castShadow = mesh.receiveShadow = distance < ranges.floor
      },
      dispose() {
        root.remove(group)
        plantsInTile.dispose()
        geo.dispose()
        for (const mesh of [trunks, crowns, stones]) mesh.dispose()
      },
    }
  }
  const live = new Map<string, ReturnType<typeof load>>()
  let lastX = Infinity,
    lastZ = Infinity
  // Outer tiles wait here with their edge distance, built one per frame.
  let pending: [string, number][] = []
  let lastTrees = 0
  const detail = (key: string) => {
    const tile = live.get(key)
    return { ground: !!tile, trees: !!tile?.trees }
  }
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
    far.update(x, z, changed, detail)
  }
  return { root, update }
}
