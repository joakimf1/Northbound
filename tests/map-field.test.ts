import { test } from 'node:test'
import assert from 'node:assert/strict'
import { between, contourStep, distanceFrom, finish, heavy, plan, soften, summits, survey, trace, type Line } from '../src/ui/map/field.ts'

const over = (height: (x: number, z: number) => number, half = 40, cell = 2) =>
  finish(survey(height, plan({ x0: -half, z0: -half, x1: half, z1: half }, cell)))
const inside = ({ points }: Line) => {
  let area = 0
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length
    area += points[i]! * points[j + 1]! - points[j]! * points[i + 1]!
  }
  return area / 2
}

test('a contour round a hill is one closed ring at the right distance', () => {
  const lines = trace(over((x, z) => 30 - Math.hypot(x, z)), 10)
  assert.equal(lines.length, 1)
  assert.equal(lines[0]!.closed, true)
  for (let i = 0; i < lines[0]!.points.length; i += 2)
    assert.ok(Math.abs(Math.hypot(lines[0]!.points[i]!, lines[0]!.points[i + 1]!) - 20) < 0.1)
  // Higher ground lies to the right: a hill runs one way, a hollow the other.
  const hollow = trace(over((x, z) => Math.hypot(x, z)), 20)
  assert.equal(hollow.length, 1)
  assert.ok(inside(lines[0]!) > 0 && inside(hollow[0]!) < 0)
})

test('saddles, steps and the edge of the sheet leave no loose or crossing ends', () => {
  const rough = over((x, z) => 6 * Math.sin(x * 0.31) * Math.cos(z * 0.27) + 3 * Math.sin(x * 0.9 + z * 0.7), 60, 3)
  for (const level of [-4, -1, 0, 0.5, 2, 5]) {
    const lines = trace(rough, level)
    assert.ok(lines.length > 4)
    for (const { points, closed } of lines) {
      for (let i = 0; i < points.length; i += 2) assert.ok(Math.abs(between(rough, points[i]!, points[i + 1]!) - level) < 0.6)
      const ends = [points[0]!, points[1]!, points.at(-2)!, points.at(-1)!]
      // A line that is not a ring runs from edge to edge of the sheet.
      if (!closed) {
        const { cell, i0, j0, cols, rows } = rough
        const rim = (x: number, z: number) => Math.min(x / cell - i0, i0 + cols - 1 - x / cell, z / cell - j0, j0 + rows - 1 - z / cell)
        assert.ok(rim(ends[0]!, ends[1]!) < 1e-3 && rim(ends[2]!, ends[3]!) < 1e-3)
      }
      for (let i = 2; i < points.length; i += 2)
        assert.ok(Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!) <= 3 * Math.SQRT2 + 1e-4)
    }
  }
})

test('a sheet takes over the heights it shares with the last one', () => {
  let asked = 0
  const height = (x: number, z: number) => (asked++, x * 0.5 + z)
  const first = finish(survey(height, plan({ x0: 0, z0: 0, x1: 60, z1: 60 }, 2)))
  const all = asked
  const moved = finish(survey(height, plan({ x0: 10, z0: 6, x1: 70, z1: 66 }, 2), first))
  assert.ok(asked - all < all * 0.35)
  for (const [x, z] of [[12, 8], [33.4, 41.2], [69, 65]] as const) assert.ok(Math.abs(between(moved, x, z) - (x * 0.5 + z)) < 1e-3)
  // Another scale starts over.
  asked = 0
  finish(survey(height, plan({ x0: 0, z0: 0, x1: 60, z1: 60 }, 4), first))
  assert.ok(asked > 200)
})

test('distance to land is exact to within a cell, and tops stand apart', () => {
  const sea = distanceFrom(over((x, z) => 12 - Math.hypot(x, z), 40, 1), 0)
  for (const [x, z] of [[30, 0], [0, -25], [20, 20], [3, 2]] as const)
    assert.ok(Math.abs(between(sea, x, z) - Math.max(0, Math.hypot(x, z) - 12)) < 1)
  assert.ok(Math.abs(between(soften(sea, 2), 30, 0) - 18) < 1)
  const none = distanceFrom(over(() => -1, 10, 1), 0)
  assert.ok(none.y.every((v) => v > 1e5))
  const two = (x: number, z: number) => Math.max(20 - Math.hypot(x - 15, z), 14 - Math.hypot(x + 15, z - 3), 13.5 - Math.hypot(x + 12, z - 3))
  assert.deepEqual(summits(over(two, 40, 1), 10).map(({ x, z }) => [x, z]).slice(0, 2), [[15, 0], [-15, 3]])
})

test('contours keep apart at every scale and every fifth is heavy', () => {
  let last = 0
  for (const scale of [12, 6, 3, 1.5, 0.7, 0.3, 0.15]) {
    const step = contourStep(scale)
    assert.ok(step >= last && (step / 0.6) * scale >= 7 || step === 100)
    last = step
  }
  assert.deepEqual([0, 5, 10, 25, 30].map((level) => heavy(level, 5)), [true, false, false, true, false])
})
