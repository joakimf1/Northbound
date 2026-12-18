import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ask,
  bid,
  buyFrom,
  freshState,
  readState,
  scarcity,
  sellTo,
  settle,
  termsFor,
  type TraderDefinition,
} from '../src/economy/market.ts'
import { buyGoods, goodwillPerFriendship, sellGoods, silver, tradeView } from '../src/economy/trade.ts'
import { eastLandingHarbour, goods, traders, traderFor } from '../src/economy/traders.ts'
import { inSeason } from '../src/economy/seasons.ts'
import { SEASONS } from '../src/simulation/calendar.ts'
import { registry } from '../src/items/kit.ts'
import { conversationFor } from '../src/npc/conversations.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { residents } from '../src/world/roster.ts'

const asmund = 'ravnhavn:npc/merchant'
const ottar = 'ravnhavn:npc/fisherman'
const torstein = 'ravnhavn:npc/smith'
const eirik = 'ravnhavn:npc/shipwright'

const buyer: TraderDefinition = {
  id: 'test:npc/buyer',
  port: 'ravnhavn',
  state: 'test:market/buyer',
  purse: 30,
  purseRate: 30,
  listings: [
    { item: 'fish', value: 4, target: 4, start: 0, restock: 4, buys: true, cap: 8 },
    { item: 'salt', value: 10, target: 4, start: 4, restock: 2, sells: true },
  ],
}

test('scarcity is 1 at normal stock, dearer when short and cheaper in a glut, within bounds', () => {
  assert.equal(scarcity(4, 4), 1)
  assert.ok(scarcity(2, 4) > 1)
  assert.ok(scarcity(8, 4) < 1)
  assert.equal(scarcity(0, 4), 1.8)
  assert.equal(scarcity(1000, 4), 0.6)
})

test('each unit sold lowers the next bid until the buyer is full or out of silver', () => {
  const fish = buyer.listings[0]!
  const bids = Array.from({ length: 8 }, (_, stock) => bid(fish, stock))
  for (let i = 1; i < bids.length; i++) assert.ok(bids[i]! <= bids[i - 1]!)
  assert.ok(bids[0]! > bids[7]!)
  assert.equal(bid(fish, 8), 0, 'full at the cap')
  const sale = sellTo(buyer, freshState(buyer, 0), 'fish', 20)
  assert.ok(sale.sold < 20)
  assert.ok(sale.refused === 'purse' || sale.refused === 'full')
  assert.ok(sale.paid <= buyer.purse)
  assert.equal(sale.state.purse, buyer.purse - sale.paid)
  assert.equal(sellTo(buyer, freshState(buyer, 0), 'salt', 1).refused, 'not-wanted')
})

test('buying raises the asking price, empties the stock and pays the trader', () => {
  const salt = buyer.listings[1]!
  assert.ok(ask(salt, 1) > ask(salt, 4))
  assert.equal(ask(salt, 0), 0)
  const all = buyFrom(buyer, freshState(buyer, 0), 'salt', 10, 1000)
  assert.equal(all.bought, 4)
  assert.equal(all.state.stock.salt, 0)
  assert.equal(all.state.purse, buyer.purse + all.cost)
  const poor = buyFrom(buyer, freshState(buyer, 0), 'salt', 10, ask(salt, 4))
  assert.equal(poor.bought, 1)
})

test('over a game day stock drifts back toward normal and the purse refills', () => {
  const sold = sellTo(buyer, freshState(buyer, 0), 'fish', 6).state
  const later = settle(buyer, sold, SECONDS_PER_DAY / 2)
  assert.ok(later.stock.fish! < sold.stock.fish!)
  assert.ok(later.stock.fish! >= buyer.listings[0]!.target)
  assert.ok(later.purse > sold.purse)
  const day = settle(buyer, sold, 3 * SECONDS_PER_DAY)
  assert.equal(day.stock.fish, 4)
  assert.equal(day.purse, buyer.purse)
  const back = settle(buyer, sold, -100)
  assert.deepEqual(back.stock, sold.stock, 'a clock that went back changes nothing')
})

