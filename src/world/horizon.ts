import * as T from 'three'
import { span, sample, keysAt, tileGrowth } from './region.ts'
import { habitat } from './ecology.ts'
import { cardStride, treeCards, type Parts } from './tree-cards.ts'

// The land past the streamed tiles, out to where the haze takes over: a
// 10 m grid per tile in one mesh, and a card for every tree the full tile
// would grow, at the same spot, so nothing shifts on the way there.

export const reach = 620
const step = 10,
  cells = span / step,
  row = cells + 1,
  /** Grid vertices, then a skirt that hides seams to finer neighbours. */
  corners = row * row + 4 * row,
  skirt = 6

const tileIndex = (() => {
  const index: number[] = []
  for (let z = 0; z < cells; z++)
    for (let x = 0; x < cells; x++) {
      const a = z * row + x
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  const rim = edges()
  for (let e = 0; e < 4; e++)
    for (let i = 0; i < cells; i++) {
      const a = rim[e * row + i]!,
        b = rim[e * row + i + 1]!,
        c = row * row + e * row + i
      // Two windings: the outer face is the one that shows.
      index.push(...(e % 3 === 0 ? [a, b, c, b, c + 1, c] : [a, c, b, b, c, c + 1]))
    }
  return index
})()
/** Grid vertices along north, west, east and south, `row` for each. */
function edges() {
  const out: number[] = []
  for (let i = 0; i < row; i++) out.push(i)
  for (let i = 0; i < row; i++) out.push(i * row)
  for (let i = 0; i < row; i++) out.push(i * row + cells)
  for (let i = 0; i < row; i++) out.push(cells * row + i)
  return out
}

export type Tint = (x: number, z: number, y: number, up: number, into: T.Color) => T.Color

export function farTile(key: string, tint: Tint) {
  const [i, j] = key.split(',').map(Number) as [number, number]
  const x0 = i * span,
    z0 = j * span,
    wide = row + 2
  const heights = new Float32Array(wide * wide)
  let top = -Infinity
  for (let z = 0; z < wide; z++)
    for (let x = 0; x < wide; x++) {
      const y = sample(x0 + (x - 1) * step, z0 + (z - 1) * step)
      heights[z * wide + x] = y
      top = Math.max(top, y)
    }
  // Open sea: the water covers it.
  if (top < -0.6) return
  const position = new Float32Array(corners * 3),
    normal = new Float32Array(corners * 3),
    color = new Float32Array(corners * 3),
    uv = new Float32Array(corners * 2)
  const up = new T.Vector3(),
    tone = new T.Color()
  for (let z = 0; z < row; z++)
    for (let x = 0; x < row; x++) {
      const at = z * row + x,
        c = (z + 1) * wide + x + 1,
        X = x0 + x * step,
        Z = z0 + z * step,
        y = heights[c]!
      position.set([X, y, Z], at * 3)
      up.set(heights[c - 1]! - heights[c + 1]!, 2 * step, heights[c - wide]! - heights[c + wide]!)
        .normalize()
        .toArray(normal, at * 3)
      tint(X, Z, y, up.y, tone).toArray(color, at * 3)
      // As project() in grain.ts, so the soil's grain carries on.
      uv.set([(X + Z * 0.56) * 0.56, Z * 0.68 + y * 0.25], at * 2)
    }
  edges().forEach((from, n) => {
    const to = row * row + n
    for (const [array, size] of [[position, 3], [normal, 3], [color, 3], [uv, 2]] as const)
      array.copyWithin(to * size, from * size, (from + 1) * size)
    position[to * 3 + 1]! -= skirt
  })
  const { trees } = tileGrowth(key)
  const cards = new Float32Array(trees.length * cardStride)
  trees.forEach(({ x, y, z, size }, n) => {
    const kind = habitat(x, z, y)
    cards.set([x, y - 0.22, z, size, kind === 'grove' || kind === 'marsh' ? 1 : 0, 0], n * cardStride)
  })
  return { position, normal, color, uv, cards }
}

export function horizon(
  renderer: T.WebGLRenderer,
  soil: T.Material,
  tint: Tint,
  species: Parts[],
  /** The cove's own trees, which have no tile. */
  local: { x: number; y: number; z: number; size: number }[],
) {
  // Every tile whose centre can lie inside the reach, with a little to spare.
  const slots = Math.ceil((Math.PI * (reach + span) ** 2) / span ** 2)
  const geometry = new T.BufferGeometry()
  const attribute = (name: string, size: number) => {
    const a = new T.BufferAttribute(new Float32Array(slots * corners * size), size)
    a.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name, a)
    return a
  }
  const buffers = {
    position: attribute('position', 3),
    normal: attribute('normal', 3),
    color: attribute('color', 3),
    uv: attribute('uv', 2),
  }
  const index = new T.BufferAttribute(new Uint32Array(slots * tileIndex.length), 1)
  index.setUsage(T.DynamicDrawUsage)
  geometry.setIndex(index)
  const land = new T.Mesh(geometry, soil)
  land.name = 'land:far'
  land.frustumCulled = false
  const cards = treeCards(renderer, species, slots * 48)
  const cove = new Float32Array(local.length * cardStride)
  local.forEach(({ x, y, z, size }, n) => cove.set([x, y - 0.22, z, size, 0, 1], n * cardStride))
  const root = new T.Group()
  root.add(land, cards.mesh)

  interface Far {
    slot: number
    cards: Float32Array
  }
  // Tiles of open sea hold null, so they are not sampled again.
  const tiles = new Map<string, Far | null>()
  const free = Array.from({ length: slots }, (_, i) => slots - 1 - i)
  let wanted: string[] = []
  let atX = Infinity,
    atZ = Infinity
  let stale = true,
    drawnAt = 0

  function build(key: string) {
    const made = farTile(key, tint)
    if (!made || !free.length) {
      tiles.set(key, null)
      return
    }
    const slot = free.pop()!
    for (const [name, attribute] of Object.entries(buffers)) {
      const from = slot * corners * attribute.itemSize
      const values = made[name as keyof typeof buffers]
      attribute.array.set(values, from)
      attribute.addUpdateRange(from, values.length)
      attribute.needsUpdate = true
    }
    tiles.set(key, { slot, cards: made.cards })
    stale = true
  }
  /** `detail`: what the streamed tile there already draws. */
  function draw(detail: (key: string) => { ground: boolean; trees: boolean }) {
    const array = index.array as Uint32Array
    let n = 0
    const lists: Float32Array[] = [cove]
    for (const [key, tile] of tiles) {
      if (!tile) continue
      const shown = detail(key)
      if (!shown.trees) lists.push(tile.cards)
      if (shown.ground) continue
      const base = tile.slot * corners
      for (const i of tileIndex) array[n++] = base + i
    }
    geometry.setDrawRange(0, n)
    index.clearUpdateRanges()
    index.addUpdateRange(0, n)
    index.needsUpdate = true
    cards.fill(lists)
  }
  return {
    root,
    update(
      x: number,
      z: number,
      /** The streamed tiles changed what they draw. */
      changed: boolean,
      detail: (key: string) => { ground: boolean; trees: boolean },
    ) {
      cards.viewer.set(x, z)
      if (Math.hypot(x - atX, z - atZ) > 20) {
        atX = x
        atZ = z
        const near = (key: string) => {
          const [i, j] = key.split(',').map(Number) as [number, number]
          return Math.hypot(x - (i + 0.5) * span, z - (j + 0.5) * span)
        }
        const keys = keysAt(x, z, Math.ceil(reach / span)).filter((k) => near(k) < reach)
        const keep = new Set(keys)
        for (const [key, tile] of tiles)
          if (!keep.has(key)) {
            if (tile) free.push(tile.slot)
            tiles.delete(key)
            stale = true
          }
        wanted = keys.filter((k) => !tiles.has(k)).sort((a, b) => near(b) - near(a))
      }
      const start = performance.now()
      while (wanted.length && performance.now() - start < 2.5) build(wanted.pop()!)
      // A tile that stops streaming must not leave a hole; new land can wait.
      if (changed || (stale && (!wanted.length || start - drawnAt > 200))) {
        draw(detail)
        stale = false
        drawnAt = start
      }
    },
  }
}
