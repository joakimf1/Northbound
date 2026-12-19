// Requests that grow out of shortages: on a given game day a resident may run
// short of something they use (boards for a hull, salt for the catch, fish
// for the hall) and ask the player to bring it. The day's need is chosen
// deterministically from the resident and the day, so it does not change on
// reload. Accepting gives a deadline of the next evening; delivering pays
// above the market price and builds friendship, and the goods go into the
// resident's market stock when they trade in them. Missing the deadline
// costs a little friendship. State lives in the world deltas.
//
// ALL NUMBERS ARE PROPOSED BALANCE for playtesting.
import type { GameState } from '../save/session.ts'
import type { DeltaValue } from '../save/world-deltas.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { residents } from '../world/roster.ts'
import { capOf, readState, settle, stateData } from './market.ts'
import { goods, traderFor } from './traders.ts'
import { callFeast } from '../npc/feast.ts'
import { tell } from '../npc/rumours.ts'
import { levelEffects } from './difficulty.ts'
import { shortageOn, supplyLevel } from './village.ts'

export const silver = 'northbound:silver-penny'

export interface NeedDefinition {
  item: string
  /** Smallest and largest amount asked for. */
  count: readonly [number, number]
  /** Silver paid per unit on delivery. */
  pay: number
  /** Why they need it; one is picked per day. */
  reasons: readonly string[]
}

export interface Requester {
  /** Resident id. */
  id: string
  /** Meeting the request sets a feast in the hall that evening. */
  feast?: boolean
  /** Stable world-delta id for the request state. */
  state: string
  /** Chance per game day of a need. */
  chance: number
  needs: readonly NeedDefinition[]
}

export type RequestState = 'active' | 'done' | 'late'

export interface Request {
  by: string
  /** Game day (from 0) the request was offered. */
  day: number
  item: string
  count: number
  reward: number
  /** World seconds by which it must be delivered. */
  due: number
  state: RequestState
}

/** Friendship for a delivery, and lost for a missed deadline. */
export const thanks = 6
export const letDown = -4
/** The evening hour of the following day the goods are due. */
const dueHour = 20

