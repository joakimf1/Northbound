import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { creek, hutDistance, trail } from '../src/world/cove.ts'
import { day } from '../src/world/daylight.ts'
import { channels } from '../src/world/fish-jumps.ts'
import { regionHeight } from '../src/world/region.ts'
import { cleared } from '../src/world/sites.ts'
import { swellAt } from '../src/world/waves.ts'
import { wildlifeActivity, windStrength } from '../src/world/weather.ts'
import { wildlife, type Splash } from '../src/world/wildlife.ts'

// Out on the fjord, off the end of the pier, and up in the meadow.
const fjord = { x: 0, z: -30 }, meadow = { x: -9, z: 40 }

function setting(light = 1, wind = 0.8, insects = 0) {
  day.value = light
  windStrength.value = wind
  wildlifeActivity.value = insects
  const time = { value: 0 }, life = wildlife(time)
  const [fish, rings, drops, wings] = life.root.children as T.InstancedMesh[]
  return { time, life, fish: fish!, rings: rings!, drops: drops!, wings: wings! }
}
/** Where an instance is, which way its nose (+Z) points and how large it is. */
function pose(mesh: T.InstancedMesh, i: number) {
  const m = new T.Matrix4()
  mesh.getMatrixAt(i, m)
  assert.ok(m.elements.every(Number.isFinite), `${i} is nowhere`)
  const at = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3()
  m.decompose(at, turn, size)
  return { at, nose: new T.Vector3(0, 0, 1).applyQuaternion(turn), size: size.x }
}

test('each fish that leaps splashes softly on its way out and louder where it falls', () => {
  const { time, life } = setting()
  const all: (Splash & { t: number })[] = []
  for (; time.value < 240; time.value += 1 / 30) {
    life.update(fjord.x, fjord.z)
    all.push(...life.splashes.map((s) => ({ ...s, t: time.value })))
  }
  const out = all.filter((s) => s.size <= 0.35 * 1.4), back = all.filter((s) => s.size >= 0.7)
  assert.equal(out.length + back.length, all.length)
  assert.ok(back.length > 20, `${back.length} leaps in four minutes`)
  // The last may still be in the air.
  assert.ok(out.length - back.length <= 1 && out.length >= back.length, `${out.length} out, ${back.length} back`)
  for (const b of back) {
    const from = out.find((o) => o.t < b.t && b.t - o.t < 1.2 && Math.abs(o.size / 0.35 - b.size) < 1e-9)
    assert.ok(from, `nothing leapt before the splash at ${b.t.toFixed(1)} s`)
    const reach = Math.hypot(b.x - from.x, b.z - from.z)
    assert.ok(reach > 0.4 && reach < 2.5, `${reach.toFixed(2)} m`)
  }
  for (const s of all) {
    assert.ok(regionHeight(s.x, s.z) < 0, `a splash on land at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`)
    assert.ok(!(Math.abs(s.x) < 2 && s.z > -7), 'a splash through the pier')
  }
})

