// The passage to Westreach and what one does there: fares and days, saves,
// trade and the errand of the sunstone. Without a browser.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask, bid, freshState } from '../src/economy/market.ts'
import { buyGoods, sellGoods, tradeView } from '../src/economy/trade.ts'
import { traders } from '../src/economy/traders.ts'
import { westGoods, westHall, westRacks, westTraders } from '../src/economy/west-trade.ts'
import { registry } from '../src/items/kit.ts'
import { quests } from '../src/npc/missing-boat.ts'
import { stageOf } from '../src/npc/quests.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { hitsFulmar, anchorage, mooring, sailingBerth } from '../src/seafaring/berths.ts'
import { navigable } from '../src/seafaring/fishing.ts'
import { sailingWater } from '../src/seafaring/sailing-trip.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { weatherAt } from '../src/simulation/weather.ts'
import { journal } from '../src/npc/journal.ts'
import { landing } from '../src/westreach/fossavik.ts'
import { chartKnown, comeHome, days, daysAtSea, depart, fare, keepStay, knownId, offer, refusal, silver, stayId, stayOf, straightId, terms } from '../src/westreach/passage.ts'
import { westerners } from '../src/westreach/roster.ts'
import { beaconHill, cael, reward, seam, stone, sunstone, thorhalla } from '../src/westreach/sunstone.ts'

const calm = () => {
  const game = newGame()
  while (weatherAt(game.clock.state.seconds).gale) game.clock.skip(3600)
  return game
}
const hourOf = (seconds: number) => (seconds % SECONDS_PER_DAY) / 3600
const purse = (game: ReturnType<typeof newGame>) => game.bag.inventory.count(silver)
function empty(game: ReturnType<typeof newGame>, item: string) {
  const count = game.bag.inventory.count(item)
  if (count) game.bag.inventory.take(item, count)
}

test('the passage takes three days each way and comes in with the morning', () => {
  const game = calm(), left = Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
  assert.equal(chartKnown(game), false)
  depart(game)
  assert.equal(Math.floor(game.clock.state.seconds / SECONDS_PER_DAY), left + days.gropes)
  assert.equal(hourOf(game.clock.state.seconds), 9.5)
  assert.deepEqual(stayOf(game), { x: landing.x, y: landing.y, z: landing.z, yaw: landing.yaw })
  assert.equal(game.deltas.get(knownId), left + days.gropes)
  assert.ok(chartKnown(game))
  comeHome(game)
  assert.equal(stayOf(game), undefined)
  assert.equal(Math.floor(game.clock.state.seconds / SECONDS_PER_DAY), left + 2 * days.gropes)
  assert.ok(chartKnown(game), 'the chart is kept')
})

test('silver pays there and back, an empty purse pays at the oar, and nobody is stranded', () => {
  const rich = calm()
  rich.bag.inventory.addAll({ item: silver, count: fare + 3 })
  const had = purse(rich)
  assert.equal(terms(rich), 'silver')
  assert.match(offer(rich), new RegExp(`${fare} silver`))
  assert.equal(depart(rich), 'silver')
  assert.equal(purse(rich), had - fare)
  comeHome(rich)
  assert.equal(purse(rich), had - fare, 'home again costs nothing more')

  const poor = calm()
  empty(poor, silver)
  assert.equal(depart(poor), 'oar')
  comeHome(poor)
  assert.equal(stayOf(poor), undefined)
})

test('the journal speaks of the ship at home and of the land out there', () => {
  const game = calm(), said = () => journal(game).ideas.join('\n')
  assert.match(said(), /Hjalti waits on the beach/)
  depart(game)
  assert.match(said(), /Thorhalla.*wants a word/)
  assert.match(said(), /Hjalti at the jetty sails you home/)
  assert.doesNotMatch(said(), /Hallvard|Ketil|Ottar/)
  comeHome(game)
  assert.match(said(), /sell dear in Westreach/)
  assert.match(said(), /Ketil/)
})

test('Hjalti does not put out in a gale', () => {
  const game = newGame()
  let hours = 0
  while (!weatherAt(game.clock.state.seconds).gale && hours++ < 24 * 200) game.clock.skip(3600)
  assert.match(refusal(game)!, /gale/)
  assert.equal(refusal(calm()), undefined)
})

test('a save made abroad puts one back where one stood', () => {
  const game = calm()
  depart(game)
  keepStay(game, { x: 206.5, y: 25.3, z: 48.25, yaw: 1.2 })
  const again = newGame()
  load(again, JSON.parse(JSON.stringify(snapshot(game, { position: [-4.3, 0.6, 3.7], facing: 0 }, 'manual-1', 'Abroad'))))
  assert.deepEqual(stayOf(again), { x: 206.5, y: 25.3, z: 48.25, yaw: 1.2 })
  assert.equal(again.clock.state.seconds, game.clock.state.seconds)
  // A damaged one means the jetty, or home if it is no place at all.
  for (const [kept, back] of [[[9999, 0, 0, 0], true], [[1, 2, 3], false], ['here', false], [[1, 2, null, 4], false]] as const) {
    again.deltas.set(stayId, kept as never)
    assert.deepEqual(stayOf(again), back ? { ...landing } : undefined, JSON.stringify(kept))
  }
})

