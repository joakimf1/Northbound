// A trader's stock, purse and prices. Pure data and arithmetic: no DOM, no
// rendering, no game state. `trade.ts` applies it to the player's bag and
// stores it in the world deltas.
//
// Every listing has a normal stock level (`target`). Stock above it makes the
// good cheap, stock below it dear. Time moves stock back toward the target
// (`restock` units per game day): a buyer uses up or sells on what he bought,
// a seller's supplies arrive. The trader pays from a finite purse that
// refills slowly, so neither goods nor silver are infinite.
//
// All numbers in traders.ts and the spread below are PROPOSED balance.
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'

export interface Listing {
  /** Item id. */
  item: string
  /** Local value in silver pennies at normal stock. */
  value: number
  /** Normal stock the trader drifts back to. */
  target: number
  /** Stock at the start of a new game. */
  start: number
  /** Units per game day the stock moves toward `target`. */
  restock: number
  /** The trader buys this from the player. */
  buys?: boolean
  /** The trader sells this to the player. */
  sells?: boolean
  /** Holds no more than this; defaults to three times `target`. */
  cap?: number
}

export interface TraderDefinition {
  /** Resident id of the person who trades, or the id of a trading post. */
  id: string
  /** Shown for a trading post that is not a resident. */
  name?: string
  role?: string
  /** Which harbour the trader is in; routes between harbours cost a crossing. */
  port: 'ravnhavn' | 'east-landing' | 'vikstrand' | 'ironwood' | 'road' | 'fair' | 'westreach'
  /** Stable world-delta id for the saved stock and purse. */
  state: string
  /** Silver the trader holds when the purse is full. */
  purse: number
  /** Silver per game day the purse moves back toward `purse`. */
  purseRate: number
  listings: readonly Listing[]
}

export interface MarketState {
  /** World clock seconds of the last update. */
  at: number
  purse: number
  stock: Record<string, number>
  /** Silver traded with the player not yet turned into friendship. */
  goodwill?: number
}

export interface Terms {
  /** Share of the local price the trader pays. */
  pays: number
  /** Share of the local price the trader asks. */
  asks: number
}

/** The trader pays this share of the local price and asks this share. */
export const spread: Terms = { pays: 0.8, asks: 1.2 }

/**
 * Friendship (−100…100) moves the terms: a close friend pays up to 0.9 and
 * asks 1.1, a bitter rival pays 0.65 and asks 1.35. PROPOSED balance.
 */
export function termsFor(friendship: number): Terms {
  const k = Math.max(-1, Math.min(1, friendship / 100))
  const shift = k * (k > 0 ? 0.1 : 0.15)
  return { pays: spread.pays + shift, asks: spread.asks - shift }
}
const scarce = 1.8
const glut = 0.6

export function freshState(trader: TraderDefinition, at: number): MarketState {
  return {
    at,
    purse: trader.purse,
    stock: Object.fromEntries(trader.listings.map((l) => [l.item, l.start])),
  }
}

/** Reads a saved state, filling in anything missing or invalid. */
export function readState(
  trader: TraderDefinition,
  saved: unknown,
  now: number,
): MarketState {
  const fresh = freshState(trader, now)
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return fresh
  const data = saved as Partial<MarketState>
  const finite = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v)
  const stock: Record<string, number> = {}
  for (const l of trader.listings) {
    const v = data.stock?.[l.item]
    stock[l.item] = finite(v) ? Math.max(0, v) : l.start
  }
  return {
    at: finite(data.at) ? data.at : now,
    purse: finite(data.purse) ? Math.max(0, data.purse) : trader.purse,
    stock,
    goodwill: finite(data.goodwill) ? Math.max(0, data.goodwill) : 0,
  }
}

const toward = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step)

/**
 * Where a trader's store of `item` is heading on game day `day`, as a factor
 * on the listing's target (src/economy/village.ts). Prices still measure
 * against the target itself.
 */
export type SupplyLevel = (item: string, day: number) => number

/** Days of history that still matter: every store has settled by then. */
const memory = 30

/**
 * Advances stock and purse to `now`. Without `level` each store recovers
 * toward its target; with it, toward the target times that day's level, a
 * day at a time. A clock that went back only resets `at`.
 */
