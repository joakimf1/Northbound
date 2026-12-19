import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conversationFor, conversations } from '../src/npc/conversations.ts'
import { distance, gossipFor, gossipReply, offersGossip, rumoursId, spread, tell } from '../src/npc/rumours.ts'
import { acceptNeed, current, deliverNeed, needOn, requesters } from '../src/economy/requests.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { residents } from '../src/world/roster.ts'

const HOUR = 3600
const eirik = 'ravnhavn:npc/shipwright'
const ottar = 'ravnhavn:npc/fisherman'
const ulf = 'ravnhavn:npc/guard'
const sigrid = 'ravnhavn:npc/farmer-woman'

test('news travels to the household and workmates first, then everyone', () => {
  assert.equal(distance(eirik, eirik), 0)
  assert.equal(distance(eirik, ottar), 1, 'they share the netmakers’ cottage')
  assert.equal(distance(eirik, 'ravnhavn:npc/smith'), 1, 'iron for nails')
  assert.equal(distance(eirik, sigrid), 2)
  for (const a of residents) for (const b of residents) assert.equal(distance(a.id, b.id), distance(b.id, a.id))
})

test('a rumour reaches each resident once, at its time, and moves friendship a little', () => {
  const game = newGame()
  const start = game.clock.state.seconds
  tell(game, 'boat', eirik)
  assert.equal(spread(game), 0, 'Eirik knows; nobody else yet')
  assert.equal(gossipFor(game, ottar), undefined)
  game.clock.state.seconds = start + 12 * HOUR
  const close = spread(game)
  assert.ok(close >= 2)
  assert.equal(game.standing.friendshipWith(ottar), 2)
  assert.equal(game.standing.friendshipWith(sigrid), 0)
  assert.match(gossipFor(game, ottar)!, /^Eirik says you found Ottar’s new boat/)
  game.clock.state.seconds = start + SECONDS_PER_DAY
  assert.equal(spread(game), residents.length - 1 - close)
  assert.equal(spread(game), 0, 'nobody hears twice')
  assert.equal(game.standing.friendshipWith(sigrid), 2)
  assert.equal(game.standing.friendshipWith(eirik), 0, 'the origin is not paid twice')
  assert.equal(gossipFor(game, eirik), undefined, 'nobody gossips about their own news')
})

test('the talk topic shows only with something to tell, on every resident', () => {
  for (const c of conversations) assert.ok(c.topics.some((t) => t.id === 'gossip'), c.speaker)
  assert.equal(conversationFor(ulf)!.topics.at(-1)!.id, 'gossip')
  const game = newGame()
  assert.equal(offersGossip(game, sigrid, 'gossip'), false)
  assert.equal(offersGossip(game, sigrid, 'trade'), true)
  tell(game, 'helped', ottar)
  game.clock.state.seconds += SECONDS_PER_DAY
  spread(game)
  assert.equal(offersGossip(game, sigrid, 'gossip'), false, 'a small kindness stays near Ottar')
  assert.match(gossipReply(game, 'ravnhavn:npc/merchant', 'gossip')!, /helped Ottar when they were short/)
  tell(game, 'let-down', ottar)
  game.clock.state.seconds += SECONDS_PER_DAY
  spread(game)
  assert.match(gossipReply(game, sigrid, 'gossip')!, /Ottar waited for you/)
})

test('a sharp word to Ulf travels, and so do needs met and missed', () => {
  const game = newGame()
  assert.equal(gossipReply(game, ulf, 'mind'), undefined, 'the topic’s own lines still play')
  const ottarNeed = requesters.find((r) => r.id === ottar)!
  let day = 0
  while (!needOn(ottarNeed, day)) day++
  game.clock.state.seconds = day * SECONDS_PER_DAY + 8 * HOUR
  acceptNeed(game, ottar)
  const need = needOn(ottarNeed, day)!
  game.bag.inventory.addAll({ item: need.item, count: need.count })
  deliverNeed(game, ottar)
  const eirikNeed = requesters.find((r) => r.id === eirik)!
  let other = day + 1
  while (!needOn(eirikNeed, other)) other++
  game.clock.state.seconds = other * SECONDS_PER_DAY + 8 * HOUR
  acceptNeed(game, eirik)
  game.clock.state.seconds = (other + 2) * SECONDS_PER_DAY
  current(game, eirikNeed)
  const kinds = (game.deltas.get(rumoursId) as { k: string }[]).map((r) => r.k)
  assert.deepEqual(kinds, ['rude', 'helped', 'let-down'])
})

test('rumours survive a save, drop junk and keep the twelve newest', () => {
  const game = newGame()
  for (let i = 0; i < 15; i++) tell(game, 'helped', ottar)
  assert.equal((game.deltas.get(rumoursId) as unknown[]).length, 12)
  const resumed = newGame()
  load(resumed, snapshot(game, undefined, 'manual-1', 'Talk'))
  assert.deepEqual(resumed.deltas.get(rumoursId), game.deltas.get(rumoursId))
  resumed.deltas.set(rumoursId, [{ k: 'boat', o: eirik, t: 0, h: [eirik] }, { k: 'nonsense', o: eirik, t: 0 }, 'junk'])
  resumed.clock.state.seconds = SECONDS_PER_DAY
  assert.equal(spread(resumed), residents.length - 1)
})
