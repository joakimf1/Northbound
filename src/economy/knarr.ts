// Shares in the hall's knarr, the Raven (docs/PROPERTY.md). She sails a fixed
// round: five days at sea, then a day home in Ravnhavn. Voyage n is at sea on
// days 6n+1 to 6n+5 and home on day 6n+6. Storms on her sea days cut what she
// brings home and may sink her; then the hall builds a new knarr, which takes
// thirty days. Like the weather, all of it is a pure function of the day
// number, so a loaded save or skipped time tells the same story.
//
// The player may hold up to three of her twelve shares. Each sails from the
// first voyage that leaves after it was bought. Hallvard holds what she
// brings home until asked, and buys a share back while she is home.
// Every number is PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../simulation/calendar.ts'
import { patternOn } from '../simulation/weather.ts'
import { levelEffects } from './difficulty.ts'

export const sharesId = 'ravnhavn:hall/knarr-shares'
export const owedId = 'ravnhavn:hall/knarr-owed'
const hallvard = 'ravnhavn:npc/chieftain'
const silver = 'northbound:silver-penny'

export const sharePrice = 300
export const buyBack = 200
export const maxShares = 3
/** Days a voyage takes, at sea and home. */
export const cycle = 6
/** Voyages that do not sail after a loss: thirty days to build a new knarr. */
const rebuild = 5
/** Silver a share earns on a calm voyage at an average market, before the preset. */
export const returnRate = 0.12
const stormCut = 0.3
/** Only a storm sinks her: 7% for each storm day at sea. */
const lossBase = 0
const lossPerStorm = 0.07
/**
 * The world's draw for losses. With this one the first loss is in the winter
 * storms of the first year (voyage 15), then about one voyage in fifty-five.
 */
const lossSalt = 8

/** A stable number in [0, 1) for voyage `n`, one per `salt`. */
function chance(n: number, salt: number) {
  let h = Math.imul((n + 1) ^ Math.imul(salt, 0x9e3779b1), 0x27d4eb2d)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

/** Storm days while voyage `n` is at sea. */
export function storms(n: number) {
  let count = 0
  for (let k = 1; k < cycle; k++) if (patternOn(cycle * n + k) === 'storm') count++
  return count
}

export type Fate = 'home' | 'lost' | 'idle'

/** Voyages beyond this (some four hundred million years) all come home. */
const lastVoyage = 1e11

/** Whether voyage `m` would go down, if she sailed it. */
const sinks = (m: number) => chance(m, lossSalt) < lossBase + lossPerStorm * storms(m)

/** Whether voyage `n` comes home, is lost, or does not sail (a new knarr is being built). */
export function fate(n: number): Fate {
  if (!Number.isInteger(n) || n < 0) return 'idle'
  // Past any date a save can mean, she simply sails.
  if (n > lastVoyage) return 'home'
  // A voyage after `rebuild` in a row that could not sink surely sails, so
  // the story need only be told from there: a few voyages, even in year
  // ten thousand of a damaged save.
  let start = n
  let clear = 0
  while (start > 0 && clear < rebuild) {
    start--
    clear = sinks(start) ? 0 : clear + 1
  }
  let lastLoss = -Infinity
  for (let m = clear >= rebuild ? start + rebuild : 0; ; m++) {
    const f: Fate = m - lastLoss <= rebuild ? 'idle' : sinks(m) ? 'lost' : 'home'
    if (m === n) return f
    if (f === 'lost') lastLoss = m
  }
}

/** Silver one share earns from voyage `n` on the normal preset, if she comes home. */
export function payout(n: number) {
  const weather = Math.max(0.1, 1 - stormCut * storms(n))
  const market = 0.75 + 0.5 * chance(n, 2)
  return sharePrice * returnRate * weather * market
}

/** The voyage under way on `day`, or the one that just came home on its home day. */
export const voyageOn = (day: number) => (day <= 0 ? -1 : Math.floor((day - 1) / cycle))
/** The first voyage to leave after `day`. */
export const nextVoyage = (day: number) => voyageOn(day) + 1

export type KnarrState =
  | { at: 'home'; leaves: number }
  | { at: 'sea'; voyage: number; due: number }
  | { at: 'building'; ready: number }

/** Where the Raven is on `day`, as anyone in Ravnhavn would know it. */
export function knarrAt(day: number): KnarrState {
  if (day <= 0) return { at: 'home', leaves: 1 }
  const n = voyageOn(day)
  const home = day % cycle === 0
  const f = fate(n)
  // Lost at sea: nobody knows until she is overdue.
  if (!home && f !== 'idle') return { at: 'sea', voyage: n, due: cycle * n + cycle }
  if (home && f === 'home') return { at: 'home', leaves: day + 1 }
  // A loss, or a new knarr being built: in port and ready once a voyage sails again.
  let next = n + 1
  for (let k = 0; k < rebuild && fate(next) === 'idle'; k++) next++
  const ready = cycle * next
  return ready === day ? { at: 'home', leaves: day + 1 } : { at: 'building', ready }
}

const today = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)

/** The first voyage of each share the player holds; a damaged value reads as none. */
export function shares(game: GameState): number[] {
  const saved = game.deltas.get(sharesId)
  if (!Array.isArray(saved)) return []
  return saved.filter((x): x is number => Number.isInteger(x) && (x as number) >= 0).slice(0, maxShares)
}
function storeShares(game: GameState, list: number[]) {
  if (list.length) game.deltas.set(sharesId, list)
  else game.deltas.revert(sharesId)
}

