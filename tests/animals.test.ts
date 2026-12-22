import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createLand } from '../src/world/cove.ts'
import { Herd, henKind, inside, resting, sheepKind, type Species } from '../src/world/herd.ts'
import { Rookery, perches } from '../src/world/ravens.ts'
import { FishJumps, ringTime } from '../src/world/fish-jumps.ts'
import { animalWave, type AnimalSound } from '../src/world/animal-sounds.ts'
import { house, shed } from '../src/world/homestead-layout.ts'
import { dwellings } from '../src/world/ravnhavn-layout.ts'

const land = createLand()

function run(herd: Herd, seconds: number, player?: { x: number; z: number; speed: number }, hour = 12) {
  for (let t = 0; t < seconds; t += 1 / 30) herd.step(1 / 30, player, hour)
}

function clearOf(kind: Species, x: number, z: number) {
  return kind.obstacles.every((o) => Math.hypot(x - o.x, z - o.z) >= o.r - 0.02)
}

test('the pasture and the yard are open ground: no trees or houses on them', () => {
  for (const kind of [sheepKind, henKind]) {
    for (const t of land.trees)
      assert.ok(!inside(kind.area, t.x, t.z), `tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)} in the ${kind.kind} area`)
    for (const d of dwellings)
      assert.ok(!inside(kind.area, d.x, d.z), `${d.id} in the ${kind.kind} area`)
  }
  assert.ok(!inside(henKind.area, house.x, house.z))
  assert.ok(!inside(henKind.area, shed.x, shed.z))
})

test('sheep graze and wander inside their pasture, clear of rocks and the barley', () => {
  const herd = new Herd(sheepKind, 7, 3, 2)
  let moved = 0
  const start = herd.beasts.map((b) => ({ x: b.x, z: b.z }))
  for (let minute = 0; minute < 6; minute++) {
    run(herd, 60)
    for (const b of herd.beasts) {
      assert.ok(inside(sheepKind.area, b.x, b.z), `sheep ${b.id} left the pasture`)
      assert.ok(clearOf(sheepKind, b.x, b.z), `sheep ${b.id} inside an obstacle`)
    }
  }
  herd.beasts.forEach((b, i) => (moved += Math.hypot(b.x - start[i]!.x, b.z - start[i]!.z)))
  assert.ok(moved > 3, 'the herd should drift as it grazes')
  // Lambs are smaller.
  assert.equal(herd.beasts.filter((b) => b.scale < 0.7).length, 2)
})

test('sheep run from a traveller who comes close, then stop to watch', () => {
  const herd = new Herd(sheepKind, 5, 8)
  run(herd, 5)
  const target = herd.beasts[0]!
  const player = { x: target.x + 1.5, z: target.z, speed: 1.4 }
  const before = Math.hypot(target.x - player.x, target.z - player.z)
  run(herd, 1.5, player)
  assert.equal(target.mode, 'flee')
  const after = Math.hypot(target.x - player.x, target.z - player.z)
  assert.ok(after > before + 1, `fled ${(after - before).toFixed(2)} m`)
  // The player stands back: it turns to watch, then grazes again.
  run(herd, 8, { x: player.x + 40, z: player.z, speed: 0 })
  assert.notEqual(target.mode, 'flee')
  for (const b of herd.beasts) assert.ok(inside(sheepKind.area, b.x, b.z))
})

test('a running traveller startles them from further away', () => {
  const herd = new Herd(sheepKind, 1, 4)
  run(herd, 1)
  const b = herd.beasts[0]!
  run(herd, 0.2, { x: b.x + 5.5, z: b.z, speed: 1.3 })
  assert.notEqual(b.mode, 'flee')
  run(herd, 0.2, { x: b.x + 5.5, z: b.z, speed: 4.5 })
  assert.equal(b.mode, 'flee')
})

test('at night sheep lie down and hens go into the shed; they come out by day', () => {
  const sheep = new Herd(sheepKind, 4, 5)
  const hens = new Herd(henKind, 6, 6)
  run(sheep, 30, undefined, 23)
  run(hens, 90, undefined, 23)
  for (const b of sheep.beasts) {
    assert.equal(b.mode, 'rest')
    assert.ok(b.rest > 0.9, 'lying down')
  }
  for (const b of hens.beasts) assert.ok(b.inside, `hen ${b.id} still out at night`)
  run(hens, 60, undefined, 9)
  assert.ok(hens.beasts.filter((b) => !b.inside).length >= 4, 'most hens out by morning')
  for (const b of hens.beasts.filter((b) => !b.inside))
    assert.ok(inside(henKind.area, b.x, b.z) || Math.hypot(b.x - henKind.roost!.x, b.z - henKind.roost!.z) < 1)
  // A load at night puts them straight to bed.
  const loaded = new Herd(henKind, 3, 9)
  loaded.seek(2)
  assert.ok(loaded.beasts.every((b) => b.inside))
  assert.ok(resting(sheepKind.night, 3) && !resting(sheepKind.night, 12))
})

