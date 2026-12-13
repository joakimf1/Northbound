import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Village } from '../src/npc/village.ts'
import { bedtime, residents } from '../src/world/roster.ts'
import { createLand } from '../src/world/cove.ts'
import { walkingHeight } from '../src/world/hall-layout.ts'
import { dwellings } from '../src/world/ravnhavn-layout.ts'
import { deck, onPierDeck as onPier } from '../src/world/course.ts'

const land = createLand()
const height = (x: number, z: number) =>
  walkingHeight(x, z, onPier(x, z) ? Math.max(deck, land.height(x, z)) : land.height(x, z))
const durations = () =>
  new Map([
    ['Idle', 2],
    ['Idle_02', 2],
    ['Walking', 1],
    ['Talk', 3],
    ['Sitting_Talk', 4],
  ])
const hour = 3600
const day = 24 * hour

/** Runs the village from `from` to `to` hours (on the first day). */
function run(village: Village, from: number, to: number, dt = 0.25) {
  for (let t = from * hour; t < to * hour; t += dt) village.step(dt, undefined, t)
}

test('by night everyone but the guard is indoors at home, out of sight and reach', () => {
  const village = new Village(residents, height, durations)
  village.syncSchedule(2 * hour, true)
  for (const a of village.agents) {
    const s = a.sample(1)
    const r = residents.find((r) => r.id === a.id)!
    if (r.watch !== undefined) {
      assert.ok(!s.hidden, 'the guard keeps watch')
      continue
    }
    assert.ok(s.hidden, `${r.name} is not in bed at 02:00`)
    const house = dwellings.find((d) => d.id === r.home)!
    assert.ok(Math.abs(s.x - house.x) < house.w / 2 && Math.abs(s.z - house.z) < house.d / 2)
  }
  // Hidden residents have no collider.
  assert.equal(village.bodies().length, 1)
})

test('in the late evening they walk home and go in; in the morning they come out', () => {
  const village = new Village(residents, height, durations)
  // From the hall evening to after the last bedtime.
  village.syncSchedule(21 * hour, true)
  const last = Math.max(...residents.map((r) => bedtime(r.id).from))
  run(village, 21, last + 0.75)
  for (const a of village.agents) {
    const r = residents.find((r) => r.id === a.id)!
    if (r.watch !== undefined) continue
    assert.ok(a.hidden, `${r.name} did not get home by ${(last + 0.75).toFixed(2)} h`)
  }
  // Morning: out of the house and back at their posts or rounds.
  const first = Math.max(...residents.map((r) => bedtime(r.id).to))
  village.syncSchedule((first - 0.5) * hour + day, true)
  run(village, first - 0.5 + 24, first + 24 + 0.75)
  for (const a of village.agents) {
    const r = residents.find((r) => r.id === a.id)!
    assert.ok(!a.hidden, `${r.name} is still indoors in the morning`)
  }
  // Those with one post are standing at it again.
  for (const a of village.agents) {
    const r = residents.find((r) => r.id === a.id)!
    if ((r.day ?? r.stops.length) > 1) continue
    const post = r.stops[0]!
    assert.ok(Math.hypot(a.current.x - post.x, a.current.z - post.z) < 0.05, `${r.name} not back at the post`)
  }
})

test('loops resume by day after a night at home', () => {
  const village = new Village(residents, height, durations)
  village.syncSchedule(10 * hour, true)
  const ketil = village.agents.find((a) => a.id === 'ravnhavn:npc/hunter')!
  const seen = new Set<string>()
  for (let t = 10 * hour; t < 10.2 * hour; t += 0.25) {
    village.step(0.25, undefined, t)
    seen.add(`${ketil.current.x.toFixed(0)},${ketil.current.z.toFixed(0)}`)
  }
  assert.ok(seen.size > 4, 'the hunter walks his round')
})

test('a house glows from dusk until its people are in bed, then only embers', async () => {
  const { hearthLevel, houseHours } = await import('../src/world/night-lights.ts')
  // Houses with people in them glow; the barn does not.
  assert.equal(houseHours('upper-barn'), undefined)
  for (const house of ['hearth-house', 'wood-edge-cottage', 'netmakers-cottage', 'lower-farmhouse', 'upper-farmhouse']) {
    const hours = houseHours(house)!
    assert.ok(hours, house + ' has no one living in it')
    assert.ok(hearthLevel(hours, 20) > 0.95, house + ' dark in the evening')
    assert.ok(hearthLevel(hours, 1) < 0.1, house + ' lit at 01:00')
    assert.ok(hearthLevel(hours, hours.wake + 0.5) > 0.9, house + ' not rekindled before dawn')
    assert.ok(hearthLevel(hours, 13) < 0.1, house + ' lit at noon')
    // The fire burns until the last one in the house has gone to bed.
    const last = Math.max(...residents.filter((r) => r.home === house).map((r) => bedtime(r.id).from))
    assert.ok(hearthLevel(hours, last) > 0.9)
  }
})
