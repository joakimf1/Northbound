import test from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, Vector3 } from 'three'
import { exposure } from '../src/core/lighting.ts'
import { ling } from '../src/world/forest-plants.ts'
import { earthGrain } from '../src/world/grain.ts'
import { layFlat } from '../src/world/training.ts'
import { weigh } from '../src/world/turf.ts'

test('a day takes in more light than a night, with the effects and without', () => {
  for (const enhanced of [true, false]) assert.ok(exposure(1, enhanced) > exposure(0.5, enhanced) && exposure(0.5, enhanced) > exposure(0, enhanced))
  assert.equal(exposure(1, true), exposure(1, false))
  assert.ok(exposure(0, false) > exposure(0, true), 'no glow helps the lamps')
})

test("the earth's grain is as long as it is wide", () => {
  const at = (x: number, z: number) => { const [u, v] = earthGrain(x, 0, z); return [u, v] as const }
  const lengths = Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return Math.hypot(...at(Math.cos(a), Math.sin(a))) })
  assert.ok(Math.max(...lengths) / Math.min(...lengths) < 1.01, lengths.join(' '))
})

test('a shadow lies on the slope it falls on', () => {
  const sheet = new Object3D(), n = new Vector3()
  for (const [east, south] of [[0, 0], [0.4, 0], [0, 0.4], [-0.5, 0.3], [0.7, -0.6]] as const) {
    layFlat(sheet, east, south)
    n.set(0, 0, 1).applyEuler(sheet.rotation)
    assert.ok(n.distanceTo(new Vector3(-east, 1, -south).normalize()) < 1e-6, `${east} ${south} ${n.toArray()}`)
  }
})

test('a pixel of a blade weighs as much as the blade covers', () => {
  const out = weigh(new Uint8ClampedArray([200, 100, 50, 255, 200, 100, 50, 0, 255, 255, 255, 128]))
  assert.deepEqual([...out.slice(0, 8)], [200, 100, 50, 255, 0, 0, 0, 0])
  // Half of white, in linear light.
  assert.ok(Math.abs(out[8]! - 188) <= 1 && out[11] === 128)
})

test('ling is small, whole and cheap', () => {
  const g = ling()
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  assert.ok(max.y > 0.18 && max.y < 0.42 && min.y > -0.03, `${min.y} ${max.y}`)
  assert.ok(Math.max(-min.x, max.x, -min.z, max.z) < 0.3)
  assert.ok(g.index!.count / 3 < 1000, String(g.index!.count / 3))
  for (const name of ['position', 'normal', 'color']) assert.ok(g.getAttribute(name).array.every(Number.isFinite), name)
})
