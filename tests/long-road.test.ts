// The long road (docs/LONG_TERM.md): rent and levy, the freehold, the
// longhouse, feasts in your hall, the hersir oath and the flock's winter fodder.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { improvementReply, offersImprovement, ownedId } from '../src/economy/improvements.ts'
import {
  account, levyDue, levyId, levyNote, levyPrompt, levyRate, levyReply, offersLevy, openAccount, overdue, payLevy,
  reckonDay, seasonsOwed,
} from '../src/economy/levy.ts'
import {
  building, canFeast, feastId, feasts, hallBuilt, holdFeast, longhouse, longhouseId, longhouseNotes, longhousePrompt,
  offersLonghouse, stageFinishing, stages, stagesDone, startStage, venison,
} from '../src/economy/longhouse.ts'
import { oathWants, offersOath, rank, swear } from '../src/economy/rank.ts'
import { leanId, leanWinter, settleEstate, settledId, thinSpring } from '../src/economy/estate.ts'
import { sharesId } from '../src/economy/knarr.ts'
import { goods } from '../src/economy/traders.ts'
import { journal } from '../src/npc/journal.ts'
import { rumoursId } from '../src/npc/rumours.ts'
import { topics } from '../src/npc/topics.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { chestInventory, chief, claimReply, saveChest } from '../src/world/holding-state.ts'
import { residents } from '../src/world/roster.ts'
import { sigrid } from '../src/world/market-day.ts'

const coin = 'northbound:silver-penny'
const eirik = 'ravnhavn:npc/shipwright'
const torstein = 'ravnhavn:npc/smith'

const give = (game: GameState, item: string, count: number) => assert.ok(game.bag.inventory.addAll({ item, count }))
const purse = (game: GameState) => game.bag.inventory.count(coin)
const setDay = (game: GameState, day: number, hour = 9) => {
  game.clock.state.seconds = day * SECONDS_PER_DAY + hour * 3600
}
const ownAll = (game: GameState, ...ids: string[]) => game.deltas.set(ownedId, ids)
const friendship = (game: GameState, id = chief) => game.standing.friendshipWith(id)
function holder(day = 0) {
  const game = newGame()
  setDay(game, day)
  claimReply(game, chief, 'take-smallholding')
  settleEstate(game)
  return game
}
/** Puts goods in the smallholding chest. */
function stock(game: GameState, item: string, count: number) {
  const chest = chestInventory(game)
  assert.equal(chest.add({ item, count }), 0)
  saveChest(game, chest)
}
/** A freeholder with the longhouse standing. */
function lord() {
  const game = holder()
  ownAll(game, 'lower-field', 'freehold')
  game.deltas.set(longhouseId, [stages.length, 0])
  // Only what the test stocks.
  game.bag.inventory.take(goods.driedFish, game.bag.inventory.count(goods.driedFish))
  return game
}

// Rent and levy.

test('a cottar owes nothing the first season, then ten silver rent each season', () => {
  const game = newGame()
  assert.equal(rank(game), 'traveller')
  assert.equal(levyRate(game), 0)
  openAccount(game)
  assert.equal(account(game), undefined, 'no account without land')
  const cottar = holder(12)
  assert.equal(rank(cottar), 'cottar')
  assert.deepEqual(account(cottar), { from: 1, noted: 0 })
  assert.equal(levyDue(cottar), 0)
  assert.equal(offersLevy(cottar, chief, 'levy'), false)
  setDay(cottar, 30)
  assert.equal(seasonsOwed(cottar), 1)
  assert.equal(levyDue(cottar), 10)
  assert.equal(overdue(cottar), false)
  assert.equal(levyNote(cottar), 'Hallvard · The hall’s rent: 10 silver, due by Day 15 of Summer.')
  assert.equal(levyPrompt(cottar, chief, 'levy'), 'I have come to pay the rent I owe the hall. (10 silver)')
  assert.match(payLevy(cottar), /rent is 10 silver, and you are short/)
  give(cottar, coin, 15)
  assert.match(levyReply(cottar, chief, 'levy')!, /^10 silver\. The hall’s account with you is square/)
  assert.equal(purse(cottar), 5)
  assert.equal(levyDue(cottar), 0)
  assert.equal(levyNote(cottar), undefined)
  setDay(cottar, 60)
  assert.equal(levyDue(cottar), 10, 'the next season')
})

