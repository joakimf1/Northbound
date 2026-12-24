import assert from 'node:assert/strict'
import { test } from 'node:test'
import { farmReview } from '../src/boot/farm-review.ts'
import { ledger, settleEstate } from '../src/economy/estate.ts'
import {
  charter, commission, complete, farmDay, flock, forgeArrows, hireJoiner, lambLimit, plans,
  project, shiftsLeft, silver, stage, tendFlock,
} from '../src/economy/farm.ts'
import { hire } from '../src/economy/farmhand.ts'
import { improvementReply, offersImprovement } from '../src/economy/improvements.ts'
import { ownedId } from '../src/economy/owned.ts'
import { goods } from '../src/economy/traders.ts'
import { load, newGame, snapshot, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { chief, claimReply, chestInventory, saveChest } from '../src/world/holding-state.ts'
import { farmSolids, lots } from '../src/world/farm-layout.ts'
import { buildLot } from '../src/world/farm-buildings.ts'
import { Joinery } from '../src/world/joinery.ts'
import { createLand } from '../src/world/cove.ts'

const eirik = 'ravnhavn:npc/shipwright'
function pass(game: GameState, days: number) {
  game.clock.state.seconds += days * SECONDS_PER_DAY
  settleEstate(game)
}
function provision() {
  const game = newGame()
  farmReview(game)
  return game
}

test('staged warehouse takes one payment across bag and chest and supersedes the Eirik offer', () => {
  const g = newGame(), bag = g.bag.inventory
  bag.addAll({ item: silver, count: 200 })
  bag.addAll({ item: goods.board, count: 2 })
  commission(g, 'storehouse')
  assert.equal(project(g), undefined)
  claimReply(g, chief, 'take-smallholding')
  settleEstate(g)
  commission(g, 'storehouse')
  assert.equal(bag.count(silver), 200)
  assert.equal(bag.count(goods.board), 2)
  const chest = chestInventory(g)
  chest.addAll({ item: goods.board, count: 6 })
  saveChest(g, chest)
  commission(g, 'storehouse')
  commission(g, 'storehouse')
  commission(g, 'stable')
  assert.equal(stage(g, 'storehouse'), 1)
  assert.equal(bag.count(silver), 200 - plans.storehouse.cost)
  assert.equal(chestInventory(g).count(goods.board), 0)
  assert.equal(bag.count(goods.board), 0)
  assert.equal(offersImprovement(g, eirik, 'storehouse'), false)
  pass(g, 2)
  assert.equal(stage(g, 'storehouse'), 2)
  const restored = newGame()
  load(restored, snapshot(g, undefined, 'manual-1', 'Mid-build'))
  assert.equal(chestInventory(restored).capacity, 12)
  pass(restored, 2)
  assert.equal(chestInventory(restored).capacity, 30)
  assert.equal(stage(restored, 'storehouse'), 3)
  assert.equal(project(restored), undefined)
  assert.deepEqual(settleEstate(restored), [])
})

test('existing storehouse is visible without a second purchase', () => {
  const g = provision()
  improvementReply(g, eirik, 'storehouse')
  assert.equal(stage(g, 'storehouse'), 3)
  const before = g.bag.inventory.toData()
  commission(g, 'storehouse')
  assert.deepEqual(g.bag.inventory.toData(), before)
})

test('workers can overlap, wages expire, smithing consumes metal and boards', () => {
  const g = provision(), bag = g.bag.inventory
  hire(g)
  hireJoiner(g)
  const paid = bag.count(silver)
  hireJoiner(g)
  assert.equal(bag.count(silver), paid)
  commission(g, 'smithy')
  pass(g, 3)
  assert.equal(shiftsLeft(g), 3)
  assert.ok(chestInventory(g).count(goods.barley))
  assert.equal(complete(g, 'smithy'), true)
  const iron = bag.count(goods.iron), boards = bag.count(goods.board), arrows = bag.count(goods.arrow)
  forgeArrows(g)
  assert.equal(bag.count(goods.iron), iron - 1)
  assert.equal(bag.count(goods.board), boards - 1)
  assert.equal(bag.count(goods.arrow), arrows + 12)
  pass(g, 2)
  commission(g, 'pier')
  pass(g, 4)
  assert.equal(shiftsLeft(g), 0)
  assert.equal(project(g)?.left, 1)
  pass(g, 1)
  assert.equal(chestInventory(g).count(goods.driedFish), 0)
  pass(g, 1)
  assert.equal(chestInventory(g).count(goods.driedFish), 2)
})

test('breeding survives reload, matures once, respects the stable limit and winter', () => {
  const g = provision()
  tendFlock(g)
  tendFlock(g)
  tendFlock(g)
  assert.equal(g.bag.inventory.count(goods.barley), 8)
  pass(g, 5)
  assert.equal(flock(g).days, 3)
  assert.ok(ledger(g).some(([, line]) => line.includes('lamb was born')))
  const resumed = newGame()
  load(resumed, snapshot(g, undefined, 'manual-1', 'Lambing'))
  pass(resumed, 3)
  assert.deepEqual(flock(resumed), { ram: true, grown: 1, days: 0 })
  const wool = () => chestInventory(resumed).count(goods.wool)
  const before = wool()
  pass(resumed, 1)
  assert.equal(wool(), before + 2)
  resumed.bag.inventory.addAll({ item: goods.barley, count: 20 })
  for (let i = 1; i < lambLimit; i++) {
    tendFlock(resumed)
    pass(resumed, 8)
  }
  tendFlock(resumed)
  assert.equal(flock(resumed).grown, lambLimit)
  assert.equal(flock(resumed).days, 0)
  pass(resumed, 90 - farmDay(resumed))
  const winter = wool()
  pass(resumed, 1)
  assert.equal(wool(), winter)
})

test('charter needs the freehold, buildings and a grown lamb, then households pay daily', () => {
  const g = provision()
  commission(g, 'hamlet')
  assert.equal(project(g), undefined)
  assert.equal(charter(g).filter(r => r.met).length, 1)
  const settled = newGame()
  farmReview(settled, true)
  assert.equal(complete(settled, 'hamlet'), true)
  const money = () => chestInventory(settled).count(silver)
  const before = money()
  pass(settled, 2)
  pass(settled, 0)
  assert.equal(money(), before + 10)
  g.deltas.set(ownedId, [])
  assert.ok(!charter(g)[0]!.met)
})

test('every stage has finite near and far geometry, clear ground and matching solids', () => {
  const land = createLand()
  for (const lot of lots) {
    assert.deepEqual(farmSolids(lot, 0), [])
    assert.ok(!land.trees.some(t => Math.abs(t.x - lot.x) <= lot.w / 2 && Math.abs(t.z - lot.z) <= lot.d / 2))
    for (const phase of [1, 2, 3]) {
      const shapes = farmSolids(lot, phase)
      assert.ok(shapes.length)
      if (lot.id === 'pier') assert.equal(shapes.some(s => s.w === lot.w), phase === 3)
      for (const plain of [false, true]) {
        const j = new Joinery(511, plain)
        buildLot(j, lot, phase, land.height)
        const parts = j.build()
        assert.ok(parts.size)
        for (const geometry of parts.values()) {
          assert.ok(geometry.attributes.position!.array.every(Number.isFinite))
          geometry.dispose()
        }
      }
    }
  }
})
