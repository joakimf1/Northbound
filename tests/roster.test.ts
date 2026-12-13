import { hallSeats, onHallFloor } from '../src/world/hall-layout.ts'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { createLand, creek, hutDistance } from '../src/world/cove.ts'
import { dwellings } from '../src/world/ravnhavn-layout.ts'
import {
  fitRoutine,
  furniture,
  furnitureSize,
  legs,
  offsetFor,
  residents,
  stepAt,
  yawToward,
  asleep,
  bedtime,
  type Furniture,
} from '../src/world/roster.ts'

const land = createLand()
const onPier = (x: number, z: number) =>
  Math.abs(x) < 1.2 && z > -6 && z < 4.1

/** Distance from a point to a furniture piece's footprint rectangle. */
function gap(f: Furniture, x: number, z: number) {
  const { w, d } = furnitureSize[f.kind]
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  // World offset into the prop's local frame (yaw about +Y).
  const lx = c * (x - f.x) - s * (z - f.z)
  const lz = s * (x - f.x) + c * (z - f.z)
  return Math.hypot(
    Math.max(0, Math.abs(lx) - w / 2),
    Math.max(0, Math.abs(lz) - d / 2),
  )
}

/** Clear ground for a standing person (or a prop of `size` metres). */
function assertClear(label: string, x: number, z: number, deck: boolean, size = 0) {
  if (!deck) {
    assert.ok(land.height(x, z) > 0.8, label + ' is in the water')
    assert.ok(hutDistance(x, z) > 0.8, label + ' is inside the hut')
    assert.ok(Math.abs(x - creek(z)) > 2.5, label + ' is in the creek')
  }
  for (const t of land.trees)
    assert.ok(
      Math.hypot(t.x - x, t.z - z) > 1 + t.size * 0.04 + size,
      label + ' is inside a tree',
    )
  for (const rock of land.rocks)
    assert.ok(
      Math.hypot(rock.x - x, rock.z - z) > 0.6 + rock.size * 0.5 + size,
      label + ' is inside a rock',
    )
}

test('resident ids, files, rigs and routines are well formed', () => {
  assert.equal(new Set(residents.map((r) => r.id)).size, residents.length)
  assert.equal(new Set(residents.map((r) => r.file)).size, residents.length)
  for (const r of residents) {
    assert.match(r.id, /^ravnhavn:npc\/[a-z-]+$/)
    assert.ok(r.stature > 1.5 && r.stature < 2, r.id + ' stature')
    assert.ok(r.walkCycle > 0.8 && r.walkCycle < 1.6, r.id + ' walk cycle')
    assert.ok(r.stops.length > 0)
    for (const stop of r.stops) {
      assert.ok(stop.routine.length > 0)
      for (const step of stop.routine) assert.ok(step.seconds > 0)
      if (stop.seat) {
        const bench = furniture.find((f) => f.id === stop.seat)
        const hallSeat = Object.values(hallSeats).some((h) => h.id === stop.seat)
        assert.ok(bench?.kind === 'bench' || hallSeat, r.id + ' sits on a missing bench')
        // Only residents with an evening in the hall move between seats.
        if (r.evening === undefined)
          assert.equal(r.stops.length, 1, 'seated residents stay seated')
        for (const step of stop.routine) assert.match(step.clip, /^Sitting/)
      }
    }
  }
})

test('posts are on clear ground, apart from each other and from props', () => {
  for (const r of residents)
    for (const stop of r.stops) {
      if (stop.pass || stop.indoors) continue
      assertClear(r.id, stop.x, stop.z, stop.y !== undefined)
      for (const f of furniture)
        if (f.id !== stop.seat)
          assert.ok(gap(f, stop.x, stop.z) > 0.3, r.id + ' stands in ' + f.id)
    }
  const posts = residents.flatMap((r) =>
    r.stops.filter((s) => !s.pass && !s.indoors).map((s) => ({ r, s })),
  )
  for (const a of posts)
    for (const b of posts)
      if (a.r !== b.r)
        assert.ok(
          Math.hypot(a.s.x - b.s.x, a.s.z - b.s.z) > 1.2,
          a.r.id + ' crowds ' + b.r.id,
        )
})

/** On the doorstep of a house (graded, even where the creek runs close). */
const doorstep = (x: number, z: number) =>
  dwellings.some((d) => Math.abs(x - d.x) < 0.6 && Math.abs(z - (d.z - d.d / 2) + 0.7) < 0.9)

test('walking routes stay on land and clear of props, houses and obstacles', () => {
  for (const r of residents) {
    if (r.stops.length < 2) continue
    legs(r).forEach(([from, to], i) => {
      const length = Math.hypot(to.x - from.x, to.z - from.z)
      // The last steps through a door into a house.
      const door = [from, to].some((s) => s.indoors)
      if (door) {
        assert.ok(length < 2.5 && Math.abs(to.x - from.x) < 0.05, `${r.id} enters off the door line`)
        return
      }
      for (let d = 0; d <= length; d += 0.25) {
        const x = from.x + ((to.x - from.x) * d) / length
        const z = from.z + ((to.z - from.z) * d) / length
        const label = `${r.id} leg ${i} at (${x.toFixed(1)}, ${z.toFixed(1)})`
        if (!doorstep(x, z)) assertClear(label, x, z, onPier(x, z) || onHallFloor(x, z))
        for (const f of furniture) {
          // Getting up from (or sitting down on) a bench starts at its edge.
          const seat = [from, to].find((s) => s.seat === f.id)
          if (seat && Math.hypot(x - seat.x, z - seat.z) < 0.9) continue
          assert.ok(gap(f, x, z) > 0.3, label + ' crosses ' + f.id)
        }
        for (const h of dwellings)
          assert.ok(
            Math.abs(x - h.x) > h.w / 2 + 0.4 || Math.abs(z - h.z) > h.d / 2 + 0.4,
            label + ' crosses ' + h.id,
          )
        for (const site of sites)
          assert.ok(
            Math.abs(x - site.x) > site.w / 2 + 0.2 || Math.abs(z - site.z) > site.d / 2 + 0.2,
            label + ' crosses ' + site.id,
          )
      }
    })
  }
})

