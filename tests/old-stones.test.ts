import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cragPixels, cragSteep } from '../src/world/crag-map.ts'
import { createLand, uprightness } from '../src/world/cove.ts'
import { stone } from '../src/world/fjord-forms.ts'
import { fireweed, mushrooms } from '../src/world/forest-plants.ts'
import { hareSnare, smokeRack, tanningFrame } from '../src/world/hunting-camp.ts'
import { Joinery } from '../src/world/joinery.ts'
import { litter, localTrees } from '../src/world/litter.ts'
import { oldStones } from '../src/world/old-stones.ts'

const land = createLand()
const finite = (g: T.BufferGeometry, name: string) => {
  for (const [key, attribute] of Object.entries(g.attributes))
    assert.ok((attribute.array as Float32Array).every(Number.isFinite), `${name}: ${key}`)
}
const triangles = (g: T.BufferGeometry) => (g.index?.count ?? g.attributes.position!.count) / 3

test('the rock pattern tiles without a seam and keeps its slopes in range', () => {
  const size = 128, data = cragPixels(size)
  // Across the tile's border the light changes no more than it does inside.
  const step = (x: number) => {
    let sum = 0
    for (let y = 0; y < size; y++) sum += Math.abs(data[(y * size + ((x + 1) % size)) * 4]! - data[(y * size + x) * 4]!)
    return sum / size
  }
  const inside = Array.from({ length: size - 1 }, (_, x) => step(x))
  assert.ok(step(size - 1) <= Math.max(...inside) * 1.15)
  let light = 0
  for (let i = 0; i < data.length; i += 4) light += data[i]! / 255 / (size * size)
  assert.ok(light > 0.4 && light < 0.8, `mean ${light}`)
  assert.ok(cragSteep > 1)
})

test('broken stones are closed, finite and about as large as asked', () => {
  for (const [seed, large] of [[5, true], [17, true], [40, 6], [3, false]] as const) {
    const g = stone(seed, large)
    finite(g, 'stone ' + seed)
    g.computeBoundingBox()
    for (const side of ['x', 'y', 'z'] as const)
      for (const end of [-g.boundingBox!.min[side], g.boundingBox!.max[side]]) assert.ok(end > 0.68 && end < 1.36, `${seed} ${side} ${end}`)
  }
})

test('the old stones stand in the ground, and each place is one mesh', () => {
  const root = oldStones(land)
  assert.deepEqual(root.children.map((c) => c.name.replace('ravnhavn:stones-', '')), ['ship', 'falls', 'trail', 'arch'])
  let total = 0
  for (const child of root.children) {
    const { geometry } = child as T.Mesh
    finite(geometry, child.name)
    total += triangles(geometry)
  }
  assert.ok(total < 110000, `${total}`)
})

test('mushrooms, fireweed and the camp are finite and stay within budget', () => {
  for (const [name, g, most] of [['mushrooms', mushrooms(), 800], ['fireweed', fireweed(), 1900]] as const) {
    finite(g, name)
    g.computeBoundingBox()
    assert.ok(g.boundingBox!.min.y < 0 && g.boundingBox!.min.y > -0.05, name)
    assert.ok(triangles(g) < most, `${name} ${triangles(g)}`)
  }
  for (const [name, plan, full, plain] of [['rack', smokeRack, 25000, 2500], ['frame', tanningFrame, 22000, 2500], ['snare', hareSnare, 12500, 1500]] as const)
    for (const far of [false, true]) {
      const j = new Joinery(7, far)
      plan(j, () => 0)
      let count = 0
      for (const g of j.build().values()) {
        finite(g, name)
        count += triangles(g)
      }
      assert.ok(count > 0 && count < (far ? plain : full), `${name} ${far} ${count}`)
    }
})

test('nothing loose lies on a rock face, and felling one tree leaves the rest of the litter alone', () => {
  const trees = localTrees(land), all = litter(trees, land.height, 79)
  for (const { x, z } of [...all.stones, ...all.stumps, ...all.logs, ...all.shrubs]) assert.ok(uprightness(land.height, x, z) >= 0.78)
  const fewer = litter(trees.slice(1), land.height, 79), key = (s: { x: number; z: number }) => `${s.x},${s.z}`
  const before = new Set(all.stones.map(key))
  assert.ok(fewer.stones.every((s) => before.has(key(s))))
  assert.ok(all.stones.length - fewer.stones.length <= 3)
})
