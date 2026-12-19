// Weather as part of the world rather than a backdrop: a pure function of the
// world clock, so every game day has the same weather on every machine, saves
// need nothing new, and the journal and Ottar can tell what tomorrow brings.
//
// Each day draws one pattern (fair, mist, changeable, wet or storm) from
// seasonal odds, sometimes repeating yesterday's, and the pattern names a sky
// for each three-hour watch. The sky names are those the renderer
// (src/world/climate.ts) already draws. Gameplay reads `weatherAt`: a gale
// stops the ferry and the skiff, rain brings the cod closer, and wet weather
// stops fish drying on a rack. All odds and effects are PROPOSED balance.
import type { Sky } from '../world/climate.ts'
import { SECONDS_PER_DAY, dateOf, type Season } from './calendar.ts'

export type Pattern = 'fair' | 'mist' | 'changeable' | 'wet' | 'storm'
export const patterns: readonly Pattern[] = ['fair', 'mist', 'changeable', 'wet', 'storm']

const WATCH = 3 * 3600
/** Sky for each of the eight three-hour watches, from midnight. */
const watches: Record<Pattern, readonly Sky[]> = {
  fair: ['Clear', 'Clear', 'Clear', 'Clear', 'Clear', 'Cloudy', 'Clear', 'Clear'],
  mist: ['Mist', 'Mist', 'Mist', 'Cloudy', 'Clear', 'Clear', 'Clear', 'Cloudy'],
  changeable: ['Cloudy', 'Cloudy', 'Clear', 'Cloudy', 'Rain', 'Cloudy', 'Clear', 'Cloudy'],
  wet: ['Cloudy', 'Rain', 'Rain', 'Downpour', 'Rain', 'Rain', 'Cloudy', 'Cloudy'],
  storm: ['Cloudy', 'Cloudy', 'Rain', 'Storm', 'Storm', 'Rain', 'Cloudy', 'Cloudy'],
}

/** PROPOSED odds of each pattern by season. */
export const odds: Record<Season, Record<Pattern, number>> = {
  spring: { fair: 3, mist: 2, changeable: 3, wet: 2, storm: 0.5 },
  summer: { fair: 5, mist: 1, changeable: 2, wet: 1, storm: 0.5 },
  autumn: { fair: 1.5, mist: 2, changeable: 2.5, wet: 3, storm: 1.5 },
  winter: { fair: 2, mist: 1, changeable: 2, wet: 2.5, storm: 1.5 },
}
/** Chance that a day repeats yesterday's pattern (never a second storm). */
export const persistence = 0.3

/** Wind from 0 to 1 for each sky (the same values the renderer blends). */
const windOf: Record<Sky, number> = {
  Clear: 0.18,
  Cloudy: 0.42,
  Mist: 0.08,
  Rain: 0.5,
  Downpour: 0.77,
  Snow: 0.35,
  Storm: 1,
}
const precipitation = new Set<Sky>(['Rain', 'Downpour', 'Snow', 'Storm'])

export interface Weather {
  sky: Sky
  pattern: Pattern
  /** 0 (still) to 1 (gale). */
  wind: number
  /** Rain or snow is falling. */
  wet: boolean
  /** Too rough for the ferry or a small boat. */
  gale: boolean
}

