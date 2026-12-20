// Talk in the village. What the player does reaches more people than were
// there: a returned boat, a resident helped or let down, a sharp word to the
// guard. A rumour starts with the resident it happened to and reaches their
// household and workmates half a game day later, everyone else a day later
// (small kindnesses go no further than the household and workmates).
// Each resident who hears it changes their friendship once, by a little
// (PROPOSED: less than the deed itself earned with the one it was done for).
// Residents who have heard something say so when asked "What is the talk in
// the village?".
//
// Rumours live in the world deltas as {k: kind, o: origin, t: world seconds,
// h: residents who have heard}; the twelve newest are kept. `spread` applies
// what is due and is called from the play loop.
import type { GameState } from '../save/session.ts'
import { residents } from '../world/roster.ts'

export const rumoursId = 'ravnhavn:village/rumours'
const keep = 12
const HALF_DAY = 12 * 3600

export type RumourKind = 'boat' | 'helped' | 'let-down' | 'rude' | 'outlaw' | 'levy' | 'cottar' | 'freeholder' | 'hersir' | 'captured'

/** `reach` 1: household and workmates only; 2: the whole village. */
const kinds: Record<RumourKind, { delta: number; reach: 1 | 2; line: (origin: string) => string }> = {
  boat: {
    delta: 2,
    reach: 2,
    line: (o) => `${o} says you found Ottar’s new boat at East Landing and brought her home. Good work.`,
  },
  // Small kindnesses stay close to home; bad news travels.
  helped: {
    delta: 1,
    reach: 1,
    line: (o) => `I hear you helped ${o} when they were short. People notice that.`,
  },
  'let-down': {
    delta: -1,
    reach: 2,
    line: (o) => `${o} waited for you and you never came. People remember that.`,
  },
  rude: {
    delta: -2,
    reach: 2,
    line: (o) => `${o} says you have a sharp tongue. Mind it here.`,
  },
  outlaw: {
    delta: 2,
    reach: 2,
    line: (o) => `${o} says you ran the outlaw off the holding lane. The paths are safer for it.`,
  },
  // The hall's reckoning day passed unpaid (src/economy/levy.ts).
  levy: {
    delta: -1,
    reach: 2,
    line: (o) => `${o} says you have not paid what you owe the hall. People notice who pays their share.`,
  },
  // Held for ransom by the outlaw (src/combat/ransom.ts), told by Hallvard.
  captured: {
    delta: -1,
    reach: 2,
    line: (o) => `${o} says he had to pay the outlaw to get you back. Mind the holding lane after dark.`,
  },
  // A new rank (src/npc/rank-talk.ts), told by Hallvard.
  cottar: {
    delta: 1,
    reach: 2,
    line: (o) => `${o} says you have taken the empty smallholding above the farms. We will see if you last the winter.`,
  },
  freeholder: {
    delta: 2,
    reach: 2,
    line: (o) => `${o} says you hold your land free now, of no one. Not many who come north manage that.`,
  },
  hersir: {
    delta: 2,
    reach: 2,
    line: (o) => `${o} says you knelt in the hall and rose a hersir. Ravnhavn has not had one of its own in years.`,
  },
}

/** Who works with whom, beyond the household. */
const workmates: readonly (readonly [string, string])[] = [
  ['ravnhavn:npc/fisherman', 'ravnhavn:npc/merchant'],
  ['ravnhavn:npc/smith', 'ravnhavn:npc/shipwright'],
  ['ravnhavn:npc/smith', 'ravnhavn:npc/labourer'],
  ['ravnhavn:npc/chieftain', 'ravnhavn:npc/guard'],
]

/** Half-days for news to travel from `a` to `b`: 0, 1 (close) or 2. */
export function distance(a: string, b: string) {
  if (a === b) return 0
  const home = (id: string) => residents.find((r) => r.id === id)?.home
  const ha = home(a)
  if (ha && ha === home(b)) return 1
  if (workmates.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return 1
  return 2
}

interface Rumour {
  k: RumourKind
  o: string
  t: number
  h: string[]
}

function read(game: GameState): Rumour[] {
  const saved = game.deltas.get(rumoursId)
  if (!Array.isArray(saved)) return []
  const out: Rumour[] = []
  for (const r of saved) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) continue
    const { k, o, t, h } = r as Record<string, unknown>
    if (typeof k !== 'string' || !(k in kinds) || typeof o !== 'string' || typeof t !== 'number' || !Number.isFinite(t))
      continue
    out.push({ k: k as RumourKind, o, t, h: Array.isArray(h) ? h.filter((x): x is string => typeof x === 'string') : [] })
  }
  return out
}
function write(game: GameState, list: Rumour[]) {
  if (!list.length) game.deltas.revert(rumoursId)
  else game.deltas.set(rumoursId, list.slice(-keep).map((r) => ({ k: r.k, o: r.o, t: r.t, h: r.h })))
}

/** Starts a rumour about the player with `origin`, now. */
export function tell(game: GameState, kind: RumourKind, origin: string) {
  const list = read(game)
  list.push({ k: kind, o: origin, t: game.clock.state.seconds, h: [origin] })
  write(game, list)
}

/**
 * Lets due rumours reach residents and applies their friendship once each.
 * Returns how many residents heard something new.
 */
export function spread(game: GameState) {
  const list = read(game)
  const now = game.clock.state.seconds
  let heard = 0
  for (const r of list)
    for (const resident of residents) {
      if (r.h.includes(resident.id)) continue
      const far = distance(r.o, resident.id)
      if (far > kinds[r.k].reach || now < r.t + far * HALF_DAY) continue
      r.h.push(resident.id)
      game.standing.apply(resident.id, { kind: 'friendship', delta: kinds[r.k].delta })
      heard++
    }
  if (heard) write(game, list)
  return heard
}

const nameOf = (id: string) => residents.find((r) => r.id === id)?.name ?? 'Someone'

/** The newest rumour `speaker` has heard from someone else, as they tell it. */
export function gossipFor(game: GameState, speaker: string) {
  const r = read(game)
    .filter((r) => r.o !== speaker && r.h.includes(speaker))
    .at(-1)
  return r && kinds[r.k].line(nameOf(r.o))
}

export const offersGossip = (game: GameState, speaker: string, topic: string) =>
  topic !== 'gossip' || gossipFor(game, speaker) !== undefined

export function gossipReply(game: GameState, speaker: string, topic: string) {
  if (topic === 'gossip') return gossipFor(game, speaker)
  // A sharp word to the guard travels (the topic's own effect costs his friendship).
  if (speaker === 'ravnhavn:npc/guard' && topic === 'mind') tell(game, 'rude', speaker)
}
