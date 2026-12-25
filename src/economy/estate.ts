// The player's estate, settled day by day (docs/PROPERTY.md): what the flock
// and the hired hand leave in the smallholding chest, and the knarr coming
// home or not. Since the long road (docs/LONG_TERM.md) also the flock's
// winter fodder, the hall's reckoning day and the longhouse's stages
// standing. Runs every two seconds of play (src/simulation/play-tick.ts)
// and settles each whole game day since it last ran, so time skipped or a
// save loaded later gives the same result. It keeps a short ledger for the
// journal and returns at most two lines for the caption bar.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../simulation/calendar.ts'
import { chestInventory, hasHolding, saveChest } from '../world/holding-state.ts'
import { farmDayEnd, silver } from './farm.ts'
import { dayOfWork, hand, works } from './farmhand.ts'
import { owns } from './improvements.ts'
import { cycle, voyageEnds } from './knarr.ts'
import { openAccount, reckonDay } from './levy.ts'
import { stageFinishing } from './longhouse.ts'
import { goods } from './traders.ts'

export const settledId = 'ravnhavn:player/estate-day'
export const ledgerId = 'ravnhavn:player/estate-ledger'
const ledgerSize = 8
/** Days settled in one call at most; the rest wait for the next beat. */
const batch = 120

const names: Record<string, [string, string]> = {
  [silver]: ['silver', 'silver'],
  [goods.barley]: ['barley', 'barley'],
  [goods.driedFish]: ['dried fish', 'dried fish'],
  [goods.timber]: ['pine timber', 'pine timber'],
  [goods.wool]: ['wool', 'wool'],
}
const said = (item: string, count: number) => `${count} ${names[item]?.[count === 1 ? 0 : 1] ?? item}`
const list = (parts: string[]) =>
  parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1)

/** The ledger as saved: [day, text] pairs, newest last; a damaged value reads as empty. */
export function ledger(game: GameState): [number, string][] {
  const saved = game.deltas.get(ledgerId)
  if (!Array.isArray(saved)) return []
  return saved.filter(
    (e): e is [number, string] => Array.isArray(e) && Number.isInteger(e[0]) && typeof e[1] === 'string',
  )
}
function write(game: GameState, day: number, text: string) {
  game.deltas.set(ledgerId, [...ledger(game), [day, text]].slice(-ledgerSize))
}

export const leanId = 'ravnhavn:player/flock-lean'
/** Lean days in a winter after which the ewes give no fleece the next spring. */
export const leanLimit = 10

/** The last winter's hunger as saved: its year and lean days; a damaged value reads as none. */
export function leanWinter(game: GameState) {
  const saved = game.deltas.get(leanId)
  if (!Array.isArray(saved) || saved.length !== 2) return { year: 0, lean: 0 }
  const [year, lean] = saved
  return Number.isInteger(year) && Number.isInteger(lean) && (lean as number) >= 0
    ? { year: year as number, lean: lean as number }
    : { year: 0, lean: 0 }
}
/** The ewes are thin this spring: last winter had too many lean days. */
export function thinSpring(game: GameState, day: number) {
  const d = dateOf(day * SECONDS_PER_DAY)
  const last = leanWinter(game)
  return d.season === 'spring' && last.year === d.year - 1 && last.lean >= leanLimit
}

/** Wool a day from the flock: none in winter, nor in a spring after a hungry winter. */
const woolOn = (game: GameState, day: number) =>
  owns(game, 'flock') && dateOf(day * SECONDS_PER_DAY).season !== 'winter' && !thinSpring(game, day) ? 1 : 0

/**
 * Settles every whole day since the last call. Returns lines worth saying
 * now: what came into the chest, what did not fit, and news of the knarr.
 */
