// Residents react to rank (src/npc/rank-talk.ts): a word once per rank, a
// hersir's address, and the news spreading as a rumour.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ownedId } from '../src/economy/improvements.ts'
import { hersirFlag } from '../src/economy/longhouse.ts'
import { rank } from '../src/economy/rank.ts'
import { Dialogue } from '../src/npc/dialogue.ts'
import { conversationFor } from '../src/npc/conversations.ts'
import { addresses, hailFor, hails, noticeRank, toldId } from '../src/npc/rank-talk.ts'
import { gossipFor, spread } from '../src/npc/rumours.ts'
import { topics } from '../src/npc/topics.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { playTick } from '../src/simulation/play-tick.ts'
import { chief, claimReply } from '../src/world/holding-state.ts'
import { residents } from '../src/world/roster.ts'

const ulf = 'ravnhavn:npc/guard'
const ottar = 'ravnhavn:npc/fisherman'

function cottar() {
  const game = newGame()
  game.clock.state.seconds = SECONDS_PER_DAY + 9 * 3600
  claimReply(game, chief, 'take-smallholding')
  assert.equal(rank(game), 'cottar')
  return game
}
const freehold = (game: GameState) => game.deltas.set(ownedId, ['freehold'])
const swear = (game: GameState) => game.standing.apply(chief, { kind: 'flag', id: hersirFlag })

test('every resident has a word for each rank', () => {
  for (const r of residents)
    for (const at of ['cottar', 'freeholder', 'hersir'] as const) assert.ok(hails[r.id]?.[at], `${r.name} ${at}`)
})

test('a traveller hears the usual greeting', () => {
  const game = newGame()
  for (const r of residents) assert.equal(hailFor(game, r.id), undefined)
})

test('each resident speaks of a new rank once, then greets as usual', () => {
  const game = cottar()
  assert.equal(hailFor(game, ottar), hails[ottar]!.cottar)
  assert.equal(hailFor(game, ottar), undefined)
  freehold(game)
  assert.equal(hailFor(game, ottar), hails[ottar]!.freeholder)
  assert.equal(hailFor(game, ottar), undefined)
  swear(game)
  assert.equal(hailFor(game, ottar), hails[ottar]!.hersir)
  assert.equal(hailFor(game, ottar), undefined)
})

test('Ulf and Hallvard address a hersir as one', () => {
  const game = cottar()
  freehold(game)
  swear(game)
  for (const id of [ulf, chief]) {
    game.standing.apply(id, { kind: 'flag', id: 'met:' + id })
    assert.equal(hailFor(game, id), hails[id]!.hersir)
    assert.equal(hailFor(game, id), addresses[id]!.hersir)
  }
})

test('a rival keeps their word to themselves', () => {
  const game = cottar()
  game.standing.apply(ottar, { kind: 'friendship', delta: -40 })
  assert.equal(hailFor(game, ottar), undefined)
})

test('the hail opens the conversation in place of the greeting', () => {
  const game = cottar()
  const chat = topics(game)
  const talk = new Dialogue(conversationFor(ottar)!, game.standing, chat.respond, chat.prompt, chat.offers, chat.hail(ottar))
  assert.deepEqual(talk.view, { kind: 'line', text: hails[ottar]!.cottar, more: true })
  const again = new Dialogue(conversationFor(ottar)!, game.standing, chat.respond, chat.prompt, chat.offers, chat.hail(ottar))
  assert.notEqual(again.view.kind === 'line' && again.view.text, hails[ottar]!.cottar)
})

test('a new rank is told once and spreads through the village', () => {
  const game = cottar()
  const before = game.standing.friendshipWith(ottar)
  assert.equal(noticeRank(game), 'cottar')
  assert.equal(noticeRank(game), undefined)
  assert.equal(game.deltas.get(toldId), 'cottar')
  game.clock.state.seconds += SECONDS_PER_DAY
  spread(game)
  assert.equal(game.standing.friendshipWith(ottar), before + 1)
  assert.match(gossipFor(game, ottar)!, /Hallvard says you have taken the empty smallholding/)
  freehold(game)
  swear(game)
  // A jump of two ranks is told as the higher one.
  assert.equal(noticeRank(game), 'hersir')
  assert.equal(noticeRank(game), undefined)
})

test('the play tick tells a new rank', () => {
  const game = cottar()
  const hooks = { tick() {}, say() {}, refresh() {} }
  for (let i = 0; i < 3; i++) playTick(game, 1, hooks)
  assert.equal(game.deltas.get(toldId), 'cottar')
})