/** Silver Hallvard holds for the player from voyages home. */
export function owed(game: GameState) {
  const saved = game.deltas.get(owedId)
  return typeof saved === 'number' && Number.isSafeInteger(saved) && saved > 0 ? saved : 0
}

export function buyShare(game: GameState) {
  const state = knarrAt(today(game))
  if (state.at === 'building') return 'The new knarr is still on the slip. No shares until she is launched.'
  const held = shares(game)
  if (held.length >= maxShares) return 'Three shares is as much of her as the hall will part with.'
  if (game.bag.inventory.count(silver) < sharePrice) return `A share is ${sharePrice} silver, and you are short.`
  game.bag.inventory.take(silver, sharePrice)
  storeShares(game, [...held, nextVoyage(today(game))])
  return state.at === 'home'
    ? 'Done. A share of the Raven is yours. She leaves on tomorrow’s tide, and your share sails with her.'
    : 'Done. A share of the Raven is yours. It sails with her when she next leaves Ravnhavn.'
}

export function sellShare(game: GameState) {
  const held = shares(game)
  if (!held.length) return 'You hold no share of her.'
  if (knarrAt(today(game)).at !== 'home') return 'Wait until she is home. I will not buy a share of a ship I cannot see.'
  if (game.bag.inventory.room({ item: silver, count: buyBack }) < buyBack) return 'Make room in your bag for the silver first.'
  // The share bought last goes back first.
  const latest = Math.max(...held)
  held.splice(held.indexOf(latest), 1)
  storeShares(game, held)
  game.bag.inventory.add({ item: silver, count: buyBack })
  return `${buyBack} silver for the share. It is less than you paid, but she is a ship, not a chest.`
}

export function collectOwed(game: GameState) {
  const due = owed(game)
  if (!due) return 'Nothing yet. She brings silver home only when she comes home.'
  // Only what the bag has room for; Hallvard keeps the rest.
  const paid = game.bag.inventory.room({ item: silver, count: due })
  if (!paid) return 'Make room in your bag for the silver first.'
  if (paid < due) game.deltas.set(owedId, due - paid)
  else game.deltas.revert(owedId)
  game.bag.inventory.add({ item: silver, count: paid })
  return paid < due
    ? `${paid} silver is all your bag will hold. I keep the other ${due - paid} for you.`
    : `${due} silver, counted out from the voyage chest. Spend it well, or put it back into the ship.`
}

/** Settles voyage `n` as she comes home or does not: returns a line for the player, if they hold shares in her. */
export function voyageEnds(game: GameState, n: number) {
  const held = shares(game)
  const aboard = held.filter((from) => from <= n)
  if (!aboard.length) return undefined
  const f = fate(n)
  if (f === 'idle') return undefined
  if (f === 'lost') {
    storeShares(game, held.filter((from) => from > n))
    return `Word came that the Raven went down with her cargo. Your ${aboard.length === 1 ? 'share is' : aboard.length + ' shares are'} lost.`
  }
  const earned = Math.round(payout(n) * levelEffects(game).reward) * aboard.length
  game.deltas.set(owedId, owed(game) + earned)
  return `The Raven is home. Hallvard holds ${owed(game)} silver for you.`
}

/** "Day 5 of Spring" for a day number. */
function dayName(day: number) {
  const d = dateOf(day * SECONDS_PER_DAY)
  return `Day ${d.dayOfSeason} of ${d.season[0]!.toUpperCase()}${d.season.slice(1)}`
}

/** Journal lines: the shares held, where she is, and what Hallvard holds. */
export function knarrNotes(game: GameState) {
  const held = shares(game)
  const due = owed(game)
  const notes: string[] = []
  if (!held.length && !due) return notes
  const state = knarrAt(today(game))
  if (held.length) {
    const where =
      state.at === 'sea'
        ? `at sea, due home on ${dayName(state.due)}`
        : state.at === 'home'
          ? 'home in Ravnhavn, leaving tomorrow'
          : `being built, ready on ${dayName(state.ready)}`
    notes.push(`The Raven · ${held.length} of her shares are yours. She is ${where}.`)
  }
  if (due) notes.push(`Hallvard holds ${due} silver from the Raven for you.`)
  return notes
}

// Dialogue with Hallvard.
export function offersKnarr(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard) return true
  if (topic === 'knarr-share') return shares(game).length < maxShares && knarrAt(today(game)).at !== 'building'
  if (topic === 'knarr-sell') return shares(game).length > 0
  if (topic === 'knarr-pay') return shares(game).length > 0 || owed(game) > 0
  return true
}
export function knarrReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard) return undefined
  if (topic === 'knarr-share') return buyShare(game)
  if (topic === 'knarr-sell') return sellShare(game)
  if (topic === 'knarr-pay') return collectOwed(game)
  return undefined
}
export function knarrPrompt(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard) return undefined
  if (topic === 'knarr-share') return `I would buy a share in the hall’s knarr. (${sharePrice} silver)`
  if (topic === 'knarr-sell') return `Would you buy back a share of the Raven? (${buyBack} silver)`
  if (topic === 'knarr-pay') return owed(game) ? `What did the Raven bring home for me? (${owed(game)} silver)` : undefined
  return undefined
}
