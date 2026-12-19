import test from 'node:test'
import assert from 'node:assert/strict'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { setEconomyLevel } from '../src/economy/difficulty.ts'
import {
  beaten, bounty, demand, escaped, guard, lieLow, lurks, nightOf, offersOutlaw, outlawNotes,
  outlawReply, outOn, pay, purse, robbed, toll,
} from '../src/combat/outlaw.ts'
import { journal } from '../src/npc/journal.ts'
import { topics } from '../src/npc/topics.ts'

const silver = 'northbound:silver-penny'
const cod = 'northbound:fresh-cod'
const salt = 'northbound:salt'
const HOUR = 3600

/** The first night from `after` on which he is out. */
const outNight = (after = 1) => {
  let n = after
  while (!outOn(n)) n++
  return n
}
const at = (game: GameState, day: number, hour: number) => {
  game.clock.state.seconds = day * SECONDS_PER_DAY + hour * HOUR
}
const purseOf = (game: GameState) => game.bag.inventory.count(silver)
function carrying(coins: number) {
  const game = newGame()
  if (purseOf(game)) game.bag.inventory.take(silver, purseOf(game))
  if (coins) game.bag.inventory.addAll({ item: silver, count: coins })
  return game
}

test('he is out after dark on about half the nights, never the first', () => {
  assert.equal(outOn(0), false)
  const nights = Array.from({ length: 200 }, (_, n) => outOn(n + 1)).filter(Boolean).length
  assert.ok(nights > 70 && nights < 130, `${nights} of 200 nights`)
  const game = newGame()
  const n = outNight()
  at(game, n, 14)
  assert.equal(lurks(game), false, 'not by day')
  at(game, n, 21)
  assert.equal(lurks(game), true)
  // Past midnight is still the same night.
  at(game, n + 1, 3)
  assert.equal(nightOf(game.clock.state.seconds), n)
  assert.equal(lurks(game), true)
  at(game, n + 1, 6)
  assert.equal(lurks(game), false, 'gone by first light')
})

test('his toll is a fifth of the purse, at least 5 or all of it, at most 30', () => {
  assert.deepEqual([0, 3, 20, 100, 500].map((n) => toll(carrying(n))), [0, 3, 5, 20, 30])
  assert.match(demand(carrying(100)), /“20 silver, and you walk on/)
  assert.match(demand(carrying(0)), /Empty purse/)
})

test('paying settles the night', () => {
  const game = carrying(100)
  at(game, outNight(), 22)
  assert.match(pay(game), /You hand over 20 silver/)
  assert.equal(purseOf(game), 80)
  assert.equal(lurks(game), false)
  const later = outNight(outNight() + 1)
  at(game, later, 22)
  assert.equal(lurks(game), true, 'another night he is back')
  escaped(game)
  assert.equal(lurks(game), false, 'outrunning him settles the night too')
})

test('robbery takes a share by preset and the richest goods, except on easy', () => {
  for (const [level, kept, goods] of [['easy', 75, 10], ['normal', 50, 0], ['hard', 25, 0]] as const) {
    const game = carrying(100)
    setEconomyLevel(game, level)
    game.bag.inventory.addAll({ item: cod, count: 10 })
    game.bag.inventory.addAll({ item: salt, count: 1 })
    at(game, outNight(), 23)
    const said = robbed(game)
    assert.equal(purseOf(game), kept, level)
    assert.equal(game.bag.inventory.count(cod), goods, level)
    assert.equal(game.bag.inventory.count(salt), 1, 'cod is worth more than one sack of salt')
    assert.equal(lurks(game), false)
    assert.match(said, level === 'easy' ? /took 25 silver\./ : /took \d+ silver and fresh cod ×10\./)
  }
})

test('beating him returns what he took, with his purse, and Ulf pays a bounty once', () => {
  const game = carrying(40)
  game.bag.inventory.addAll({ item: cod, count: 6 })
  const n = outNight()
  at(game, n, 22)
  robbed(game)
  assert.equal(purseOf(game), 20)
  assert.equal(game.bag.inventory.count(cod), 0)
  assert.deepEqual(outlawNotes(game), ['The outlaw on the holding lane robbed you. Beat him to get it back.'])
  assert.ok(journal(game).jobs.includes(outlawNotes(game)[0]!))
  // Ulf has advice while the loot is out there.
  assert.equal(offersOutlaw(game, guard, 'outlaw'), true)
  assert.match(outlawReply(game, guard, 'outlaw')!, /Beat him and what he took is yours/)

  const next = outNight(n + 1)
  at(game, next, 22)
  assert.match(beaten(game), /He leaves 6 silver, fresh cod ×6, 20 silver\. Tell Ulf\./)
  assert.equal(purseOf(game), 20 + purse + 20)
  assert.equal(game.bag.inventory.count(cod), 6)
  assert.deepEqual(outlawNotes(game), ['Ulf owes you a bounty for the outlaw.'])

  const chat = topics(game)
  assert.equal(chat.offers(guard, 'outlaw'), true)
  const before = game.standing.friendshipWith(guard)
  assert.match(chat.respond(guard, 'outlaw')!, new RegExp(`${bounty} silver`))
  assert.equal(purseOf(game), 46 + bounty)
  assert.equal(game.standing.friendshipWith(guard), before + 4)
  assert.equal(chat.offers(guard, 'outlaw'), false, 'paid once')
  assert.equal(chat.offers('ravnhavn:npc/smith', 'outlaw'), false)
})

test('a beaten outlaw lies low for some nights', () => {
  const game = carrying(10)
  const n = outNight()
  at(game, n, 22)
  beaten(game)
  for (let night = n + 1; night <= n + lieLow; night++) {
    at(game, night, 22)
    assert.equal(lurks(game), false, `night ${night}`)
  }
  at(game, outNight(n + lieLow + 1), 22)
  assert.equal(lurks(game), true)
})

test('nobody offers the outlaw topic before anything has happened', () => {
  const game = newGame()
  assert.equal(topics(game).offers(guard, 'outlaw'), false)
  assert.equal(outlawReply(game, guard, 'outlaw'), undefined)
})
