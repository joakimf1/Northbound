import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spoil } from '../src/economy/curing.ts'
import {
  available, hookBonus, improvementNotes, improvementPrompt, improvementReply, improvements, keepDays,
  offersImprovement, owns, ploughBonus, restFactor,
} from '../src/economy/improvements.ts'
import { goods } from '../src/economy/traders.ts'
import { conversationFor } from '../src/npc/conversations.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { residents } from '../src/world/roster.ts'
import { ownHolding } from '../src/world/holding-state.ts'

const smith = 'ravnhavn:npc/smith'
const coin = 'northbound:silver-penny'
const give = (game: ReturnType<typeof newGame>, item: string, count: number) =>
  assert.ok(game.bag.inventory.addAll({ item, count }))

test('every improvement has its topic with its maker', () => {
  for (const i of improvements) {
    const topic = conversationFor(i.maker)?.topics.find((t) => t.id === i.topic)
    assert.ok(topic, `${i.maker} ${i.topic}`)
  }
})

test('iron hooks cost silver, change fishing and are offered no more', () => {
  const game = newGame()
  assert.equal(improvementPrompt(game, smith, 'hooks'), 'Could you forge me iron hooks? (25 silver)')
  assert.equal(offersImprovement(game, smith, 'hooks'), true)
  assert.match(improvementReply(game, smith, 'hooks')!, /25 silver, and you are short/)
  assert.equal(owns(game, 'iron-hooks'), false)
  give(game, coin, 30)
  assert.match(improvementReply(game, smith, 'hooks')!, /Barbed and tempered/)
  assert.equal(game.bag.inventory.count(coin), 5)
  assert.equal(owns(game, 'iron-hooks'), true)
  assert.equal(offersImprovement(game, smith, 'hooks'), false)
  assert.equal(hookBonus(game), 0.8)
  assert.equal(restFactor(game), 0.85)
  assert.equal(offersImprovement(game, smith, 'work'), true, 'other topics are untouched')
  assert.equal(improvementReply(game, smith, 'work'), undefined)
})

test('the plough share needs the smallholding and two iron bars', () => {
  const game = newGame()
  assert.equal(offersImprovement(game, smith, 'plough'), false)
  game.standing.apply('ravnhavn:npc/chieftain', { kind: 'flag', id: ownHolding })
  assert.equal(available(game, improvements.find((i) => i.id === 'plough-share')!), true)
  assert.equal(offersImprovement(game, smith, 'plough'), true)
  give(game, coin, 30)
  game.bag.inventory.take(goods.iron, game.bag.inventory.count(goods.iron))
  assert.match(improvementReply(game, smith, 'plough')!, /Bring me 2 iron bars/)
  give(game, goods.iron, 2)
  assert.match(improvementReply(game, smith, 'plough')!, /Turn the ground deep/)
  assert.equal(game.bag.inventory.count(goods.iron), 0)
  assert.equal(ploughBonus(game), 2)
})

test('a salt barrel keeps cod two days longer', () => {
  const game = newGame()
  give(game, coin, 20)
  improvementReply(game, 'ravnhavn:npc/merchant', 'barrel')
  assert.equal(keepDays(game), 2)
  game.clock.state.seconds = 9 * 3600
  give(game, goods.cod, 3)
  spoil(game)
  game.clock.state.seconds = 4 * SECONDS_PER_DAY + 9 * 3600
  assert.equal(spoil(game), undefined)
  game.clock.state.seconds = 5 * SECONDS_PER_DAY + 9 * 3600
  assert.match(spoil(game)!, /^3 fresh cod/)
})

test('Eirik builds a boat only after Ottar’s boat is home', () => {
  const game = newGame()
  const eirik = 'ravnhavn:npc/shipwright'
  assert.equal(offersImprovement(game, eirik, 'own-boat'), false)
  game.standing.apply(eirik, { kind: 'quest', id: 'ravnhavn:quest/missing-boat', state: 'done' })
  assert.equal(improvementPrompt(game, eirik, 'own-boat'), 'Would you build me a boat of my own? (120 silver, 10 pine boards)')
  give(game, coin, 120)
  give(game, goods.board, 10)
  assert.match(improvementReply(game, eirik, 'own-boat')!, /tied beside his/)
  assert.equal(restFactor(game), 0.6)
})

test('the gift to the hall warms everyone, once a season', () => {
  const game = newGame()
  const hallvard = 'ravnhavn:npc/chieftain'
  give(game, coin, 120)
  assert.match(improvementReply(game, hallvard, 'gift')!, /remembered at every hearth/)
  for (const r of residents) assert.equal(game.standing.friendshipWith(r.id), 4)
  assert.equal(offersImprovement(game, hallvard, 'gift'), false)
  assert.equal(improvementReply(game, hallvard, 'gift'), undefined)
  game.clock.state.seconds += 30 * SECONDS_PER_DAY
  assert.equal(offersImprovement(game, hallvard, 'gift'), true)
  assert.deepEqual(improvementNotes(game).owned, [], 'a gift is not a belonging')
})

test('owned improvements survive a save and show in the journal notes', () => {
  const game = newGame()
  give(game, coin, 45)
  improvementReply(game, smith, 'hooks')
  improvementReply(game, 'ravnhavn:npc/merchant', 'barrel')
  const resumed = newGame()
  load(resumed, snapshot(game, undefined, 'manual-1', 'Kit'))
  assert.ok(owns(resumed, 'iron-hooks') && owns(resumed, 'salt-barrel'))
  const notes = improvementNotes(resumed)
  assert.equal(notes.owned.length, 2)
  assert.ok(notes.offered.some((n) => n.startsWith('Hallvard · Gift to the hall (50 silver)')))
  resumed.deltas.set('ravnhavn:player/improvements', ['iron-hooks', 'nonsense', 7, 'hall-gift'])
  assert.deepEqual(improvementNotes(resumed).owned.length, 1)
})
