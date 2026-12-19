// Long-run soak: a scripted player lives in Ravnhavn for many game days
// against the real game modules (no rendering): fishes in fair weather, sells
// to Asmund, hangs what he will not take on Ottar's racks, meets the
// residents' needs when buying the goods pays, carries the daily freight, and
// lets spoilage and rumours run. It checks that nothing runs away or breaks
// (silver, stock, purses, friendship, the size of the save) and reports silver
// and standing per day.
//
// Run: node --experimental-strip-types tools/soak.ts [days] [easy|normal|hard]
// tests/soak.test.ts runs a shorter soak on every test run.
import { collectFish, hangCod, readyOnRacks, spoil } from '../src/economy/curing.ts'
import { setEconomyLevel, type EconomyLevel } from '../src/economy/difficulty.ts'
import { capOf, readState } from '../src/economy/market.ts'
import { acceptNeed, deliverNeed, openNeed, requesters } from '../src/economy/requests.ts'
import { buyGoods, sellGoods, silver, tradeView } from '../src/economy/trade.ts'
import { goods, traders } from '../src/economy/traders.ts'
import { spread } from '../src/npc/rumours.ts'
import { available, improvementReply, improvements } from '../src/economy/improvements.ts'
import { newGame, snapshot, type GameState } from '../src/save/session.ts'
import { SECONDS_PER_DAY } from '../src/simulation/calendar.ts'
import { practice } from '../src/simulation/skills.ts'
import { patternOn, weatherAt } from '../src/simulation/weather.ts'
import { ferryStops } from '../src/seafaring/crossing-layout.ts'
import { fjordCrossing } from '../src/seafaring/fjord-crossing.ts'
import { residents } from '../src/world/roster.ts'

const HOUR = 3600
const asmund = 'ravnhavn:npc/merchant'
/** Cod per game hour of fishing: about one every 14 real seconds. */
const catchPerHour = 8

export interface SoakDay {
  day: number
  weather: string
  silver: number
  earned: number
  caught: number
  spoiled: number
  needsMet: number
  freight: number
  /** Silver spent on improvements. */
  spent: number
  friendship: number
}

const count = (game: GameState, item: string) => game.bag.inventory.count(item)

function meetNeeds(game: GameState) {
  let met = 0
  for (const r of requesters) {
    const need = openNeed(game, r.id)
    if (!need) continue
    // Buy only when the goods cost less than the reward.
    const have = count(game, need.item)
    const short = Math.max(0, need.count - have)
    let seller: string | undefined
    let cost = 0
    if (short) {
      for (const t of traders) {
        if (t.port !== 'ravnhavn') continue
        const offer = tradeView(game, t.id)?.buy.find((o) => o.item === need.item)
        if (offer && offer.price && offer.count >= short) {
          seller = t.id
          cost = offer.price * short * 1.3
          break
        }
      }
      if (!seller || cost >= need.reward || cost > count(game, silver)) continue
    }
    // Buy first; take the job only with the goods in hand.
    if (short && seller && !/^Bought/.test(buyGoods(game, seller, need.item, short))) continue
    acceptNeed(game, r.id)
    if (/^(Just what|The table)/.test(deliverNeed(game, r.id) ?? '')) met++
  }
  return met
}

