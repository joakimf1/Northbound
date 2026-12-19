// A hired hand: Gunnar's nephew Arne works for the player ten days at a time,
// paid up front, on the field, at the fishing or felling timber. What he
// makes each day goes into the smallholding chest when the day is settled
// (src/economy/estate.ts). docs/PROPERTY.md has the plan; every number is
// PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../simulation/calendar.ts'
import { patternOn } from '../simulation/weather.ts'
import { hasHolding } from '../world/holding-state.ts'
import { owns } from './improvements.ts'
import { goods } from './traders.ts'
import { catchOf } from './village.ts'

export const handId = 'ravnhavn:player/hand'
const gunnar = 'ravnhavn:npc/labourer'
const silver = 'northbound:silver-penny'

export const contractDays = 10
export const wage = 6
export const jobs = ['field', 'fish', 'timber'] as const
export type HandJob = (typeof jobs)[number]

/** Barley a day on the field by season; twice that with the lower field. In winter he fells timber. */
const barleyBy = { spring: 3, summer: 4, autumn: 6, winter: 0 } as const
const fishPerDay = 6
const faeringFish = 3
const timberPerDay = 3

export interface Hand {
  /** First and last day paid for, inclusive. */
  from: number
  through: number
  job: HandJob
}

const today = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)

/** The contract as saved; a damaged value reads as no hand. */
export function hand(game: GameState): Hand | undefined {
  const saved = game.deltas.get(handId)
  if (!Array.isArray(saved) || saved.length !== 3) return undefined
  const [from, through, job] = saved
  if (!Number.isInteger(from) || !Number.isInteger(through) || (through as number) < (from as number)) return undefined
  if (!jobs.includes(job as HandJob)) return undefined
  return { from: from as number, through: through as number, job: job as HandJob }
}
function store(game: GameState, h: Hand) {
  game.deltas.set(handId, [h.from, h.through, h.job])
}

/** True while `day` is a paid day. */
export const works = (game: GameState, day: number) => {
  const h = hand(game)
  return !!h && day >= h.from && day <= h.through
}
export const hasBoat = (game: GameState) => owns(game, 'own-boat') || owns(game, 'faering')

/** Pays for ten more days: from today for a new hand, after the last paid day for one still working. */
export function hire(game: GameState) {
  if (!hasHolding(game)) return 'Where would he sleep? Ask Hallvard about a place of your own first.'
  const cost = wage * contractDays
  if (game.bag.inventory.count(silver) < cost) return `Ten days of his work is ${cost} silver, paid now. You are short.`
  game.bag.inventory.take(silver, cost)
  const day = today(game)
  const h = hand(game)
  if (h && h.through >= day) {
    store(game, { ...h, through: h.through + contractDays })
    return 'Ten more days, then. Arne will be glad of it.'
  }
  store(game, { from: day, through: day + contractDays - 1, job: hasBoat(game) ? 'fish' : 'field' })
  return hasBoat(game)
    ? 'My sister’s boy, Arne. Strong, quiet, eats like two. He starts today, with your boat, and brings his catch to your chest dried.'
    : 'My sister’s boy, Arne. Strong, quiet, eats like two. He starts today on your field and leaves what he makes in your chest.'
}

export function setJob(game: GameState, job: HandJob) {
  const h = hand(game)
  if (!h || h.through < today(game)) return 'Arne is not working for you just now.'
  if (job === 'fish' && !hasBoat(game)) return 'Fish with what? He needs a boat of your own.'
  store(game, { ...h, job })
  return job === 'field'
    ? 'I will tell him: the field. In winter he will fell timber instead; the ground is iron then.'
    : job === 'fish'
      ? 'I will tell him: the fishing. He dries what he catches and leaves it in your chest.'
      : 'I will tell him: timber from the stormfall, to your chest.'
}

/** What a day of his work makes, item by count, for `day`. */
export function dayOfWork(game: GameState, job: HandJob, day: number): Partial<Record<string, number>> {
  const season = dateOf(day * SECONDS_PER_DAY).season
  const weather = patternOn(day)
  if (job === 'fish' && hasBoat(game)) {
    const per = fishPerDay + (owns(game, 'faering') ? faeringFish : 0)
    return { [goods.driedFish]: Math.round(per * catchOf[weather]) }
  }
  if (job === 'field' && barleyBy[season] > 0)
    return { [goods.barley]: barleyBy[season] * (owns(game, 'lower-field') ? 2 : 1) }
  if (job === 'field') return { [goods.timber]: 2 }
  return { [goods.timber]: weather === 'storm' ? 1 : timberPerDay }
}

export const jobNames: Record<HandJob, string> = { field: 'works your field', fish: 'fishes with your boat', timber: 'fells timber' }

/** The journal line while he is paid, or once the paid days have run out. */
export function handNote(game: GameState) {
  const h = hand(game)
  if (!h) return undefined
  const left = h.through - today(game) + 1
  if (left <= 0) return 'Arne · His paid days are over. Gunnar can take him on again.'
  return `Arne · ${jobNames[h.job][0]!.toUpperCase() + jobNames[h.job].slice(1)}, ${left} paid day${left === 1 ? '' : 's'} left.`
}

// Dialogue with Gunnar.
const jobTopics: Record<string, HandJob> = { 'hand-field': 'field', 'hand-fish': 'fish', 'hand-timber': 'timber' }
export function offersHand(game: GameState, speaker: string, topic: string) {
  if (speaker !== gunnar) return true
  if (topic === 'hand') return hasHolding(game)
  const job = jobTopics[topic]
  if (!job) return true
  const h = hand(game)
  return !!h && h.through >= today(game) && h.job !== job && (job !== 'fish' || hasBoat(game))
}
export function handReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== gunnar) return undefined
  if (topic === 'hand') return hire(game)
  const job = jobTopics[topic]
  return job && setJob(game, job)
}
export function handPrompt(game: GameState, speaker: string, topic: string) {
  if (speaker !== gunnar || topic !== 'hand') return undefined
  const h = hand(game)
  const cost = wage * contractDays
  return h && h.through >= today(game)
    ? `Keep Arne on for ten more days. (${cost} silver)`
    : `Do you know anyone who would work for me? (${cost} silver for ten days)`
}
