import assert from 'node:assert/strict'
import { boardingMotion } from '../src/seafaring/boarding-motion.ts'
import { test } from 'node:test'
import { STEP } from '../src/core/clock.ts'
import { silver } from '../src/npc/market-job.ts'
import { sellGoods } from '../src/economy/trade.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import {
  fishingGround,
  fishingReply,
  fishingTrip,
  freshCod,
  landing,
  mooring,
  navigable,
  skiffId,
} from '../src/seafaring/fishing.ts'
import { deck } from '../src/world/course.ts'
import { landGrid } from '../src/world/cove.ts'
import { asmund } from '../src/world/market-day.ts'

const { height } = landGrid()
const line = 'northbound:fishing-line'
const run = (
  trip: ReturnType<typeof fishingTrip>,
  ticks: number,
  pull = 0,
  steer = 0,
) => {
  for (let i = 0; i < ticks; i++) trip.step(STEP, pull, steer)
}
function fishingStart() {
  const game = newGame()
  const trip = fishingTrip(game, height)
  trip.restore([fishingGround.x, fishingGround.z, 0])
  assert.ok(trip.aboard)
  return { game, trip }
}

test('the skiff rows and steers in deep water and stops at the pier and the cove limit', () => {
  const trip = fishingTrip(newGame(), height)
  assert.ok(navigable(height, mooring))
  assert.equal(navigable(height, { x: 0, z: -4, yaw: 0 }), false)
  assert.equal(navigable(height, { x: -2, z: 2, yaw: 0 }), false)
  trip.interact()
  run(trip, 190, 1)
  const down = trip.sample(1)
  assert.ok(down.z < mooring.z - 5)
  run(trip, 30, 1, -1)
  run(trip, 3600, 1)
  const edge = trip.sample(1)
  assert.ok(edge.x < down.x - 3)
  assert.ok(Math.hypot(edge.x - mooring.x, edge.z - mooring.z) <= 44)
  assert.equal(trip.speed, 0)
  assert.ok(navigable(height, edge))
})

test('a bite lands one cod; movement cancels the cast and the rest period survives Continue', () => {
  const { game, trip } = fishingStart()
  assert.equal(trip.interact(), undefined)
  assert.equal(trip.stage, 'waiting')
  run(trip, 4, 1)
  assert.equal(trip.stage, 'idle')
  run(trip, 140)
  assert.equal(game.bag.inventory.count(freshCod), 0)
  trip.interact()
  run(trip, 240)
  assert.equal(trip.stage, 'bite')
  trip.interact()
  assert.equal(trip.interact(), undefined)
  trip.save()
  const initial = {
    position: [landing.x, deck + 0.015, landing.z] as [number, number, number],
    facing: 0,
  }
  const resumed = newGame()
  assert.deepEqual(
    load(resumed, snapshot(game, initial, 'manual-1', 'Fishing')),
    initial,
  )
  const boat = fishingTrip(resumed, height)
  boat.restore(resumed.deltas.get(skiffId))
  assert.deepEqual(boat.sample(1), trip.sample(1))
  assert.equal(boat.aboard, true)
  assert.equal(boat.stage, 'idle')
  assert.match(boat.prompt(), /rest/)
  assert.equal(resumed.bag.inventory.count(freshCod), 1)
  const sale = sellGoods(resumed, asmund, freshCod, 1)
  const paid = Number(/for (\d+) silver/.exec(sale)?.[1])
  assert.ok(paid >= 3, sale)
  assert.equal(resumed.bag.inventory.count(silver), paid)
  assert.match(sellGoods(resumed, asmund, freshCod, 1), /carry no/)
  assert.equal(resumed.bag.inventory.count(silver), paid)
  assert.equal(resumed.bag.inventory.count(freshCod), 0)
  boat.restore([0, 2, 0])
  assert.equal(boat.aboard, false)
  assert.deepEqual(boat.sample(1), mooring)
})

test('a missed bite gives no fish and a full bag holds the catch on the line', () => {
  const { game, trip } = fishingStart()
  trip.interact()
  run(trip, 420)
  assert.equal(trip.stage, 'idle')
  assert.equal(game.bag.inventory.count(freshCod), 0)
  const bag = game.bag.inventory
  for (let i = 0; i < bag.capacity; i++)
    if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  trip.interact()
  run(trip, 253)
  assert.equal(trip.stage, 'bite')
  assert.match(trip.interact()!, /bag is full/)
  assert.equal(trip.stage, 'landed')
  assert.equal(bag.count(freshCod), 0)
  bag.takeAt(bag.capacity - 1, 1)
  assert.match(trip.interact()!, /fresh cod/)
  assert.equal(bag.count(freshCod), 1)
  trip.restore([mooring.x, mooring.z, mooring.yaw])
  assert.equal(trip.interact(), '')
  assert.equal(trip.aboard, false)
  trip.save()
  assert.equal(game.deltas.get(skiffId), undefined)
})

test('Ottar replaces a missing line without granting duplicates', () => {
  const game = newGame()
  game.bag.inventory.take(line, 1)
  const ottar = 'ravnhavn:npc/fisherman'
  assert.match(fishingReply(game, ottar, 'borrow-line')!, /spare line/)
  assert.match(fishingReply(game, ottar, 'borrow-line')!, /already/)
  assert.equal(game.bag.inventory.count(line), 1)
})

test('boarding waits for the seat before taking the oars and disembarking starts with mooring', () => {
  const motion = boardingMotion()
  const land = {
    ...landing,
    y: deck,
    yaw: 0,
    speed: 0,
    grounded: true,
    vy: 0,
    forward: 0,
    side: 0,
    turn: 0,
  }
  const boat = { ...mooring, y: 0, yaw: Math.PI }
  motion.start(land, mooring, true)
  assert.equal(motion.pose(land, boat, true).pose.x, land.x)
  assert.equal(motion.hands(true), 0)
  motion.advance(0.52)
  const middle = motion.pose(land, boat, true)
  assert.ok(middle.pose.x < land.x && middle.pose.x > boat.x)
  assert.ok(middle.seat > 0 && middle.seat < 1)
  assert.equal(motion.hands(true), 0)
  motion.advance(0.5)
  assert.equal(motion.active, false)
  assert.equal(motion.pose(land, boat, true).seat, 1)
  assert.equal(motion.hands(true), 1)
  const approaching = { ...mooring, z: mooring.z - 2 }
  motion.start(land, approaching, false)
  assert.deepEqual(motion.moor(mooring), approaching)
  motion.advance(0.58)
  assert.deepEqual(motion.moor(mooring), mooring)
  assert.equal(motion.hands(false), 0)
  assert.equal(motion.pose(land, boat, false).pose.x, boat.x)
  motion.advance(0.84)
  assert.deepEqual(motion.pose(land, boat, false), { pose: land, seat: 0 })
  motion.reset()
  assert.equal(motion.active, false)
})