test('the reckoning day cools Hallvard, starts talk and stops his sales until paid', () => {
  const game = holder()
  game.standing.apply(chief, { kind: 'friendship', delta: 30 })
  ownAll(game, 'own-boat')
  setDay(game, 44) // Day 15 of Summer
  assert.equal(overdue(game), true)
  assert.match(levyNote(game)!, /rent is overdue: 10 silver/)
  // The reckoning comes as the day is settled.
  setDay(game, 45)
  const lines = settleEstate(game)
  assert.equal(lines[0], 'The hall’s reckoning day has passed and you have not paid. Hallvard waits for 10 silver.')
  assert.equal(friendship(game), 26)
  const talk = game.deltas.get(rumoursId) as { k: string }[]
  assert.equal(talk.at(-1)!.k, 'levy')
  assert.equal(reckonDay(game, 44), undefined, 'once a season')
  // Hallvard will not sell while it is owed.
  assert.equal(levyReply(game, chief, 'field'), 'First what you owe the hall: 10 silver. Then we can talk.')
  assert.equal(levyReply(game, chief, 'gift'), undefined, 'gifts are still welcome')
  // The next season it has carried over and is reckoned again.
  setDay(game, 75)
  settleEstate(game)
  assert.equal(levyDue(game), 20)
  assert.equal(friendship(game), 22)
  give(game, coin, 15)
  assert.match(payLevy(game), /^10 silver for 1 of the 2 seasons you owe/)
  assert.equal(levyDue(game), 10)
  assert.equal(overdue(game), true)
  give(game, coin, 5)
  payLevy(game)
  assert.equal(levyDue(game), 0)
  assert.equal(levyReply(game, chief, 'field'), undefined)
})

test('a freeholder’s levy follows the land, the boats and the shares; a hersir pays half', () => {
  const game = holder()
  ownAll(game, 'lower-field', 'freehold')
  assert.equal(rank(game), 'freeholder')
  assert.equal(levyRate(game), 20)
  ownAll(game, 'lower-field', 'freehold', 'own-boat', 'faering')
  game.deltas.set(sharesId, [1, 2, 3])
  assert.equal(levyRate(game), 15 + 5 + 10 + 10 + 15)
  game.standing.apply(chief, { kind: 'flag', id: 'ravnhavn:player/hersir' })
  assert.equal(rank(game), 'hersir')
  assert.equal(levyRate(game), 28)
  setDay(game, 30)
  assert.equal(levyPrompt(game, chief, 'levy'), 'I have come to pay the levy I owe the hall. (28 silver)')
})

test('a damaged levy account reads as nothing owed and is opened anew', () => {
  const game = holder(40)
  for (const value of [null, 'x', [], [1], [1.5, 0], ['a', 'b'], [1, 2, 3], { from: 1 }]) {
    game.deltas.set(levyId, value as never)
    assert.equal(account(game), undefined)
    assert.equal(levyDue(game), 0)
    assert.equal(overdue(game), false)
    assert.equal(reckonDay(game, 44), undefined)
    openAccount(game)
    assert.deepEqual(account(game), { from: 2, noted: 1 })
  }
})

// The freehold.

test('Hallvard sells the freehold to a friend who holds the lower field', () => {
  const game = holder()
  assert.equal(offersImprovement(game, chief, 'freehold'), false)
  ownAll(game, 'lower-field')
  assert.equal(offersImprovement(game, chief, 'freehold'), false, 'not yet a friend')
  game.standing.apply(chief, { kind: 'friendship', delta: 20 })
  assert.equal(offersImprovement(game, chief, 'freehold'), true)
  assert.equal(topics(game).prompt(chief, 'freehold'), 'Would you sell me the freehold of my land? (600 silver)')
  give(game, coin, 600)
  assert.match(improvementReply(game, chief, 'freehold')!, /your children’s after you/)
  assert.equal(rank(game), 'freeholder')
  assert.equal(journal(game).rank, 'Freeholder')
})

// The longhouse.

