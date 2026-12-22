// When strangers come to trade in Ravnhavn: three market days a season, unless
// a gale keeps them away. Pure time only, read by the village, the stalls
// (src/world/fair-view.ts), the journal and the sounds. PROPOSED days.
import { dateOf, SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { patternOn } from '../simulation/weather.ts'

export const fairDays: readonly number[] = [5, 15, 25]
export const fairHours = { from: 9, to: 16 } as const
/** Hours the traders are on their feet: they set out goods and pack up. */
export const fairAbout = { from: fairHours.from - 0.6, to: fairHours.to + 0.2 } as const

/** Hours the stalls may go up, and by which they are packed away. */
export const fairStands = { from: 6.5, to: 17 } as const

/** A market day, whatever the weather. */
export const fairDue = (seconds: number) => fairDays.includes(dateOf(seconds).dayOfSeason)
/** The traders are in the village today. */
export function fairOn(seconds: number) {
  return fairDue(seconds) && patternOn(dateOf(seconds).dayNumber) !== 'storm'
}
export function fairOpen(seconds: number) {
  const { hour } = dateOf(seconds)
  return fairOn(seconds) && hour >= fairHours.from && hour < fairHours.to
}
/** World seconds at which the next market opens: today's until it closes. */
export function nextFair(seconds: number) {
  const { dayNumber } = dateOf(seconds)
  for (let day = dayNumber; ; day++) {
    const opens = day * SECONDS_PER_DAY + fairHours.from * 3600
    if (fairDue(opens) && seconds < day * SECONDS_PER_DAY + fairHours.to * 3600) return opens
  }
}
