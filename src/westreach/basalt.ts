// Columns of basalt: the walls beside the Foss, the Organ on the shore, and
// the stacks in the surf. The lava cracked into them as it cooled, so they
// are six-sided by nature; their edges are worn and their tops broken.
import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { n, random, smooth } from '../world/cove.ts'
import { exposed } from '../world/weather.ts'
import type { Ground } from './ground.ts'
import { cliff, falls, places, river, scarp, shore, stacks } from './land.ts'

export interface Column {
  x: number
  z: number
  /** Its top, how far down it goes, and its half width. */
  top: number
  long: number
  r: number
  tone: number
  /** White from the birds, 0–1. */
  white: number
}

/** One column a metre high, with bevelled edges and a hollowed, chipped top. */
function form(seed: number) {
  // How wide it is at each height.
  const rng = random(seed), rings: [wide: number, y: number][] = [[0, 1], [0.955, 1], [0.985, 0.97], [1, 0.86], [0.994, 0.4], [0.992, 0]]
  const corners = Array.from({ length: 6 }, (_, i) => ((i + (rng() - 0.5) * 0.3) / 6) * Math.PI * 2)
  const outline = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % 6]! + (i === 5 ? Math.PI * 2 : 0), r = 0.96 + 0.08 * rng()
    return [0.09, 0.5, 0.91].map((t) => {
      const angle = a + (b - a) * t, half = (b - a) / 2
      // A straight side between two rounded corners.
      return [angle, (r * Math.cos(half * 0.86)) / Math.cos((t - 0.5) * 2 * half * 0.86)] as const
    })
  })
  const position: number[] = [], index: number[] = [], count = outline.length
  for (const [wide, y] of rings)
    for (const [a, r] of outline) position.push(Math.cos(a) * r * wide, y - (y > 0.98 ? 0.03 * rng() : 0), Math.sin(a) * r * wide)
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < count; i++) {
      const a = j * count + i, b = j * count + ((i + 1) % count), c = a - count, d = b - count
      if (wideAt(rings, j)) index.push(c, d, a, d, b, a)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  const flat = mergeVertices(g).toNonIndexed()
  flat.computeVertexNormals()
  return flat
}
const wideAt = (rings: readonly (readonly [number, number])[], j: number) => rings[j]![0] + rings[j]![1] !== rings[j - 1]![0] + rings[j - 1]![1]

/** Every column stands on one grid of hexagons, so that they fit together. */
function* grid(x0: number, z0: number, x1: number, z1: number, r: number) {
  const across = r * Math.sqrt(3), down = r * 1.5
  for (let j = 0; z0 + j * down < z1; j++)
    for (let i = 0; x0 + (i + (j % 2) / 2) * across < x1; i++) yield { x: x0 + (i + (j % 2) / 2) * across, z: z0 + j * down }
}

export function columns(ground: Ground) {
  // As high as the slope behind it, so that no soil shows between columns.
  const crown = (x: number, z: number, r: number) => {
    let y = -Infinity
    for (let k = 0; k < 6; k++) y = Math.max(y, ground.at(x + r * 1.15 * Math.sin((k * Math.PI) / 3), z + r * 1.15 * Math.cos((k * Math.PI) / 3)))
    return y
  }
  const rng = random(2203), out: Column[] = []
  const r = 0.62
  // Beside the Foss, broken off in clusters along the scarp on both sides.
  for (const { x, z } of grid(falls.x - 74, falls.z - 34, falls.x + 74, falls.z + 46, r)) {
    const off = Math.abs(x - river(Math.max(falls.z, z))), up = ground.up(x, z)
    if (up > 0.6 || Math.abs(z - scarp(x)) > 17 || off < 3.1) continue
    const run = Math.abs(x - falls.x)
    if (0.5 + 0.8 * n(x * 0.05, ground.at(x, z) * 0.12 + 4) + 0.24 * (rng() - 0.5) < smooth((run - 22) / 52)) continue
    out.push({ x, z, top: crown(x, z, r) + 0.15 + 1.5 * rng() ** 3 + 0.5 * n(x * 0.3, z * 0.3), long: 11, r, tone: rng(), white: 0 })
  }
  // The Organ, along the shore west of the beach.
  for (const { x, z } of grid(places.columns.x - 34, places.columns.z - 26, places.columns.x + 30, places.columns.z + 44, r)) {
    const inland = shore(x) - z, up = ground.up(x, z)
    if (up > 0.8 || inland < -3 || inland > 15 || cliff(x) < 0.12) continue
    out.push({ x, z, top: crown(x, z, r) + 0.15 + 1.3 * rng() ** 2, long: 11, r, tone: rng(), white: 0.1 * rng() })
  }
  for (const s of stacks)
    for (const { x, z } of grid(s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r, 0.72)) {
      const d = Math.hypot(x - s.x, z - s.z) / (s.r * (1 + 0.16 * n(x * 0.3 + s.h, z * 0.3)))
      if (d > 1) continue
      const top = s.h * (1 - 0.62 * d ** 2.6) + 2.2 * n(x * 0.21, z * 0.21 + s.h) + 1.5 * rng()
      out.push({ x, z, top, long: top + 9, r: 0.72, tone: rng(), white: smooth((top / s.h - 0.55) / 0.4) * (0.35 + 0.65 * rng()) })
    }
  return out
}

export function basalt(list: readonly Column[]) {
  const material = new T.MeshStandardMaterial({ color: 0x7c7a7b, roughness: 0.93 })
  exposed(material, { rock: true, damp: 0.14, wetRoughness: 0.32, poolLight: 0.08 })
  const root = new T.Group()
  root.name = 'westreach:basalt'
  const at = new T.Object3D(), tone = new T.Color(), pale = new T.Color(1.9, 1.86, 1.76)
  // Three shapes, in blocks of ground so that those out of view are skipped.
  const blocks = new Map<string, Column[]>()
  list.forEach((c, i) => {
    const key = [Math.floor(c.x / 40), Math.floor(c.z / 40), i % 3].join()
    blocks.set(key, [...(blocks.get(key) ?? []), c])
  })
  const forms = [0, 1, 2].map((i) => form(77 + i))
  for (const [key, block] of blocks) {
    const mesh = new T.InstancedMesh(forms[Number(key.split(',')[2])]!, material, block.length)
    block.forEach((c, i) => {
      at.position.set(c.x, c.top - c.long, c.z)
      at.rotation.set((c.tone - 0.5) * 0.03, Math.floor(c.tone * 60) * (Math.PI / 3) + Math.PI / 6, (((c.tone * 7) % 1) - 0.5) * 0.03)
      at.scale.set(c.r * 1.02, c.long, c.r * 1.02)
      at.updateMatrix()
      mesh.setMatrixAt(i, at.matrix)
      const warm = (c.tone * 13) % 1
      mesh.setColorAt(i, tone.setRGB(0.72 + 0.4 * c.tone + 0.05 * warm, 0.72 + 0.4 * c.tone, 0.73 + 0.4 * c.tone - 0.05 * warm).lerp(pale, c.white))
    })
    mesh.castShadow = mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    root.add(mesh)
  }
  return root
}
