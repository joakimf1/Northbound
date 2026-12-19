import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bid, freshState, listingFor, settle, termsFor } from '../src/economy/market.ts'
import { needOn, requesters } from '../src/economy/requests.ts'
import { tradeView } from '../src/economy/trade.ts'
import { eastLandingHarbour, goods, traderFor } from '../src/economy/traders.ts'
import { catchOf, marketNews, shortageOn, supplyLevel } from '../src/economy/village.ts'
import { newGame } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { patternOn } from '../src/simulation/weather.ts'

const asmund = traderFor('ravnhavn:npc/merchant')!
const eirik = traderFor('ravnhavn:npc/shipwright')!
const day = (pattern: string, from = 2) => {
  for (let d = from; d < 600; d++) if (patternOn(d) === pattern && patternOn(d - 1) !== 'storm') return d
  throw new Error(pattern)
}
const storm = day('storm')
const fair = day('fair')
const level = (id: string) => (item: string, d: number) => supplyLevel(id, item, d)

test('the weather sets where each store is heading', () => {
  assert.equal(supplyLevel(asmund.id, goods.cod, storm), catchOf.storm)
  assert.equal(supplyLevel(asmund.id, goods.cod, fair), catchOf.fair)
  assert.equal(supplyLevel(eastLandingHarbour, goods.cod, storm), catchOf.storm)
  assert.equal(supplyLevel(asmund.id, goods.salt, storm), 1)
  assert.equal(supplyLevel('ravnhavn:npc/hunter', goods.arrow, storm), 1)
  assert.ok(supplyLevel(eirik.id, goods.board, fair) < 1)
  assert.ok(supplyLevel(eirik.id, goods.board, storm) > 1)
})

test('with a level of one, a day at a time gives the same stores as before', () => {
  const start = { ...freshState(asmund, 0), stock: { [goods.cod]: 12, [goods.salt]: 0 } }
  for (const span of [0.3, 1, 2.5, 7]) {
    const plain = settle(asmund, start, span * SECONDS_PER_DAY)
    const daily = settle(asmund, start, span * SECONDS_PER_DAY, () => 1)
    for (const item of Object.keys(plain.stock))
      assert.ok(Math.abs(plain.stock[item]! - daily.stock[item]!) < 1e-9, `${item} after ${span} days`)
    assert.equal(daily.purse, plain.purse)
  }
})

test('after a gale Asmund pays more for cod than after a fair day', () => {
  const cod = listingFor(asmund, goods.cod)!
  const neutral = termsFor(0)
  const after = (d: number) => {
    const start = { ...freshState(asmund, d * SECONDS_PER_DAY), stock: { ...freshState(asmund, 0).stock, [goods.cod]: cod.target } }
    return settle(asmund, start, d * SECONDS_PER_DAY + 18 * 3600, level(asmund.id)).stock[goods.cod]!
  }
  const short = after(storm)
  const plenty = after(fair)
  assert.ok(short < cod.target && plenty > cod.target, `${short} < ${cod.target} < ${plenty}`)
  assert.ok(bid(cod, short, neutral) > bid(cod, plenty, neutral))
})

test('a long absence settles over the last month only', () => {
  const start = freshState(eirik, 0)
  const t = 5000 * SECONDS_PER_DAY
  const t0 = Date.now()
  const long = settle(eirik, start, t, level(eirik.id))
  // Generous: a cold first run on a busy machine took over 200 ms once.
  // Walking all 5000 days would take far longer.
  assert.ok(Date.now() - t0 < 1000)
  const month = settle(eirik, { ...start, at: t - 30 * SECONDS_PER_DAY }, t, level(eirik.id))
  assert.deepEqual(long, month)
})

test('traders tell what the weather did to trade, and a gale leaves Asmund short of cod', () => {
  assert.match(marketNews(asmund.id, storm)!, /gale/)
  assert.match(marketNews(asmund.id, fair)!, /plentiful/)
  assert.equal(marketNews('ravnhavn:npc/hunter', storm), undefined)
  assert.equal(shortageOn(asmund.id, storm), goods.cod)
  assert.equal(shortageOn(asmund.id, storm + 1), goods.cod)
  const merchant = requesters.find((r) => r.id === asmund.id)!
  assert.equal(needOn(merchant, storm)!.item, goods.cod)
  const game = newGame()
  game.clock.state.seconds = storm * SECONDS_PER_DAY + 10 * 3600
  assert.match(tradeView(game, asmund.id)!.news!, /fresh cod is short/)
})