test('a fish goes up nose first, arcs over the water and leaves rings that spread and fade', () => {
  const { time, life, fish, rings, drops } = setting()
  const age = rings.geometry.getAttribute('age')
  const spread = new Map<number, { age: number; size: number }>()
  let rising = 0, falling = 0, ringed = 0
  let last: ReturnType<typeof pose> | undefined
  for (; time.value < 60; time.value += 1 / 30) {
    life.update(fjord.x, fjord.z)
    assert.equal(rings.count, fish.count)
    assert.ok(fish.count <= channels && drops.count <= drops.instanceMatrix.count)
    assert.deepEqual([fish.visible, rings.visible, drops.visible], [fish.count > 0, fish.count > 0, drops.count > 0])
    for (let i = 0; i < drops.count; i++) pose(drops, i)
    for (let i = 0; i < fish.count; i++) {
      const f = pose(fish, i), r = pose(rings, i)
      if (f.size > 0) {
        const above = f.at.y - swellAt(f.at.x, f.at.z, time.value, windStrength.value)
        assert.ok(above > -0.15 && above < 1.2, `${above.toFixed(2)} m over the water`)
      }
      // Alone, it can be followed from one frame to the next.
      const alone = fish.count === 1 && f.size > 0 ? f : undefined
      const moved = alone && last && alone.at.clone().sub(last.at)
      if (moved && moved.length() < 0.3) {
        assert.ok(moved.normalize().dot(f.nose) > 0.6, 'it does not swim backwards through the air')
        if (f.nose.y > 0.3) rising++
        if (f.nose.y < -0.3) falling++
      }
      last = alone
      if (r.size === 0) continue
      const younger = spread.get(r.at.x), old = age.getX(i)
      assert.ok(old >= 0 && old <= 1)
      // Each spreads round the spot where it fell, and older ones are fainter.
      if (younger) {
        assert.ok(old >= younger.age && r.size >= younger.size)
        ringed++
      }
      spread.set(r.at.x, { age: old, size: r.size })
    }
  }
  assert.ok(rising > 10 && falling > 10 && ringed > 100, `${rising} up, ${falling} down, ${ringed} rings`)
})

test('no fish leaps at night, in a storm or on land', () => {
  for (const [light, wind, at] of [[0.05, 0.8, fjord], [1, 2.2, fjord], [1, 0.8, meadow]] as const) {
    const { time, life, fish, drops } = setting(light, wind)
    for (; time.value < 60; time.value += 1 / 10) {
      life.update(at.x, at.z)
      assert.equal(life.splashes.length, 0)
      assert.ok(!fish.visible && !drops.visible)
    }
  }
})

test('insects keep to open ground around the traveller and fade out of sight', () => {
  const { time, life, wings } = setting(1, 0.8, 1)
  const where = (x: number, z: number) => {
    life.update(x, z)
    return Array.from({ length: wings.count }, (_, i) => pose(wings, i))
  }
  let seen = 0
  // Along the shore, then up the trail from the market into the wood.
  const walk = [-12, -4, 8, 20].map((x) => ({ x, z: 6.5 }))
  for (let z = 13; z < 130; z += 9) walk.push({ x: trail(z), z })
  for (const { x, z } of walk) {
    time.value += 1
    const all = where(x, z)
    assert.ok(wings.visible && all.length % 2 === 0 && all.length <= 50)
    for (let i = 0; i < all.length; i += 2) {
      const { at, size } = all[i]!
      const away = Math.hypot(at.x - x, at.z - z), over = at.y - regionHeight(at.x, at.z)
      // Two wings on one body.
      assert.ok(at.distanceTo(all[i + 1]!.at) < 0.07)
      if (away > 17.1) assert.ok(size < 1e-6, `${away.toFixed(1)} m away and still there`)
      if (away > 11.5) continue
      seen++
      assert.ok(size > 0.02)
      assert.ok(regionHeight(at.x, at.z) > 0.6, 'out over the water')
      // They circle level, so on a steep bank they dip into it for a moment.
      assert.ok(over > -0.6 && over < 2.2, `${over.toFixed(2)} m up`)
      assert.ok(!cleared(at.x, at.z, 0.5) && hutDistance(at.x, at.z) > 0, 'inside a building')
      assert.ok(Math.abs(at.x - creek(at.z)) > 1, 'in the stream')
    }
  }
  assert.ok(seen > 15, `${seen} near enough to see`)
  // The same places every time one comes by, whatever way one went.
  time.value = 5
  const first = where(meadow.x, meadow.z).map((p) => p.at.toArray())
  where(200, 300)
  assert.deepEqual(where(meadow.x, meadow.z).map((p) => p.at.toArray()), first)
})

test('insects stay away in poor weather and out on the pier', () => {
  const { life, wings } = setting(1, 0.8, 0.1)
  life.update(meadow.x, meadow.z)
  assert.equal(wings.visible, false)
  wildlifeActivity.value = 1
  life.update(0, 2)
  assert.equal(wings.visible, false)
  life.update(meadow.x, meadow.z)
  assert.equal(wings.visible, true)
})
