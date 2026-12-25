import assert from 'node:assert/strict'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { createLand, trail } from '../src/world/cove.ts'
import { regionHeight } from '../src/world/region.ts'
import { houses } from '../src/world/hrafnfjord.ts'
import { dwellings, lanes } from '../src/world/ravnhavn-layout.ts'
import { hallLane } from '../src/world/hall-layout.ts'
import { coastPath, fallsSpur, rangePath } from '../src/world/routes.ts'

await RAPIER.init()
const motor = new Motor(createLand())
type Path = readonly (readonly [number, number])[]

function follow(route: Path, y?: number) {
  const [x, z] = route[0]!
  motor.reset({ x, z }, y ?? regionHeight(x, z))
  for (const [tx, tz] of route.slice(1)) {
    const budget = (3 + 2 * Math.hypot(tx - motor.current.x, tz - motor.current.z)) / STEP
    for (let i = 0; ; i++) {
      const p = motor.current,
        dx = tx - p.x,
        dz = tz - p.z,
        d = Math.hypot(dx, dz)
      if (d < 0.23) break
      assert.ok(i < budget, 'stopped at ' + [p.x, p.y, p.z].map((v) => v.toFixed(2)) + ' toward ' + [tx, tz])
      motor.step(STEP, { x: dx / d, z: dz / d, pace: 'walk', jump: false })
    }
  }
}

for (const [i, lane] of lanes.entries()) test('village lane ' + i, () => follow(lane))
for (const offset of [-0.43, 0, 0.43])
  test('inland trail past the shed ' + offset, () =>
    follow(Array.from({ length: 13 }, (_, i) => [trail(64 + i) + offset, 64 + i] as const)),
  )
test('footbridge to the hall floor', () => follow([...hallLane, [15.4, 15]]))
test('side door out to the coast', () => follow([[27, 12.1], [27, 10], ...coastPath.slice(1)], 2.45))
test('range', () => follow(rangePath))
test('waterfall overlook', () => follow(fallsSpur))

test('last farm rise in reverse', () => follow([...lanes[3]].reverse()))
test('inside the smallholding', () =>
  follow([
    [-8.85, 64],
    [-9, 65],
    [-9, 67.7],
    [-10.22, 67.7],
  ]))
test('inside the forge', () =>
  follow([
    [-10.3, 20.55],
    [-12.65, 20.55],
  ]))
test('from the coast to the first slab', () =>
  follow([
    [76, 3.5],
    [76, 9],
    [72, 13],
    [70, 15.5],
  ]))
test('through the broken door at Ash Fold', () =>
  follow([
    [78, 25.4],
    [78, 31],
    [78, 25.4],
  ]))
test('through the broken door at Riven Farm', () =>
  follow([
    [105, 17],
    [105, 22],
    [105, 17],
  ]))
test('approach the second slab', () =>
  follow([
    [112, 28],
    [112, 35.45],
  ]))
test('ford the pool between both tomb ladders', () =>
  follow(
    [
      [81, 31.6],
      [81, 39],
      [95, 39],
      [111, 39],
      [111, 31.6],
    ],
    4,
  ))
test('the western gallery loops to the wreck', () =>
  follow(
    [
      [81, 31.6],
      [81, 51],
      [87, 51],
      [87, 57],
      [111, 57],
      [111, 39],
    ],
    4,
  ))

test('climb the training stairs without jumping', () => {
  const course = new Motor()
  try {
    course.reset({ x: 0, z: 17 })
    for (let i = 0; i < 245; i++) course.step(STEP, { x: 0, z: -1, pace: 'walk', jump: false })
    assert.ok(course.current.y > 2.15 && course.current.z < 13, JSON.stringify(course.current))
  } finally {
    course.dispose()
  }
})
for (const h of [...houses, ...dwellings])
  test('approach the door at ' + h.x + ',' + h.z, () => {
    const yaw = 'yaw' in h ? h.yaw : 0
    const front = (d: number) =>
      [h.x - Math.sin(yaw) * (h.d / 2 + d), h.z - Math.cos(yaw) * (h.d / 2 + d)] as const
    follow([front(2.4), front(0.66)])
  })


test('approach the split stone and the grove', () =>
  follow([
    [87, 18],
    [87, 21],
    [90, 21],
    [91, 23],
  ]))
test('approach the antler stone', () =>
  follow([
    [99, 38],
    [99, 41],
  ]))
test('the passage opens out at the troll and the second pool', () =>
  follow(
    [
      [99, 39],
      [99, 51],
      [105, 51],
      [105, 57],
    ],
    4,
  ))
test('inland trail from the pier to the cart roads', () =>
  follow(Array.from({ length: 376 }, (_, i) => [trail(i + 5), i + 5] as const)))

test('walk the Fox Howe sequence, then reach the coffer', () =>
  follow([[81, 51], [81, 57.4], [83, 57.4], [86, 57.4], [80, 57.4], [89, 57.4]], 4))
test('walk the Whale Howe sequence, then reach the coffer', () =>
  follow([[111, 33.6], [104, 32.6], [98, 32.6], [101, 32.6], [107, 32.6]], 4))

test.after(() => motor.dispose())
