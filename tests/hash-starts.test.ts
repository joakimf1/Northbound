import test from 'node:test'
import assert from 'node:assert/strict'
import { hashStart, reviewViews, starts, type StartHost } from '../src/boot/hash-starts.ts'
import { lurks } from '../src/combat/outlaw.ts'
import { lines } from '../src/economy/caravans.ts'
import { newGame } from '../src/save/session.ts'
import { landing } from '../src/westreach/fossavik.ts'
import { chartKnown, stayOf } from '../src/westreach/passage.ts'

function host() {
  const log: { placed?: [number, number, number, number | undefined]; aimed?: [number, number] } = {}
  const h: StartHost = {
    game: newGame(),
    place: (at, y, yaw) => (log.placed = [at.x, y, at.z, yaw]),
    aim: (yaw, pitch) => (log.aimed = [yaw, pitch]),
    height: () => 1.5,
  }
  return { h, log }
}

// The browser tests (tests/*.spec.ts) start from these.
const used = [
  'market', 'fair', 'ice', 'yard', 'forge', 'outlaw', 'ambush', 'caravan', 'waypost', 'harbour-dusk', 'ironwood',
  'view-pier', 'view-cascade', 'view-market', 'view-hall-inside', 'view-houses', 'view-falls',
  'view-pasture', 'hjalti',
]

test('every hash the browser tests use still starts somewhere', () => {
  for (const name of used) assert.ok(name in starts || name in reviewViews, `#${name}`)
  for (const view of Object.values(reviewViews))
    for (const n of [view.x, view.z, view.yaw, view.pitch]) assert.ok(Number.isFinite(n))
})

test('a review view places the traveller and aims the camera', () => {
  const { h, log } = host()
  hashStart('#view-pier', h)
  assert.deepEqual(log.placed, [0, 1.5, 3, Math.PI])
  assert.deepEqual(log.aimed, [Math.PI, 0.21])
  // A set height wins over the ground.
  const deck = host()
  hashStart('#sailboat', deck.h)
  assert.equal(deck.log.placed![1], reviewViews.sailboat!.y)
})

test('#outlaw starts at 21:00 on a night he is out, at the fork', () => {
  const { h, log } = host()
  hashStart('#outlaw', h)
  assert.equal((h.game.clock.state.seconds % 86400) / 3600, 21)
  assert.ok(lurks(h.game))
  assert.deepEqual(log.placed, [0.3, 1.5, 54, 2.61])
  assert.deepEqual(log.aimed, [2.61, 0.12])
})

test('#ambush sets the clock before the first raid and then takes its view', () => {
  const { h, log } = host()
  hashStart('#ambush', h)
  assert.equal(h.game.clock.state.seconds, lines[0]!.raid - 58)
  assert.equal(log.placed![2], reviewViews.ambush!.z)
})

test('#westreach starts ashore in Westreach, with its chart', () => {
  const { h, log } = host()
  hashStart('#westreach', h)
  assert.equal(stayOf(h.game)?.z, landing.z)
  assert.ok(chartKnown(h.game))
  assert.equal(log.placed, undefined, 'the traveller at home stays where they were')
})

test('an unknown hash changes nothing', () => {
  const { h, log } = host()
  const before = h.game.clock.state.seconds
  hashStart('#procedural', h)
  hashStart('', h)
  assert.equal(h.game.clock.state.seconds, before)
  assert.deepEqual(log, {})
})