test('damaged saved market data falls back to the starting values', () => {
  const state = readState(buyer, { at: 'x', purse: -5, stock: { fish: Number.NaN } }, 50)
  assert.equal(state.at, 50)
  assert.equal(state.purse, 0)
  assert.equal(state.stock.fish, 0)
  assert.equal(state.stock.salt, 4)
  assert.deepEqual(readState(buyer, [1, 2], 7), freshState(buyer, 7))
})

test('every trader is a resident with a trade topic or a named trading post, and lists only known goods', () => {
  for (const trader of traders) {
    if (trader.name) assert.ok(!residents.some((r) => r.id === trader.id), trader.id)
    else {
      assert.ok(residents.some((r) => r.id === trader.id), trader.id)
      const topics = conversationFor(trader.id)!.topics
      assert.ok(topics.some((t) => t.effects?.some((e) => e.kind === 'trade')), trader.id)
    }
    for (const l of trader.listings) {
      assert.ok(registry.get(l.item), l.item)
      assert.ok(l.buys || l.sells, l.item)
      assert.ok(l.start <= (l.cap ?? l.target * 3))
    }
  }
})

test('selling cod pays silver, persists the trader’s stock through a save and recovers over time', () => {
  const game = newGame()
  game.bag.inventory.addAll({ item: goods.cod, count: 6 })
  const first = tradeView(game, asmund)!.sell.find((o) => o.item === goods.cod)!
  assert.equal(first.count, 6)
  assert.match(sellGoods(game, asmund, goods.cod, 6), /^Sold fresh cod ×6 for \d+ silver\.$/)
  const paid = game.bag.inventory.count(silver)
  assert.ok(paid > 6 && paid < 6 * first.price, 'later fish fetched less')
  const after = tradeView(game, asmund)!.sell.find((o) => o.item === goods.cod)!
  assert.ok(after.price < first.price)
  const restored = newGame()
  load(restored, snapshot(game, { position: [0, 3, 28], facing: 0 }, 'manual-1', 'Trade'))
  assert.equal(tradeView(restored, asmund)!.sell.find((o) => o.item === goods.cod)!.price, after.price)
  assert.equal(tradeView(restored, asmund)!.purse, tradeView(game, asmund)!.purse)
  restored.clock.state.seconds += SECONDS_PER_DAY
  assert.ok(tradeView(restored, asmund)!.sell.find((o) => o.item === goods.cod)!.price > after.price)
  assert.equal(tradeView(restored, asmund)!.purse, traderFor(asmund)!.purse)
})

test('carrying salt from Asmund to Ottar and iron from Torstein to Eirik pays while stocks are out of balance', () => {
  const game = newGame()
  const bag = game.bag.inventory
  bag.take('northbound:iron-bar', bag.count('northbound:iron-bar'))
  bag.addAll({ item: silver, count: 40 })
  buyGoods(game, asmund, goods.salt, 1)
  assert.equal(bag.count(goods.salt), 1)
  const spent = 40 - bag.count(silver)
  sellGoods(game, ottar, goods.salt, 1)
  assert.ok(bag.count(silver) - (40 - spent) > spent, 'salt sold for more than it cost')

  const before = bag.count(silver)
  buyGoods(game, torstein, goods.iron, 1)
  const cost = before - bag.count(silver)
  sellGoods(game, eirik, goods.iron, 1)
  assert.ok(bag.count(silver) - (before - cost) > cost, 'iron sold for more than it cost')
})

test('a full bag or an empty purse leaves the bag and the market unchanged', () => {
  const game = newGame()
  const bag = game.bag.inventory
  assert.match(buyGoods(game, asmund, goods.salt, 1), /need \d+ silver/)
  assert.equal(game.deltas.get(traderFor(asmund)!.state), undefined)
  bag.addAll({ item: goods.cod, count: 3 })
  for (let i = 0; i < bag.capacity; i++)
    if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  assert.match(sellGoods(game, asmund, goods.cod, 1), /Make room/)
  assert.equal(bag.count(goods.cod), 3)
  assert.equal(game.deltas.get(traderFor(asmund)!.state), undefined)
  assert.match(sellGoods(game, ottar, goods.cod, 1), /does not buy/)
  assert.match(sellGoods(game, asmund, goods.salt, 1), /carry no/)
})

