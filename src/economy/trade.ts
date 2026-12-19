// Trading with a resident: applies market.ts to the player's bag and keeps
// each trader's stock and purse in the world deltas, so they persist in saves
// and change over game time. Inventory changes are all or nothing.
import type { GameState } from '../save/session.ts'
import { residents } from '../world/roster.ts'
import {
  ask,
  bid,
  buyFrom,
  readState,
  sellTo,
  settle,
  stateData,
  termsFor,
  type MarketState,
  type TraderDefinition,
} from './market.ts'
import { goods, pitMarket, traderFor } from './traders.ts'
import { inSeason, seasonShifts } from './seasons.ts'
import { SECONDS_PER_DAY, dateOf, type Season } from '../simulation/calendar.ts'
import { bargain, practice } from '../simulation/skills.ts'
import { levelEffects } from './difficulty.ts'
import { marketNews, supplyLevel } from './village.ts'

export const silver = 'northbound:silver-penny'
/** Asmund's stew pot before the market existed (save version 2 games). */
const legacyStew = 'ravnhavn:market/barley-stew'

export interface Offer {
  item: string
  name: string
  /** Silver for one unit now; 0 when the trader will not trade it. */
  price: number
  /** Units the player carries (sell offers) or the trader has (buy offers). */
  count: number
}

export interface TradeView {
  trader: string
  name: string
  role: string
  /** Silver the trader can still pay out. */
  purse: number
  /** Silver the player carries. */
  silver: number
  /** How the trader regards the player, which moves prices. */
  attitude: 'friend' | 'neutral' | 'rival'
  season: Season
  /** Names of goods this trader deals in that the season makes dearer or cheaper. */
  dearer: string[]
  cheaper: string[]
  /** What the village's weather is doing to this trade today, if anything. */
  news?: string
  sell: Offer[]
  buy: Offer[]
}

export const trades = (id: string) => traderFor(id) !== undefined

const now = (game: GameState) => game.clock.state.seconds
/** The village's day-to-day supply for this trader (src/economy/village.ts). */
export const levelFor = (id: string) => (item: string, day: number) => supplyLevel(id, item, day)
const seasonNow = (game: GameState) => dateOf(now(game)).season

/** The trader with this season's prices. */
function trading(game: GameState, id: string) {
  const def = traderFor(id)
  return def && inSeason(def, seasonNow(game))
}

export function loadMarket(game: GameState, trader: TraderDefinition, at=now(game)): MarketState {
  let saved = game.deltas.get(trader.state)
  const old = game.deltas.get(legacyStew)
  if (saved === undefined && typeof old === 'number' && trader.listings.some((l) => l.item === goods.stew))
    saved = { at: now(game), stock: { [goods.stew]: old } }
  return settle(trader, readState(trader, saved, at), at, levelFor(trader.id))
}

export function storeMarket(game: GameState, trader: TraderDefinition, state: MarketState) {
  game.deltas.set(trader.state, stateData(state))
  if (trader.listings.some((l) => l.item === goods.stew)) game.deltas.revert(legacyStew)
}

/** Silver traded per point of friendship gained. PROPOSED. */
export const goodwillPerFriendship = 25

function termsWith(game: GameState, id: string) {
  const terms = termsFor(game.standing.friendshipWith(id))
  const skill = bargain(game)
  const level = levelEffects(game)
  return { pays: terms.pays + skill + level.pays, asks: terms.asks - skill + level.asks }
}

/** Trading builds goodwill; each full measure adds a point of friendship. */
function earn(game: GameState, id: string, state: MarketState, silver: number) {
  practice(game, 'trade', silver / 10)
  let goodwill = (state.goodwill ?? 0) + silver
  while (goodwill >= goodwillPerFriendship) {
    goodwill -= goodwillPerFriendship
    game.standing.apply(id, { kind: 'friendship', delta: 1 })
  }
  return { ...state, goodwill }
}

const nameOf = (game: GameState, item: string) =>
  game.bag.inventory.registry.get(item).name

const person = (id: string): { name: string; role: string } | undefined => {
  const resident = residents.find((r) => r.id === id)
  if (resident) return resident
  const post = traderFor(id)
  return post?.name ? { name: post.name, role: post.role ?? '' } : undefined
}