function hash(day: number, salt: number) {
  let h = 0x811c9dc5 ^ salt
  for (const byte of [day & 255, (day >>> 8) & 255, (day >>> 16) & 255, 0x57]) {
    h ^= byte
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const seasonOf = (day: number) => dateOf(day * SECONDS_PER_DAY + 1).season

/** The weather pattern of game day `day` (0 is the first day of a new game). */
export function patternOn(day: number, depth = 0): Pattern {
  // The first day of a new game is always fair.
  if (day <= 0) return 'fair'
  if (depth < 3 && hash(day, 11) < persistence) {
    const yesterday = patternOn(day - 1, depth + 1)
    if (yesterday !== 'storm') return yesterday
  }
  const weights = odds[seasonOf(day)]
  const total = patterns.reduce((sum, p) => sum + weights[p], 0)
  let pick = hash(day, 29) * total
  for (const p of patterns) {
    pick -= weights[p]
    if (pick < 0) return p
  }
  return 'fair'
}

/** How many watches a day's pattern is shifted later (0–2). */
const shiftOn = (day: number) => Math.floor(hash(day, 47) * 3)

function skyOn(day: number, watch: number): { sky: Sky; pattern: Pattern } {
  const pattern = patternOn(day)
  const list = watches[pattern]
  const index = Math.max(0, Math.min(list.length - 1, watch - shiftOn(day)))
  let sky = list[index]!
  if (seasonOf(day) === 'winter' && (sky === 'Rain' || sky === 'Downpour')) sky = 'Snow'
  return { sky, pattern }
}

export function weatherAt(seconds: number): Weather {
  const day = Math.floor(seconds / SECONDS_PER_DAY)
  const watch = Math.floor((seconds - day * SECONDS_PER_DAY) / WATCH)
  const { sky, pattern } = skyOn(day, watch)
  return {
    sky,
    pattern,
    wind: windOf[sky],
    wet: precipitation.has(sky),
    gale: sky === 'Storm',
  }
}

/**
 * The sky the renderer should show at a height: rain falls as snow in winter
 * and on the high ground, as src/world/climate.ts did with its own cycle.
 */
export function skyAbove(seconds: number, height: number): Sky {
  const { sky } = weatherAt(seconds)
  const winter = dateOf(seconds).season === 'winter'
  return (winter || height > 95) && precipitation.has(sky) ? 'Snow' : sky
}

const hour = (watch: number) => String((watch * 3) % 24).padStart(2, '0') + ':00'

/** Hours of gale on `day`, as [from, to) watches, if any. */
export function galeOn(day: number) {
  let from = -1
  let to = -1
  for (let w = 0; w < 8; w++)
    if (skyOn(day, w).sky === 'Storm') {
      if (from < 0) from = w
      to = w + 1
    }
  return from < 0 ? undefined : { from: hour(from), to: hour(to) }
}

/** A short outlook for `day`, e.g. "storm from 12:00 to 18:00". */
export function outlookOn(day: number) {
  const pattern = patternOn(day)
  const winter = seasonOf(day) === 'winter'
  switch (pattern) {
    case 'fair':
      return 'fair and clear'
    case 'mist':
      return 'morning mist, clearing by midday'
    case 'changeable':
      return winter ? 'changeable, with a snow shower' : 'changeable, with a shower'
    case 'wet':
      return winter ? 'snow most of the day' : 'rain most of the day'
    case 'storm': {
      const gale = galeOn(day)!
      return `a gale from ${gale.from} to ${gale.to}`
    }
  }
}

/** One line for the journal: the sky now and tomorrow's outlook. */
export function weatherNote(seconds: number) {
  const now = weatherAt(seconds)
  const tomorrow = Math.floor(seconds / SECONDS_PER_DAY) + 1
  const sky = now.gale ? 'Gale' : now.sky
  return `${sky} · Tomorrow ${outlookOn(tomorrow)}`
}

/** What Ottar says when asked about the weather (he reads the sky well). */
export function ottarOnWeather(seconds: number) {
  const today = Math.floor(seconds / SECONDS_PER_DAY)
  const now = weatherAt(seconds)
  const gale = galeOn(today)
  const later = gale && !now.gale && hour(Math.floor((seconds % SECONDS_PER_DAY) / WATCH)) < gale.from
  const lead = now.gale
    ? 'Listen to it. Nobody crosses the fjord in this, not the ferry and not my skiff.'
    : later
      ? `See the swell under that calm? It will blow from ${gale.from}. Be ashore by then.`
      : now.wet
        ? 'Wet, but the cod like a grey sky. They bite quicker under rain.'
        : 'Fair enough for a line.'
  const next = patternOn(today + 1)
  const tail =
    next === 'storm'
      ? ` Tomorrow brings ${outlookOn(today + 1)}. Keep your boat tied.`
      : next === 'wet'
        ? ' Tomorrow will be wet. A poor day to dry fish.'
        : next === 'fair'
          ? ' Tomorrow looks fair.'
          : ` Tomorrow: ${outlookOn(today + 1)}.`
  return lead + tail
}

/** Fish wait this much less for a bite under rain or a heavy sky. */
export const biteFactor = (weather: Weather) =>
  weather.wet ? 0.75 : weather.sky === 'Cloudy' || weather.sky === 'Mist' ? 0.9 : 1
