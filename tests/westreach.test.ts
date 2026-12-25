// The land of Westreach as numbers and as physics: everything below reads the
// same ground the picture is made from.
import RAPIER from '@dimforge/rapier3d-compat'
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { Motor } from '../src/character/motor.ts'
import { columns } from '../src/westreach/basalt.ts'
import { berth, boards, boats, bridge, built, fold, hay, houses, jetty, landing } from '../src/westreach/fossavik.ts'
import { area, cell, ground as groundOf, measure, type Ground } from '../src/westreach/ground.ts'
import { falls, growth, height, mouth, outlet, places, river, riverHalf, riverLevel, shore, ways, wayDistance } from '../src/westreach/land.ts'
import { nameOf, soundsOf, underfoot } from '../src/westreach/ambience.ts'
import { hjaltiAtHome, westerners } from '../src/westreach/roster.ts'
import { realm, surface } from '../src/westreach/solids.ts'
import { anvil, ashore, beach, gangway, logs, loom, vein } from '../src/westreach/spots.ts'
import { regionHeight } from '../src/world/region.ts'
import { residents } from '../src/world/roster.ts'

let ground: Ground, motor: Motor
before(async () => {
  await RAPIER.init()
  const work = measure()
  let step = work.next()
  while (!step.done) step = work.next()
  ground = step.value
  motor = new Motor(undefined, realm(ground, columns(ground), growth))
})
const floor = (x: number, z: number) => boards(x, z) ?? ground.at(x, z)
const stand = (x: number, z: number, yaw = 0) => motor.reset({ x, z }, floor(x, z) + 0.05, yaw)
/** Jogs toward a point, for at most `patience` seconds. Returns how far off it ended. */
function go(x: number, z: number, patience = 40) {
  const at = () => Math.hypot(motor.current.x - x, motor.current.z - z)
  for (let t = 0; t < patience && at() > 0.9; t += 1 / 30) {
    const d = at()
    const fell = motor.step(1 / 30, { x: (x - motor.current.x) / d, z: (z - motor.current.z) / d, pace: 'jog', jump: false })
    assert.ok(!fell, `fell into the water on the way to ${x}, ${z}`)
  }
  return at()
}

test('the river runs downhill from the lake to the sea, inside its bed', () => {
  let last = Infinity
  for (let z = outlet; z < mouth; z += 2) {
    const level = riverLevel(z)
    assert.ok(level <= last + 1e-6, `uphill at ${z}`)
    last = level
    // At the falls the water drops free into the pool.
    if (z > falls.z - 2 && z < falls.z + 30) continue
    if (z < mouth - 6) assert.ok(height(river(z), z) < level - 0.2, `dry at ${z}`)
  }
  assert.ok(Math.abs(riverLevel(mouth)) < 0.3, 'it meets the sea level with it')
})

test('houses stand on level ground, clear of each other, of the paths and of the water', () => {
  for (const h of houses) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw)
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
      const px = h.x + (x * h.w * c + z * h.d * s) / 2, pz = h.z + (-x * h.w * s + z * h.d * c) / 2
      assert.ok(Math.abs(ground.at(px, pz) - h.y) < 0.12, `${h.id}: ${ground.at(px, pz)} against ${h.y}`)
      assert.ok(h.y > 0.9, h.id)
    }
    for (const other of houses) if (other !== h) assert.ok(Math.hypot(other.x - h.x, other.z - h.z) > (Math.min(h.w, h.d) + Math.min(other.w, other.d)) / 2 + 2, `${h.id} and ${other.id}`)
    assert.ok(wayDistance(h.x, h.z) > Math.min(h.w, h.d) / 2, h.id)
  }
})