test('Asmund’s old stew pot carries over into his market stock', () => {
  const game = newGame()
  game.deltas.set('ravnhavn:market/barley-stew', 1)
  const stew = () => tradeView(game, asmund)!.buy.find((o) => o.item === goods.stew)!
  assert.equal(stew().count, 1)
  game.bag.inventory.addAll({ item: silver, count: 10 })
  assert.match(buyGoods(game, asmund, goods.stew, 2), /×1 .*That is all/)
  assert.equal(game.deltas.get('ravnhavn:market/barley-stew'), undefined)
  assert.equal(stew().count, 0)
})

test('friendship moves the terms: friends get more for goods and pay less', () => {
  assert.deepEqual(termsFor(0), { pays: 0.8, asks: 1.2 })
  const friend = termsFor(100)
  const rival = termsFor(-100)
  assert.ok(friend.pays > 0.8 && friend.asks < 1.2 && friend.pays < friend.asks)
  assert.ok(rival.pays < 0.8 && rival.asks > 1.2)
  assert.deepEqual(termsFor(500), friend)
  const game = newGame()
  const salt = () => tradeView(game, asmund)!.buy.find((o) => o.item === goods.salt)!.price
  const cod = () => tradeView(game, asmund)!.sell.find((o) => o.item === goods.cod)!.price
  const neutral = { salt: salt(), cod: cod() }
  assert.equal(tradeView(game, asmund)!.attitude, 'neutral')
  game.standing.apply(asmund, { kind: 'friendship', delta: 100 })
  assert.equal(tradeView(game, asmund)!.attitude, 'friend')
  assert.ok(salt() < neutral.salt)
  assert.ok(cod() >= neutral.cod)
  game.standing.apply(asmund, { kind: 'friendship', delta: -200 })
  assert.ok(salt() > neutral.salt)
  assert.ok(cod() <= neutral.cod)
})

test('trading builds friendship slowly, carried over between trades', () => {
  const game = newGame()
  game.bag.inventory.addAll({ item: silver, count: 200 })
  let spent = 0
  for (let i = 0; i < 20; i++) {
    const before = game.bag.inventory.count(silver)
    buyGoods(game, asmund, goods.driedFish, 1)
    spent += before - game.bag.inventory.count(silver)
    const expected = Math.floor(spent / goodwillPerFriendship)
    assert.equal(game.standing.friendshipWith(asmund), expected)
    if (expected) break
  }
  assert.equal(game.standing.friendshipWith(asmund), 1)
})

test('no buy-here-sell-there loop pays at normal stock on neutral terms within a harbour, in any season', () => {
  for (const season of SEASONS)
    for (const seller of traders.map((t) => inSeason(t, season)))
      for (const sold of seller.listings.filter((l) => l.sells))
        for (const buyer of traders.map((t) => inSeason(t, season))) {
          // Crossing the fjord costs fares and time; those routes may pay.
          if (buyer.port !== seller.port) continue
          const bought = buyer.listings.find((l) => l.item === sold.item && l.buys)
          if (!bought) continue
          assert.ok(
            bid(bought, bought.target) <= ask(sold, sold.target),
            `${season} ${sold.item} ${seller.id} → ${buyer.id}`,
          )
        }
})

test('carrying salt and cod across the fjord pays more than the fares', () => {
  const game = newGame()
  const bag = game.bag.inventory
  bag.addAll({ item: silver, count: 30 })
  buyGoods(game, eastLandingHarbour, goods.salt, 2)
  const cost = 30 - bag.count(silver)
  const before = bag.count(silver)
  sellGoods(game, 'ravnhavn:npc/fisherman', goods.salt, 2)
  assert.ok(bag.count(silver) - before - cost > 2, 'two fares paid for')
  const cod = (id: string) => tradeView(game, id)!.sell.find((o) => o.item === goods.cod)!.price
  assert.ok(cod(eastLandingHarbour) > cod(asmund))
  assert.equal(tradeView(game, eastLandingHarbour)!.name, 'East Landing harbour')
})
