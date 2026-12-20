// What the player owes the hall each season (docs/LONG_TERM.md): rent as a
// cottar on the hall's land, the leiðangr levy as a freeholder, scaled to the
// land, boats and knarr shares they hold, and half that as a hersir. It is due
// from the first day of each season and reckoned on Day 15: unpaid by then,
// Hallvard cools, the village talks, and he sells nothing more until it is
// paid. An unpaid season carries over. Nothing is ever taken away.
//
// Saved as [first season owed, reckonings noted through season]; season
// indices count from the first season of the first year. The first season
// after taking the smallholding is free. Every number is PROPOSED.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../simulation/calendar.ts'
import { tell } from '../npc/rumours.ts'
import { hasHolding } from '../world/holding-state.ts'
import { owns } from './improvements.ts'
import { shares } from './knarr.ts'
import { rank } from './rank.ts'

export const levyId = 'ravnhavn:hall/levy'
const hallvard = 'ravnhavn:npc/chieftain'
const silver = 'northbound:silver-penny'
const daysPerSeason = 30
/** The day of the season (1-based) on which an unpaid season is reckoned. */
export const reckoning = 15
export const rent = 10
/** Friendship Hallvard loses at each unpaid reckoning. */
const cooling = 4
/** Topics Hallvard will not take up while the hall is owed. */
const refused = ['field', 'freehold', 'knarr-share', 'hold-feast', 'hersir']

export const seasonOf = (day: number) => Math.floor(day / daysPerSeason)
const today = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)

/** What the hall asks for one season, at the player's rank and holdings now. */
export function levyRate(game: GameState) {
  const r = rank(game)
  if (r === 'traveller') return 0
  if (r === 'cottar') return rent
  const full =
    15 +
    (owns(game, 'lower-field') ? 5 : 0) +
    (owns(game, 'own-boat') ? 10 : 0) +
    (owns(game, 'faering') ? 10 : 0) +
    (owns(game, 'own-knarr') ? 20 : 0) +
    5 * shares(game).length
  return r === 'hersir' ? Math.ceil(full / 2) : full
}

/** The account as saved; undefined until the estate first opens it. */
export function account(game: GameState) {
  const saved = game.deltas.get(levyId)
  if (!Array.isArray(saved) || saved.length !== 2) return undefined
  const [from, noted] = saved
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(noted)) return undefined
  return { from: from as number, noted: noted as number }
}

/** Opens the account the first time the player holds land: this season is free. */
export function openAccount(game: GameState, day = today(game)) {
  if (!hasHolding(game) || account(game)) return
  const season = seasonOf(day)
  game.deltas.set(levyId, [season + 1, season])
}

/** Seasons owed on `day`, the current one included once it has begun. */
export function seasonsOwed(game: GameState, day = today(game)) {
  const a = account(game)
  if (!a || !hasHolding(game)) return 0
  return Math.max(0, seasonOf(day) - a.from + 1)
}
export const levyDue = (game: GameState, day = today(game)) => seasonsOwed(game, day) * levyRate(game)

/** Past the reckoning with something unpaid, or an older season still owed. */
export function overdue(game: GameState, day = today(game)) {
  const owed = seasonsOwed(game, day)
  return owed > 1 || (owed === 1 && (day % daysPerSeason) + 1 >= reckoning)
}

/** Pays as many whole seasons as the purse allows, oldest first. */
export function payLevy(game: GameState) {
  const a = account(game)
  const owed = seasonsOwed(game)
  const rate = levyRate(game)
  if (!a || !owed || !rate) return 'You owe the hall nothing this season.'
  const purse = game.bag.inventory.count(silver)
  const paying = Math.min(owed, Math.floor(purse / rate))
  const word = rank(game) === 'cottar' ? 'rent' : 'levy'
  if (!paying) return `This season’s ${word} is ${rate} silver, and you are short.`
  game.bag.inventory.take(silver, paying * rate)
  game.deltas.set(levyId, [a.from + paying, a.noted])
  return paying < owed
    ? `${paying * rate} silver for ${paying} of the ${owed} seasons you owe. Bring the rest soon.`
    : `${paying * rate} silver. The hall’s account with you is square. Good.`
}

/**
 * The reckoning for `day`, run by the estate as each day is settled. Returns
 * a line when an unpaid season is reckoned today.
 */
export function reckonDay(game: GameState, day: number) {
  const a = account(game)
  if (!a || !hasHolding(game) || (day % daysPerSeason) + 1 !== reckoning) return undefined
  const season = seasonOf(day)
  if (season < a.from || a.noted >= season) return undefined
  game.deltas.set(levyId, [a.from, season])
  game.standing.apply(hallvard, { kind: 'friendship', delta: -cooling })
  tell(game, 'levy', hallvard)
  return `The hall’s reckoning day has passed and you have not paid. Hallvard waits for ${levyDue(game, day)} silver.`
}

/** The journal's line while something is owed. */
export function levyNote(game: GameState) {
  const due = levyDue(game)
  if (!due) return undefined
  const word = rank(game) === 'cottar' ? 'rent' : 'levy'
  if (overdue(game)) return `Hallvard · The hall’s ${word} is overdue: ${due} silver. He sells you nothing until it is paid.`
  const d = dateOf(today(game) * SECONDS_PER_DAY)
  const season = d.season[0]!.toUpperCase() + d.season.slice(1)
  return `Hallvard · The hall’s ${word}: ${due} silver, due by Day ${reckoning} of ${season}.`
}

// Dialogue with Hallvard.
export function offersLevy(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || topic !== 'levy') return true
  return levyDue(game) > 0
}
export function levyReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard) return undefined
  if (topic === 'levy') return payLevy(game)
  if (refused.includes(topic) && overdue(game))
    return `First what you owe the hall: ${levyDue(game)} silver. Then we can talk.`
  return undefined
}
export function levyPrompt(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || topic !== 'levy') return undefined
  const word = rank(game) === 'cottar' ? 'rent' : 'levy'
  return `I have come to pay the ${word} I owe the hall. (${levyDue(game)} silver)`
}