test('nothing grows in houses, on the bridge, on paths or in the river', () => {
  let trees = 0, rocks = 0
  for (let i = -9; i < 9; i++) for (let j = -11; j < 4; j++) {
    const here = growth(i, j)
    trees += here.trees.length
    rocks += here.rocks.length
    for (const t of [...here.trees, ...here.rocks]) {
      assert.ok(wayDistance(t.x, t.z) >= 1.9)
      assert.ok(t.y > 1)
      if (t.z > outlet && t.z < mouth) assert.ok(Math.abs(t.x - river(t.z)) > riverHalf(t.z))
      assert.ok(!houses.some((h) => Math.hypot(h.x - t.x, h.z - t.z) < Math.min(h.w, h.d) / 2))
    }
  }
  assert.ok(trees > 300 && rocks > 500, `${trees} trees, ${rocks} rocks`)
  assert.deepEqual(growth(2, -3), growth(2, -3), 'the same every time one comes back')
})

test('the body stands on exactly the ground that is drawn, and on the boards', () => {
  for (const [x, z] of [[-28, 29], [12, -10], [-110, -40], [118, -70], [60, -270], [-70, -330], [250, -20], [-150, 60], [landing.x, landing.z], [bridge.x, bridge.z]] as const) {
    stand(x, z)
    for (let i = 0; i < 12; i++) motor.step(1 / 60, { x: 0, z: 0, pace: 'walk', jump: false })
    assert.ok(motor.current.grounded, `in the air at ${x}, ${z}`)
    // The bridge is drawn with a slight arch.
    assert.ok(Math.abs(motor.current.y - floor(motor.current.x, motor.current.z)) < 0.09, `${x}, ${z}: ${motor.current.y} against ${floor(x, z)}`)
  }
})

test('a wall that runs aslant ends in a line, whichever way it runs', () => {
  const { cols, rows, x0, z0 } = area
  // The middle of the squares that the edge of the wall goes through.
  const along = (high: (i: number, j: number) => boolean, square: (k: number) => [i: number, j: number]) => {
    const wall = groundOf(Float32Array.from({ length: cols * rows }, (_, k) => (high(k % cols, Math.floor(k / cols)) ? 6 : 0)))
    return Array.from({ length: 9 }, (_, k) => square(k)).map(([i, j]) => wall.at(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell))
  }
  assert.deepEqual(along((i, j) => i > j, (k) => [40 + k, 40 + k]), Array(9).fill(0), 'high ground in the north-east')
  assert.deepEqual(along((i, j) => i + j < 80, (k) => [30 + k, 49 - k]), Array(9).fill(0), 'high ground in the north-west')
  // Gentle ground keeps to the split of the solid ground.
  assert.equal(groundOf(Float32Array.from({ length: cols * rows }, (_, k) => (k % cols > Math.floor(k / cols) ? 1 : 0))).at(x0 + 40.5 * cell, z0 + 40.5 * cell), 0.5)
})

test('every path can be walked both ways, over the ramp and the bridge', () => {
  for (const [name, way] of Object.entries(ways))
    for (const line of [way, [...way].reverse()]) {
      stand(...line[0]!)
      for (const [x, z] of line.slice(1)) assert.ok(go(x, z) < 0.95, `${name}: stopped at ${motor.current.x.toFixed(1)}, ${motor.current.z.toFixed(1)} before ${x}, ${z}`)
    }
})

test('walls, the ship and the boats stop the traveller', () => {
  const hall = houses[0]!
  // Its gable faces east, and the long wall south.
  stand(hall.x + hall.d / 2 + 3, hall.z)
  assert.ok(go(hall.x, hall.z, 6) > hall.d / 2, 'through the gable of the hall')
  stand(hall.x, hall.z + hall.w / 2 + 3)
  assert.ok(go(hall.x, hall.z, 6) > hall.w / 2, 'through the wall of the hall')
  stand(jetty.x, berth.z)
  assert.ok(go(berth.x + 1, berth.z, 4) > 1.5, 'through her side')
  for (const b of boats) {
    stand(b.x, b.z + 5)
    // He slides along her side.
    assert.ok(go(b.x, b.z, 5) > 1, 'through a boat')
  }
})

