// The Thing (night list item 8): once a season Ravnhavn's householders meet in
// Hallvard's hall (src/npc/thing-time.ts: Day 10, midday to evening) and
// settle a dispute between two residents. The hall's evening company
// (Hallvard, Ragnhild, Asmund) take their seats for it (src/npc/village.ts),
// and a line announces it when it opens.
// Ask Hallvard to hear the case. A traveller may only listen; anyone who holds
// land may speak for one side, and the Thing finds for that side. Your voice
// weighs more with rank: the side you speak for warms to you by `voice[rank]`,
// the other cools by half that. Or pay the compensation yourself and both
// sides, and Hallvard, are content. One case a season, in turn.
// State: the delta 'ravnhavn:thing' = [season index, 'heard' | 'a' | 'b' |
// 'settle'], and 'ravnhavn:thing/called' = the season last announced.
// Values are PROPOSED balance; the cases are working text.
import type { GameState } from '../save/session.ts'
import { rank, type Rank } from '../economy/rank.ts'
import { dateOf } from '../simulation/calendar.ts'
import { residents } from '../world/roster.ts'
import { isThingTime, seasonIndex, thingOpens } from './thing-time.ts'

export const thingId = 'ravnhavn:thing'
export const calledId = 'ravnhavn:thing/called'
export const hallvard = 'ravnhavn:npc/chieftain'
const coin = 'northbound:silver-penny'

export interface Case {
  /** The resident who brings the case, and the one it is brought against. */
  a: string
  b: string
  /** How Hallvard puts it to the Thing. */
  hear: string
  /** What the Thing finds when you speak for `a` or `b`. */
  forA: string
  forB: string
  /** Silver to pay the compensation yourself, and how it ends. */
  settle: number
  settled: string
}

const ottar = 'ravnhavn:npc/fisherman'
const eirik = 'ravnhavn:npc/shipwright'
const sigrid = 'ravnhavn:npc/farmer-woman'
const ketil = 'ravnhavn:npc/hunter'
const asmund = 'ravnhavn:npc/merchant'
const torstein = 'ravnhavn:npc/smith'
const gunnar = 'ravnhavn:npc/labourer'

export const cases: readonly Case[] = [
  {
    a: ottar,
    b: eirik,
    hear: 'Ottar says the new wall of Eirik’s boat shed stands a pace onto the ground where he has always dried his nets. Eirik says that ground was never marked, and a wall is not moved for a net.',
    forA: 'The Thing finds for Ottar. Eirik moves his wall back a pace before the autumn gales. Eirik does not look at you.',
    forB: 'The Thing finds for Eirik. The wall stands, and Ottar hangs his nets further along the shore. Ottar spits.',
    settle: 10,
    settled: 'You pay for new posts, and Eirik moves the wall with Ottar’s help. They drink to it after.',
  },
  {
    a: sigrid,
    b: ketil,
    hear: 'Sigrid says Ketil’s snare on the hill killed one of her ewes, and she wants its price. Ketil says the ewe was far beyond her fences, where a snare has every right to be.',
    forA: 'The Thing finds for Sigrid. Ketil pays the price of a ewe and moves his snares higher. He mutters about sheep.',
    forB: 'The Thing finds for Ketil. A ewe that strays takes her chances. Sigrid walks out before the end.',
    settle: 8,
    settled: 'You pay the price of the ewe. Sigrid mends the gap in her fence, and Ketil marks his snares with red rag.',
  },
  {
    a: asmund,
    b: torstein,
    hear: 'Asmund says an anchor Torstein forged cracked in its first frost, and he wants back what he paid. Torstein says Asmund left it lying wet all winter, and iron is not stone.',
    forA: 'The Thing finds for Asmund. Torstein pays back the silver, and lets the hall hear what he thinks of merchants.',
    forB: 'The Thing finds for Torstein. Iron left wet is the owner’s loss. Asmund writes something in his tally and says nothing.',
    settle: 12,
    settled: 'You pay half the anchor’s price to each. Torstein forges a new one, and Asmund keeps it under a roof.',
  },
  {
    a: gunnar,
    b: eirik,
    hear: 'Gunnar says he stood ready at the boatyard all through the storm day and was paid nothing. Eirik says no boards were carried, so no wage is owed.',
    forA: 'The Thing finds for Gunnar. A man who stands ready is owed his day. Eirik pays, and does not hire Gunnar the next morning.',
    forB: 'The Thing finds for Eirik. No work, no wage. Gunnar goes back to carrying, quieter than before.',
    settle: 5,
    settled: 'You pay Gunnar his day. Eirik says he will pay a half day for storms from now on.',
  },
]

