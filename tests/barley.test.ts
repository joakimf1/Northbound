import assert from 'node:assert/strict'
import { test } from 'node:test'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { asmund, sigrid } from '../src/world/market-day.ts'
import {
  chief,
  claimReply,
  chestInventory,
  transfer,
} from '../src/world/holding-state.ts'
import {
  barleyReply,
  barleyStatus,
  barleyStage,
  grain,
  harvestAfter,
  seed,
  sproutAfter,
  tendBarley,
} from '../src/world/barley-state.ts'
import { silver } from '../src/npc/market-job.ts'
import { sellGoods } from '../src/economy/trade.ts'

function starterPlot() {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  barleyReply(game, sigrid, 'seed-barley')
  return game
}

function resume(game: ReturnType<typeof newGame>) {
  const next = newGame()
  load(
    next,
    snapshot(
      game,
      { position: [-11.5, 11.4, 63.5], facing: 0 },
      'manual-1',
      'Farm',
    ),
  )
  return next
}

test('Sigrid gives seed only after claim and only once', () => {
  const game = newGame()
  assert.match(barleyReply(game, sigrid, 'seed-barley')!, /Hallvard/)
  assert.equal(game.bag.inventory.count(seed), 0)
  claimReply(game, chief, 'take-smallholding')
  for (let i = 0; i < 3; i++) barleyReply(game, sigrid, 'seed-barley')
  assert.equal(game.bag.inventory.count(seed), 1)
  const restored = resume(game)
  barleyReply(restored, sigrid, 'seed-barley')
  assert.equal(restored.bag.inventory.count(seed), 1)
})

test('saved clock drives crop stages, each sowing pays one harvest, and grain can be stored and sold', () => {
  const game = starterPlot()
  assert.equal(barleyStage(game), 'empty')
  assert.match(tendBarley(game), /Sown/)
  const planted = game.clock.state.seconds
  assert.equal(barleyStage(game), 'sown')
  assert.equal(game.bag.inventory.count(seed), 0)
  game.clock.state.seconds = planted + sproutAfter
  const green = resume(game)
  assert.equal(barleyStage(green), 'sprout')
  assert.match(tendBarley(green), /Green shoots/)
  assert.equal(green.bag.inventory.count(grain), 0)
  green.clock.state.seconds = planted + harvestAfter
  assert.equal(barleyStage(green), 'ripe')
  assert.match(tendBarley(green), /Harvested/)
  const cut = resume(green)
  assert.equal(barleyStage(cut), 'cut')
  assert.equal(cut.bag.inventory.count(grain), 3)
  assert.equal(cut.bag.inventory.count(seed), 1)
  const cropSlot = cut.bag.inventory
    .entries()
    .find(({ stack }) => stack.item === grain)!.index
  transfer(cut, 'store', cropSlot, true)
  assert.equal(chestInventory(resume(cut)).count(grain), 3)
  assert.match(sellGoods(cut, asmund, grain, 1), /carry no/)
  transfer(cut, 'withdraw', 0, true)
  for (let i = 0; i < 4; i++) sellGoods(cut, asmund, grain, 1)
  // Spring barley is dear before the harvest (economy/seasons.ts).
  assert.equal(cut.bag.inventory.count(silver), 8)
  assert.equal(cut.bag.inventory.count(grain), 0)
  assert.match(tendBarley(cut), /Sown/)
  assert.match(tendBarley(cut), /under the soil/)
  assert.equal(cut.bag.inventory.count(grain), 0)
})

test('a full inventory cannot lose seed, a ripe crop or the silver from a sale', () => {
  const game = starterPlot()
  tendBarley(game)
  game.clock.state.seconds += harvestAfter
  const bag = game.bag.inventory
  for (let i = 0; i < bag.capacity; i++)
    if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  assert.match(tendBarley(game), /Make room/)
  assert.equal(barleyStage(game), 'ripe')
  assert.equal(bag.count(grain), 0)
  transfer(game, 'store', 0)
  transfer(game, 'store', 1)
  tendBarley(game)
  assert.equal(barleyStage(game), 'cut')
  assert.equal(bag.count(grain), 3)
  assert.equal(bag.count(seed), 1)
  assert.match(sellGoods(game, asmund, grain, 1), /Make room/)
  assert.equal(bag.count(silver), 0)
  assert.equal(bag.count(grain), 3)
})

test('countdown and bulk sale reflect live state across stacks', () => {
  const game = starterPlot()
  tendBarley(game)
  assert.match(barleyStatus(game), /Freshly sown · Harvest in 6 h/)
  game.clock.state.seconds += sproutAfter + 60
  assert.match(barleyStatus(game), /Green shoots · Harvest in 3 h 59 min/)
  game.clock.state.seconds += harvestAfter - sproutAfter
  assert.equal(barleyStatus(game), 'Ready to harvest')
  tendBarley(game)
  assert.equal(barleyStatus(game), 'Harvested · Ready to sow')
  game.bag.inventory.addAll({ item: grain, count: 53 })
  // Asmund's stores and purse are finite: a glut sells only in part and for
  // less each measure (economy.test.ts covers the pricing).
  const sale = sellGoods(game, asmund, grain, 56)
  assert.match(sale, /^Sold harvested barley ×\d+ for \d+ silver\. Asmund (wants no more|has run out of silver)\./)
  const left = game.bag.inventory.count(grain)
  assert.ok(left > 0 && left < 56)
  const paid = game.bag.inventory.count(silver)
  assert.ok(paid > 0 && paid < 2 * (56 - left))
  assert.equal(game.bag.inventory.count(seed), 1)
})
