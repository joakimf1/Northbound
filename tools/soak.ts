// Long-run soak: a scripted player lives in Ravnhavn for many game days
// against the real game modules (no rendering): fishes in fair weather, sells
// to Asmund, hangs what he will not take on Ottar's racks, meets the
// residents' needs when buying the goods pays, carries the daily freight, and
// lets spoilage and rumours run. It also lives as an owner (docs/PROPERTY.md):
// takes the smallholding on the first day, buys improvements and property,
// saws boards on the road when a purchase needs them, keeps Arne hired, buys
// shares in the knarr, collects what she brings home and sells what lands in
// the chest. On the long road (docs/LONG_TERM.md) it pays the hall's rent and
// levy each season, buys the freehold, builds the longhouse stage by stage,
// holds a feast in it each season, buys its furnishings, keeps barley for the
// flock's winter and swears the hersir oath once it may. With a knarr of its
// own (src/economy/voyage.ts) it sends her south whenever she is home and
// the chest holds a cargo, and at each season's Thing it hears the case and
// speaks for the one who brings it. It checks that
// nothing runs away or breaks (silver, stock,
// purses, friendship, the size of the save) and reports silver, spending and
// standing per day.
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
import { leanLimit, leanWinter, settleEstate } from '../src/economy/estate.ts'
import { contractDays, hand, hasBoat, hire, setJob, wage, type HandJob } from '../src/economy/farmhand.ts'
import { buyShare, collectOwed, knarrAt, maxShares, sharePrice, shares } from '../src/economy/knarr.ts'
import { dateOf } from '../src/simulation/calendar.ts'
import { ownedIds } from '../src/economy/owned.ts'
import { chestInventory, chief, claimReply, hasHolding, saveChest } from '../src/world/holding-state.ts'
import { levyDue, levyRate, overdue, payLevy } from '../src/economy/levy.ts'
import {
  building,
  canFeast,
  feastSilver,
  feasts,
  hallBuilt,
  holdFeast,
  holdingCount,
  isFreeholder,
  longhouse,
  stages,
  startStage,
} from '../src/economy/longhouse.ts'
import { oathWants, rank, rankNames, swear } from '../src/economy/rank.ts'
import { owns } from '../src/economy/improvements.ts'
import { crewWage, hasKnarr, outcome, sendVoyage, voyageHome, voyageOf } from '../src/economy/voyage.ts'
import { noticeRank } from '../src/npc/rank-talk.ts'
import { offersThing, thingReply } from '../src/npc/thing.ts'

const HOUR = 3600
const asmund = 'ravnhavn:npc/merchant'
const smith = 'ravnhavn:npc/smith'
const eirik = 'ravnhavn:npc/shipwright'
const gunnar = 'ravnhavn:npc/labourer'
/** The bot is taken to have found Ottar's boat by the end of its first week. */
const boatQuestDay = 7
/** Silver kept back when buying improvements and hiring; more when buying a share. */
const reserve = 40
const shareReserve = 150
/** Boards sawn from one log at the Ironwood saw, and logs a day (src/world/road-jobs.ts). */
const boardsPerLog = 3
const logsPerDay = 4
/** Who in Ravnhavn buys what the chest fills with, best first. */
const chestBuyers: [string, string[]][] = [
  [goods.barley, [asmund]],
  [goods.driedFish, [asmund]],
  [goods.wool, [asmund]],
  [goods.timber, [smith, eirik]],
]
/** Purchases on the long road, named in the report. */
const longRoadKit: string[] = ['freehold', 'high-seat', 'hangings', 'horns']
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
  /** Silver spent on improvements and property. */
  spent: number
  /** Silver paid for shares in the knarr. */
  shares: number
  /** Silver paid to Arne. */
  wages: number
  /** Silver from the estate: the knarr's payouts and chest goods sold. */
  estate: number
  /** Rent and levy paid to the hall. */
  levy: number
  /** Silver paid for longhouse stages and feasts. */
  hall: number
  /** Silver paid for the timber and iron the longhouse took. */
  hallGoods: number
  /** Days spent on the road sawing boards instead of fishing. */
  road: boolean
  friendship: number
  /** The hall's rent or levy is overdue at the end of the day. */
  owing: boolean
  /** Lean days the flock has had this winter. */
  lean: number
  /** Silver the bot's own knarr brought home today. */
  voyage: number
  /** What happened on the long road today, if anything. */
  event: string
}

