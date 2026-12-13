// The archery contest with Ketil: six arrows each at the straw target from the
// shooting mark; the higher total wins. Ketil's round is made up from a seed
// (the number of rounds shot so far), so a round can be replayed in a test and
// the same save gives the same rounds. Pure: the game moves the arrows and
// shows the messages.
import { rings } from './archery.ts'

export const arrowsEach = 6
/** Ketil's own id in the roster. */
export const hunter = 'ravnhavn:npc/hunter'
/** The quest: active while a round is on offer or under way, done once beaten. */
export const contestQuest = 'ravnhavn:quest/archery-contest'
/** The player's best total, kept in the world changes of a save. */
export const bestId = 'ravnhavn:range/best'
/** How many rounds have been shot, which seeds the next. */
export const roundsId = 'ravnhavn:range/rounds'

/** How often Ketil scores each ring; he is good, not unbeatable (about 37 of 60). */
const skill: readonly [score: number, weight: number][] = [
  [10, 0.14],
  [8, 0.26],
  [6, 0.28],
  [4, 0.18],
  [2, 0.1],
  [1, 0.04],
]

function random(seed: number) {
  let s = (seed * 2654435761) >>> 0
  return () => {
    s = (s ^ (s << 13)) >>> 0
    s = (s ^ (s >>> 17)) >>> 0
    s = (s ^ (s << 5)) >>> 0
    return s / 2 ** 32
  }
}

/** Ketil's scores for round number `seed`. */
export function ketilRound(seed: number): number[] {
  const next = random(seed + 17)
  next()
  return Array.from({ length: arrowsEach }, () => {
    let roll = next()
    for (const [score, weight] of skill) {
      if (roll < weight) return score
      roll -= weight
    }
    return skill[skill.length - 1]![0]
  })
}

/** How far from the face's centre an arrow of `score` lands, as a share of its radius. */
export function ringShare(score: number) {
  const index = rings.findIndex((r) => r.score === score)
  if (index < 0) return 1
  const inner = index === 0 ? 0 : rings[index - 1]!.edge
  return (inner + rings[index]!.edge) / 2
}

export const total = (scores: readonly number[]) =>
  scores.reduce((sum, s) => sum + s, 0)

export type Outcome = 'win' | 'lose' | 'draw'

export function outcome(mine: readonly number[], his: readonly number[]): Outcome {
  const a = total(mine),
    b = total(his)
  return a > b ? 'win' : a < b ? 'lose' : 'draw'
}

export interface Prize {
  /** Silver pennies. */
  silver: number
  friendship: number
  /** Completes the quest. */
  done: boolean
}

/** What a finished round is worth; the first win is worth the most. */
export function prizeFor(result: Outcome, beatenBefore: boolean): Prize {
  if (result === 'win')
    return beatenBefore
      ? { silver: 2, friendship: 2, done: false }
      : { silver: 6, friendship: 15, done: true }
  return { silver: 0, friendship: 0, done: false }
}

export type Phase = 'off' | 'waiting' | 'shooting' | 'done'

/** One round: who has shot what. */
export class Contest {
  phase: Phase = 'off'
  readonly mine: number[] = []
  readonly his: number[] = []
  private ketil: number[] = []
  /** Arrows loosed from the mark and not yet resolved, by their number. */
  private readonly pending = new Set<number>()
  private loosed = 0

  /** Ketil's scores are decided now; he walks to the range and the player to the mark. */
  begin(seed: number) {
    this.phase = 'waiting'
    this.mine.length = this.his.length = this.loosed = 0
    this.pending.clear()
    this.ketil = ketilRound(seed)
  }

  /** Both are at the range. */
  ready() {
    if (this.phase === 'waiting') this.phase = 'shooting'
  }

  /** Arrows the player may still loose in this round. */
  get left() {
    return this.phase === 'shooting' ? arrowsEach - this.loosed : 0
  }

  /** An arrow loosed from the mark. False if it does not count (no round, or six already). */
  loose(arrow: number) {
    if (this.left <= 0) return false
    this.loosed++
    this.pending.add(arrow)
    return true
  }

  /**
   * A counted arrow came to rest, scoring `points` (0 for a miss). Returns
   * Ketil's reply to it, or undefined for an arrow that was not in the round.
   */
  land(arrow: number, points: number) {
    if (!this.pending.delete(arrow)) return undefined
    this.mine.push(points)
    const reply = this.ketil[this.his.length]!
    this.his.push(reply)
    if (this.mine.length >= arrowsEach) this.phase = 'done'
    return reply
  }

  get finished() {
    return this.phase === 'done'
  }

  get result() {
    return outcome(this.mine, this.his)
  }

  cancel() {
    this.phase = 'off'
    this.pending.clear()
  }
}