test('the longhouse rises in four stages, from the bag and the chest, a stage at a time', () => {
  const game = holder()
  assert.match(startStage(game), /Buy the freehold from Hallvard first/)
  assert.equal(offersLonghouse(game, eirik, 'longhouse'), false)
  ownAll(game, 'lower-field', 'freehold')
  assert.equal(offersLonghouse(game, eirik, 'longhouse'), true)
  assert.equal(
    longhousePrompt(game, eirik, 'longhouse'),
    'Would you build me a longhouse? First the footings and sill beams. (80 silver, 20 pine timber)',
  )
  give(game, coin, 2000)
  assert.match(startStage(game), /I need 20 pine timber, from your bag or your chest/)
  give(game, goods.timber, 8)
  stock(game, goods.timber, 12)
  assert.match(startStage(game), /stone under every post\..*\(4 days\)$/)
  assert.equal(game.bag.inventory.count(goods.timber), 0)
  assert.equal(chestInventory(game).count(goods.timber), 0)
  assert.equal(purse(game), 1920)
  assert.deepEqual(longhouse(game), { started: 1, ready: 4 })
  assert.ok(building(game))
  assert.equal(stagesDone(game), 0)
  assert.equal(offersLonghouse(game, eirik, 'longhouse'), false)
  assert.match(startStage(game), /still at it/)
  assert.deepEqual(longhouseNotes(game), ['Your longhouse · Eirik’s crew is at the footings and sill beams, 4 days left.'])
  // The estate says when it stands.
  setDay(game, 4)
  assert.deepEqual(settleEstate(game), ['The footings and sill beams of your longhouse are laid.'])
  assert.equal(stageFinishing(game, 4), stages[0]!.done)
  assert.equal(stagesDone(game), 1)
  assert.deepEqual(longhouseNotes(game), ['Your longhouse · 1 of 4 stages built. Eirik will raise the next.'])
  assert.match(longhousePrompt(game, eirik, 'longhouse')!, /^Raise the next part of my longhouse: the posts and frame\. \(140 silver, 30 pine timber, 6 iron bars\)$/)
  // The rest, one after another.
  let day = 4
  for (const stage of stages.slice(1)) {
    for (const m of stage.materials) give(game, m.item, m.count)
    assert.match(startStage(game), new RegExp(`\\(${stage.days} days\\)$`))
    day += stage.days
    setDay(game, day)
  }
  assert.ok(hallBuilt(game))
  assert.match(startStage(game), /It is finished/)
  assert.equal(longhousePrompt(game, eirik, 'longhouse'), undefined)
  assert.equal(purse(game), 2000 - 500)
  assert.deepEqual(longhouseNotes(game), ['Your longhouse · It stands. Hallvard will proclaim a feast in it once a season.'])
  // The furnishings are on offer now.
  for (const [maker, topic] of [[eirik, 'high-seat'], [sigrid, 'hangings'], [torstein, 'horns']] as const)
    assert.equal(offersImprovement(game, maker, topic), true, topic)
})

test('damaged longhouse and feast values read as nothing built and no feast held', () => {
  const game = lord()
  for (const value of [null, 'x', [], [1], [5, 0], [-1, 0], [1.5, 2], [2, 'x']]) {
    game.deltas.set(longhouseId, value as never)
    assert.deepEqual(longhouse(game), { started: 0, ready: 0 })
    assert.equal(hallBuilt(game), false)
  }
  for (const value of [null, 'x', [], [1], [1.5, 2], [2, 'x'], [1, -1], [1, 2, 3]]) {
    game.deltas.set(feastId, value as never)
    assert.deepEqual(feasts(game), { last: -1, yule: 0 })
  }
})

// Feasts.

test('a feast in your hall warms everyone, once a season, more with meat and furnishings', () => {
  const game = lord()
  setDay(game, 33)
  assert.equal(canFeast(game), true)
  assert.match(holdFeast(game), /Mead and ale for all of Ravnhavn is 60 silver/)
  give(game, coin, 300)
  assert.match(holdFeast(game), /A feast needs 10 dried fish, 10 barley and 6 venison or boar/)
  stock(game, goods.driedFish, 16)
  stock(game, goods.barley, 10)
  const before = residents.map((r) => game.standing.friendshipWith(r.id))
  assert.match(holdFeast(game), /Fish and ale, no meat/)
  const after = residents.map((r) => game.standing.friendshipWith(r.id))
  for (const [i, r] of residents.entries()) assert.equal(after[i]! - before[i]!, r.id === chief ? 3 : 1, r.id)
  assert.equal(chestInventory(game).count(goods.driedFish), 0, 'six more fish for want of meat')
  assert.equal(purse(game), 240)
  assert.equal(canFeast(game), false)
  assert.match(holdFeast(game), /One feast a season/)
  assert.equal(topics(game).offers(chief, 'hold-feast'), false)
  // Next season, with venison and two furnishings.
  setDay(game, 63)
  ownAll(game, 'lower-field', 'freehold', 'high-seat', 'horns')
  stock(game, goods.driedFish, 10)
  stock(game, goods.barley, 10)
  give(game, venison, 6)
  const sigridBefore = game.standing.friendshipWith(sigrid)
  assert.match(holdFeast(game), /Ravnhavn eats at your hall/)
  assert.equal(game.standing.friendshipWith(sigrid) - sigridBefore, 2 + 2)
  assert.equal(game.bag.inventory.count(venison), 0)
  assert.deepEqual(feasts(game), { last: 2, yule: 0 })
})