export function settleEstate(game: GameState): string[] {
  const today = Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
  if (!Number.isSafeInteger(today)) return []
  openAccount(game, today)
  const saved = game.deltas.get(settledId)
  // A new game, an older save or a damaged value starts settling from today.
  if (typeof saved !== 'number' || !Number.isInteger(saved) || saved < -1 || saved > today - 1) {
    game.deltas.set(settledId, today - 1)
    return []
  }
  if (saved === today - 1) return []
  const last = Math.min(today - 1, saved + batch)
  const holding = hasHolding(game)
  let chest: ReturnType<typeof chestInventory> | undefined
  try {
    chest = holding ? chestInventory(game) : undefined
  } catch {
    chest = undefined
  }
  const brought: Record<string, number> = {}
  const lost: Record<string, number> = {}
  const news: string[] = []
  let ended = false
  let hungry = 0
  for (let day = saved + 1; day <= last; day++) {
    const made: Record<string, number> = {}
    const wool = woolOn(game, day)
    if (wool) made[goods.wool] = wool
    const h = hand(game)
    if (h && works(game, day))
      for (const [item, count] of Object.entries(dayOfWork(game, h.job, day)))
        if (count) made[item] = (made[item] ?? 0) + count
    if (h && day === h.through) ended = true
    if (holding) {
      for (const line of farmDayEnd(game, day, made)) {
        write(game, day, line)
        news.push(line)
      }
      if (chest?.capacity === 12 && owns(game, 'storehouse')) {
        saveChest(game, chest)
        chest = chestInventory(game)
      }
    }
    const into: string[] = []
    for (const [item, count] of Object.entries(made)) {
      const fits = chest ? Math.min(count, chest.room({ item, count })) : 0
      if (fits) chest!.add({ item, count: fits })
      if (fits) brought[item] = (brought[item] ?? 0) + fits
      if (count > fits) lost[item] = (lost[item] ?? 0) + count - fits
      if (fits) into.push(said(item, fits))
    }
    // The flock eats a barley a day from the chest in winter.
    const date = dateOf(day * SECONDS_PER_DAY)
    let fodder = ''
    if (owns(game, 'flock') && date.season === 'winter') {
      if (chest && chest.count(goods.barley) > 0) {
        chest.take(goods.barley, 1)
        fodder = 'the flock ate 1 barley'
      } else {
        const was = leanWinter(game)
        const lean = (was.year === date.year ? was.lean : 0) + 1
        game.deltas.set(leanId, [date.year, lean])
        hungry++
        fodder = 'no barley for the flock'
        if (lean === leanLimit) {
          const line = 'The ewes have gone hungry too long this winter. There will be no fleece in spring.'
          write(game, day, line)
          news.push(line)
        }
      }
    }
    if (into.length || fodder)
      write(game, day, into.length ? `${list(into)} into the chest${fodder ? `; ${fodder}` : ''}.` : `${fodder[0]!.toUpperCase()}${fodder.slice(1)}.`)
    const reckoned = reckonDay(game, day)
    if (reckoned) {
      write(game, day, reckoned)
      news.push(reckoned)
    }
    const standing = stageFinishing(game, day + 1)
    if (standing) {
      write(game, day, standing)
      news.push(standing)
    }
    // The knarr comes home (or does not) as her last day at sea ends.
    if (day % cycle === cycle - 1) {
      const line = voyageEnds(game, (day - (cycle - 1)) / cycle)
      if (line) {
        write(game, day, line)
        news.push(line)
      }
    }
  }
  if (chest) saveChest(game, chest)
  game.deltas.set(settledId, last)
  const lines: string[] = []
  const got = Object.entries(brought).map(([item, count]) => said(item, count))
  if (got.length) lines.push(`Your smallholding: ${list(got)} into the chest.`)
  const missed = Object.entries(lost).map(([item, count]) => said(item, count))
  if (missed.length) {
    const why = holding ? 'Your chest is full' : 'You have no chest to keep them in'
    lines.push(`${why}: ${list(missed)} went to waste.`)
    write(game, last, `${why}: ${list(missed)} went to waste.`)
  }
  if (ended) {
    lines.push('Arne’s paid days are over. Gunnar can take him on again.')
    write(game, last, 'Arne’s paid days ended.')
  }
  if (hungry) lines.push('There is no barley in your chest for the flock. Lean days make thin ewes.')
  return [...news, ...lines].slice(0, 2)
}

/** Journal lines for the ledger, newest first. */
export function ledgerNotes(game: GameState) {
  return ledger(game)
    .slice()
    .reverse()
    .map(([day, text]) => `${dayLabel(day)} · ${text}`)
}

/** "Day 5 of Spring" for a day number. */
export function dayLabel(day: number) {
  const d = dateOf(day * SECONDS_PER_DAY)
  return `Day ${d.dayOfSeason} of ${d.season[0]!.toUpperCase()}${d.season.slice(1)}`
}
