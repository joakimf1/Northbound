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
  type MarketState,
  type TraderDefinition,
} from './market.ts'
import { goods, traderFor } from './traders.ts'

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
  sell: Offer[]
  buy: Offer[]
}

export const trades = (id: string) => traderFor(id) !== undefined

const now = (game: GameState) => game.clock.state.seconds

function load(game: GameState, trader: TraderDefinition): MarketState {
  let saved = game.deltas.get(trader.state)
  const old = game.deltas.get(legacyStew)
  if (saved === undefined && typeof old === 'number' && trader.listings.some((l) => l.item === goods.stew))
    saved = { at: now(game), stock: { [goods.stew]: old } }
  return settle(trader, readState(trader, saved, now(game)), now(game))
}

function store(game: GameState, trader: TraderDefinition, state: MarketState) {
  game.deltas.set(trader.state, stateData(state))
  if (trader.listings.some((l) => l.item === goods.stew)) game.deltas.revert(legacyStew)
}

const nameOf = (game: GameState, item: string) =>
  game.bag.inventory.registry.get(item).name

const person = (id: string) => residents.find((r) => r.id === id)

/** What the trader buys and sells right now, for the trade panel. */
export function tradeView(game: GameState, id: string): TradeView | undefined {
  const trader = traderFor(id)
  if (!trader) return
  const state = load(game, trader)
  const bag = game.bag.inventory
  const stock = (item: string) => state.stock[item] ?? 0
  const who = person(id)
  return {
    trader: id,
    name: who?.name ?? '',
    role: who?.role ?? '',
    purse: Math.floor(state.purse),
    silver: bag.count(silver),
    sell: trader.listings
      .filter((l) => l.buys)
      .map((l) => ({
        item: l.item,
        name: nameOf(game, l.item),
        price: bid(l, stock(l.item)),
        count: bag.count(l.item),
      })),
    buy: trader.listings
      .filter((l) => l.sells)
      .map((l) => ({
        item: l.item,
        name: nameOf(game, l.item),
        price: ask(l, stock(l.item)),
        count: Math.floor(stock(l.item)),
      })),
  }
}

/** Sells up to `count` of the player's `item`. Returns a line for the panel. */
export function sellGoods(game: GameState, id: string, item: string, count: number) {
  const trader = traderFor(id)
  if (!trader) return 'There is no one to trade with.'
  const who = person(id)?.name ?? 'The trader'
  const name = nameOf(game, item)
  const bag = game.bag.inventory
  const have = Math.min(count, bag.count(item))
  if (have < 1) return `You carry no ${name.toLowerCase()}.`
  const result = sellTo(trader, load(game, trader), item, have)
  if (result.sold < 1) {
    if (result.refused === 'purse') return `${who} has no silver left for that today.`
    if (result.refused === 'full') return `${who} wants no more ${name.toLowerCase()} for now.`
    return `${who} does not buy ${name.toLowerCase()}.`
  }
  const next = bag.clone()
  if (!next.take(item, result.sold) || !next.addAll({ item: silver, count: result.paid }))
    return 'Make room in your bag for the silver.'
  bag.adopt(next)
  store(game, trader, result.state)
  const sold = `Sold ${name.toLowerCase()} ×${result.sold} for ${result.paid} silver.`
  if (result.sold === have) return sold
  return sold + (result.refused === 'purse'
    ? ` ${who} has run out of silver.`
    : ` ${who} wants no more.`)
}

/** Buys up to `count` of the trader's `item`. Returns a line for the panel. */
export function buyGoods(game: GameState, id: string, item: string, count: number) {
  const trader = traderFor(id)
  if (!trader) return 'There is no one to trade with.'
  const who = person(id)?.name ?? 'The trader'
  const name = nameOf(game, item)
  const bag = game.bag.inventory
  const state = load(game, trader)
  const result = buyFrom(trader, state, item, count, bag.count(silver))
  if (result.bought < 1) {
    const listing = trader.listings.find((l) => l.item === item)
    if (!listing?.sells || (state.stock[item] ?? 0) < 1)
      return `${who} has no ${name.toLowerCase()} to sell right now.`
    return `You need ${ask(listing, state.stock[item] ?? 0)} silver for that.`
  }
  const next = bag.clone()
  if (!next.take(silver, result.cost) || !next.addAll({ item, count: result.bought }))
    return `Make room in your bag for the ${name.toLowerCase()}.`
  bag.adopt(next)
  store(game, trader, result.state)
  const bought = `Bought ${name.toLowerCase()} ×${result.bought} for ${result.cost} silver.`
  return result.bought < count ? bought + ' That is all you could get.' : bought
}
