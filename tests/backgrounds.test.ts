import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backgroundOf, backgrounds, chooseBackground, goodwill } from '../src/npc/backgrounds.ts'
import { arrive, objective } from '../src/npc/first-day.ts'
import { topics } from '../src/npc/topics.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { experience } from '../src/simulation/skills.ts'
import { chief } from '../src/world/holding-state.ts'

test('each background gives its belongings, skill and friend once', () => {
  for (const b of backgrounds) {
    const game = newGame()
    const before = Object.fromEntries(b.give.map(([item]) => [item, game.bag.inventory.count(item)]))
    assert.equal(chooseBackground(game, b.id), true)
    assert.equal(backgroundOf(game)?.id, b.id)
    for (const [item, count] of b.give) assert.equal(game.bag.inventory.count(item), before[item]! + count, item)
    if (b.skill) assert.equal(experience(game)[b.skill[0]], b.skill[1])
    assert.equal(game.standing.friendshipWith(b.friend), goodwill)
    // A second choice changes nothing.
    assert.equal(chooseBackground(game, backgrounds.find((o) => o.id !== b.id)!.id), false)
    assert.equal(backgroundOf(game)?.id, b.id)
  }
  assert.equal(chooseBackground(newGame(), 'jarl'), false)
})

test('no background gives a head start on the first day’s steps', () => {
  for (const b of backgrounds) {
    const game = newGame()
    arrive(game)
    chooseBackground(game, b.id)
    const xp = experience(game)
    assert.equal(xp.fishing, 0, b.id)
    assert.equal(xp.trade, 0, b.id)
    assert.equal(objective(game)?.step.id, 'ulf', b.id)
  }
})

test('Hallvard reads who you were in Ragnar’s letter, and it is saved', () => {
  const game = newGame()
  arrive(game)
  chooseBackground(game, 'hunter')
  assert.match(topics(game).respond(chief, 'ragnar-letter')!, /in want of land, and that you can hit what you aim at\./)
  const copy = newGame()
  load(copy, snapshot(game, undefined, 'manual-1', 'Hunter'))
  assert.equal(backgroundOf(copy)?.id, 'hunter')
  const plain = newGame()
  arrive(plain)
  assert.match(topics(plain).respond(chief, 'ragnar-letter')!, /in want of land\. There is/)
})
