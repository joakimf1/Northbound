// Property and passive income (docs/PROPERTY.md): the larger purchases, shares
// in the hall's knarr, the hired hand, the estate settled day by day, and the
// færing's fish well.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  improvementPrompt, improvementReply, offersImprovement, owns, ownedId, restFactor, wellSize,
} from '../src/economy/improvements.ts'
import {
  buyShare, collectOwed, fate, knarrAt, knarrNotes, knarrPrompt, knarrReply, maxShares, nextVoyage,
  offersKnarr, owed, owedId, payout, returnRate, sellShare, shares, sharesId, storms, voyageEnds, voyageOn,
} from '../src/economy/knarr.ts'
import {
  dayOfWork, hand, handId, handNote, handPrompt, handReply, hire, offersHand, setJob, works,
} from '../src/economy/farmhand.ts'
import { ledger, ledgerId, ledgerNotes, settleEstate, settledId } from '../src/economy/estate.ts'
import { levyId } from '../src/economy/levy.ts'
import { goods } from '../src/economy/traders.ts'
import { catchOf } from '../src/economy/village.ts'
import { setEconomyLevel } from '../src/economy/difficulty.ts'
import { journal } from '../src/npc/journal.ts'
import { topics } from '../src/npc/topics.ts'
import { load, newGame, snapshot, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../src/simulation/calendar.ts'
import { patternOn } from '../src/simulation/weather.ts'
import { playTick } from '../src/simulation/play-tick.ts'
import { STEP } from '../src/core/clock.ts'
import { emptyWell, fishingGround, fishingTrip, freshCod, inWell, mooring, wellId } from '../src/seafaring/fishing.ts'
import { landGrid } from '../src/world/cove.ts'
import { chief, claimReply, chestInventory, chestSlots, saveChest } from '../src/world/holding-state.ts'
import { barleyReply, grain, harvestAfter, tendBarley } from '../src/world/barley-state.ts'
import { sigrid } from '../src/world/market-day.ts'

const coin = 'northbound:silver-penny'
const hallvard = 'ravnhavn:npc/chieftain'
const eirik = 'ravnhavn:npc/shipwright'
const gunnar = 'ravnhavn:npc/labourer'

const give = (game: GameState, item: string, count: number) => assert.ok(game.bag.inventory.addAll({ item, count }))
const setDay = (game: GameState, day: number, hour = 9) => {
  game.clock.state.seconds = day * SECONDS_PER_DAY + hour * 3600
}
const ownAll = (game: GameState, ...ids: string[]) => game.deltas.set(ownedId, ids)
function holder() {
  const game = newGame()
  claimReply(game, chief, 'take-smallholding')
  return game
}
const chestCount = (game: GameState, item: string) => chestInventory(game).count(item)
/** The first day from `from` on whose weather is `pattern`. */
function dayOf(pattern: string, from = 1) {
  for (let d = from; d < from + 400; d++) if (patternOn(d) === pattern) return d
  throw new Error('no ' + pattern)
}

// The larger purchases.

test('the lower field is Hallvard’s to sell once you hold the smallholding, and adds four sheaves', () => {
  const game = newGame()
  assert.equal(offersImprovement(game, hallvard, 'field'), false)
  claimReply(game, chief, 'take-smallholding')
  assert.equal(offersImprovement(game, hallvard, 'field'), true)
  assert.equal(improvementPrompt(game, hallvard, 'field'), 'Would you sell me the field below my house? (220 silver)')
  give(game, coin, 220)
  assert.match(improvementReply(game, hallvard, 'field')!, /old Grim/)
  assert.equal(game.bag.inventory.count(coin), 0)
  assert.ok(owns(game, 'lower-field'))
  barleyReply(game, sigrid, 'seed-barley')
  assert.match(tendBarley(game), /Sown/)
  game.clock.state.seconds += harvestAfter
  assert.match(tendBarley(game), /Harvested 7 barley/)
  assert.equal(game.bag.inventory.count(grain), 7)
})

test('Eirik’s storehouse takes boards and makes the chest hold 30 stacks, keeping what is in it', () => {
  const game = holder()
  assert.equal(chestSlots(game), 12)
  const chest = chestInventory(game)
  chest.add({ item: goods.timber, count: 5 })
  saveChest(game, chest)
  assert.equal(offersImprovement(game, eirik, 'storehouse'), true)
  give(game, coin, 140)
  assert.match(improvementReply(game, eirik, 'storehouse')!, /Bring me 8 pine boards/)
  give(game, goods.board, 8)
  assert.match(improvementReply(game, eirik, 'storehouse')!, /Raised on posts/)
  assert.equal(game.bag.inventory.count(goods.board), 0)
  assert.equal(chestSlots(game), 30)
  assert.equal(chestInventory(game).capacity, 30)
  assert.equal(chestCount(game, goods.timber), 5)
})

test('Sigrid sells a flock only to someone with land to keep it on', () => {
  const game = newGame()
  const chat = topics(game)
  assert.equal(chat.offers(sigrid, 'flock'), false)
  claimReply(game, chief, 'take-smallholding')
  assert.equal(chat.offers(sigrid, 'flock'), true)
  assert.equal(chat.prompt(sigrid, 'flock'), 'Would you sell me a few of your sheep? (160 silver)')
  give(game, coin, 160)
  assert.match(chat.respond(sigrid, 'flock')!, /Six good ewes/)
  assert.ok(owns(game, 'flock'))
  assert.equal(chat.offers(sigrid, 'flock'), false)
})

test('the færing follows the first boat, rests the fishing ground less and has a well', () => {
  const game = newGame()
  assert.equal(offersImprovement(game, eirik, 'faering'), false)
  ownAll(game, 'own-boat')
  assert.equal(offersImprovement(game, eirik, 'faering'), true)
  assert.equal(improvementPrompt(game, eirik, 'faering'), 'Would you build me a bigger boat? (300 silver, 12 pine boards, 2 iron bars)')
  assert.equal(wellSize(game), 0)
  give(game, coin, 300)
  give(game, goods.board, 12)
  game.bag.inventory.take(goods.iron, game.bag.inventory.count(goods.iron))
  give(game, goods.iron, 2)
  assert.match(improvementReply(game, eirik, 'faering')!, /well amidships/)
  assert.ok(Math.abs(restFactor(game) - 0.45) < 1e-9)
  assert.equal(wellSize(game), 36)
})

// The knarr.

test('the Raven keeps a fixed round, and storms alone sink her', () => {
  assert.deepEqual([0, 1, 5, 6, 7, 12].map(voyageOn), [-1, 0, 0, 0, 1, 1])
  assert.equal(nextVoyage(6), 1)
  assert.deepEqual(knarrAt(0), { at: 'home', leaves: 1 })
  assert.deepEqual(knarrAt(3), { at: 'sea', voyage: 0, due: 6 })
  assert.deepEqual(knarrAt(6), { at: 'home', leaves: 7 })
  const told = Array.from({ length: 400 }, (_, n) => fate(n))
  assert.equal(told.indexOf('lost'), 15, 'the first loss is in the first winter')
  for (const [n, f] of told.entries()) {
    if (f === 'lost') {
      assert.ok(storms(n) > 0, `voyage ${n} sank without a storm`)
      assert.deepEqual(told.slice(n + 1, n + 6), ['idle', 'idle', 'idle', 'idle', 'idle'], `rebuild after ${n}`)
      assert.notEqual(told[n + 6], 'idle')
    }
    if (f !== 'idle' && n >= 5 && !told.slice(n - 5, n).includes('lost')) assert.notEqual(f, 'idle')
  }
  const lost = told.filter((f) => f === 'lost').length
  assert.ok(lost >= 3 && lost <= 12, `${lost} losses in 400 voyages`)
  // Asked out of order, and far in the future, the answers agree and come quickly.
  assert.deepEqual([399, 15, 16, 21].map(fate), [told[399], 'lost', 'idle', told[21]])
  const at = Date.now()
  for (const n of [1e9, 1e12, 2 ** 52, 1e300]) assert.ok(['home', 'lost', 'idle'].includes(fate(n)))
  assert.ok(Date.now() - at < 200)
  for (const n of [-1, 1.5, NaN, Infinity]) assert.equal(fate(n), 'idle')
})

test('a lost knarr is known when she is overdue, then built anew', () => {
  // Voyage 15 is at sea on days 91–95 and sinks.
  assert.deepEqual(knarrAt(93), { at: 'sea', voyage: 15, due: 96 })
  assert.deepEqual(knarrAt(96), { at: 'building', ready: 126 })
  assert.deepEqual(knarrAt(110), { at: 'building', ready: 126 })
  assert.deepEqual(knarrAt(126), { at: 'home', leaves: 127 })
  assert.deepEqual(knarrAt(128), { at: 'sea', voyage: 21, due: 132 })
})

test('what a share earns depends on storms and the market, and stays in bounds', () => {
  for (let n = 0; n < 200; n++) {
    const p = payout(n)
    const calm = 300 * returnRate
    assert.ok(p >= calm * 0.1 * 0.75 - 1e-9 && p <= calm * 1.25 + 1e-9, `voyage ${n}: ${p}`)
    if (storms(n) === 0) assert.ok(p >= calm * 0.75 - 1e-9)
  }
})

test('a share is bought from Hallvard, sails from the next voyage and is paid on the way home', () => {
  const game = newGame()
  setDay(game, 3)
  assert.equal(offersKnarr(game, hallvard, 'knarr-share'), true)
  assert.equal(offersKnarr(game, hallvard, 'knarr-pay'), false)
  assert.equal(offersKnarr(game, hallvard, 'knarr-sell'), false)
  assert.equal(knarrPrompt(game, hallvard, 'knarr-share'), 'I would buy a share in the hall’s knarr. (300 silver)')
  assert.match(buyShare(game), /300 silver, and you are short/)
  give(game, coin, 650)
  assert.match(knarrReply(game, hallvard, 'knarr-share')!, /when she next leaves/)
  assert.deepEqual(shares(game), [1])
  assert.equal(game.bag.inventory.count(coin), 350)
  // Voyage 0 sails without it.
  assert.equal(voyageEnds(game, 0), undefined)
  assert.equal(owed(game), 0)
  setDay(game, 6)
  assert.match(buyShare(game), /tomorrow’s tide/)
  assert.deepEqual(shares(game), [1, 1])
  const earned = Math.round(payout(1))
  assert.equal(fate(1), 'home')
  assert.equal(voyageEnds(game, 1), `The Raven is home. Hallvard holds ${earned * 2} silver for you.`)
  assert.equal(owed(game), earned * 2)
  assert.equal(knarrPrompt(game, hallvard, 'knarr-pay'), `What did the Raven bring home for me? (${earned * 2} silver)`)
  assert.match(collectOwed(game), new RegExp(`^${earned * 2} silver, counted out`))
  assert.equal(game.bag.inventory.count(coin), 50 + earned * 2)
  assert.equal(owed(game), 0)
  assert.match(collectOwed(game), /Nothing yet/)
  // The easy preset pays a quarter more.
  setEconomyLevel(game, 'easy')
  voyageEnds(game, 2)
  assert.equal(owed(game), Math.round(payout(2) * 1.25) * 2)
})

test('three shares at most, none while she is building, and sold back only while she is home', () => {
  const game = newGame()
  give(game, coin, 2000)
  setDay(game, 6)
  for (let i = 0; i < maxShares; i++) buyShare(game)
  assert.match(buyShare(game), /Three shares/)
  assert.equal(offersKnarr(game, hallvard, 'knarr-share'), false)
  assert.equal(game.bag.inventory.count(coin), 2000 - 900)
  setDay(game, 8)
  assert.match(sellShare(game), /Wait until she is home/)
  setDay(game, 12)
  assert.match(sellShare(game), /^200 silver for the share/)
  assert.equal(shares(game).length, 2)
  assert.equal(game.bag.inventory.count(coin), 1300)
  setDay(game, 100)
  assert.equal(knarrAt(100).at, 'building')
  assert.match(buyShare(game), /still on the slip/)
  assert.equal(offersKnarr(game, hallvard, 'knarr-share'), false)
  assert.match(sellShare(game), /Wait until she is home/)
  // Other speakers and topics are left alone.
  assert.equal(offersKnarr(game, eirik, 'knarr-share'), true)
  assert.equal(knarrReply(game, eirik, 'knarr-share'), undefined)
  assert.equal(knarrReply(game, hallvard, 'gift'), undefined)
})

test('a sinking takes the shares aboard, not one bought after she sailed', () => {
  const game = newGame()
  give(game, coin, 900)
  setDay(game, 80)
  buyShare(game) // sails from voyage 14
  setDay(game, 92)
  buyShare(game) // bought while voyage 15 is at sea: sails from 16
  assert.deepEqual(shares(game), [14, 16])
  assert.match(voyageEnds(game, 15)!, /went down with her cargo\. Your share is lost\./)
  assert.deepEqual(shares(game), [16])
  // The rebuild: voyages 16–20 do not sail, and the share waits for 21.
  for (let n = 16; n <= 20; n++) assert.equal(voyageEnds(game, n), undefined)
  assert.equal(fate(21), 'home')
  assert.match(voyageEnds(game, 21)!, /The Raven is home/)
})

test('Hallvard keeps what does not fit in your bag', () => {
  const game = newGame()
  const bag = game.bag.inventory
  for (let i = 0; i < bag.capacity; i++) if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  game.deltas.set(sharesId, [0])
  game.deltas.set(owedId, 40)
  assert.match(collectOwed(game), /Make room/)
  assert.equal(owed(game), 40)
  setDay(game, 6)
  assert.match(sellShare(game), /Make room/)
  assert.deepEqual(shares(game), [0])
  bag.takeAt(0, bag.at(0)!.count)
  bag.placeAt(0, { item: coin, count: 9990 })
  assert.match(collectOwed(game), /10 silver is all your bag will hold\. I keep the other 30/)
  assert.equal(owed(game), 30)
})

test('damaged knarr deltas read as nothing held', () => {
  const game = newGame()
  for (const value of [null, 'x', 3, [], [1.5, -1, 'a'], { a: 1 }]) {
    game.deltas.set(sharesId, value as never)
    assert.deepEqual(shares(game), [])
  }
  for (const value of [null, 'x', [], [40], { a: 1 }]) {
    game.deltas.set(owedId, value as never)
    assert.equal(owed(game), 0)
  }
  game.deltas.set(sharesId, [1.5, -1, 'a', 4, 2, 9, 11])
  assert.deepEqual(shares(game), [4, 2, 9])
  for (const value of [-5, 2.5, 1e300]) {
    game.deltas.set(owedId, value)
    assert.equal(owed(game), 0)
  }
})

test('the journal follows the Raven and what Hallvard holds', () => {
  const game = newGame()
  assert.deepEqual(knarrNotes(game), [])
  setDay(game, 3)
  game.deltas.set(sharesId, [0, 1])
  game.deltas.set(owedId, 44)
  assert.deepEqual(knarrNotes(game), [
    'The Raven · 2 of her shares are yours. She is at sea, due home on Day 7 of Spring.',
    'Hallvard holds 44 silver from the Raven for you.',
  ])
  setDay(game, 100)
  assert.match(knarrNotes(game)[0]!, /being built, ready on Day 7 of Spring/)
})

// The hired hand.

test('Arne is hired through Gunnar for ten days, paid up front, and kept on', () => {
  const game = newGame()
  assert.equal(offersHand(game, gunnar, 'hand'), false)
  assert.match(hire(game), /Ask Hallvard about a place of your own/)
  claimReply(game, chief, 'take-smallholding')
  assert.equal(offersHand(game, gunnar, 'hand'), true)
  assert.equal(handPrompt(game, gunnar, 'hand'), 'Do you know anyone who would work for me? (60 silver for ten days)')
  setDay(game, 4)
  assert.match(hire(game), /60 silver, paid now\. You are short/)
  give(game, coin, 130)
  assert.match(handReply(game, gunnar, 'hand')!, /starts today on your field/)
  assert.deepEqual(hand(game), { from: 4, through: 13, job: 'field' })
  assert.equal(game.bag.inventory.count(coin), 70)
  assert.ok(works(game, 4) && works(game, 13) && !works(game, 14) && !works(game, 3))
  assert.equal(handPrompt(game, gunnar, 'hand'), 'Keep Arne on for ten more days. (60 silver)')
  assert.equal(handNote(game), 'Arne · Works your field, 10 paid days left.')
  setDay(game, 13)
  assert.equal(handNote(game), 'Arne · Works your field, 1 paid day left.')
  assert.match(hire(game), /Ten more days/)
  assert.deepEqual(hand(game), { from: 4, through: 23, job: 'field' })
  setDay(game, 24)
  assert.equal(handNote(game), 'Arne · His paid days are over. Gunnar can take him on again.')
  assert.match(setJob(game, 'timber'), /not working for you/)
  assert.match(hire(game), /short/)
  give(game, coin, 60)
  ownAll(game, 'own-boat')
  assert.match(hire(game), /with your boat/)
  assert.deepEqual(hand(game), { from: 24, through: 33, job: 'fish' })
})

test('Gunnar sets Arne to another job, and fishing needs a boat', () => {
  const game = holder()
  give(game, coin, 60)
  hire(game)
  const chat = topics(game)
  assert.equal(chat.offers(gunnar, 'hand-field'), false, 'already his job')
  assert.equal(chat.offers(gunnar, 'hand-fish'), false, 'no boat')
  assert.equal(chat.offers(gunnar, 'hand-timber'), true)
  assert.match(setJob(game, 'fish'), /He needs a boat of your own/)
  assert.match(chat.respond(gunnar, 'hand-timber')!, /timber from the stormfall/)
  assert.equal(hand(game)!.job, 'timber')
  assert.equal(handNote(game), 'Arne · Fells timber, 10 paid days left.')
  ownAll(game, 'faering')
  assert.equal(chat.offers(gunnar, 'hand-fish'), true)
  assert.match(setJob(game, 'fish'), /the fishing/)
  // Not offered without a hand, and other speakers are untouched.
  const idle = holder()
  assert.equal(offersHand(idle, gunnar, 'hand-timber'), false)
  assert.equal(offersHand(idle, hallvard, 'hand'), true)
  assert.equal(handReply(idle, hallvard, 'hand'), undefined)
  assert.equal(handPrompt(idle, gunnar, 'hand-field'), undefined)
})

test('a day of Arne’s work follows the season, the weather and what you own', () => {
  const game = holder()
  const spring = 3
  const summer = 33
  const autumn = 63
  const winter = 93
  assert.equal(dateOf(autumn * SECONDS_PER_DAY).season, 'autumn')
  assert.deepEqual(dayOfWork(game, 'field', spring), { [goods.barley]: 3 })
  assert.deepEqual(dayOfWork(game, 'field', summer), { [goods.barley]: 4 })
  assert.deepEqual(dayOfWork(game, 'field', autumn), { [goods.barley]: 6 })
  assert.deepEqual(dayOfWork(game, 'field', winter), { [goods.timber]: 2 })
  ownAll(game, 'lower-field')
  assert.deepEqual(dayOfWork(game, 'field', autumn), { [goods.barley]: 12 })
  const storm = dayOf('storm')
  const fair = dayOf('fair')
  assert.deepEqual(dayOfWork(game, 'timber', storm), { [goods.timber]: 1 })
  assert.deepEqual(dayOfWork(game, 'timber', fair), { [goods.timber]: 3 })
  // Without a boat, a fishing order falls back to timber.
  assert.deepEqual(dayOfWork(game, 'fish', fair), { [goods.timber]: 3 })
  ownAll(game, 'own-boat')
  assert.deepEqual(dayOfWork(game, 'fish', fair), { [goods.driedFish]: Math.round(6 * catchOf.fair) })
  assert.deepEqual(dayOfWork(game, 'fish', storm), { [goods.driedFish]: Math.round(6 * catchOf.storm) })
  ownAll(game, 'own-boat', 'faering')
  assert.deepEqual(dayOfWork(game, 'fish', fair), { [goods.driedFish]: Math.round(9 * catchOf.fair) })
})

test('a damaged contract reads as no hand', () => {
  const game = holder()
  for (const value of [null, 'x', [], [1, 2], [5, 2, 'field'], [1, 2, 'dance'], [1.5, 3, 'fish'], [1, 2, 'field', 4]]) {
    game.deltas.set(handId, value as never)
    assert.equal(hand(game), undefined, JSON.stringify(value))
    assert.equal(handNote(game), undefined)
  }
})

// The estate, settled day by day.

test('the first settling only marks the day; each whole day after is settled once', () => {
  const game = holder()
  setDay(game, 10)
  assert.deepEqual(settleEstate(game), [])
  assert.equal(game.deltas.get(settledId), 9)
  assert.deepEqual(settleEstate(game), [])
  setDay(game, 10, 23)
  assert.deepEqual(settleEstate(game), [])
  assert.equal(game.deltas.get(settledId), 9)
  for (const value of ['x', 2.5, -1e15, 1e15, null]) {
    game.deltas.set(settledId, value as never)
    assert.deepEqual(settleEstate(game), [])
    assert.equal(game.deltas.get(settledId), 9, `reset from ${value}`)
  }
})

test('Arne’s ten days of work end up in the chest, with a line and a ledger', () => {
  const game = holder()
  setDay(game, 0)
  settleEstate(game)
  give(game, coin, 60)
  hire(game)
  setDay(game, 1)
  assert.deepEqual(settleEstate(game), ['Your smallholding: 3 barley into the chest.'])
  assert.equal(chestCount(game, goods.barley), 3)
  setDay(game, 10)
  assert.deepEqual(settleEstate(game), [
    'Your smallholding: 27 barley into the chest.',
    'Arne’s paid days are over. Gunnar can take him on again.',
  ])
  assert.equal(chestCount(game, goods.barley), 30)
  setDay(game, 14)
  assert.deepEqual(settleEstate(game), [], 'nothing after his paid days')
  assert.equal(chestCount(game, goods.barley), 30)
  const notes = ledgerNotes(game)
  assert.equal(notes.length, 8, 'the ledger keeps the last eight entries')
  assert.equal(notes[0], 'Day 10 of Spring · Arne’s paid days ended.')
  assert.equal(notes[1], 'Day 10 of Spring · 3 barley into the chest.')
})

test('the flock gives wool from spring to autumn, and a full chest wastes it', () => {
  const game = holder()
  ownAll(game, 'flock')
  setDay(game, 0)
  settleEstate(game)
  // Rent paid far ahead, so only the flock speaks (tests/long-road.test.ts has the rent).
  game.deltas.set(levyId, [100, 0])
  setDay(game, 5)
  assert.deepEqual(settleEstate(game), ['Your smallholding: 5 wool into the chest.'])
  assert.equal(ledger(game).at(-1)![1], '1 wool into the chest.')
  setDay(game, 89)
  settleEstate(game)
  const autumnWool = chestCount(game, goods.wool)
  assert.equal(autumnWool, 89)
  // Winter fodder: a barley a day.
  const fodder = chestInventory(game)
  fodder.add({ item: goods.barley, count: 40 })
  saveChest(game, fodder)
  setDay(game, 119)
  assert.deepEqual(settleEstate(game), ['Your smallholding: 1 wool into the chest.'], 'the last of autumn, then none in winter')
  assert.equal(chestCount(game, goods.wool), 90)
  // A chest full of other things: the spring wool goes to waste, and says so.
  const chest = chestInventory(game)
  chest.take(goods.wool, 90)
  for (let i = 0; i < chest.capacity; i++) if (!chest.at(i)) chest.placeAt(i, { item: 'northbound:seax', count: 1 })
  saveChest(game, chest)
  setDay(game, 123)
  assert.deepEqual(settleEstate(game), ['Your chest is full: 3 wool went to waste.'])
  assert.match(ledgerNotes(game)[0]!, /^Day \d+ of Spring · Your chest is full: 3 wool went to waste\.$/)
  // The storehouse makes room.
  ownAll(game, 'flock', 'storehouse')
  setDay(game, 126)
  assert.deepEqual(settleEstate(game), ['Your smallholding: 3 wool into the chest.'])
})

test('without the smallholding, work has nowhere to go', () => {
  // The game never takes the holding away; a damaged save can.
  const stripped = newGame()
  stripped.deltas.set(handId, [0, 9, 'timber'])
  setDay(stripped, 0)
  settleEstate(stripped)
  setDay(stripped, 2)
  assert.deepEqual(settleEstate(stripped), ['You have no chest to keep them in: 6 pine timber went to waste.'])
})

test('the Raven’s homecoming is news, and comes first', () => {
  const game = holder()
  give(game, coin, 360)
  setDay(game, 0)
  settleEstate(game)
  buyShare(game)
  hire(game)
  setDay(game, 6)
  const lines = settleEstate(game)
  assert.equal(lines.length, 2)
  assert.equal(lines[0], `The Raven is home. Hallvard holds ${Math.round(payout(0))} silver for you.`)
  assert.match(lines[1]!, /^Your smallholding: 18 barley into the chest\.$/)
  assert.match(ledgerNotes(game)[0]!, /^Day 6 of Spring · The Raven is home/)
})

test('a long absence is settled in batches, and a loaded save goes on where it left off', () => {
  const game = holder()
  ownAll(game, 'flock')
  setDay(game, 0)
  settleEstate(game)
  setDay(game, 300)
  settleEstate(game)
  assert.equal(game.deltas.get(settledId), 119)
  const resumed = newGame()
  load(resumed, snapshot(game, undefined, 'manual-1', 'Away'))
  settleEstate(resumed)
  assert.equal(resumed.deltas.get(settledId), 239)
  settleEstate(resumed)
  assert.equal(resumed.deltas.get(settledId), 299)
  // Wool on every day of spring, summer and autumn in the first 300 days, but
  // none in the springs after the two winters the flock went without barley.
  let days = 0
  for (let d = 0; d <= 299; d++) {
    const date = dateOf(d * SECONDS_PER_DAY)
    if (date.season !== 'winter' && !(date.season === 'spring' && date.year > 1)) days++
  }
  assert.equal(days, 180)
  assert.equal(chestCount(resumed, goods.wool), days)
})

test('the play tick says what the estate brought in', () => {
  const game = holder()
  give(game, coin, 60)
  hire(game)
  const said: string[] = []
  const hooks = { tick: () => {}, say: (text: string) => said.push(text), refresh: () => {} }
  while (game.playSeconds < 2.1) playTick(game, 1 / 30, hooks)
  assert.deepEqual(said, [])
  game.clock.state.seconds += SECONDS_PER_DAY
  while (game.playSeconds < 4.1) playTick(game, 1 / 30, hooks)
  assert.deepEqual(said, ['Your smallholding: 3 barley into the chest.'])
})

test('the journal’s estate section and ideas', () => {
  const game = holder()
  assert.deepEqual(journal(game).estate, [])
  give(game, coin, 400)
  const ideas = journal(game).ideas.join('\n')
  assert.match(ideas, /A share in the hall’s knarr/)
  assert.match(ideas, /Arne would work for you/)
  hire(game)
  buyShare(game)
  setDay(game, 0)
  settleEstate(game)
  setDay(game, 1)
  settleEstate(game)
  const view = journal(game)
  assert.doesNotMatch(view.ideas.join('\n'), /Arne would work for you/)
  assert.deepEqual(view.estate, [
    'Arne · Works your field, 9 paid days left.',
    'The Raven · 1 of her shares are yours. She is at sea, due home on Day 7 of Spring.',
    'Smallholding chest · 1 of 12 stacks used.',
    'Day 1 of Spring · 3 barley into the chest.',
  ])
})

// The færing's well.

const { height } = landGrid()
function wellTrip() {
  const game = newGame()
  ownAll(game, 'own-boat', 'faering')
  const trip = fishingTrip(game, height)
  trip.restore([fishingGround.x, fishingGround.z, 0])
  const bag = game.bag.inventory
  for (let i = 0; i < bag.capacity; i++) if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  return { game, trip, bag }
}
function bite(game: GameState, trip: ReturnType<typeof fishingTrip>) {
  game.playSeconds += 1000
  assert.match(trip.interact()!, /cast/)
  for (let i = 0; i < 2000 && trip.stage !== 'bite'; i++) trip.step(STEP, 0, 0)
  assert.equal(trip.stage, 'bite')
}

test('with the bag full, the cod go into the well and come out when you tie up', () => {
  const { game, trip, bag } = wellTrip()
  bite(game, trip)
  assert.equal(trip.interact(), 'Your bag is full: the cod goes into the well (1 of 36).')
  assert.equal(inWell(game), 1)
  assert.equal(bag.count(freshCod), 0)
  game.deltas.set(wellId, 36)
  bite(game, trip)
  assert.equal(trip.interact(), 'Your bag and the well are full. Make room to land the cod.')
  assert.equal(trip.stage, 'landed')
  assert.equal(inWell(game), 36)
  bag.takeAt(0, 1)
  bag.takeAt(1, 1)
  trip.restore([mooring.x, mooring.z, mooring.yaw])
  assert.equal(trip.interact(), 'Skiff tied up. 24 cod from the well into your bag; 12 still swim in it.')
  assert.equal(bag.count(freshCod), 24)
  assert.equal(inWell(game), 12)
  bag.takeAt(0, 12)
  assert.equal(trip.interact(), 'Skiff untied. W/S row forward or back. A/D steer. 12 cod from the well into your bag.')
  assert.equal(inWell(game), 0)
  assert.equal(game.deltas.get(wellId), undefined)
})

test('the well holds no more than the boat has, and a damaged count reads as empty', () => {
  const game = newGame()
  game.deltas.set(wellId, 20)
  assert.equal(inWell(game), 0, 'no færing, no well')
  assert.equal(emptyWell(game), 0)
  ownAll(game, 'own-boat', 'faering')
  assert.equal(inWell(game), 20)
  game.deltas.set(wellId, 500)
  assert.equal(inWell(game), 36)
  for (const value of ['x', -3, 2.5, null, [4]]) {
    game.deltas.set(wellId, value as never)
    assert.equal(inWell(game), 0)
    assert.equal(emptyWell(game), 0)
  }
  // The journal mentions live cod.
  game.deltas.set(wellId, 5)
  assert.ok(journal(game).estate.includes('Your færing · 5 cod alive in the well.'))
})
