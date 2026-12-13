import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Village } from '../src/npc/village.ts'
import { residents } from '../src/world/roster.ts'
import { createLand } from '../src/world/cove.ts'
import {
  hall,
  hallBenches,
  hallHearth,
  hallPosts,
  hallSeats,
  hallWalls,
  walkingHeight,
} from '../src/world/hall-layout.ts'

const land = createLand()
const height = (x: number, z: number) => walkingHeight(x, z, land.height(x, z))
const durations = () =>
  new Map([
    ['Idle', 2],
    ['Walking', 1],
    ['Talk', 3],
    ['Sitting_Talk', 4],
  ])
const hour = 3600
const goers = residents.filter((r) => r.evening !== undefined)

test('three residents spend the evening in the hall', () => {
  assert.deepEqual(
    goers.map((r) => r.name),
    ['Hallvard', 'Ragnhild', 'Asmund'],
  )
  const seats = goers.map((r) => r.stops[r.evening!]!.seat)
  assert.equal(new Set(seats).size, 3)
  for (const id of seats)
    assert.ok(Object.values(hallSeats).some((s) => s.id === id))
})

test('at dusk they walk over the bridge to their seats; by day they are at their posts', () => {
  const village = new Village(goers, height, durations)
  village.syncSchedule(10 * hour, true)
  for (const r of goers) {
    const at = village.get(r.id)!.sample(1)
    assert.ok(Math.hypot(at.x - r.stops[0]!.x, at.z - r.stops[0]!.z) < 0.05)
  }
  // Walk them there from their day posts at 18:00 (not a jump).
  village.syncSchedule(17.99 * hour)
  const tick = 1 / 30
  let lowest = Infinity
  for (let t = 0; t < 240; t += tick) {
    village.step(tick, undefined, 18 * hour + t)
    for (const agent of village.agents) {
      const s = agent.sample(1)
      // Never in the creek bed: the bridge deck carries them.
      if (Math.abs(s.x - 8) < 2.2 && Math.abs(s.z - 14.6) < 0.8)
        lowest = Math.min(lowest, s.y)
    }
  }
  assert.ok(lowest > 1.6, 'walked through the creek: ' + lowest)
  for (const r of goers) {
    const s = village.get(r.id)!.sample(1)
    const seat = r.stops[r.evening!]!
    assert.ok(
      Math.hypot(s.x - seat.x, s.z - seat.z) < 0.05,
      r.name + ' not seated',
    )
    assert.ok(s.seated, r.name + ' is standing')
    assert.ok(Math.abs(s.y - hall.floor) < 1e-6)
  }
})

test('routes inside the hall keep clear of walls, benches, hearth and posts', () => {
  const walls = hallWalls()
  for (const r of goers)
    r.stops.forEach((from, i) => {
      const to = r.stops[(i + 1) % r.stops.length]!
      const length = Math.hypot(to.x - from.x, to.z - from.z)
      for (let d = 0; d <= length; d += 0.2) {
        const x = from.x + ((to.x - from.x) * d) / length,
          z = from.z + ((to.z - from.z) * d) / length
        const label = `${r.name} leg ${i} at ${x.toFixed(1)},${z.toFixed(1)}`
        for (const w of walls)
          assert.ok(
            Math.abs(x - w.x) > w.w / 2 + 0.25 ||
              Math.abs(z - w.z) > w.d / 2 + 0.25,
            label + ' crosses a wall',
          )
        const box = hallHearth
        assert.ok(
          Math.abs(x - box.x) > box.w / 2 + 0.3 ||
            Math.abs(z - box.z) > box.d / 2 + 0.3,
          label + ' crosses the hearth',
        )
        for (const p of hallPosts)
          assert.ok(
            Math.hypot(x - p.x, z - p.z) > p.radius + 0.4,
            label + ' hits a post',
          )
        // Benches: only the last 0.3 m to a seat may touch the bench edge.
        const nearSeat = [from, to].some(
          (s) => s.seat && Math.hypot(x - s.x, z - s.z) < 0.3,
        )
        if (!nearSeat)
          for (const b of hallBenches)
            assert.ok(
              Math.abs(x - b.x) > b.w / 2 + 0.2 ||
                Math.abs(z - b.z) > b.d / 2 + 0.2,
              label + ' walks over a bench',
            )
      }
    })
})