export function settle(
  trader: TraderDefinition,
  state: MarketState,
  now: number,
  level?: SupplyLevel,
): MarketState {
  const days = Math.max(0, now - state.at) / SECONDS_PER_DAY
  const stock: Record<string, number> = {}
  for (const l of trader.listings) stock[l.item] = state.stock[l.item] ?? l.start
  if (level) {
    let t = Math.max(state.at, now - memory * SECONDS_PER_DAY)
    while (t < now) {
      const day = Math.floor(t / SECONDS_PER_DAY)
      const end = Math.min(now, (day + 1) * SECONDS_PER_DAY)
      const span = (end - t) / SECONDS_PER_DAY
      for (const l of trader.listings)
        stock[l.item] = toward(stock[l.item]!, l.target * level(l.item, day), l.restock * span)
      t = end
    }
  } else
    for (const l of trader.listings)
      stock[l.item] = toward(stock[l.item]!, l.target, l.restock * days)
  return {
    at: now,
    purse: toward(state.purse, trader.purse, trader.purseRate * days),
    stock,
    goodwill: state.goodwill ?? 0,
  }
}

/** How scarce a good is: 1 at normal stock, higher when short, lower in a glut. */
export function scarcity(stock: number, target: number) {
  const f = Math.sqrt(Math.max(target, 0.5) / Math.max(stock, 0.25))
  return Math.min(scarce, Math.max(glut, f))
}

export const listingFor = (trader: TraderDefinition, item: string) =>
  trader.listings.find((l) => l.item === item)

export const capOf = (l: Listing) => l.cap ?? l.target * 3

/** Silver the trader pays for one more unit, or 0 if they will not buy. */
export function bid(l: Listing, stock: number, terms: Terms = spread) {
  if (!l.buys || stock + 1 > capOf(l)) return 0
  return Math.max(1, Math.round(l.value * scarcity(stock + 0.5, l.target) * terms.pays))
}

/** Silver the trader asks for one unit, or 0 if none is for sale. */
export function ask(l: Listing, stock: number, terms: Terms = spread) {
  if (!l.sells || stock < 1) return 0
  return Math.max(1, Math.ceil(l.value * scarcity(stock - 0.5, l.target) * terms.asks))
}

export type SaleRefusal = 'not-wanted' | 'full' | 'purse'

/**
 * Sells `count` units to the trader one at a time, each at the then current
 * bid. Stops early when the trader is full or out of silver. Returns the new
 * state, how many were sold and what they paid; `refused` says why it stopped.
 */
export function sellTo(
  trader: TraderDefinition,
  state: MarketState,
  item: string,
  count: number,
  terms: Terms = spread,
) {
  const l = listingFor(trader, item)
  let stock = state.stock[item] ?? 0
  let purse = state.purse
  let sold = 0
  let paid = 0
  let refused: SaleRefusal | undefined
  if (!l?.buys) refused = 'not-wanted'
  else
    while (sold < count) {
      const price = bid(l, stock, terms)
      if (!price) {
        refused = 'full'
        break
      }
      if (price > purse) {
        refused = 'purse'
        break
      }
      stock += 1
      purse -= price
      paid += price
      sold += 1
    }
  return {
    state: { ...state, purse, stock: { ...state.stock, [item]: stock } },
    sold,
    paid,
    refused,
  }
}

/** Buys up to `count` units, each at the then current ask, within `silver`. */
export function buyFrom(
  trader: TraderDefinition,
  state: MarketState,
  item: string,
  count: number,
  silver: number,
  terms: Terms = spread,
) {
  const l = listingFor(trader, item)
  let stock = state.stock[item] ?? 0
  let purse = state.purse
  let bought = 0
  let cost = 0
  if (l?.sells)
    while (bought < count) {
      const price = ask(l, stock, terms)
      if (!price || cost + price > silver) break
      stock -= 1
      purse += price
      cost += price
      bought += 1
    }
  return {
    state: { ...state, purse, stock: { ...state.stock, [item]: stock } },
    bought,
    cost,
  }
}

/** Plain JSON for the world deltas, rounded to keep saves small. */
export function stateData(state: MarketState) {
  const round = (v: number) => Math.round(v * 1000) / 1000
  return {
    at: round(state.at),
    purse: round(state.purse),
    stock: Object.fromEntries(
      Object.entries(state.stock).map(([k, v]) => [k, round(v)]),
    ),
    goodwill: round(state.goodwill ?? 0),
  }
}
