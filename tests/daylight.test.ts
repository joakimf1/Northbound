import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sunLevels, celestialDirection } from '../src/world/daylight.ts'
import { sunAt, secondsAt } from '../src/simulation/calendar.ts'
test('lighting follows seasonal altitude and lamps fade at dawn', () => {
  const levels = (season: 'summer' | 'winter', hour: number) =>
    sunLevels(
      sunAt(secondsAt({ year: 1, season, dayOfSeason: 1, hour })).elevation,
    )
  assert.ok(levels('summer', 18).daylight > levels('winter', 18).daylight)
  assert.equal(levels('summer', 12).lamps, 0)
  assert.equal(levels('winter', 0).lamps, 1)
  assert.ok(sunLevels(7).lamps > 0 && sunLevels(7).lamps < 1)
  const v = sunAt(35000).direction
  assert.equal(celestialDirection(v).y, v.y)
})

import { moonAt } from '../src/world/night.ts'
test('lunar illumination repeats with the synodic month', () => {
  const month = 29.53 * 86400
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    const m = moonAt(phase * month)
    assert.ok(Math.abs(m.direction.length() - 1) < 1e-7)
    assert.ok(Math.abs(m.lit - moonAt((phase + 1) * month).lit) < 1e-7)
    assert.ok(Math.abs(m.lit + moonAt((phase + 0.5) * month).lit - 1) < 1e-7)
  }
})

import { morningMist } from '../src/world/mist.ts'
test('morning banks form near sunrise and disperse before noon', () => {
  assert.equal(morningMist(0.25, 4), 1)
  assert.equal(morningMist(0.25, -9), 0)
  assert.equal(morningMist(0.4, 25), 0)
  assert.equal(morningMist(0.75, 4), 0)
})