test('the traders of Fossavik are people there, deal in known goods, and buy nothing they sell for less', () => {
  for (const trader of westTraders) {
    assert.ok(westerners.some((w) => w.resident.id === trader.id && w.resident.name === trader.name), trader.id)
    assert.ok(!traders.some((t) => t.id === trader.id || t.state === trader.state))
    for (const l of trader.listings) {
      assert.ok(registry.get(l.item), l.item)
      assert.ok(l.buys || l.sells)
      assert.ok(l.start <= (l.cap ?? l.target * 3))
      if (l.sells) for (const other of westTraders.flatMap((t) => t.listings).filter((o) => o.buys && o.item === l.item))
        assert.ok(ask(l, l.cap ?? l.target * 3) > bid(other, 0), `${l.item} turns silver over on the spot`)
    }
  }
})

test('a cargo out and a cargo home earn more than the fare, and less than a fortune', () => {
  const out = [['northbound:pine-board', 6], ['northbound:barley', 5], ['northbound:iron-bar', 1]] as const
  const listing = (item: string, side: 'buys' | 'sells', of = [...traders, ...westTraders]) => of.flatMap((t) => t.listings).filter((l) => l.item === item && l[side])
  const game = calm(), bag = game.bag.inventory
  empty(game, 'northbound:iron-bar')
  empty(game, silver)
  for (const [item, count] of out) bag.addAll({ item, count })
  depart(game)
  const before = purse(game)
  for (const [item, count] of out) assert.match(sellGoods(game, westHall, item, count), /Sold/)
  const taken = purse(game) - before
  assert.ok(taken > fare * 4 && taken <= 160, `${taken} silver`)
  // What the land has is worth carrying home.
  for (const item of Object.values(westGoods)) {
    const cheapest = Math.min(...listing(item, 'sells', [...westTraders]).map((l) => ask(l, l.start)))
    const best = Math.max(...listing(item, 'buys', [...traders]).map((l) => bid(l, l.start)))
    assert.ok(best > cheapest * 1.2 && best < cheapest * 3.5, `${item}: ${cheapest} there, ${best} at home`)
  }
  assert.match(buyGoods(game, westHall, westGoods.down, 1), /eiderdown/)
  assert.ok(tradeView(game, westRacks)!.buy.some((o) => o.item === 'northbound:dried-fish'))
  assert.ok(freshState(westTraders[0]!, 0).purse > 0)
})

test('the errand of the sunstone, from Thorhalla to a straight course', () => {
  const game = calm(), bag = game.bag.inventory
  const step = (at: string, stage: string) => {
    assert.ok(quests.placePrompt(game, at), `nothing to do at ${at} in ${stageOf(game, sunstone)}`)
    const said = quests.placeWork(game, at)!
    assert.equal(stageOf(game, sunstone), stage, said)
    return said
  }
  assert.equal(quests.placePrompt(game, cael), undefined, 'Cael says nothing unasked')
  assert.equal(quests.placePrompt(game, seam), undefined)
  step(thorhalla, 'hermit')
  assert.equal(game.standing.quest(sunstone.id), 'active')
  step(cael, 'seam')
  step(seam, 'proof')
  assert.equal(bag.count(stone), 1)
  assert.equal(quests.placePrompt(game, seam), undefined, 'one piece is enough')

  // Left behind, another can be had; without it nothing goes on.
  bag.take(stone, 1)
  game.clock.skip(((12 - hourOf(game.clock.state.seconds) + 24) % 24) * 3600)
  assert.match(quests.placeWork(game, beaconHill)!, /not have the stone/)
  step(seam, 'proof')
  assert.equal(bag.count(stone), 1)

  game.clock.skip(12 * 3600)
  assert.match(quests.placeWork(game, beaconHill)!, /by day/)
  game.clock.skip(12 * 3600)
  step(beaconHill, 'back')
  // With the stone left behind, Thorhalla has only her trade to talk of.
  bag.take(stone, 1)
  assert.equal(quests.placePrompt(game, thorhalla), undefined)
  step(seam, 'back')
  const had = purse(game)
  step(thorhalla, 'done')
  assert.equal(purse(game), had + reward)
  assert.equal(bag.count(stone), 0)
  assert.equal(game.standing.quest(sunstone.id), 'done')
  assert.equal(game.deltas.get(straightId), true)
  assert.equal(quests.placePrompt(game, thorhalla), undefined)

  // From now on the ship sails straight, for nothing.
  assert.equal(daysAtSea(game), days.straight)
  assert.equal(terms(game), 'free')
  const paid = purse(game)
  depart(game)
  assert.equal(purse(game), paid)
})

test('every stage of the errand has a line in the journal', () => {
  for (const s of sunstone.steps) {
    if (s.to) assert.ok(s.to in sunstone.notes, s.to)
    for (const f of s.from) assert.ok(f === 'none' || sunstone.notes[f], f)
    assert.match(s.prompt!, /^N · /)
  }
})

test('the anchored ship is in nobody’s berth, and other boats keep off her', () => {
  const deep = () => -9
  assert.ok(hitsFulmar(anchorage.x, anchorage.z))
  for (const b of [mooring, sailingBerth]) assert.ok(!hitsFulmar(b.x, b.z))
  assert.ok(!sailingWater(deep, { ...anchorage }))
  assert.ok(sailingWater(deep, { x: anchorage.x + 14, z: anchorage.z, yaw: 0 }))
  assert.ok(!navigable(deep, { x: anchorage.x + 2, z: anchorage.z + 4, yaw: 0 }))
  assert.ok(navigable(deep, { x: -14, z: -24, yaw: 0 }))
})
