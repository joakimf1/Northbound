// A ship of your own (src/economy/voyage.ts): Eirik builds the knarr for a
// freeholder, Asmund sends her trading with the chest's goods, and she comes
// home with silver (and salt and iron from Kaupang), or without the cargo.
import assert from 'node:assert/strict'
import test from 'node:test'
import { available, improvementReply, improvements, ownedId } from '../src/economy/improvements.ts'
import { levyRate } from '../src/economy/levy.ts'
import {
  asmund, crewWage, hasKnarr, offersVoyage, outcome, ports, sendVoyage, stormsAtSea, voyageHome, voyageId, voyageNotes,
  voyageOf, voyagePrompt,
} from '../src/economy/voyage.ts'
import { goods } from '../src/economy/traders.ts'
import { journal } from '../src/npc/journal.ts'
import { topics } from '../src/npc/topics.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { patternOn } from '../src/simulation/weather.ts'
import { playTick } from '../src/simulation/play-tick.ts'
import { chestInventory, chief, claimReply, saveChest } from '../src/world/holding-state.ts'

const silver = 'northbound:silver-penny'
const eirik = 'ravnhavn:npc/shipwright'
const knarr = improvements.find((i) => i.id === 'own-knarr')!

function stock(game: GameState, item: string, count: number) {
  const chest = chestInventory(game)
  assert.equal(chest.add({ item, count }), 0)
  saveChest(game, chest)
}
/** A freeholder with the knarr, on `day`, with silver in the bag. */
function owner(day = 3, coins = 100, ...own: string[]) {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  game.deltas.set(ownedId, ['freehold', 'own-knarr', ...own])
  game.clock.state.seconds = day * SECONDS_PER_DAY + 9 * 3600
  if (coins) game.bag.inventory.addAll({ item: silver, count: coins })
  return game
}
const at = (game: GameState, day: number) => {
  game.clock.state.seconds = day * SECONDS_PER_DAY + 9 * 3600
}
/** The first day from `from` whose voyage of `days` has no storm at sea. */
function calmFrom(from: number, days: number) {
  let d = from
  while (stormsAtSea(d, d + days) > 0) d++
  return d
}

test('Eirik builds a knarr only for a freeholder', () => {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  assert.equal(available(game, knarr), false)
  game.deltas.set(ownedId, ['freehold'])
  assert.equal(available(game, knarr), true)
  game.bag.inventory.addAll({ item: silver, count: 900 })
  stock(game, goods.board, 30)
  stock(game, goods.iron, 6)
  assert.match(improvementReply(game, eirik, 'own-knarr')!, /deep-bellied knarr/)
  assert.equal(hasKnarr(game), true)
  assert.equal(available(game, knarr), false)
})

test('the knarr adds to a freeholder’s levy', () => {
  const plain = owner()
  plain.deltas.set(ownedId, ['freehold'])
  assert.equal(levyRate(owner()), levyRate(plain) + 20)
})

test('Asmund sends her with the chest’s goods, for the crew’s wage', () => {
  const game = owner()
  assert.equal(offersVoyage(game, asmund, 'voyage-south'), true)
  assert.equal(offersVoyage(game, eirik, 'voyage-south'), false)
  assert.equal(voyagePrompt(game, asmund, 'voyage-south'), `Send my knarr to Kaupang with what is in my chest (10 days, crew ${crewWage} silver).`)
  assert.match(sendVoyage(game, 'south')!, /nothing a market wants/)
  stock(game, goods.driedFish, 20)
  stock(game, goods.wool, 5)
  stock(game, goods.salt, 2)
  const purse = game.bag.inventory.count(silver)
  assert.match(sendVoyage(game, 'south')!, /rows out for Kaupang\. Back in about 10 days/)
  assert.equal(game.bag.inventory.count(silver), purse - crewWage)
  const chest = chestInventory(game)
  assert.equal(chest.count(goods.driedFish), 0)
  assert.equal(chest.count(goods.wool), 0)
  assert.equal(chest.count(goods.salt), 2, 'salt is not cargo')
  const v = voyageOf(game)!
  assert.deepEqual([v.p, v.o, v.b], ['south', 3, 13])
  assert.ok(v.v > 0)
  // One voyage at a time.
  assert.equal(offersVoyage(game, asmund, 'voyage-north'), false)
  assert.equal(sendVoyage(game, 'north'), undefined)
  assert.deepEqual(voyageNotes(game), ['Your knarr · Bound for Kaupang, due home on Day 14 of Spring.'])
  assert.ok(journal(game).estate.includes(voyageNotes(game)[0]!))
})

