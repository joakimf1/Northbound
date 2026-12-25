import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Group, PointLight } from 'three'
import { masonry } from '../src/hollows/cavern.ts'
import { drip, impacts, springs, torchlight } from '../src/hollows/damp-air.ts'
import { bed, waterline } from '../src/hollows/layout.ts'
import { Joinery } from '../src/world/joinery.ts'

test('each ripple starts when a falling drop reaches the water directly under its tip', () => {
  const sources = springs(masonry(new Joinery(172)))
  assert.equal(sources.length, impacts().length)
  assert.equal(new Set(sources).size, sources.length)
  for (const tip of sources) {
    assert.ok(bed(tip.x, tip.z) < waterline - 0.17)
    const fall = -drip(tip, 0, 0).age
    assert.equal(drip(tip, 0, 0).y, tip.y)
    assert.ok(drip(tip, 0, fall - 0.01).y > waterline)
    assert.deepEqual(drip(tip, 0, fall), { age: 0, y: waterline })
    assert.ok(drip(tip, 0, fall + 0.1).age > 0)
  }
})

test('torch flicker is bounded, local to each shaft and independent of frame rate', () => {
  const root = new Group()
  const lamps = [81, 111].map((x) => {
    const light = new PointLight(0xff9748, 17)
    return { light, update: torchlight(root, light, x, 31.6) }
  })
  for (const { light, update } of lamps) {
    update(1)
    const first = light.intensity
    for (let i = 0; i < 360; i++) {
      update(i / 60)
      assert.ok(light.intensity > 13 && light.intensity < 21)
    }
    update(1)
    assert.equal(light.intensity, first)
  }
  assert.notEqual(lamps[0]!.light.intensity, lamps[1]!.light.intensity)
})
