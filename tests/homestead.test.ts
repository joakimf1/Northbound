import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motor } from '../src/character/motor.ts'
import { STEP } from '../src/core/clock.ts'
import { createLand, trail } from '../src/world/cove.ts'
import {
  holdingLane,
  holdingTargets,
  house,
} from '../src/world/homestead-layout.ts'
import {
  chief,
  claimReply,
  collectWood,
  chestInventory,
  fixRoof,
  hasHolding,
  planeBoards,
  roofFixed,
  timberLeft,
  transfer,
  wood,
  board,
} from '../src/world/holding-state.ts'
import { newGame, load, snapshot } from '../src/save/session.ts'

test('the smallholding is claimable and its chest and roof survive Continue', () => {
  const game = newGame()
  assert.match(collectWood(game), /Hallvard/)
  assert.match(transfer(game, 'store', 0), /Hallvard/)
  claimReply(game, chief, 'take-smallholding')
  assert.equal(hasHolding(game), true)
  const inventory = game.bag.inventory
  const seax = inventory
    .entries()
    .find(({ stack }) => stack.item === 'northbound:seax')!
  assert.equal(transfer(game, 'store', seax.index), 'Stored in the chest.')
  for (let i = 0; i < 3; i++) {
    collectWood(game)
    planeBoards(game)
  }
  const resume = newGame()
  load(
    resume,
    snapshot(
      game,
      { position: [-9, 12, 65], facing: 0 },
      'manual-1',
      'Smallholding',
    ),
  )
  assert.equal(hasHolding(resume), true)
  assert.equal(timberLeft(resume), 3)
  assert.equal(resume.bag.inventory.count(board), 6)
  assert.equal(resume.bag.inventory.count(wood), 0)
  assert.equal(chestInventory(resume).count('northbound:seax'), 1)
  assert.equal(fixRoof(resume), 'Repaired the shed roof.')
  assert.equal(resume.bag.inventory.count(board), 0)
  assert.equal(fixRoof(resume), 'The shed roof is sound.')
  const repaired = newGame()
  load(
    repaired,
    snapshot(
      resume,
      { position: [-9, 12, 65], facing: 0 },
      'manual-1',
      'Repaired',
    ),
  )
  assert.equal(roofFixed(repaired), true)
  assert.equal(transfer(repaired, 'withdraw', 0), 'Moved to your bag.')
  assert.equal(chestInventory(repaired).count('northbound:seax'), 0)
  assert.equal(repaired.bag.inventory.count('northbound:seax'), 1)
})

test('a damaged chest keeps its good stacks and drops an overfull one', () => {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  const chest = chestInventory(game)
  // A saved chest with one sane stack and one far beyond what a slot holds.
  game.deltas.set('ravnhavn:property/holding-chest', {
    capacity: chest.capacity,
    slots: [{ item: 'northbound:seax', count: 1 }, { item: board, count: 1e15 }, ...Array(chest.capacity - 2).fill(null)],
  })
  const read = chestInventory(game)
  assert.equal(read.count('northbound:seax'), 1)
  assert.equal(read.count(board), 0)
})

test('a full bag leaves stored items and timber untouched', () => {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  const bag = game.bag.inventory
  assert.equal(transfer(game, 'store', 0), 'Stored in the chest.')
  for (let i = 0; i < bag.capacity; i++)
    if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  assert.equal(transfer(game, 'withdraw', 0), 'Your bag has no room.')
  assert.equal(chestInventory(game).count('northbound:seax'), 1)
  assert.equal(collectWood(game), 'Your bag is full.')
  assert.equal(timberLeft(game), 6)
})

test('the hillside lane, door and work stations are reachable through Rapier', async () => {
  await RAPIER.init()
  const land = createLand()
  const motor = new Motor(land)
  motor.reset({ x: 0, z: 26 }, land.height(0, 26))
  const path = [
    ...Array.from({ length: 7 }, (_, n) => [trail(28 + n * 4), 28 + n * 4]),
    ...holdingLane,
    [house.x, house.z],
    [-10.55, 67.45],
    [house.x, house.z],
    [-9, 65],
    [-8.85, 64],
    ...holdingTargets.filter((t) => t.id !== 'chest').map((t) => [t.x, t.z]),
  ]
  try {
    for (const [x, z] of path) {
      for (let i = 0; i < 540; i++) {
        const dx = x! - motor.current.x,
          dz = z! - motor.current.z
        const distance = Math.hypot(dx, dz)
        if (distance < 0.18) break
        motor.step(STEP, {
          x: dx / distance,
          z: dz / distance,
          pace: 'walk',
          jump: false,
        })
      }
      assert.ok(
        Math.hypot(x! - motor.current.x, z! - motor.current.z) < 0.18,
        `route to ${x}, ${z}`,
      )
    }
  } finally {
    motor.dispose()
  }
})
