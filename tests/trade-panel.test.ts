import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { page, type Node } from './page-stand-in.ts'
import { buyGoods, silver, tradeView } from '../src/economy/trade.ts'
import { fishMarket, goods, pitMarket } from '../src/economy/traders.ts'
import { roadNews } from '../src/npc/road-news.ts'
import { newGame, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY, defaultCalendar } from '../src/simulation/calendar.ts'

const { tradePanel } = await import('../src/ui/trade.ts')

const asmund = 'ravnhavn:npc/merchant'
const wise = 'ravnhavn:npc/wise-woman'
// One panel for the file, as in the game: each adds a listener to the window.
let game: GameState
const calls = { input: 0, inventory: 0 }
const live = new Proxy({} as GameState, { get: (_, key) => game[key as keyof GameState] })
const trading = tradePanel(live, () => calls.input++, () => calls.inventory++)
const panel = page.body.children[0]!

beforeEach(() => {
  trading.close()
  game = newGame()
  calls.input = calls.inventory = 0
})

const part = (name: string) => panel.all((n) => n.classes().includes(name))
const text = (name: string) => part(name).map((n) => n.textContent).join('|')
const give = (item: string, count: number) => assert.ok(game.bag.inventory.addAll({ item, count }))
const row = (side: 'Buys from you' | 'Sells to you', item: string): Node => {
  const column = panel.all((n) => n.tag === 'section').find((n) => n.children[0]?.textContent === side)
  const name = game.bag.inventory.registry.get(item).name
  const found = column?.all((n) => n.classes().includes('trade-item') && n.children[0]!.textContent.startsWith(name))
  assert.equal(found?.length, 1, `${name} under ${side}`)
  return found![0]!
}
const offer = (side: 'sell' | 'buy', item: string) => tradeView(game, asmund)![side].find((o) => o.item === item)!

test('it opens for a trader only, takes the focus and lets go of held keys', () => {
  assert.equal(trading.open(wise), false)
  assert.deepEqual([trading.active, panel.hidden], [false, true])
  assert.equal(trading.open(asmund), true)
  assert.deepEqual([trading.active, panel.hidden, page.focused], [true, false, panel])
  assert.equal(calls.input, 1)
  assert.equal(panel.all((n) => n.tag === 'h2')[0]!.textContent, 'Asmund')
})

test('it lists what the trader deals in, at today’s prices and counts', () => {
  trading.open(asmund)
  const view = tradeView(game, asmund)!
  assert.equal(part('trade-item').length, view.sell.length + view.buy.length)
  for (const [side, offers] of [['Buys from you', view.sell], ['Sells to you', view.buy]] as const)
    for (const o of offers) {
      const [name, price] = row(side, o.item).children
      assert.ok(name!.textContent.endsWith(side === 'Buys from you' ? `you have ${o.count}` : `${o.count} in stock`))
      assert.equal(price!.textContent, o.price ? String(o.price) : side === 'Buys from you' ? 'full' : 'sold out')
    }
  assert.equal(
    part('trade-purse')[0]!.getAttribute('aria-label'),
    `You carry ${view.silver} silver. Asmund can pay ${view.purse} silver.`,
  )
})

test('selling pays, says so, and redraws bag and prices', () => {
  trading.open(asmund)
  const fish = goods.driedFish
  const { count, price } = offer('sell', fish)
  assert.ok(count > 1 && price > 0)
  assert.equal(part('changed').length, 0)
  row('Buys from you', fish).button('Sell 1 dried fish').click()
  assert.equal(game.bag.inventory.count(fish), count - 1)
  assert.equal(game.bag.inventory.count(silver), price)
  assert.equal(text('said'), `Sold dried fish ×1 for ${price} silver.`)
  assert.ok(row('Buys from you', fish).textContent.includes(`you have ${count - 1}`))
  assert.equal(text('changed'), String(price))
  assert.equal(calls.inventory, 1)
  row('Buys from you', fish).button('Sell all dried fish').click()
  assert.equal(game.bag.inventory.count(fish), 0)
  // Nothing left to sell: both buttons are dead, and a click does nothing.
  for (const label of ['Sell 1 dried fish', 'Sell all dried fish']) {
    assert.ok(row('Buys from you', fish).button(label).disabled)
    row('Buys from you', fish).button(label).click()
  }
  assert.equal(calls.inventory, 2)
})