export function soak(days: number, level: EconomyLevel = 'normal') {
  const game = newGame()
  setEconomyLevel(game, level)
  const ferry = fjordCrossing(game)
  const piers = ferryStops.map((s) => ({ ...s.landing, grounded: true }))
  const rows: SoakDay[] = []
  let last = count(game, silver)
  for (let day = 0; day < days; day++) {
    let caught = 0
    let spoiled = 0
    let needsMet = 0
    let freight = 0
    let spent = 0
    for (let hour = 6; hour <= 20; hour++) {
      game.clock.state.seconds = day * SECONDS_PER_DAY + hour * HOUR
      game.playSeconds += 120
      if (hour === 7) needsMet += meetNeeds(game)
      if (hour === 17)
        for (const i of improvements)
          // Buy with silver to spare; materials only if already carried.
          if (available(game, i) && count(game, silver) >= i.silver + 40 &&
              (i.materials ?? []).every((m) => count(game, m.item) >= m.count)) {
            const before = count(game, silver)
            improvementReply(game, i.maker, i.topic)
            spent += before - count(game, silver)
          }
      if (hour === 8 || hour === 16)
        for (const pier of piers) {
          const said = ferry.work(pier) ?? ''
          if (/Earned six/.test(said)) freight++
        }
      if (hour >= 9 && hour <= 15 && !weatherAt(game.clock.state.seconds).gale) {
        const fits = Math.min(catchPerHour, game.bag.inventory.room({ item: goods.cod, count: catchPerHour }))
        if (fits) {
          game.bag.inventory.addAll({ item: goods.cod, count: fits })
          practice(game, 'fishing', fits)
          caught += fits
        }
      }
      const cod = count(game, goods.cod)
      if (cod) sellGoods(game, asmund, goods.cod, cod)
      if (count(game, goods.cod) && hour === 15) hangCod(game)
      if (readyOnRacks(game)) collectFish(game)
      // Keep some dried fish for Hallvard's feasts.
      const dried = count(game, goods.driedFish) - 8
      if (dried > 0) sellGoods(game, asmund, goods.driedFish, dried)
      const rotten = spoil(game)
      if (rotten) spoiled += Number(rotten.split(' ')[0])
      spread(game)
    }
    const now = count(game, silver)
    rows.push({
      day,
      weather: patternOn(day),
      silver: now,
      earned: now - last,
      caught,
      spoiled,
      needsMet,
      freight,
      spent,
      friendship: residents.reduce((n, r) => n + game.standing.friendshipWith(r.id), 0),
    })
    last = now
  }
  return { game, rows }
}

/** Problems found in a finished soak; empty when all is well. */
export function check(game: GameState, rows: SoakDay[]) {
  const problems: string[] = []
  for (const r of rows) {
    if (!Number.isFinite(r.silver) || r.silver < 0) problems.push(`day ${r.day}: silver ${r.silver}`)
    if (r.earned > 600) problems.push(`day ${r.day}: earned ${r.earned} silver in a day`)
  }
  for (const t of traders) {
    const state = readState(t, game.deltas.get(t.state), game.clock.state.seconds)
    // A purse runs above normal after the player buys, and drifts back.
    if (!(state.purse >= 0 && Number.isFinite(state.purse))) problems.push(`${t.id}: purse ${state.purse}`)
    for (const l of t.listings) {
      const s = state.stock[l.item] ?? l.start
      if (!(s >= 0 && s <= capOf(l) + 1e-6)) problems.push(`${t.id}: ${l.item} stock ${s}`)
    }
  }
  for (const r of residents) {
    const f = game.standing.friendshipWith(r.id)
    if (!(f >= -100 && f <= 100)) problems.push(`${r.id}: friendship ${f}`)
  }
  const size = JSON.stringify(snapshot(game, undefined, 'auto', 'Soak')).length
  if (size > 64 * 1024) problems.push(`save is ${size} bytes`)
  return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const days = Number(process.argv[2] ?? 60)
  const level = (process.argv[3] ?? 'normal') as EconomyLevel
  const { game, rows } = soak(days, level)
  const problems = check(game, rows)
  const mean = (k: keyof SoakDay) => Math.round(rows.reduce((n, r) => n + (r[k] as number), 0) / rows.length)
  const out = [
    `# Soak: ${days} game days on ${level}`,
    '',
    'Generated by `node --experimental-strip-types tools/soak.ts ' + days + ' ' + level + '`. A scripted player fishes 09:00–15:00 when there is no gale, sells cod to Asmund, dries the rest on Ottar’s racks, meets needs when buying the goods pays, carries the daily freight and buys improvements when it has 40 silver to spare. All balance is PROPOSED.',
    '',
    `Mean per day: ${mean('earned')} silver, ${mean('caught')} cod caught, ${mean('spoiled')} spoiled, ${(rows.reduce((n, r) => n + r.needsMet, 0) / rows.length).toFixed(1)} needs met, ${(rows.reduce((n, r) => n + r.freight, 0) / rows.length).toFixed(1)} freight. Spent on improvements ${rows.reduce((n, r) => n + r.spent, 0)}. Final silver ${rows.at(-1)!.silver}, total friendship ${rows.at(-1)!.friendship}.`,
    '',
    problems.length ? '**Problems:** ' + problems.join('; ') : 'No problems found.',
    '',
    '| Day | Weather | Silver | Earned | Caught | Spoiled | Needs met | Freight | Spent | Friendship |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.day} | ${r.weather} | ${r.silver} | ${r.earned} | ${r.caught} | ${r.spoiled} | ${r.needsMet} | ${r.freight} | ${r.spent} | ${r.friendship} |`),
  ]
  console.log(out.join('\n'))
  if (problems.length) process.exitCode = 1
}
