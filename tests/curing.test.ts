import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  catchId, collectFish, curingNotes, curingReply, dried, dryWatches, hangCod, offersCuring,
  onRacks, rackCapacity, readyOnRacks, spoil,
} from '../src/economy/curing.ts'
import { setEconomyLevel } from '../src/economy/difficulty.ts'
import { goods } from '../src/economy/traders.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { patternOn, weatherAt } from '../src/simulation/weather.ts'
import { chestInventory, saveChest } from '../src/world/holding-state.ts'

const HOUR = 3600
const ottar = 'ravnhavn:npc/fisherman'
const give = (game: ReturnType<typeof newGame>, item: string, count: number) =>
  assert.ok(game.bag.inventory.addAll({ item, count }))
const at = (game: ReturnType<typeof newGame>, day: number, hour: number) => {
  game.clock.state.seconds = day * SECONDS_PER_DAY + hour * HOUR
}

test('cod hangs on Ottar’s racks, salt covers ten each, and the dry fish comes back less his share', () => {
  const game = newGame()
  at(game, 0, 8)
  assert.equal(offersCuring(game, ottar, 'hang-cod'), false)
  assert.match(hangCod(game), /Bring me fresh cod/)
  give(game, goods.cod, 12)
  give(game, goods.salt, 1)
  assert.equal(offersCuring(game, ottar, 'hang-cod'), true)
  assert.equal(offersCuring(game, ottar, 'collect-fish'), false)
  assert.match(curingReply(game, ottar, 'hang-cod')!, /hung 12 cod .* salted 10 with 1 sack of salt/)
  assert.equal(game.bag.inventory.count(goods.cod), 0)
  assert.equal(game.bag.inventory.count(goods.salt), 0)
  assert.equal(onRacks(game), 12)
  assert.equal(offersCuring(game, ottar, 'collect-fish'), true)
  assert.match(collectFish(game), /Not dry yet/)
  // The first day is fair: four dry watches (09:00–21:00) cure the salted ten.
  at(game, 0, 21)
  assert.equal(readyOnRacks(game), 10)
  assert.equal(collectFish(game), 'Here: 9 dried fish. I kept 1 for the racks, as agreed.')
  assert.equal(game.bag.inventory.count(goods.driedFish), 4 + 9)
  assert.equal(onRacks(game), 2)
  // Other speakers and topics are left alone.
  assert.equal(curingReply(game, 'ravnhavn:npc/smith', 'hang-cod'), undefined)
  assert.equal(offersCuring(game, 'ravnhavn:npc/smith', 'hang-cod'), true)
})

test('rain and snow do not dry fish', () => {
  const wet = Array.from({ length: 300 }, (_, i) => i + 1).find((d) => patternOn(d) === 'wet')!
  const start = wet * SECONDS_PER_DAY
  let dry = 0
  for (let w = 0; w < 8; w++) if (!weatherAt(start + w * 3 * HOUR + 1).wet) dry++
  assert.ok(dry < dryWatches.plain)
  assert.equal(dried(start, start + SECONDS_PER_DAY, 99), dry)
  // A watch already begun when the fish went up does not count.
  assert.equal(dried(start + 1, start + 3 * HOUR, 99), 0)
})

test('the racks hold thirty cod', () => {
  const game = newGame()
  give(game, goods.cod, 12)
  hangCod(game)
  give(game, goods.cod, 12)
  hangCod(game)
  give(game, goods.cod, 12)
  assert.match(hangCod(game), /hung 6 cod.*No room for 6 more/)
  assert.equal(onRacks(game), rackCapacity)
  assert.match(hangCod(game), /racks are full/)
})

test('fresh cod spoils after three days on normal, two on hard and never on easy', () => {
  for (const [level, days] of [['normal', 3], ['hard', 2]] as const) {
    const game = newGame()
    setEconomyLevel(game, level)
    at(game, 0, 9)
    give(game, goods.cod, 5)
    assert.equal(spoil(game), undefined)
    at(game, days - 1, 9)
    assert.equal(spoil(game), undefined)
    assert.deepEqual(curingNotes(game), ['5 fresh cod will spoil by tomorrow. Sell it or hang it to dry.'])
    at(game, days, 1)
    assert.equal(spoil(game), '5 fresh cod have spoiled. Dried or sold, it keeps.')
    assert.equal(game.bag.inventory.count(goods.cod), 0)
    assert.equal(game.deltas.get(catchId), undefined)
  }
  const easy = newGame()
  setEconomyLevel(easy, 'easy')
  give(easy, goods.cod, 5)
  spoil(easy)
  at(easy, 40, 9)
  assert.equal(spoil(easy), undefined)
  assert.equal(easy.bag.inventory.count(goods.cod), 5)
})

test('the oldest cod goes first, whether sold, hung or spoiled', () => {
  const game = newGame()
  at(game, 0, 9)
  give(game, goods.cod, 3)
  spoil(game)
  at(game, 2, 9)
  give(game, goods.cod, 4)
  spoil(game)
  game.bag.inventory.take(goods.cod, 3)
  at(game, 3, 9)
  assert.equal(spoil(game), undefined)
  assert.equal(game.bag.inventory.count(goods.cod), 4)
  at(game, 5, 0)
  assert.match(spoil(game)!, /^4 fresh cod/)
})

test('cod in the chest spoils too, after what is in the bag', () => {
  const game = newGame()
  at(game, 0, 9)
  give(game, goods.cod, 2)
  const chest = chestInventory(game)
  chest.addAll({ item: goods.cod, count: 3 })
  saveChest(game, chest)
  spoil(game)
  at(game, 3, 9)
  assert.match(spoil(game)!, /^5 fresh cod/)
  assert.equal(game.bag.inventory.count(goods.cod), 0)
  assert.equal(chestInventory(game).count(goods.cod), 0)
})

test('the racks and the catch log survive a save and junk deltas', () => {
  const game = newGame()
  give(game, goods.cod, 4)
  spoil(game)
  hangCod(game)
  give(game, goods.cod, 2)
  spoil(game)
  const resumed = newGame()
  load(resumed, snapshot(game, undefined, 'manual-1', 'Racks'))
  assert.equal(onRacks(resumed), 4)
  assert.deepEqual(resumed.deltas.get(catchId), game.deltas.get(catchId))
  resumed.deltas.set('ravnhavn:pier/ottar-racks', [[1, 'x'], 'junk', [5, -2], [6, 3, 1]])
  resumed.deltas.set(catchId, [['a', 1], [0, 2]])
  assert.equal(onRacks(resumed), 3)
  assert.equal(spoil(resumed), undefined)
  assert.deepEqual(resumed.deltas.get(catchId), [[0, 2]])
})
