// How the raiders on the roads fight: the distance each keeps, what he
// strikes with, when it lands and what gets past him. Pure data, read by
// ambush.ts, so another way of fighting is another entry here. Every number
// is PROPOSED balance. Where the ideas come from: docs/AI_HANDOFF.md,
// "Opponents who fight differently".
import type { FoeAttack } from './foe-attacks.ts'

export type Manner = 'axe' | 'spear' | 'shield' | 'knife'

/** One attack as he judges it; src/combat/foe-attacks.ts tells the body. */
export interface Move {
  attack: FoeAttack
  /** Seconds from when he commits to when it lands. */
  windup: number
  /** Seconds before the next one, from when it lands. */
  rest: number
  /** Metres between them where it lands. A long point passes whoever is close. */
  from: number
  to: number
  /** It lands within this angle of the way he struck, in radians. */
  wide: number
  /** He steps in at `lunge` metres a second, until he is `best` metres off. */
  lunge: number
  best: number
  /** Knocks a raised guard aside, where another blow is stopped by it. */
  opens?: boolean
  /** Only pushes: no wound. */
  shoves?: boolean
  /** Seconds to a second blow. */
  again?: number
}

export interface Fighting {
  /** Shown over his head. */
  name: string
  /** Said the first time he is met: what he does, and what gets past it. */
  advice: string
  /** Wounds he can take: a plain blow gives one, a mighty one or an arrow two. */
  health: number
  /** He keeps between these distances, in metres. */
  near: number
  far: number
  /** Metres a second toward the player, away, and round them. */
  pace: { in: number; out: number; round: number }
  /** Radians a second he can turn. */
  turns: number
  /** After so many wounds in a row he covers himself with what he holds. */
  breaks: number
  /** Within this angle of the way he faces a guard of his catches plain blows, in radians. */
  covers: number
  /** What he sends back from behind a guard that caught one. */
  answer: Move
  /** 0–1: how often he is out of the way before a heavy blow comes down. */
  evades: number
  moves: readonly Move[]
  /** For whoever gets inside `near` and stays there. */
  crowded?: Move
  /** For whoever only stands behind a guard. */
  opener?: Move
  /** Has a shield, and is behind it whenever he does not strike. */
  shield?: boolean
  /**
   * Goes for the back, and strikes from outside `angle` radians of the way
   * the player faces, while they swing, or after `patience` seconds.
   */
  flank?: { angle: number; patience: number; dash: number }
  /** Where he waits while another one fights: radians round from that one, and metres off. */
  wing: { angle: number; out: number }
}

/** Seconds at the end of a wind-up in which he steps in. */
export const stepsIn = 0.3

const axe = { windup: 0.57, rest: 1.15, from: 0, to: 1.6, wide: 0.767, lunge: 1.5, best: 1.12 } as const
const reap: Move = { attack: 'reap', windup: 0.6, rest: 1.45, from: 0, to: 1.7, wide: 0.75, lunge: 1.5, best: 1.25, again: 0.4727 }

export const manners: Readonly<Record<Manner, Fighting>> = {
  // Comes straight on. The one everybody meets first.
  axe: {
    name: 'Axe raider',
    advice: 'An axe raider. Guard (B) as he swings, or step aside (Space) and strike once the axe has passed.',
    health: 5, near: 0, far: 1.45, pace: { in: 2.55, out: 0.64, round: 0.81 }, turns: 9,
    breaks: 3, covers: 0.95, evades: 0.35, answer: { attack: 'cut', ...axe, windup: 0.5 },
    // Two of three attacks are a cut and the way back.
    moves: [
      { attack: 'chop', ...axe },
      { attack: 'reap', ...axe, again: 0.45 },
      { attack: 'reap', ...axe, again: 0.45 },
      { attack: 'cut', ...axe },
      { attack: 'reap', ...axe, again: 0.45 },
      { attack: 'reap', ...axe, again: 0.45 },
    ],
    wing: { angle: 1.42, out: 2.55 },
  },
  // Keeps you at the end of his spear and gives ground when you come inside.
  spear: {
    name: 'Spearman',
    advice: 'A spearman, who keeps you at the point. Step aside (Space) as he thrusts, then get in close: there the point is past you.',
    health: 4, near: 2, far: 2.4, pace: { in: 2.2, out: 1.5, round: 0.6 }, turns: 5,
    breaks: 2, covers: 0.95, evades: 0.6, answer: { attack: 'staff', windup: 0.54, rest: 1.2, from: 0, to: 1.65, wide: 1, lunge: 1.2, best: 1.2 },
    moves: [
      { attack: 'jab', windup: 0.6, rest: 1.2, from: 1.2, to: 2.45, wide: 0.24, lunge: 1.4, best: 2.05 },
      { attack: 'jabs', windup: 0.6, rest: 1.45, from: 1.2, to: 2.45, wide: 0.24, lunge: 1.4, best: 2.05, again: 0.62 },
      { attack: 'drive', windup: 0.82, rest: 1.7, from: 1.2, to: 2.45, wide: 0.24, lunge: 1.4, best: 2.05, opens: true },
    ],
    crowded: { attack: 'staff', windup: 0.62, rest: 1.3, from: 0, to: 1.65, wide: 1, lunge: 0, best: 1.2 },
    wing: { angle: 0.9, out: 2.75 },
  },
  // Behind his shield until he strikes.
  shield: {
    name: 'Shield raider',
    advice: 'His shield stops plain blows. Kick (5), shove or strike hard (3) to open it, or catch him as he strikes himself.',
    health: 4, near: 1.15, far: 1.65, pace: { in: 1.7, out: 0.9, round: 0.55 }, turns: 2.6, shield: true,
    breaks: 2, covers: 1.05, evades: 0, answer: { attack: 'cut', windup: 0.48, rest: 1.3, from: 0, to: 1.7, wide: 0.75, lunge: 1.6, best: 1.25 },
    moves: [
      { attack: 'cut', windup: 0.55, rest: 1.3, from: 0, to: 1.7, wide: 0.75, lunge: 1.5, best: 1.25 },
      reap,
    ],
    opener: { attack: 'shove', windup: 0.5, rest: 0.5, from: 0, to: 1.35, wide: 0.8, lunge: 2.4, best: 1, opens: true, shoves: true },
    wing: { angle: 1.25, out: 2.3 },
  },
  // Light on his feet and after your back.
  knife: {
    name: 'Knife raider',
    advice: 'He goes for your back. Turn with him, and catch him with a wide cut as he darts in.',
    health: 3, near: 2.3, far: 2.8, pace: { in: 2.8, out: 2.6, round: 2 }, turns: 9,
    breaks: 2, covers: 0.8, evades: 0.7, answer: { attack: 'stab', windup: 0.44, rest: 1.2, from: 0, to: 1.4, wide: 0.7, lunge: 2.6, best: 1 },
    moves: [
      { attack: 'stab', windup: 0.42, rest: 1.2, from: 0, to: 1.35, wide: 0.7, lunge: 2.6, best: 0.97 },
      { attack: 'slash', windup: 0.42, rest: 1.4, from: 0, to: 1.15, wide: 0.8, lunge: 2.6, best: 0.97, again: 0.42 },
    ],
    flank: { angle: 1.2, patience: 1.7, dash: 3.6 },
    wing: { angle: 2.6, out: 2.45 },
  },
}

/** The farthest off he can be when he commits and still arrive with it. */
export const commits = ({ best, lunge, windup }: Move) => best + lunge * Math.min(stepsIn, windup)
