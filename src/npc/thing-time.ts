// When the Thing meets (src/npc/thing.ts): Day 10 of each season, from midday
// to the evening, in Hallvard's hall. Pure time only, so the village schedule
// (src/npc/village.ts) can read it without the Thing's game state.
import { dateOf, SEASONS, SECONDS_PER_DAY } from '../simulation/calendar.ts'

export const thingDay = 10
export const thingHours = { from: 12, to: 18 } as const

/** Seasons since the start of year 1: 0 for the first spring. */
export function seasonIndex(seconds: number) {
  const d = dateOf(seconds)
  return (d.year - 1) * SEASONS.length + SEASONS.indexOf(d.season)
}

export function isThingTime(seconds: number) {
  const d = dateOf(seconds)
  return d.dayOfSeason === thingDay && d.hour >= thingHours.from && d.hour < thingHours.to
}

/** The world seconds at which this season's Thing opens. */
export function thingOpens(seconds: number) {
  const d = dateOf(seconds)
  return (d.dayNumber - (d.dayOfSeason - thingDay)) * SECONDS_PER_DAY + thingHours.from * 3600
}