test('whoever wades out of their depth comes ashore on the jetty', () => {
  stand(-60, shore(-60) - 4)
  let fell = false
  for (let i = 0; i < 60 * 60 && !fell; i++) fell = motor.step(1 / 60, { x: 0, z: 1, pace: 'jog', jump: false })
  assert.ok(fell)
  assert.ok(Math.hypot(motor.current.x - landing.x, motor.current.z - landing.z) < 0.1)
  assert.equal(surface(-60, shore(-60) + 40), 0)
})

test('people keep to dry ground clear of walls, and their names are their own', () => {
  assert.equal(new Set(westerners.map((w) => w.resident.id)).size, westerners.length)
  for (const { resident } of westerners) {
    assert.match(resident.id, /^westreach:npc\/[a-z]+$/)
    assert.ok(!residents.some((r) => r.name === resident.name), `${resident.name} already lives in Ravnhavn`)
    for (const stop of resident.stops) {
      const y = floor(stop.x, stop.z)
      assert.ok(y > 0.35, `${resident.name} stands in the sea`)
      assert.ok(y > surface(stop.x, stop.z) || y > 0.5, resident.name)
    }
  }
  // Hjalti waits on dry sand at home, with room to be put ashore beside him.
  assert.equal(hjaltiAtHome.resident.name, 'Hjalti')
  assert.ok(regionHeight(beach.x, beach.z) > 0.35 && regionHeight(ashore.x, ashore.z) > 0.35)
  assert.ok(Math.hypot(ashore.x - beach.x, ashore.z - beach.z) > 1.2)
})

test('everything there is to do lies within reach on foot', () => {
  for (const [name, spot, reach] of [
    ['gangway', gangway, 3.2], ['vein', vein, 3], ['driftwood', logs[0], 3.6], ['beacon', places.beacon, 4.6], ['cliffs', places.cliffs, 8],
    ['anvil', anvil, 3], ['loom', loom, 3], ['spring', { x: places.spring.x + 4.2, z: places.spring.z + 3.2 }, 3],
  ] as const) {
    const near = Object.values(ways).flat().reduce((a, b) => (Math.hypot(a[0] - spot.x, a[1] - spot.z) < Math.hypot(b[0] - spot.x, b[1] - spot.z) ? a : b))
    stand(...near)
    assert.ok(go(spot.x, spot.z, 25) < reach, `${name}: ended ${Math.hypot(motor.current.x - spot.x, motor.current.z - spot.z).toFixed(1)} m away`)
  }
})

test('each part of the land has its name, its sounds and its footing', () => {
  assert.equal(nameOf(landing.x, landing.z), 'Fossavik')
  assert.equal(nameOf(falls.x, falls.z), 'The Foss')
  assert.equal(nameOf(60, -470), 'High Plain')
  const at = (p: { x: number; z: number }, hour = 12) => soundsOf(p.x, height(p.x, p.z), p.z, hour)
  assert.ok(at(falls).falls > 0.9 && at(places.beacon).falls < 0.05)
  assert.ok(at(anvil).forge > 0.9 && at(anvil, 23).forge === 0)
  assert.ok(at(places.cliffs).gulls > 0.5 && at(places.cliffs, 1).gulls === 0)
  assert.equal(underfoot(jetty.x, 70, 0, false), 'wood')
  assert.equal(underfoot(bridge.x, bridge.z, 1, true), 'wood')
  assert.equal(underfoot(-60, shore(-60) - 5, 0, false), 'gravel')
  assert.equal(underfoot(-30, -20, 0, true), 'snow')
})

test('what is built is kept free of grass, and only that', () => {
  for (const h of houses) assert.ok(built(h.x, h.z), h.id)
  for (const r of hay) assert.ok(built(r.x, r.z))
  assert.ok(built(fold.x + fold.r, fold.z) && !built(fold.x, fold.z), 'the wall of the fold, not its grass')
  assert.ok(!built(-20, -30) && !built(100, -300))
})
