import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { hall } from '../src/world/hall-layout.ts'
import { placeWave, soundscape, sources, type PlaceSound } from '../src/world/soundscape.ts'

const at = (x: number, z: number, hour: number, y = 1) => soundscape(x, y, z, hour)

test('the falls roar near the ledge and are gone in the cove', () => {
  const near = at(sources.falls.x, sources.falls.z - 8, 12, 36)
  const far = at(0, 20, 12)
  assert.ok(near.falls > 0.7, `near ${near.falls}`)
  assert.ok(far.falls < 0.01, `far ${far.falls}`)
  // Louder the closer you come, all the way down the valley.
  let last = 1
  for (const z of [235, 215, 180, 140]) {
    const level = at(sources.falls.x, z, 12, 30).falls
    assert.ok(level <= last, `z ${z}`)
    last = level
  }
})

test('the hearth crackles inside the hall and faintly through its walls', () => {
  const inside = at(hall.x, hall.z, 12)
  const wall = at(hall.x + hall.w / 2 + 2, hall.z, 12)
  const far = at(-30, 30, 12)
  assert.ok(inside.fire > 0.9)
  assert.ok(wall.fire > 0 && wall.fire < inside.fire / 2)
  assert.equal(far.fire, 0)
  assert.equal(inside.inside, 1)
})

test('the hall is full of talk in the evening and quiet at night', () => {
  const noon = at(hall.x, hall.z, 12).murmur
  const supper = at(hall.x, hall.z, 20).murmur
  const night = at(hall.x, hall.z, 3).murmur
  assert.ok(supper > 0.8, `supper ${supper}`)
  assert.ok(noon < 0.2 && night < 0.2, `noon ${noon} night ${night}`)
})

test('the market talks by day only', () => {
  const day = at(sources.market.x, sources.market.z, 11).murmur
  const night = at(sources.market.x, sources.market.z, 2).murmur
  assert.ok(day > 0.6)
  assert.ok(night < 0.05)
})

test('the smith hammers in working hours and near the forge', () => {
  const work = at(sources.forge.x + 4, sources.forge.z, 11).forge
  const dark = at(sources.forge.x + 4, sources.forge.z, 21).forge
  const away = at(60, 60, 11).forge
  assert.ok(work > 0.7)
  assert.equal(dark < 0.01, true)
  assert.equal(away, 0)
})

test('gulls fly by day at the harbour, not at night or far inland', () => {
  const day = at(0, 3, 10)
  const night = at(0, 3, 1)
  const inland = at(0, 200, 10, 30)
  assert.ok(day.gulls > 0.5)
  assert.ok(night.gulls < 0.01)
  assert.ok(night.harbour > 0.5, 'the timbers still creak at night')
  assert.equal(inland.gulls, 0)
})

test('the wind is stronger on the heights', () => {
  assert.equal(at(0, 10, 12, 2).heights, 0)
  assert.ok(at(8, 260, 12, 40).heights > 0.9)
  const mid = at(8, 150, 12, 25).heights
  assert.ok(mid > 0.2 && mid < 0.9)
})

test('every level stays between 0 and 1 across the map and the day', () => {
  for (let x = -60; x <= 100; x += 20)
    for (let z = -20; z <= 300; z += 20)
      for (const hour of [0, 6, 12, 19, 23.5]) {
        const mix = soundscape(x, (z / 300) * 40, z, hour)
        for (const [name, v] of Object.entries(mix))
          assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${name} ${v} at ${x},${z},${hour}`)
      }
})

test('outside sounds are muffled inside the hall', () => {
  const inside = at(hall.x, hall.z, 12)
  assert.ok(inside.falls < 0.01)
  assert.ok(inside.gulls < 0.2, `gulls ${inside.gulls}`)
})

test('the one-shot sounds are finite, audible, peak at 1 and never clip', () => {
  const kinds: PlaceSound[] = ['pop', 'gull', 'creak', 'clink', 'thud']
  for (const kind of kinds)
    for (const variant of [0, 1, 2]) {
      const wave = placeWave(kind, 44100, variant)
      let peak = 0
      let energy = 0
      for (const s of wave) {
        assert.ok(Number.isFinite(s), kind)
        peak = Math.max(peak, Math.abs(s))
        energy += s * s
      }
      assert.ok(Math.abs(peak - 1) < 1e-6, `${kind}${variant} peak ${peak}`)
      assert.ok(energy / wave.length > 1e-4, `${kind}${variant} is silent`)
    }
})

test('a gull cries in the bright band, a creak low, a clink ringing', () => {
  // Zero crossings per second give a rough pitch.
  const pitch = (w: Float32Array, rate: number) => {
    let n = 0
    for (let i = 1; i < w.length; i++) if (w[i - 1]! < 0 !== w[i]! < 0) n++
    return (n / 2) / (w.length / rate)
  }
  const rate = 44100
  assert.ok(pitch(placeWave('gull', rate, 0), rate) > 900)
  assert.ok(pitch(placeWave('creak', rate, 0), rate) < 900)
  const clink = placeWave('clink', rate, 0)
  // The ring is still there a tenth of a second on.
  let late = 0
  for (let i = Math.floor(0.1 * rate); i < Math.floor(0.15 * rate); i++) late = Math.max(late, Math.abs(clink[i]!))
  assert.ok(late > 0.01)
})