test('everyone but the guard has a home and a way to bed and back', () => {
  for (const r of residents) {
    if (r.id === 'ravnhavn:npc/guard') {
      assert.equal(r.watch, 0)
      continue
    }
    assert.ok(r.bed !== undefined && r.home, r.id + ' has no bed')
    const bed = r.stops[r.bed]!
    assert.ok(bed.indoors)
    const house = dwellings.find((d) => d.id === r.home)!
    assert.ok(Math.abs(bed.x - house.x) < house.w / 2 && Math.abs(bed.z - house.z) < house.d / 2, r.id + ' sleeps outside')
  }
  // Late to bed, early up, and not all at once.
  const times = residents.map((r) => bedtime(r.id))
  for (const t of times) {
    assert.ok(t.from >= 22.5 && t.from < 23.5 && t.to >= 5.75 && t.to < 6.5)
    assert.ok(asleep('x', 0) && !asleep('x', 12))
  }
  assert.ok(new Set(times.map((t) => t.from.toFixed(2))).size > 5)
})

test('furniture stands on clear ground', () => {
  assert.equal(new Set(furniture.map((f) => f.id)).size, furniture.length)
  for (const f of furniture) {
    assert.match(f.id, /^ravnhavn:prop\/[a-z-]+$/)
    const { w, d } = furnitureSize[f.kind]
    assertClear(f.id, f.x, f.z, f.y !== undefined, Math.hypot(w, d) / 2 - 0.3)
    if (f.y !== undefined) assert.ok(onPier(f.x, f.z), f.id + ' is off the pier')
  }
})

test('yawToward turns the -Z forward axis toward the target', () => {
  const look = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })
  for (const [x, z] of [
    [0, -5],
    [5, 0],
    [0, 5],
    [-3, -4],
  ] as const) {
    const f = look(yawToward({ x: 0, z: 0 }, { x, z }))
    const length = Math.hypot(x, z)
    assert.ok(Math.abs(f.x - x / length) < 1e-9)
    assert.ok(Math.abs(f.z - z / length) < 1e-9)
  }
})

test('routines wrap around, report step starts and offsets are stable', () => {
  const routine = [
    { clip: 'A', seconds: 2 },
    { clip: 'B', seconds: 3 },
  ]
  assert.equal(stepAt(routine, 0).clip, 'A')
  assert.equal(stepAt(routine, 1.99).clip, 'A')
  assert.equal(stepAt(routine, 2).clip, 'B')
  assert.equal(stepAt(routine, 2.5).start, 2)
  assert.equal(stepAt(routine, 5).clip, 'A')
  assert.equal(stepAt(routine, 6).start, 5)
  assert.equal(stepAt(routine, -0.5).clip, 'B')
  assert.equal(offsetFor('x'), offsetFor('x'))
  assert.ok(offsetFor('x') >= 0 && offsetFor('x') < 1)
})

test('fitted routines end on whole clip loops', () => {
  const durations = new Map([
    ['Hammer', 2.4],
    ['Wipe', 5],
  ])
  const fitted = fitRoutine(
    [
      { clip: 'Hammer', seconds: 10 },
      { clip: 'Wipe', seconds: 1 },
      { clip: 'Unknown', seconds: 3 },
    ],
    durations,
    () => 1.2,
  )
  assert.equal(fitted[0]!.seconds, 12) // 12 s ≈ 5 loops of 2.4 s
  assert.equal(fitted[1]!.seconds, 5) // never less than one loop
  assert.ok(Math.abs(fitted[2]!.seconds - 3.6) < 1e-9)
})

test('every routine clip exists in the resident GLB', async () => {
  // The resident files are packed with meshopt (tools/pack-characters.mjs).
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  for (const r of residents) {
    const doc = await io.read('public/assets/characters/' + r.file)
    const names = new Set(
      doc
        .getRoot()
        .listAnimations()
        .map((a) => a.getName()),
    )
    for (const stop of r.stops)
      for (const step of stop.routine)
        assert.ok(names.has(step.clip), r.id + ' lacks clip ' + step.clip)
    if (r.stops.length > 1) assert.ok(names.has('Walking'), r.id + ' cannot walk')
  }
})

import { sites, cleared } from '../src/world/sites.ts'
test('market, workshop and boat frames clear residents, pier and trees', () => {
  assert.equal(new Set(sites.map((s) => s.id)).size, 3)
  for (const r of residents)
    for (const [i, s] of r.stops.entries())
      // Waypoints may cross the hall's eaves margin at its door.
      if (!onHallFloor(s.x, s.z) && !s.pass && !s.indoors)
        assert.equal(cleared(s.x, s.z, 0.36), false, r.name + ' stop ' + i)
  for (const f of furniture) {
    const { w, d } = furnitureSize[f.kind]
    // Footprint corners after the prop's yaw.
    const c = Math.abs(Math.cos(f.yaw)),
      s = Math.abs(Math.sin(f.yaw))
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        assert.equal(
          cleared(f.x + (sx * (c * w + s * d)) / 2, f.z + (sz * (s * w + c * d)) / 2, 0.05),
          false,
          f.id,
        )
  }
  for (const t of land.trees) assert.equal(cleared(t.x, t.z, 1), false)
  for (let z = -6; z <= 25; z += 0.2) assert.equal(cleared(0, z, 1.45), false)
})