test('one can only buy what one can pay for, and five only of what there is five of', () => {
  trading.open(asmund)
  const salt = () => row('Sells to you', goods.salt)
  assert.ok(salt().button('Buy 1 sack of salt').disabled)
  give(silver, 100)
  trading.refresh()
  const before = offer('buy', goods.salt)
  assert.ok(!salt().button('Buy 1 sack of salt').disabled)
  assert.equal(salt().button('Buy 5 sack of salt').disabled, before.count < 5)
  let guard = 0
  while (offer('buy', goods.salt).count > 0 && guard++ < 20) {
    give(silver, 60)
    trading.refresh()
    salt().button('Buy 1 sack of salt').click()
    assert.equal(salt().button('Buy 5 sack of salt').disabled, offer('buy', goods.salt).count < 5)
  }
  assert.equal(game.bag.inventory.count(goods.salt), before.count)
  assert.equal(salt().children[1]!.textContent, 'sold out')
  assert.ok(salt().button('Buy 1 sack of salt').disabled)
})

test('it keeps the game’s keys to itself while open, and only then', () => {
  assert.equal(page.press('KeyW'), false)
  trading.open(asmund)
  for (const key of ['KeyW', 'KeyI', 'ShiftLeft', 'Digit2']) assert.equal(page.press(key), true, key)
  // The page's own: moving between buttons, pressing them, reloading.
  for (const key of ['Tab', 'Enter', 'Space', 'ArrowDown', { code: 'KeyR', ctrlKey: true }, { code: 'KeyF', metaKey: true }])
    assert.equal(page.press(key), false, JSON.stringify(key))
  // F is still held from the conversation that opened the panel.
  assert.equal(page.press({ code: 'KeyF', repeat: true }), true)
  assert.ok(trading.active)
  for (const key of ['KeyF', 'Escape']) {
    trading.open(asmund)
    calls.input = 0
    assert.equal(page.press(key), true)
    assert.deepEqual([trading.active, panel.hidden, calls.input], [false, true, 1])
  }
  assert.equal(page.press('Escape'), false)
})

test('the last deal is not spoken of when it opens again', () => {
  trading.open(asmund)
  row('Buys from you', goods.driedFish).button('Sell 1 dried fish').click()
  assert.equal(part('said').length, 1)
  panel.all((n) => n.tag === 'button').at(-1)!.click()
  assert.equal(trading.active, false)
  trading.open(asmund)
  assert.deepEqual([part('said').length, part('changed').length], [0, 0])
  assert.match(text('trade-note'), /^Prices follow supply and demand/)
})

test('refresh shows what time has done, and never opens it', () => {
  trading.refresh()
  assert.ok(panel.hidden)
  trading.open(asmund)
  give(silver, 200)
  const { count } = offer('buy', goods.salt)
  assert.match(buyGoods(game, asmund, goods.salt, count), /^Bought/)
  trading.refresh()
  assert.equal(row('Sells to you', goods.salt).children[1]!.textContent, 'sold out')
  game.clock.state.seconds += 6 * SECONDS_PER_DAY
  trading.refresh()
  const later = offer('buy', goods.salt)
  assert.ok(later.count > 0)
  assert.ok(row('Sells to you', goods.salt).textContent.includes(`${later.count} in stock`))
})

test('friends, rivals and the season are told in words', () => {
  trading.open(asmund)
  assert.equal(part('ledger-sub').length, 0)
  for (const [delta, words] of [[60, 'A friend · better prices'], [-200, 'A rival · hard prices']] as const) {
    game.standing.apply(asmund, { kind: 'friendship', delta })
    trading.refresh()
    assert.equal(text('ledger-sub'), words)
  }
  let told = 0
  for (let quarter = 0; quarter < 4; quarter++) {
    const { season, dearer, cheaper } = tradeView(game, asmund)!
    trading.refresh()
    const line = text('trade-season')
    for (const name of [...dearer, ...cheaper]) assert.ok(line.includes(name), `${season}: ${name}`)
    if (dearer.length + cheaper.length) {
      told++
      assert.equal(line.slice(0, season.length + 1).toLowerCase(), season + ':')
    }
    game.clock.state.seconds += defaultCalendar.daysPerSeason * SECONDS_PER_DAY
  }
  assert.ok(told > 0)
})

test('the markets across the fjord also tell how the roads are', () => {
  for (const market of [fishMarket, pitMarket]) {
    assert.ok(trading.open(market))
    assert.ok(text('trade-season').includes(roadNews(game)))
    assert.ok(panel.all((n) => n.tag === 'h2')[0]!.textContent)
  }
})

test('a purse run dry is said, not hidden', () => {
  trading.open(asmund)
  give(goods.driedFish, 30)
  trading.refresh()
  row('Buys from you', goods.driedFish).button('Sell all dried fish').click()
  assert.match(text('said'), /^Sold dried fish ×\d+ for \d+ silver\. Asmund (wants no more|has run out of silver)\.$/)
})
