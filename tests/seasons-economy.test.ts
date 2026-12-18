import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inSeason, seasonFactor, seasonShifts } from '../src/economy/seasons.ts'
import { tradeView } from '../src/economy/trade.ts'
import { goods, traderFor } from '../src/economy/traders.ts'
import { newGame } from '../src/save/session.ts'
import { secondsAt } from '../src/simulation/calendar.ts'
import { claimReply, chief } from '../src/world/holding-state.ts'
import { barleyReply, barleyStatus, tendBarley } from '../src/world/barley-state.ts'
import { sigrid } from '../src/world/market-day.ts'

const asmund = 'ravnhavn:npc/merchant'

function at(season: 'spring' | 'summer' | 'autumn' | 'winter') {
  const game = newGame()
  game.clock.state.seconds = secondsAt({ year: 1, season, dayOfSeason: 10, hour: 12, minute: 0 })
  return game
}

test('season factors default to 1 and only change values, not stock', () => {
  assert.equal(seasonFactor('northbound:seax', 'winter'), 1)
  assert.ok(seasonFactor(goods.salt, 'autumn') > 1)
  assert.ok(seasonFactor(goods.barley, 'autumn') < 1)
  const asmundDef = traderFor(asmund)!
  const autumn = inSeason(asmundDef, 'autumn')
  autumn.listings.forEach((l, i) => {
    const base = asmundDef.listings[i]!
    assert.equal(l.target, base.target)
    assert.equal(l.start, base.start)
    assert.equal(l.value, base.value * seasonFactor(l.item, 'autumn'))
  })
  const shifts = seasonShifts(asmundDef, 'autumn')
  assert.ok(shifts.dearer.includes(goods.salt))
  assert.ok(shifts.cheaper.includes(goods.barley))
})

test('Asmund asks more for salt in autumn and pays less for barley after the harvest', () => {
  const price = (season: Parameters<typeof at>[0], side: 'buy' | 'sell', item: string) =>
    tradeView(at(season), asmund)![side].find((o) => o.item === item)!.price
  assert.ok(price('autumn', 'buy', goods.salt) > price('summer', 'buy', goods.salt))
  assert.ok(price('autumn', 'sell', goods.barley) <= price('spring', 'sell', goods.barley))
  const view = tradeView(at('autumn'), asmund)!
  assert.equal(view.season, 'autumn')
  assert.ok(view.dearer.includes('sack of salt'))
})

test('barley cannot be sown in winter but grows again in spring', () => {
  const game = at('winter')
  claimReply(game, chief, 'take-smallholding')
  barleyReply(game, sigrid, 'seed-barley')
  assert.equal(barleyStatus(game), 'Frozen ground · Sow in spring')
  assert.match(tendBarley(game), /frozen/)
  assert.equal(game.bag.inventory.count('northbound:barley-seed'), 1)
  game.clock.state.seconds = secondsAt({ year: 2, season: 'spring', dayOfSeason: 1, hour: 8, minute: 0 })
  assert.match(tendBarley(game), /Sown/)
})
