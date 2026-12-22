// What an opponent with an axe can do, and when it can land. Kept free of
// three.js; src/character/axe-chop.ts makes the clips from these times.
//
// `stroke` pairs seconds of the attack with seconds of the clip it is taken
// from, and `back` is when the fighter returns to the guard.

export type FoeAttack = 'chop' | 'reap' | 'combo' | 'kick'

export interface FoeStroke {
  /** The clip shown for it. */
  clip: string
  length: number
  /** When a blow can land; one after another in a string. */
  hits: readonly (readonly [number, number])[]
}

export const foeAttacks: Readonly<Record<FoeAttack, FoeStroke>> = {
  // Round behind the head and down in front.
  chop: { clip: 'Left_Slash', length: 2.1, hits: [[0.66, 0.9]] },
  // Up from the hip across the front, and at once back the same way.
  reap: { clip: 'Reap', length: 2.25, hits: [[0.66, 0.9], [1.24, 1.46]] },
  // The chop, and up again with the edge.
  combo: { clip: 'Combo', length: 2.35, hits: [[0.66, 0.9], [1.22, 1.42]] },
  // The heel, to get past a raised guard.
  kick: { clip: 'Kick', length: 1.7, hits: [[0.62, 0.86]] },
}

/**
 * How the three later ones are cut from the clips in Brand's file. `travel`
 * is the share of the clip's own steps that is kept: his mind does the rest
 * of the walking. `turn` brings the way back in front of him: radians, and
 * from when to when it comes and goes.
 */
export const cuts = {
  reap: { source: 'Wide_Slash', stroke: [[0, 0.1], [0.66, 0.62], [0.9, 0.86], [1.1, 1.06], [1.24, 1.19], [1.46, 1.4], [1.7, 1.52], [9, 1.55]], back: [1.6, 2.15], travel: 1, turn: { by: 0.65, in: [1, 1.3], out: [1.45, 2] } },
  combo: { source: 'Double_Combo_Attack', stroke: [[0, 0], [0.62, 0.55], [0.68, 0.59], [0.88, 0.74], [1.08, 1], [1.22, 1.12], [1.42, 1.29], [1.7, 1.46], [9, 1.5]], back: [1.62, 2.25], travel: 0.35, turn: undefined },
  kick: { source: 'Simple_Kick', stroke: [[0, 0.1], [0.62, 0.66], [0.86, 0.9], [1.4, 1.4], [9, 1.5]], back: [1.05, 1.6], travel: 0.15, turn: undefined },
} as const