const count = (game: GameState, item: string) => game.bag.inventory.count(item)

function meetNeeds(game: GameState) {
  let met = 0
  for (const r of requesters) {
    const need = openNeed(game, r.id)
    if (!need) continue
    // Boards cannot be bought: keep them for an improvement that waits on them.
    if (
      need.item === goods.board &&
      (hallWants(game, goods.board) > 0 ||
        improvements.some((i) => available(game, i) && i.materials?.some((m) => m.item === goods.board)))
    )
      continue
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

/** Buys what it can afford; returns the silver spent and the boards still wanted. */
function buyImprovements(game: GameState) {
  let spent = 0
  let boards = 0
  for (const i of improvements) {
    if (!available(game, i)) continue
    const short = (item: string) =>
      Math.max(0, (i.materials ?? []).filter((m) => m.item === item).reduce((n, m) => n + m.count, 0) - holdingCount(game, item))
    const iron = short(goods.iron)
    if (count(game, silver) < i.silver + reserve + iron * 12) continue
    if (short(goods.board)) {
      boards += short(goods.board)
      continue
    }
    if (iron && !/^Bought/.test(buyGoods(game, smith, goods.iron, iron))) continue
    if ((i.materials ?? []).some((m) => holdingCount(game, m.item) < m.count)) continue
    const before = count(game, silver)
    improvementReply(game, i.maker, i.topic)
    spent += before - count(game, silver)
  }
  return { spent, boards }
}

/** Hangs the cod, and throws back what neither Asmund nor the racks would take, if `n` of `item` would not fit. */
function makeRoom(game: GameState, item: string, n: number) {
  if (game.bag.inventory.room({ item, count: n }) >= n || !count(game, goods.cod)) return
  hangCod(game)
  if (game.bag.inventory.room({ item, count: n }) < n) game.bag.inventory.take(goods.cod, count(game, goods.cod))
}

/**
 * A day on the road: buys logs from Gunnar and saws them into boards. Cod
 * that neither Asmund nor the racks would take is thrown back to make room.
 */
function sawBoards(game: GameState, wanted: number) {
  const logs = Math.min(logsPerDay, Math.ceil(wanted / boardsPerLog))
  makeRoom(game, goods.timber, logs)
  const short = logs - count(game, goods.timber)
  if (short > 0) buyGoods(game, gunnar, goods.timber, short)
  const have = Math.min(logs, count(game, goods.timber))
  if (have && game.bag.inventory.take(goods.timber, have))
    game.bag.inventory.add({ item: goods.board, count: have * boardsPerLog })
}

/** Chest stock, beyond what it keeps back, above which the bot puts Arne to other work: Ravnhavn will not buy more. */
const glut = 20
/**
 * Arne's job: the field first while the chest lacks the barley it keeps for
 * the flock's winter and the feasts; then fishing once there is a boat, the
 * field, or timber; but not at a good the chest is already full of. None when
 * Ravnhavn will take nothing more he makes.
 */
function handJob(game: GameState, day: number): HandJob | undefined {
  const winter = dateOf(day * SECONDS_PER_DAY).season === 'winter'
  const chest = hasHolding(game) ? chestInventory(game) : undefined
  const spare = (item: string) => (chest?.count(item) ?? 0) - keepInChest(game, item)
  const room = (item: string) => spare(item) < glut
  if (!winter && spare(goods.barley) < 0) return 'field'
  if (hasBoat(game) && room(goods.driedFish)) return 'fish'
  if (!winter && room(goods.barley)) return 'field'
  if (room(goods.timber)) return 'timber'
  return undefined
}

function steerHand(game: GameState, day: number) {
  const h = hand(game)
  if (!h || h.through < day) return
  const job = handJob(game, day) ?? 'timber'
  if (h.job !== job) setJob(game, job)
}

/** What the next longhouse stage still lacks of `item`, once the player is a freeholder. */
function hallWants(game: GameState, item: string) {
  if (!isFreeholder(game)) return 0
  const next = stages[longhouse(game).started]
  if (!next) return 0
  const need = next.materials.filter((m) => m.item === item).reduce((n, m) => n + m.count, 0)
  return Math.max(0, need - holdingCount(game, item))
}

/** Feast food kept in the chest: dried fish for a table without meat, and barley. */
const feastKeep: Record<string, number> = { [goods.driedFish]: 16, [goods.barley]: 10 }
/** Barley kept for the flock's winter. */
const fodderKeep = 30

/** What the chest keeps back from sale: building goods, the hangings' wool, feast food and fodder. */
function keepInChest(game: GameState, item: string) {
  let keep = 0
  if (isFreeholder(game)) {
    for (const s of stages.slice(longhouse(game).started))
      for (const m of s.materials) if (m.item === item) keep += m.count
    if (item === goods.wool && !owns(game, 'hangings')) keep += 20
    keep += feastKeep[item] ?? 0
  }
  if (item === goods.barley && owns(game, 'flock')) keep += fodderKeep
  return keep
}

/** Moves all of `item` from the bag into the smallholding chest, as far as it has room. */
function stash(game: GameState, item: string) {
  if (!hasHolding(game) || !count(game, item)) return
  const chest = chestInventory(game)
  const moved = Math.min(count(game, item), chest.room({ item, count: count(game, item) }))
  if (moved && game.bag.inventory.take(item, moved)) {
    chest.add({ item, count: moved })
    saveChest(game, chest)
  }
}

/**
 * The longhouse: buys timber from Gunnar and iron from Torstein for the next
 * stage ahead of time (into the chest), asks for boards from the road, and
 * starts the stage once the crew is free and everything is to hand.
 */
function buildHall(game: GameState) {
  const none = { spent: 0, goods: 0, boards: 0, event: '' }
  if (!isFreeholder(game)) return none
  const started = longhouse(game).started
  const next = stages[started]
  if (!next) return none
  let bought = 0
  for (const [item, seller] of [
    [goods.timber, gunnar],
    [goods.iron, smith],
  ] as const) {
    const short = hallWants(game, item)
    const offer = short ? tradeView(game, seller)?.buy.find((o) => o.item === item) : undefined
    if (!offer?.price) continue
    makeRoom(game, item, short)
    const n = Math.min(
      short,
      offer.count,
      Math.floor((count(game, silver) - reserve) / (offer.price * 1.3)),
      game.bag.inventory.room({ item, count: short }),
    )
    const before = count(game, silver)
    if (n > 0 && /^Bought/.test(buyGoods(game, seller, item, n))) stash(game, item)
    bought += before - count(game, silver)
  }
  const boards = hallWants(game, goods.board)
  const waiting = { ...none, goods: bought, boards }
  if (building(game) || next.materials.some((m) => hallWants(game, m.item) > 0)) return waiting
  if (count(game, silver) < next.silver + reserve) return waiting
  if (!/\(\d+ days\)$/.test(startStage(game))) return waiting
  return { ...waiting, spent: next.silver, event: `longhouse stage ${started + 1} begun` }
}

/** Sells what the chest holds to Ravnhavn's buyers; puts back what they will not take. */
function sellChest(game: GameState) {
  if (!hasHolding(game)) return 0
  const chest = chestInventory(game)
  const before = count(game, silver)
  for (const [item, buyers] of chestBuyers) {
    const held = chest.count(item) - keepInChest(game, item)
    if (held <= 0) continue
    const moved = Math.min(held, game.bag.inventory.room({ item, count: held }))
    if (!moved) continue
    chest.take(item, moved)
    game.bag.inventory.add({ item, count: moved })
    for (const buyer of buyers) {
      const left = count(game, item) - (item === goods.driedFish ? 8 : 0)
      if (left > 0) sellGoods(game, buyer, item, left)
    }
    const unsold = Math.min(moved, count(game, item))
    if (unsold && game.bag.inventory.take(item, unsold)) chest.add({ item, count: unsold })
  }
  saveChest(game, chest)
  return count(game, silver) - before
}

/** Stock in the chest before the knarr sails with it. */
const cargoAtLeast = 15

/**
 * Sends the knarr south with the chest's dried fish, wool and boards, beyond
 * what the chest keeps back (that waits in the bag while she loads).
 */
function sendKnarr(game: GameState) {
  if (!hasKnarr(game) || voyageOf(game) || count(game, silver) < crewWage + reserve) return false
  const chest = chestInventory(game)
  const items = [goods.driedFish, goods.wool, goods.board]
  const spare = items.reduce((n, item) => n + Math.max(0, chest.count(item) - keepInChest(game, item)), 0)
  if (spare < cargoAtLeast) return false
  const held: [string, number][] = []
  for (const item of items) {
    const keep = Math.min(chest.count(item), keepInChest(game, item))
    const fits = keep ? Math.min(keep, game.bag.inventory.room({ item, count: keep })) : 0
    if (fits && chest.take(item, fits)) {
      game.bag.inventory.add({ item, count: fits })
      held.push([item, fits])
    }
  }
  saveChest(game, chest)
  const said = sendVoyage(game, 'south') ?? ''
  const back = chestInventory(game)
  for (const [item, n] of held) if (game.bag.inventory.take(item, n)) back.add({ item, count: n })
  saveChest(game, back)
  return /rows out/.test(said)
}

/** Takes the silver the knarr left in the chest. */
function takeChestSilver(game: GameState) {
  const chest = chestInventory(game)
  const n = chest.count(silver)
  if (n && chest.take(silver, n)) {
    game.bag.inventory.add({ item: silver, count: n })
    saveChest(game, chest)
  }
  return n
}

export function soak(days: number, level: EconomyLevel = 'normal') {
  const game = newGame()
  setEconomyLevel(game, level)
  const ferry = fjordCrossing(game)
  const piers = ferryStops.map((s) => ({ ...s.landing, grounded: true }))
  const rows: SoakDay[] = []
  let last = count(game, silver)
  let boardsWanted = 0
  for (let day = 0; day < days; day++) {
    let caught = 0
    let spoiled = 0
    let needsMet = 0
    let freight = 0
    let spent = 0
    let sharesPaid = 0
    let wages = 0
    let estate = 0
    let levy = 0
    let hall = 0
    let hallGoods = 0
    let voyage = 0
    const events: string[] = []
    const stood = hallBuilt(game)
    // A day on the road to the Ironwood saw, when a purchase waits on boards.
    const road = boardsWanted > 0
    for (let hour = 6; hour <= 20; hour++) {
      game.clock.state.seconds = day * SECONDS_PER_DAY + hour * HOUR
      game.playSeconds += 120
      settleEstate(game)
      noticeRank(game)
      const sailing = voyageOf(game)
      const home = voyageHome(game)
      if (home && sailing) {
        const end = outcome(sailing)
        voyage += takeChestSilver(game)
        events.push(end.lost ? 'knarr lost her cargo' : 'knarr home')
      }
      if (hour === 6) {
        if (day === 0) claimReply(game, chief, 'take-smallholding')
        if (day === boatQuestDay)
          game.standing.apply(eirik, { kind: 'quest', id: 'ravnhavn:quest/missing-boat', state: 'done' })
        if (road) sawBoards(game, boardsWanted)
        boardsWanted = 0
        steerHand(game, day)
      }
      if (hour === 7) needsMet += meetNeeds(game)
      // The Thing: hear the case and speak for the one who brings it.
      if (hour === 13 && offersThing(game, chief, 'thing')) {
        thingReply(game, chief, 'thing')
        if (offersThing(game, chief, 'thing-a')) thingReply(game, chief, 'thing-a')
        events.push('Thing')
      }
      if (hour === 17) {
        // The hall's rent or levy first, as soon as it is due.
        if (levyDue(game) && count(game, silver) >= levyRate(game)) {
          const before = count(game, silver)
          payLevy(game)
          levy += before - count(game, silver)
        }
        const had = new Set(ownedIds(game))
        const bought = buyImprovements(game)
        spent += bought.spent
        for (const id of ownedIds(game)) if (!had.has(id) && longRoadKit.includes(id)) events.push(`${id} bought`)
        const built = buildHall(game)
        hall += built.spent
        hallGoods += built.goods
        if (built.event) events.push(built.event)
        boardsWanted = bought.boards + built.boards
        if (canFeast(game) && count(game, silver) >= feastSilver + reserve) {
          const before = count(game, silver)
          const said = holdFeast(game)
          if (/send word/.test(said)) {
            hall += before - count(game, silver)
            events.push(/Yule/.test(said) ? 'Yule feast' : 'feast')
          }
        }
        if (isFreeholder(game) && hallBuilt(game) && rank(game) !== 'hersir' && !oathWants(game).length) {
          swear(game)
          events.push('sworn hersir')
        }
        const h = hand(game)
        if (hasHolding(game) && !(h && h.through >= day) && handJob(game, day) && count(game, silver) >= wage * contractDays + reserve) {
          hire(game)
          wages += wage * contractDays
          steerHand(game, day)
        }
        if (shares(game).length < maxShares && knarrAt(day).at !== 'building' &&
            count(game, silver) >= sharePrice + shareReserve && /^Done/.test(buyShare(game)))
          sharesPaid += sharePrice
      }
      if (hour === 18) {
        const before = count(game, silver)
        collectOwed(game)
        estate += count(game, silver) - before
        estate += sellChest(game)
        if (sendKnarr(game)) events.push('knarr sails')
        // Boards and timber wait in the chest for the longhouse and the furnishings.
        if (isFreeholder(game)) for (const item of [goods.board, goods.timber, goods.iron]) stash(game, item)
      }
      if (hour === 8 || hour === 16)
        for (const pier of piers) {
          const said = ferry.work(pier) ?? ''
          if (/Freight delivered/.test(said)) freight++
        }
      if (!road && hour >= 9 && hour <= 15 && !weatherAt(game.clock.state.seconds).gale) {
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
    if (!stood && hallBuilt(game)) events.push('longhouse stands')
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
      shares: sharesPaid,
      wages,
      estate,
      levy,
      hall,
      hallGoods,
      road,
      friendship: residents.reduce((n, r) => n + game.standing.friendshipWith(r.id), 0),
      owing: overdue(game),
      lean: leanWinter(game).lean,
      voyage,
      event: events.join(', '),
    })
    last = now
  }
  return { game, rows }
}

/** What the player owns at the end, for the report. */
export function owned(game: GameState) {
  const kit = improvements.filter((i) => !i.seasonal && !available(game, i) && ownedIds(game).includes(i.id)).map((i) => i.name)
  const held = shares(game).length
  return [...kit, held ? `${held} knarr share${held === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') || 'nothing'
}

/** Problems found in a finished soak; empty when all is well. */
export function check(game: GameState, rows: SoakDay[]) {
  const problems: string[] = []
  for (const r of rows) {
    if (!Number.isFinite(r.silver) || r.silver < 0) problems.push(`day ${r.day}: silver ${r.silver}`)
    if (r.earned > 600) problems.push(`day ${r.day}: earned ${r.earned} silver in a day`)
    // The bot pays the hall on the first day it is due and keeps barley for the flock.
    if (r.owing) problems.push(`day ${r.day}: the hall's levy is overdue`)
    if (r.lean >= leanLimit) problems.push(`day ${r.day}: the flock went hungry ${r.lean} days`)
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
  const sum = (k: keyof SoakDay) => rows.reduce((n, r) => n + (r[k] as number), 0)
  const mean = (k: keyof SoakDay) => Math.round(sum(k) / rows.length)
  const out = [
    `# Soak: ${days} game days on ${level}`,
    '',
    'Generated by `node --experimental-strip-types tools/soak.ts ' + days + ' ' + level + '`. A scripted player fishes 09:00–15:00 when there is no gale, sells cod to Asmund, dries the rest on Ottar’s racks, meets needs when buying the goods pays and carries the daily freight. It takes the smallholding on day 0 and is taken to have found Ottar’s boat on day ' + boatQuestDay + '. It buys improvements and property with ' + reserve + ' silver to spare (iron from Torstein; a day on the road sawing boards when a purchase needs them, throwing back cod nobody will take to make room for the logs), keeps Arne hired, buys a share in the knarr with ' + shareReserve + ' to spare, collects from Hallvard and sells what the chest fills with. On the long road it pays the hall’s rent and levy on the first day of each season, buys the freehold, builds the longhouse (timber from Gunnar, iron from Torstein, boards from the road), holds a feast each season, buys the furnishings, keeps barley for the flock’s winter and swears the oath. With a knarr of its own it sends her south with the chest’s spare dried fish, wool and boards whenever she is home with ' + cargoAtLeast + ' or more to load, and at each Thing it speaks for the one who brings the case. All balance is PROPOSED.',
    '',
    `Mean per day: ${mean('earned')} silver, ${mean('caught')} cod caught, ${mean('spoiled')} spoiled, ${(rows.reduce((n, r) => n + r.needsMet, 0) / rows.length).toFixed(1)} needs met, ${(rows.reduce((n, r) => n + r.freight, 0) / rows.length).toFixed(1)} freight. Spent on improvements and property ${sum('spent')}, on knarr shares ${sum('shares')}, on Arne’s wages ${sum('wages')}; the estate brought in ${sum('estate')}, the bot’s own knarr ${sum('voyage')}. ${rows.filter((r) => r.road).length} days on the road. Final silver ${rows.at(-1)!.silver}, total friendship ${rows.at(-1)!.friendship}.`,
    '',
    `Owned at the end: ${owned(game)}. Rank: ${rankNames[rank(game)]}; ${feasts(game).yule} Yule feast${feasts(game).yule === 1 ? '' : 's'} held. Paid to the hall in rent and levy ${sum('levy')}, for the longhouse and feasts ${sum('hall')}, for its timber and iron ${sum('hallGoods')}.`,
    '',
    'The long road: ' + (rows.filter((r) => r.event).map((r) => `day ${r.day} ${r.event}`).join('; ') || 'nothing yet') + '.',
    '',
    problems.length ? '**Problems:** ' + problems.join('; ') : 'No problems found.',
    '',
    '| Day | Weather | Silver | Earned | Caught | Spoiled | Needs met | Freight | Spent | Shares | Wages | Estate | Knarr | Levy | Hall | Friendship |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.day} | ${r.weather}${r.road ? ' (road)' : ''} | ${r.silver} | ${r.earned} | ${r.caught} | ${r.spoiled} | ${r.needsMet} | ${r.freight} | ${r.spent} | ${r.shares} | ${r.wages} | ${r.estate} | ${r.voyage} | ${r.levy} | ${r.hall} | ${r.friendship} |`),
  ]
  console.log(out.join('\n'))
  if (problems.length) process.exitCode = 1
}