test('hens keep to the yard and out of the house, shed and workbench', () => {
  const hens = new Herd(henKind, 7, 11)
  for (let minute = 0; minute < 5; minute++) {
    run(hens, 60)
    for (const b of hens.beasts) {
      assert.ok(inside(henKind.area, b.x, b.z), `hen ${b.id} left the yard`)
      assert.ok(clearOf(henKind, b.x, b.z), `hen ${b.id} inside an obstacle`)
    }
  }
})

test('ravens take off when the traveller comes close and land on another perch', () => {
  const spots = perches.map((p) => ({ ...p, y: 6 }))
  const rooks = new Rookery(spots, 3, 71)
  const bird = rooks.birds[0]!
  const from = bird.perch
  const perch = spots[from]!
  let tookOff = false
  // Walk up to it.
  for (let t = 0; t < 1; t += 1 / 30) {
    rooks.step(1 / 30, { x: perch.x + 4, z: perch.z, speed: 1.4 })
    tookOff ||= bird.tookOff
  }
  assert.ok(tookOff)
  assert.equal(bird.state, 'flying')
  assert.notEqual(bird.perch, from)
  let top = 0
  for (let t = 0; t < 40 && bird.state === 'flying'; t += 1 / 30) {
    rooks.step(1 / 30, { x: perch.x + 4, z: perch.z, speed: 0 })
    top = Math.max(top, bird.y)
  }
  assert.equal(bird.state, 'perched')
  const landed = spots[bird.perch]!
  assert.ok(Math.hypot(landed.x - perch.x - 4, landed.z - perch.z) >= 14, 'lands away from the player')
  assert.ok(top > 9, 'climbs above the roofs')
  // No two ravens on one perch.
  assert.equal(new Set(rooks.birds.map((b) => b.perch)).size, rooks.birds.length)
})

test('fish leap only in open water, away from the pier, and the rings fade', () => {
  const depth = (x: number, z: number) => -land.height(x, z)
  const jumps = new FishJumps(depth, (x, z) => Math.abs(x) < 4.6 && z > -11)
  let count = 0
  const seen = new Set<string>()
  for (let t = 0; t < 400; t += 0.1) {
    for (const leap of jumps.update(t, 0, -6)) {
      assert.ok(depth(leap.x, leap.z) >= 1.6, 'in deep water')
      assert.ok(!(Math.abs(leap.x) < 4.6 && leap.z > -11), 'not by the pier')
      assert.ok(leap.age >= 0 && leap.age <= leap.air + ringTime)
      seen.add(`${leap.channel}:${leap.x.toFixed(2)}`)
    }
  }
  count = seen.size
  assert.ok(count > 25 && count < 160, `${count} leaps in 400 s`)
  // On land, far from water, nothing leaps; and none when inactive.
  assert.equal(jumps.update(50, -20, 66).length, 0)
  const quiet = new FishJumps(depth)
  for (let t = 0; t < 60; t += 0.5) assert.equal(quiet.update(t, 0, -6, false).length, 0)
})

test('the animal sounds are finite, not silent and peak at one', () => {
  for (const kind of ['bleat', 'lamb', 'cluck', 'cackle', 'caw', 'wings', 'splash'] as AnimalSound[]) {
    const wave = animalWave(kind, 22050, 1)
    let peak = 0,
      energy = 0
    for (const v of wave) {
      assert.ok(Number.isFinite(v))
      peak = Math.max(peak, Math.abs(v))
      energy += v * v
    }
    assert.ok(Math.abs(peak - 1) < 1e-6, `${kind} peak ${peak}`)
    assert.ok(energy / wave.length > 0.002, `${kind} too quiet`)
  }
})

test('a frame that takes no time moves nobody', () => {
  const herd = new Herd(henKind, 7, 11)
  herd.seek(12)
  const before = herd.beasts.map((b) => [b.x, b.z])
  herd.step(0, { x: -6, z: 64, speed: 0 }, 12)
  assert.deepEqual(herd.beasts.map((b) => [b.x, b.z]), before)
  herd.step(0.016, { x: -6, z: 64, speed: 0 }, 12)
  assert.ok(herd.beasts.every((b) => Number.isFinite(b.x) && Number.isFinite(b.speed)))
})
