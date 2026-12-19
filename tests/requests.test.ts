import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  activeRequest,
  deliverNeed,
  dayOf,
  letDown,
  needOn,
  needPrompt,
  needReply,
  offersTopic,
  openNeed,
  requestNotes,
  requesterFor,
  requesters,
  thanks,
} from '../src/economy/requests.ts'
import { capOf, readState, stateData } from '../src/economy/market.ts'
import { tradeView } from '../src/economy/trade.ts'
import { goods, traders } from '../src/economy/traders.ts'
import { registry } from '../src/items/kit.ts'
import { conversationFor } from '../src/npc/conversations.ts'
import { Dialogue } from '../src/npc/dialogue.ts'
import { load, newGame, snapshot, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { residents } from '../src/world/roster.ts'

const silver = 'northbound:silver-penny'
const eirik = 'ravnhavn:npc/shipwright'

/** Moves the clock to the first day on which `id` has a need. */
function dayWithNeed(game: GameState, id: string) {
  const requester = requesterFor(id)!
  let day = dayOf(game.clock.state.seconds)
  while (!needOn(requester, day)) day++
  game.clock.state.seconds = day * SECONDS_PER_DAY + 9 * 3600
  return needOn(requester, day)!
}

test('needs are fixed per resident and day, vary across days and stay within bounds', () => {
  for (const requester of requesters) {
    let days = 0
    const items = new Set<string>()
    for (let day = 0; day < 120; day++) {
      const need = needOn(requester, day)
      assert.deepEqual(need, needOn(requester, day))
      if (!need) continue
      days++
      items.add(need.item)
      const def = requester.needs.find((n) => n.item === need.item)!
      assert.ok(need.count >= def.count[0] && need.count <= def.count[1])
      assert.equal(need.reward, need.count * def.pay)
      assert.ok(need.due > (day + 1) * SECONDS_PER_DAY)
    }
    assert.ok(days > 120 * requester.chance * 0.6, requester.id)
    assert.ok(days < 120 * Math.min(1, requester.chance * 1.4), requester.id)
    assert.equal(items.size, requester.needs.length, requester.id)
  }
})

test('every requester is a resident who can be asked, and every need can be met', () => {
  const sold = new Set(traders.flatMap((t) => t.listings.filter((l) => l.sells).map((l) => l.item)))
  // Caught or grown by the player rather than bought.
  const made = new Set<string>([goods.cod, goods.barley, goods.board])
  for (const requester of requesters) {
    assert.ok(residents.some((r) => r.id === requester.id))
    const topics = conversationFor(requester.id)!.topics.map((t) => t.id)
    assert.ok(topics.includes('need') && topics.includes('deliver-need'), requester.id)
    for (const need of requester.needs) {
      assert.ok(registry.get(need.item))
      assert.ok(sold.has(need.item) || made.has(need.item), need.item)
    }
  }
})

test('asking takes the job on; delivering pays, thanks and stocks the trader', () => {
  const game = newGame()
  const need = dayWithNeed(game, eirik)
  assert.equal(offersTopic(game, eirik, 'need'), true)
  assert.equal(offersTopic(game, eirik, 'deliver-need'), false)
  const before = tradeView(game, eirik)!.sell.find((o) => o.item === need.item)!.price
  const reply = needReply(game, eirik, 'need')!
  assert.match(reply, new RegExp(`×${need.count} by tomorrow evening and I’ll pay ${need.reward} silver`))
  assert.equal(openNeed(game, eirik), undefined)
  assert.equal(offersTopic(game, eirik, 'need'), false)
  assert.equal(offersTopic(game, eirik, 'deliver-need'), true)
  assert.equal(requestNotes(game).length, 1)
  assert.match(requestNotes(game)[0]!, /^Eirik · Bring /)

  const bag = game.bag.inventory
  if (bag.count(need.item)) bag.take(need.item, bag.count(need.item))
  assert.match(needPrompt(game, eirik, 'deliver-need')!, new RegExp(`\\(0/${need.count}\\)`))
  assert.match(deliverNeed(game, eirik), /You have 0/)
  bag.addAll({ item: need.item, count: need.count + 1 })
  const friendship = game.standing.friendshipWith(eirik)
  const coins = bag.count(silver)
  assert.match(needReply(game, eirik, 'deliver-need')!, /Just what I needed/)
  assert.equal(bag.count(need.item), 1)
  assert.equal(bag.count(silver), coins + need.reward)
  assert.equal(game.standing.friendshipWith(eirik), friendship + thanks)
  assert.equal(activeRequest(game, eirik), undefined)
  assert.deepEqual(requestNotes(game), [])
  assert.match(deliverNeed(game, eirik), /owe me nothing/)
  // The goods filled his stores, so he pays less for more of them today.
  assert.ok(tradeView(game, eirik)!.sell.find((o) => o.item === need.item)!.price <= before)
  // One request a day: none again until tomorrow.
  assert.equal(openNeed(game, eirik), undefined)
})

test('a delivered need fills the stores only up to what they hold', () => {
  const game = newGame()
  const need = dayWithNeed(game, eirik)
  const trader = traders.find((t) => t.id === eirik)!
  const listing = trader.listings.find((l) => l.item === need.item)!
  // His stores are full already.
  const now = game.clock.state.seconds
  const state = readState(trader, game.deltas.get(trader.state), now)
  state.stock[need.item] = capOf(listing)
  game.deltas.set(trader.state, stateData(state))
  needReply(game, eirik, 'need')
  game.bag.inventory.addAll({ item: need.item, count: need.count })
  assert.match(needReply(game, eirik, 'deliver-need')!, /Just what I needed/)
  const after = readState(trader, game.deltas.get(trader.state), now).stock[need.item]!
  assert.ok(after <= capOf(listing) + 1e-9, `${after} > ${capOf(listing)}`)
})

test('a missed deadline costs a little friendship once and closes the request', () => {
  const game = newGame()
  dayWithNeed(game, eirik)
  needReply(game, eirik, 'need')
  const friendship = game.standing.friendshipWith(eirik)
  game.clock.state.seconds += 2 * SECONDS_PER_DAY
  assert.equal(activeRequest(game, eirik), undefined)
  assert.equal(game.standing.friendshipWith(eirik), friendship + letDown)
  requestNotes(game)
  assert.equal(game.standing.friendshipWith(eirik), friendship + letDown)
  assert.match(deliverNeed(game, eirik), /owe me nothing|Too late/)
})

test('an accepted request survives a save and a full bag keeps the goods', () => {
  const game = newGame()
  const need = dayWithNeed(game, eirik)
  needReply(game, eirik, 'need')
  const restored = newGame()
  load(restored, snapshot(game, { position: [0, 3, 28], facing: 0 }, 'manual-1', 'Job'))
  assert.equal(activeRequest(restored, eirik)?.count, need.count)
  const bag = restored.bag.inventory
  bag.addAll({ item: need.item, count: need.count + 1 })
  for (let i = 0; i < bag.capacity; i++)
    if (!bag.at(i)) bag.placeAt(i, { item: 'northbound:seax', count: 1 })
  if (bag.count(silver) === 0) {
    assert.match(deliverNeed(restored, eirik), /Make room/)
    assert.equal(bag.count(need.item), need.count + 1)
    assert.ok(activeRequest(restored, eirik))
  }
})

test('the dialogue shows the need topics only when the game offers them', () => {
  const game = newGame()
  dayWithNeed(game, eirik)
  const menu = (d: Dialogue) => {
    while (d.view.kind === 'line') d.advance()
    return d.view.kind === 'menu' ? d.view.options.map((o) => o.id) : []
  }
  const offers = (s: string, t: string) => offersTopic(game, s, t)
  const ask = new Dialogue(conversationFor(eirik)!, game.standing, (s, t) => needReply(game, s, t), undefined, offers)
  assert.ok(menu(ask).includes('need'))
  assert.ok(!menu(ask).includes('deliver-need'))
  ask.choose('need')
  assert.ok(menu(ask).includes('deliver-need'))
  assert.ok(!menu(ask).includes('need'))
})