/** How far your word moves the side you speak for, by rank. */
export const voice: Record<Rank, number> = { traveller: 0, cottar: 4, freeholder: 6, hersir: 8 }
/** What paying the compensation earns with each side, and with Hallvard. */
export const peace = { sides: 3, hallvard: 2 } as const

const nameOf = (id: string) => residents.find((r) => r.id === id)?.name ?? 'Someone'
const now = (game: GameState) => game.clock.state.seconds

export function caseFor(game: GameState) {
  return cases[seasonIndex(now(game)) % cases.length]!
}

type Step = 'heard' | 'a' | 'b' | 'settle'
const steps: readonly Step[] = ['heard', 'a', 'b', 'settle']

/** This season's progress: undefined before the case is heard. */
export function stepOf(game: GameState): Step | undefined {
  const saved = game.deltas.get(thingId)
  if (!Array.isArray(saved) || saved[0] !== seasonIndex(now(game))) return undefined
  return steps.find((s) => s === saved[1])
}
const judged = (game: GameState) => {
  const step = stepOf(game)
  return step !== undefined && step !== 'heard'
}

/** The line that announces the Thing, once a season as it opens. */
export function thingCall(game: GameState) {
  if (!isThingTime(now(game))) return undefined
  const season = seasonIndex(now(game))
  if (game.deltas.get(calledId) === season) return undefined
  game.deltas.set(calledId, season)
  const c = caseFor(game)
  return `The Thing gathers in Hallvard’s hall until evening: ${nameOf(c.a)} against ${nameOf(c.b)}.`
}

/** The journal's line about the Thing, or undefined once this season's case is done. */
export function thingIdea(game: GameState) {
  if (judged(game)) return undefined
  if (isThingTime(now(game)))
    return 'Hallvard · The Thing is gathered in his hall until 18:00. Ask him to hear the case; landholders may speak.'
  const opens = thingOpens(now(game))
  if (now(game) >= opens) return undefined
  const d = dateOf(opens)
  const season = d.season[0]!.toUpperCase() + d.season.slice(1)
  return `The Thing meets in Hallvard’s hall on Day ${d.dayOfSeason} of ${season}, from midday. Landholders may speak in a dispute.`
}

// Dialogue with Hallvard: thing, thing-a, thing-b, thing-settle.
const topicIds = ['thing', 'thing-a', 'thing-b', 'thing-settle']

export function offersThing(game: GameState, speaker: string, topic: string) {
  if (!topicIds.includes(topic)) return true
  if (speaker !== hallvard || !isThingTime(now(game)) || judged(game)) return false
  if (topic === 'thing') return true
  return stepOf(game) === 'heard' && rank(game) !== 'traveller'
}

export function thingPrompt(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || !topicIds.includes(topic)) return undefined
  const c = caseFor(game)
  if (topic === 'thing')
    return stepOf(game) === 'heard'
      ? `What was the case again? ${nameOf(c.a)} against ${nameOf(c.b)}.`
      : `Hear the case before the Thing: ${nameOf(c.a)} against ${nameOf(c.b)}.`
  if (topic === 'thing-a') return `Speak for ${nameOf(c.a)}.`
  if (topic === 'thing-b') return `Speak for ${nameOf(c.b)}.`
  return `Pay ${c.settle} silver yourself, so both can be content.`
}

export function thingReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== hallvard || !topicIds.includes(topic)) return undefined
  const c = caseFor(game)
  const at = rank(game)
  if (topic === 'thing') {
    game.deltas.set(thingId, [seasonIndex(now(game)), 'heard'])
    return at === 'traveller'
      ? `${c.hear} Only those who hold land here may speak at the Thing. Listen, and learn how we do things.`
      : `${c.hear} You hold land here. Speak, if you have something to say.`
  }
  if (topic === 'thing-settle') {
    if (game.bag.inventory.count(coin) < c.settle) return `That takes ${c.settle} silver, and you do not have it.`
    game.bag.inventory.take(coin, c.settle)
    for (const id of [c.a, c.b]) game.standing.apply(id, { kind: 'friendship', delta: peace.sides })
    game.standing.apply(hallvard, { kind: 'friendship', delta: peace.hallvard })
    game.deltas.set(thingId, [seasonIndex(now(game)), 'settle'])
    return `${c.settled} Hallvard nods to you across the hall.`
  }
  const [win, lose, found] = topic === 'thing-a' ? [c.a, c.b, c.forA] : [c.b, c.a, c.forB]
  game.standing.apply(win, { kind: 'friendship', delta: voice[at] })
  game.standing.apply(lose, { kind: 'friendship', delta: -Math.ceil(voice[at] / 2) })
  game.deltas.set(thingId, [seasonIndex(now(game)), topic === 'thing-a' ? 'a' : 'b'])
  const lead = at === 'hersir' ? 'As hersir, your word decides it.' : 'The householders hear you out.'
  return `${lead} ${found}`
}
