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
