import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Village } from '../src/npc/village.ts'
import { residents } from '../src/world/roster.ts'
import { createLand } from '../src/world/cove.ts'
import {
  asmund,
  farmHome,
  farmWork,
  sigrid,
  stall,
} from '../src/world/market-day.ts'
import {
  crate,
  deliveryId,
  eatStew,
  marketReply,
  meal,
  silver,
  wellFed,
} from '../src/npc/market-job.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { buyGoods } from '../src/economy/trade.ts'

test('Sigrid works at the farm and walks to the market when the clock crosses eleven', () => {
  const land = createLand()
  const village = new Village(residents, land.height)
  const farmer = village.get(sigrid)!
  village.syncSchedule(8 * 3600, true)
  assert.equal(farmer.current.x, farmWork.x)
  assert.equal(farmer.sample(1).clip, 'Kneel')
  village.syncSchedule(11 * 3600 - 1, true)
  let furthest = farmer.current.z
  for (let frame = 0; frame < 6600; frame++) {
    village.step(1 / 60, undefined, 11 * 3600 + frame / 2)
    furthest = Math.min(furthest, farmer.current.z)
    assert.ok(Number.isFinite(farmer.current.y))
  }
  assert.ok(furthest < 18)
  assert.ok(
    Math.hypot(farmer.current.x - stall.x, farmer.current.z - stall.z) < 0.05,
  )
  village.syncSchedule(17 * 3600, true)
  assert.equal(farmer.current.x, farmHome.x)
  assert.equal(farmer.current.z, farmHome.z)
})

test('delivery survives a save, pays only once and buys a temporary movement bonus', () => {
  const game = newGame()
  marketReply(game, sigrid, 'barley-job')
  assert.equal(game.bag.inventory.count(crate), 1)
  const saved = snapshot(
    game,
    { position: [0, 3, 28], facing: 0 },
    'manual-1',
    'Delivery',
  )
  const restored = newGame()
  load(restored, saved)
  assert.equal(restored.standing.quest(deliveryId), 'active')
  assert.equal(restored.bag.inventory.count(crate), 1)
  marketReply(restored, asmund, 'deliver-barley')
  marketReply(restored, asmund, 'deliver-barley')
  assert.equal(restored.standing.quest(deliveryId), 'done')
  assert.equal(restored.bag.inventory.count(crate), 0)
  assert.equal(restored.bag.inventory.count(silver), 4)
  assert.match(buyGoods(restored, asmund, meal, 1), /for 2 silver/)
  assert.equal(restored.bag.inventory.count(silver), 2)
  const stew = restored.bag.inventory
    .entries()
    .find(({ stack }) => stack.item === meal)!
  assert.equal(eatStew(restored, stew.index), true)
  assert.equal(restored.bag.inventory.count(meal), 0)
  assert.equal(wellFed(restored), true)
  const after = newGame()
  load(
    after,
    snapshot(restored, { position: [0, 3, 28], facing: 0 }, 'manual-1', 'Stew'),
  )
  assert.equal(wellFed(after), true)
  after.playSeconds += 90
  assert.equal(wellFed(after), false)
})

test('space failures do not consume a basket or payment', () => {
  const game = newGame(),
    inventory = game.bag.inventory
  marketReply(game, sigrid, 'barley-job')
  // Fulfilment frees the basket slot and can pay even at capacity.
  for (let i = 0; i < inventory.capacity; i++)
    if (!inventory.at(i))
      inventory.placeAt(i, { item: 'northbound:seax', count: 1 })
  marketReply(game, asmund, 'deliver-barley')
  assert.equal(inventory.count(silver), 4)
  assert.equal(inventory.freeSlots(), 0)
  assert.match(buyGoods(game, asmund, meal, 1), /Make room/)
  assert.equal(inventory.count(silver), 4)
  const other = newGame()
  for (let i = 0; i < other.bag.inventory.capacity; i++)
    if (!other.bag.inventory.at(i))
      other.bag.inventory.placeAt(i, { item: 'northbound:seax', count: 1 })
  assert.match(marketReply(other, sigrid, 'barley-job')!, /full/)
  assert.equal(other.standing.quest(deliveryId), 'none')
})