test('the furnishings wait for the hall and take their materials from the bag and the chest', () => {
  const game = lord()
  game.deltas.set(longhouseId, [stages.length - 1, 0])
  assert.equal(offersImprovement(game, sigrid, 'hangings'), false, 'no hall, no hangings')
  game.deltas.set(longhouseId, [stages.length, 0])
  assert.equal(offersImprovement(game, sigrid, 'hangings'), true)
  give(game, coin, 90)
  give(game, goods.wool, 5)
  assert.match(improvementReply(game, sigrid, 'hangings')!, /Bring me 20 wool/)
  stock(game, goods.wool, 15)
  assert.match(improvementReply(game, sigrid, 'hangings')!, /Woven over a winter/)
  assert.equal(game.bag.inventory.count(goods.wool), 0, 'the bag first')
  assert.equal(chestInventory(game).count(goods.wool), 0, 'then the chest')
  assert.equal(purse(game), 0)
  assert.equal(offersImprovement(game, sigrid, 'hangings'), false, 'bought once')
})

test('a Yule feast counts, and a hersir’s feasts warm more', () => {
  const game = lord()
  setDay(game, 95)
  give(game, coin, 200)
  stock(game, goods.driedFish, 20)
  stock(game, goods.barley, 20)
  give(game, 'northbound:boar-meat', 6)
  const before = game.standing.friendshipWith(sigrid)
  assert.match(holdFeast(game), /Yule at your hall tonight/)
  assert.equal(game.standing.friendshipWith(sigrid) - before, 2 + 2)
  assert.deepEqual(feasts(game), { last: 3, yule: 1 })
  // The oath.
  game.standing.apply(chief, { kind: 'friendship', delta: 40 - friendship(game) })
  assert.equal(offersOath(game, chief, 'hersir'), true)
  assert.deepEqual(oathWants(game), [])
  assert.match(swear(game), /Ravnhavn will call you hersir/)
  assert.equal(rank(game), 'hersir')
  assert.equal(friendship(game), 45)
  assert.equal(offersOath(game, chief, 'hersir'), false)
  assert.match(swear(game), /sworn already/)
  setDay(game, 125)
  give(game, 'northbound:boar-meat', 6)
  const next = game.standing.friendshipWith(sigrid)
  holdFeast(game)
  assert.equal(game.standing.friendshipWith(sigrid) - next, 2 + 1)
})

test('the oath names what is still missing', () => {
  const game = holder()
  assert.deepEqual(oathWants(game), ['the freehold of your land', 'a longhouse of your own', 'a Yule feast held in it', 'Hallvard’s friendship'])
  assert.equal(offersOath(game, chief, 'hersir'), false)
  assert.match(swear(game), /^Not yet\. A hersir needs the freehold of your land, a longhouse/)
  assert.equal(rank(game), 'cottar')
})

// Winter fodder.

test('the flock eats a barley a day in winter; a hungry winter means no fleece in spring', () => {
  const game = holder(85)
  ownAll(game, 'flock')
  stock(game, goods.barley, 3)
  setDay(game, 95) // days 85–94: five of autumn, five of winter
  const lines = settleEstate(game)
  assert.deepEqual(lines, ['Your smallholding: 5 wool into the chest.', 'There is no barley in your chest for the flock. Lean days make thin ewes.'])
  assert.equal(chestInventory(game).count(goods.barley), 0)
  assert.deepEqual(leanWinter(game), { year: 1, lean: 2 })
  setDay(game, 110)
  assert.deepEqual(settleEstate(game)[0], 'The ewes have gone hungry too long this winter. There will be no fleece in spring.')
  setDay(game, 125)
  settleEstate(game)
  assert.ok(thinSpring(game, 124))
  const wool = chestInventory(game).count(goods.wool)
  setDay(game, 130)
  settleEstate(game)
  assert.equal(chestInventory(game).count(goods.wool), wool, 'no fleece this spring')
  // A fed winter: wool again the spring after.
  assert.equal(thinSpring(game, 240), false)
  for (const value of [null, 'x', [1], [1, -2], [1.5, 3]]) {
    game.deltas.set(leanId, value as never)
    assert.deepEqual(leanWinter(game), { year: 0, lean: 0 })
  }
})

test('the journal shows rank, what is owed and the hall', () => {
  const game = holder()
  assert.equal(journal(game).rank, 'Cottar on the hall’s land')
  setDay(game, 31)
  assert.equal(journal(game).jobs[0], 'Hallvard · The hall’s rent: 10 silver, due by Day 15 of Summer.')
  const built = lord()
  setDay(built, 5)
  built.deltas.set(settledId, 4)
  assert.ok(journal(built).estate.includes('Your longhouse · It stands. Hallvard will proclaim a feast in it once a season.'))
  assert.match(journal(built).ideas.join('\n'), /proclaim a feast in your hall/)
  assert.equal(journal(newGame()).rank, 'Traveller')
})