export const requesters: readonly Requester[] = [
  {
    id: 'ravnhavn:npc/shipwright',
    state: 'ravnhavn:request/eirik',
    chance: 0.6,
    needs: [
      {
        item: goods.board,
        count: [4, 8],
        pay: 4,
        reasons: [
          'Ottar’s new boat has eaten every board I had.',
          'A strake split in the steam box. I need boards to plank her again.',
        ],
      },
      {
        item: goods.iron,
        count: [2, 3],
        pay: 15,
        reasons: ['I am out of rivets and Torstein wants iron before he makes more.'],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/fisherman',
    state: 'ravnhavn:request/ottar',
    chance: 0.5,
    needs: [
      {
        item: goods.salt,
        count: [1, 2],
        pay: 20,
        reasons: ['The herring came in thick and I have nothing to salt it with.'],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/smith',
    state: 'ravnhavn:request/torstein',
    chance: 0.5,
    needs: [
      {
        item: goods.timber,
        count: [3, 5],
        pay: 6,
        reasons: ['The charcoal clamp is nearly burnt through. I need pine to build the next one.'],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/merchant',
    state: 'ravnhavn:request/asmund',
    chance: 0.5,
    needs: [
      {
        item: goods.cod,
        count: [3, 5],
        pay: 6,
        reasons: ['A Saltvik boat wants fresh cod before it sails, and I promised more than I have.'],
      },
      {
        item: goods.barley,
        count: [4, 6],
        pay: 4,
        reasons: ['The brewer in Vikstrand wants barley and my sacks are empty.'],
      },
    ],
  },
  {
    id: 'ravnhavn:npc/chieftain',
    state: 'ravnhavn:request/hallvard',
    feast: true,
    chance: 0.4,
    needs: [
      {
        item: goods.driedFish,
        count: [4, 8],
        pay: 5,
        reasons: ['Guests from Highhall come to the hall. The table must not look poor.'],
      },
      {
        item: goods.barley,
        count: [4, 6],
        pay: 5,
        reasons: ['We brew for the hall this week. The barley store is lower than I like.'],
      },
    ],
  },
]

export const requesterFor = (id: string) => requesters.find((r) => r.id === id)

/** A deterministic 0–1 value per resident, day and salt (FNV-1a, then mixed). */
export function roll(id: string, day: number, salt = 0) {
  let h = 2166136261
  for (const c of `${id}|${day}|${salt}`) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  // FNV alone barely moves the high bits for a change in the last character.
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

export const dayOf = (seconds: number) => Math.floor(seconds / SECONDS_PER_DAY)

/** What the resident is short of on `day`, if anything. */
export function needOn(requester: Requester, day: number) {
  // The village's weather can leave a resident certainly short (village.ts).
  const short = shortageOn(requester.id, day)
  const pressing = requester.needs.find((n) => n.item === short)
  if (!pressing && (!requester.needs.length || roll(requester.id, day) >= requester.chance)) return
  const need =
    pressing ?? requester.needs[Math.floor(roll(requester.id, day, 1) * requester.needs.length)]!
  const [low, high] = need.count
  const count = low + Math.floor(roll(requester.id, day, 2) * (high - low + 1))
  const reason = need.reasons[Math.floor(roll(requester.id, day, 3) * need.reasons.length)]!
  return {
    item: need.item,
    count,
    reward: count * need.pay,
    reason,
    due: (day + 1) * SECONDS_PER_DAY + dueHour * 3600,
  }
}

function read(value: DeltaValue | undefined, by: string): Request | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const { day, item, count, reward, due, state } = value as Record<string, DeltaValue>
  if (
    typeof day !== 'number' || typeof item !== 'string' ||
    typeof count !== 'number' || typeof reward !== 'number' ||
    typeof due !== 'number' || (state !== 'active' && state !== 'done' && state !== 'late')
  )
    return
  return { by, day, item, count, reward, due, state }
}

const write = (game: GameState, requester: Requester, r: Request) =>
  game.deltas.set(requester.state, {
    day: r.day, item: r.item, count: r.count, reward: r.reward, due: r.due, state: r.state,
  })

/** The stored request, with a missed deadline settled (once) on the way. */
export function current(game: GameState, requester: Requester) {
  const r = read(game.deltas.get(requester.state), requester.id)
  if (r?.state === 'active' && game.clock.state.seconds > r.due) {
    r.state = 'late'
    write(game, requester, r)
    const delta = Math.round(letDown * levelEffects(game).lateness)
    if (delta) game.standing.apply(requester.id, { kind: 'friendship', delta })
    if (delta) tell(game, 'let-down', requester.id)
  }
  return r
}

/** Today's need, if the resident has one and has not yet asked about it today. */
export function openNeed(game: GameState, id: string) {
  const requester = requesterFor(id)
  if (!requester) return
  const r = current(game, requester)
  const today = dayOf(game.clock.state.seconds)
  if (r?.state === 'active' || r?.day === today) return
  return needOn(requester, today)
}

export function activeRequest(game: GameState, id: string) {
  const requester = requesterFor(id)
  const r = requester && current(game, requester)
  return r?.state === 'active' ? r : undefined
}

/** Every request the player has taken on and not yet delivered. */
export function activeRequests(game: GameState) {
  return requesters
    .map((q) => current(game, q))
    .filter((r): r is Request => r?.state === 'active')
}

const nameOf = (game: GameState, item: string) =>
  game.bag.inventory.registry.get(item).name.toLowerCase()
const person = (id: string) => residents.find((r) => r.id === id)?.name ?? 'Someone'

function when(game: GameState, due: number) {
  const days = dayOf(due) - dayOf(game.clock.state.seconds)
  return days <= 0 ? 'this evening' : days === 1 ? 'tomorrow evening' : `in ${days} days`
}

/** One line per active request, for the map. */
export function requestNotes(game: GameState) {
  return activeRequests(game).map(
    (r) =>
      `${person(r.by)} · Bring ${nameOf(game, r.item)} ×${r.count} by ${when(game, r.due)} (${r.reward} silver).`,
  )
}

/** Accepts today's need. Returns the resident's reply. */
export function acceptNeed(game: GameState, id: string) {
  const requester = requesterFor(id)
  const need = openNeed(game, id)
  if (!requester || !need) return 'Nothing today, thank you.'
  const reward = Math.round(need.reward * levelEffects(game).reward)
  write(game, requester, {
    by: id,
    day: dayOf(game.clock.state.seconds),
    item: need.item,
    count: need.count,
    reward,
    due: need.due,
    state: 'active',
  })
  return `${need.reason} Bring me ${nameOf(game, need.item)} ×${need.count} by ${when(game, need.due)} and I’ll pay ${reward} silver.`
}

/** Hands over the goods. Returns the resident's reply. */
export function deliverNeed(game: GameState, id: string) {
  const requester = requesterFor(id)
  const r = requester && current(game, requester)
  if (!requester || r?.state !== 'active') {
    return r?.state === 'late'
      ? 'Too late. I had to manage without.'
      : 'You owe me nothing.'
  }
  const bag = game.bag.inventory
  const name = nameOf(game, r.item)
  const have = bag.count(r.item)
  if (have < r.count) return `I need ${name} ×${r.count}. You have ${have}.`
  const next = bag.clone()
  if (!next.take(r.item, r.count) || !next.addAll({ item: silver, count: r.reward }))
    return 'Make room in your bag for the silver.'
  bag.adopt(next)
  r.state = 'done'
  write(game, requester, r)
  game.standing.apply(id, { kind: 'friendship', delta: thanks })
  tell(game, 'helped', id)
  if (requester.feast) {
    callFeast(game)
    return `The table will not look poor after all. Here are ${r.reward} silver, and come to the hall tonight: we feast.`
  }
  // The goods reach the resident's own stores, so the market sees them, up
  // to what the stores hold: the rest is used.
  const trader = traderFor(id)
  const listing = trader?.listings.find((l) => l.item === r.item)
  if (trader && listing) {
    const now = game.clock.state.seconds
    const market = settle(trader, readState(trader, game.deltas.get(trader.state), now), now, (item, day) => supplyLevel(id, item, day))
    const before = market.stock[r.item] ?? 0
    market.stock[r.item] = Math.max(before, Math.min(capOf(listing), before + r.count))
    game.deltas.set(trader.state, stateData(market))
  }
  return `Just what I needed. Here are ${r.reward} silver, as agreed.`
}

/** Dialogue: whether the need topics show for this resident right now. */
export function offersTopic(game: GameState, speaker: string, topic: string) {
  if (topic === 'need') return openNeed(game, speaker) !== undefined
  if (topic === 'deliver-need') return activeRequest(game, speaker) !== undefined
  return true
}

export function needReply(game: GameState, speaker: string, topic: string) {
  if (topic === 'need' && requesterFor(speaker)) return acceptNeed(game, speaker)
  if (topic === 'deliver-need' && requesterFor(speaker)) return deliverNeed(game, speaker)
}

export function needPrompt(game: GameState, speaker: string, topic: string) {
  if (topic !== 'deliver-need') return
  const r = activeRequest(game, speaker)
  if (!r) return
  return `Here is the ${nameOf(game, r.item)} you asked for (${Math.min(game.bag.inventory.count(r.item), r.count)}/${r.count}).`
}