/** What the trader buys and sells right now, for the trade panel. */
export function tradeView(game: GameState, id: string): TradeView | undefined {
  const trader = trading(game, id)
  if (!trader) return
  const state = loadMarket(game, trader)
  const bag = game.bag.inventory
  const stock = (item: string) => state.stock[item] ?? 0
  const who = person(id)
  const terms = termsWith(game, id)
  return {
    trader: id,
    name: who?.name ?? '',
    role: who?.role ?? '',
    purse: Math.floor(state.purse),
    silver: bag.count(silver),
    attitude: game.standing.attitude(id),
    season: seasonNow(game),
    news: marketNews(trader.id, Math.floor(now(game) / SECONDS_PER_DAY)),
    ...(() => {
      const { dearer, cheaper } = seasonShifts(trader, seasonNow(game))
      const names = (items: string[]) => items.map((i) => nameOf(game, i).toLowerCase())
      return { dearer: names(dearer), cheaper: names(cheaper) }
    })(),
    sell: trader.listings
      .filter((l) => l.buys)
      .map((l) => ({
        item: l.item,
        name: nameOf(game, l.item),
        price: bid(l, stock(l.item), terms),
        count: bag.count(l.item),
      })),
    buy: trader.listings
      .filter((l) => l.sells)
      .map((l) => ({
        item: l.item,
        name: nameOf(game, l.item),
        price: ask(l, stock(l.item), terms),
        count: Math.floor(stock(l.item)),
      })),
  }
}

/** Sells up to `count` of the player's `item`. Returns a line for the panel. */
export function sellGoods(game: GameState, id: string, item: string, count: number) {
  const trader = trading(game, id)
  if (!trader) return 'There is no one to trade with.'
  const who = person(id)?.name ?? 'The trader'
  const name = nameOf(game, item)
  const bag = game.bag.inventory
  const have = Math.min(count, bag.count(item))
  if (have < 1) return `You carry no ${name.toLowerCase()}.`
  const result = sellTo(trader, loadMarket(game, trader), item, have, termsWith(game, id))
  if (result.sold < 1) {
    if (result.refused === 'purse') return `${who} has no silver left for that today.`
    if (result.refused === 'full') return `${who} wants no more ${name.toLowerCase()} for now.`
    return `${who} does not buy ${name.toLowerCase()}.`
  }
  const next = bag.clone()
  if (!next.take(item, result.sold) || !next.addAll({ item: silver, count: result.paid }))
    return 'Make room in your bag for the silver.'
  bag.adopt(next)
  storeMarket(game, trader, earn(game, id, result.state, result.paid))
  if (id === pitMarket && item === goods.driedFish && (result.state.stock[item] ?? 0) >= 6)
    game.deltas.revert('hrafnfjord:shortage/fish')
  const sold = `Sold ${name.toLowerCase()} ×${result.sold} for ${result.paid} silver.`
  if (result.sold === have) return sold
  return sold + (result.refused === 'purse'
    ? ` ${who} has run out of silver.`
    : ` ${who} wants no more.`)
}

/** Buys up to `count` of the trader's `item`. Returns a line for the panel. */
export function buyGoods(game: GameState, id: string, item: string, count: number) {
  const trader = trading(game, id)
  if (!trader) return 'There is no one to trade with.'
  const who = person(id)?.name ?? 'The trader'
  const name = nameOf(game, item)
  const bag = game.bag.inventory
  const state = loadMarket(game, trader)
  const result = buyFrom(trader, state, item, count, bag.count(silver), termsWith(game, id))
  if (result.bought < 1) {
    const listing = trader.listings.find((l) => l.item === item)
    if (!listing?.sells || (state.stock[item] ?? 0) < 1)
      return `${who} has no ${name.toLowerCase()} to sell right now.`
    return `You need ${ask(listing, state.stock[item] ?? 0, termsWith(game, id))} silver for that.`
  }
  const next = bag.clone()
  if (!next.take(silver, result.cost) || !next.addAll({ item, count: result.bought }))
    return `Make room in your bag for the ${name.toLowerCase()}.`
  bag.adopt(next)
  storeMarket(game, trader, earn(game, id, result.state, result.cost))
  const bought = `Bought ${name.toLowerCase()} ×${result.bought} for ${result.cost} silver.`
  return result.bought < count ? bought + ' That is all you could get.' : bought
}