test('the crew want their wage first', () => {
  const game = owner(3, 0)
  stock(game, goods.wool, 10)
  assert.equal(sendVoyage(game, 'north'), `The crew want ${crewWage} silver before they row out.`)
  assert.equal(voyageOf(game), undefined)
  assert.equal(chestInventory(game).count(goods.wool), 10)
})

test('a calm voyage south brings silver, salt and iron home to the chest', () => {
  const day = calmFrom(3, ports.south.days)
  const game = owner(day)
  stock(game, goods.driedFish, 20)
  sendVoyage(game, 'south')
  const v = voyageOf(game)!
  at(game, v.b - 1)
  assert.equal(voyageHome(game), undefined)
  at(game, v.b)
  const end = outcome(v)
  assert.equal(end.lost, false)
  assert.equal(end.silver, Math.round(v.v * ports.south.rate))
  const name = (item: string) => game.bag.inventory.registry.get(item).name.toLowerCase()
  assert.equal(voyageHome(game), `Your knarr is home from Kaupang: ${end.silver} silver, and 6 ${name(goods.salt)} and 3 ${name(goods.iron)} from the hold, in your chest.`)
  const chest = chestInventory(game)
  assert.equal(chest.count(silver), end.silver)
  assert.equal(chest.count(goods.salt), 6)
  assert.equal(chest.count(goods.iron), 3)
  assert.equal(voyageOf(game), undefined)
  assert.equal(voyageHome(game), undefined)
  assert.match(voyageNotes(game)[0]!, /At her moorings/)
})

test('storms at sea cut the earnings, and can cost the cargo', () => {
  // Find voyages with storms: every outcome is a pure function of the days.
  let cut = false
  let lost = false
  for (let d = 1; d < 400 && !(cut && lost); d++) {
    const v = { p: 'south' as const, o: d, b: d + 10, v: 100 }
    const storms = stormsAtSea(v.o, v.b)
    const end = outcome(v)
    assert.deepEqual(end, outcome(v))
    if (!storms) assert.equal(end.lost, false)
    if (storms && !end.lost) {
      assert.equal(end.silver, Math.round(160 * Math.max(0.4, 1 - 0.1 * storms)))
      cut = true
    }
    if (end.lost) {
      assert.equal(end.silver, 0)
      lost = true
    }
  }
  assert.ok(cut && lost)
  assert.ok([...Array(40).keys()].some((d) => patternOn(d + 1) === 'storm'))
})

test('the play tick brings her home with a line', () => {
  const day = calmFrom(3, ports.north.days)
  const game = owner(day)
  stock(game, goods.wool, 10)
  stock(game, goods.barley, 10)
  sendVoyage(game, 'north')
  assert.equal(chestInventory(game).count(goods.barley), 10, 'barley stays home')
  at(game, voyageOf(game)!.b)
  const said: string[] = []
  let refreshed = 0
  const hooks = { tick() {}, say: (t: string) => said.push(t), refresh: () => refreshed++ }
  for (let i = 0; i < 3; i++) playTick(game, 1, hooks)
  assert.ok(said.some((t) => /Your knarr is home from the northern fairs: \d+ silver, in your chest\./.test(t)), said.join(' | '))
  assert.ok(refreshed > 0)
})

test('the topics chain carries the voyages, and a damaged record is ignored', () => {
  const game = owner()
  stock(game, goods.wool, 4)
  const chat = topics(game)
  assert.equal(chat.offers(asmund, 'voyage-north'), true)
  assert.match(chat.respond(asmund, 'voyage-north')!, /the northern fairs/)
  game.deltas.set(voyageId, { p: 'west', o: 'x' })
  assert.equal(voyageOf(game), undefined)
  assert.equal(voyageHome(game), undefined)
})
