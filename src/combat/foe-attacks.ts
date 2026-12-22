// What an opponent with an axe can do, and when it can land. Kept free of
// three.js; src/character/foe-body.ts puts the body through it.
import type { StrokePose } from '../character/stroke-poses.ts'

export type FoeAttack = 'chop' | 'cut' | 'reap' | 'combo' | 'kick'

/** Seconds of the attack, and the seconds of the stroke shown then. */
type Pairs = readonly (readonly [number, number])[]

export interface FoeStroke {
  length: number
  /** When a blow can land; one after another in a string. */
  hits: readonly (readonly [number, number])[]
  /**
   * The strokes it is made of, told in src/character/stroke-poses.ts. They
   * wind up slower than the player's, so that there is time to see them come.
   */
  strokes?: readonly { pose: StrokePose; at: Pairs }[]
  /** Or the recorded clip. */
  clip?: string
}

export const foeAttacks: Readonly<Record<FoeAttack, FoeStroke>> = {
  // Over the head and straight down, with all the weight behind it.
  chop: {
    length: 1.95, hits: [[0.66, 0.88]],
    strokes: [{ pose: 'smash', at: [[0, 0], [0.4, 0.17], [0.56, 0.235], [0.66, 0.315], [0.88, 0.5], [1.15, 0.72], [1.95, 1.3]] }],
  },
  // Quicker, down across the front.
  cut: {
    length: 1.5, hits: [[0.5, 0.7]],
    strokes: [{ pose: 'hew', at: [[0, 0], [0.3, 0.12], [0.42, 0.155], [0.5, 0.2], [0.7, 0.36], [0.85, 0.5], [1.5, 0.95]] }],
  },
  // Level from the right, and at once back the same way.
  reap: {
    length: 2.1, hits: [[0.66, 0.86], [1.18, 1.38]],
    strokes: [
      { pose: 'sweep', at: [[0, 0], [0.4, 0.13], [0.56, 0.17], [0.66, 0.22], [0.86, 0.38], [1.1, 0.53]] },
      { pose: 'backhand', at: [[0.94, 0], [1.09, 0.11], [1.18, 0.18], [1.38, 0.34], [2.1, 0.92]] },
    ],
  },
  // From the left shoulder, and up again with the edge.
  combo: {
    length: 2.15, hits: [[0.66, 0.86], [1.2, 1.4]],
    strokes: [
      { pose: 'cross', at: [[0, 0], [0.4, 0.105], [0.56, 0.14], [0.66, 0.185], [0.86, 0.35], [1.1, 0.5]] },
      { pose: 'riser', at: [[0.94, 0], [1.1, 0.14], [1.2, 0.21], [1.4, 0.36], [2.15, 0.98]] },
    ],
  },
  // The heel, to get past a raised guard.
  kick: { clip: 'Kick', length: 1.7, hits: [[0.62, 0.86]] },
}

/** The moment of a stroke `time` seconds into the attack. */
export function strokeAt(time: number, at: Pairs) {
  const i = Math.min(at.length - 1, Math.max(1, at.findIndex(([t]) => t >= time)))
  const [t0, s0] = at[i - 1]!, [t1, s1] = at[i]!
  return s0 + ((s1 - s0) * Math.min(1, Math.max(0, (time - t0) / (t1 - t0))))
}

/** How the kick is cut from the clip in Brand's file: seconds of the attack and of the clip, and when he is back in his guard. */
export const kickCut = { source: 'Simple_Kick', stroke: [[0, 0.1], [0.62, 0.66], [0.86, 0.9], [1.4, 1.4], [9, 1.5]], back: [1.05, 1.6], travel: 0.15 } as const
