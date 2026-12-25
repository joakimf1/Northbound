// How a body moves through each stroke of a weapon, kept free of three.js so
// it can be tested. A stroke is a row of moments: where the hips and chest
// are turned, where the fist is, where the weapon points and which foot goes
// in front. fight-body.ts puts a skeleton through them. Everything is told
// from the fighter's own place, looking at the opponent, so whoever fights
// keeps their eyes on whom they fight:
//
//   x to the right, y up, z ahead, in metres for the traveller's stature;
//   turns in degrees, to the left; `lean` forward and `side` to the right.
//
// The fists are told from the middle of the shoulders, the hips from where
// they are when standing. A right-handed cut begins from the right shoulder
// with the hips leading, then the chest, the arm and last the weapon.

type V3 = readonly [number, number, number]

interface Moment {
  /** The hips: moved by, and turned. */
  hips?: V3
  turn?: number
  /** The chest, turned and leaning from where it faces the opponent. */
  chest?: number
  lean?: number
  side?: number
  /** The right fist, and which way the weapon points from it. */
  fist?: V3
  point?: V3
  /** Which way the edge faces. Left out, it leads the way in the swing. */
  edge?: V3
  /**
   * With one hand the arm tells where the weapon is: how far the forearm is
   * turned (0 thumb up, less with the palm down, more with the palm up) and
   * the angle between the forearm and the haft. So no wrist is ever broken.
   */
  arm?: readonly [number, number]
  /** The free hand. */
  free?: V3
  /** Both feet off the ground by so much. */
  air?: number
  /** Between the two fists on a long haft; the front hand slides along it. */
  apart?: number
}

export interface Footing {
  /** The foot that ends in front. */
  foot: 'right' | 'left'
  /** When it leaves the ground and lands. */
  from: number
  to: number
}

interface Told {
  moments: readonly (readonly [number, Moment])[]
  /** The moments between which the edge leads. */
  swing?: readonly [number, number]
  step?: Footing
  /** Told for both hands on the haft, the left one in front. */
  both?: boolean
  /** Goes round and round. */
  rest?: boolean
}

/** Weapon up in front, left side toward the opponent. */
const ready: Omit<Required<Moment>, 'arm'> = {
  hips: [0, -0.07, 0], turn: -10, chest: -20, lean: 9, side: 0,
  fist: [0.24, -0.29, 0.27], point: [-0.12, 0.74, 0.66], edge: [0.05, -0.66, 0.75],
  free: [-0.16, -0.2, 0.33], air: 0, apart: 0.34,
}
/** The same with a spear in both hands, its point toward the opponent. */
const levelled: Moment = {
  hips: [0.01, -0.09, -0.02], turn: -30, chest: -48, lean: 7, side: 0, air: 0, apart: 0.42,
  fist: [0.25, -0.3, 0], point: [-0.16, 0.24, 0.95], edge: [0, -0.97, 0.24],
}
/** Someone is inside the point: the spear drawn up out of the way, ready to come round. */
const ported: Moment = {
  hips: [0, -0.09, -0.05], turn: -18, chest: -30, lean: 3, side: 0, air: 0, apart: 0.42,
  fist: [0.25, -0.38, 0.13], point: [-0.3, 0.86, 0.42], edge: [0, -0.44, 0.9],
}

/** A dane axe in both hands, its head up in front. */
const shouldered: Moment = {
  hips: [0, -0.08, 0], turn: -6, chest: -10, lean: 8, side: 0, air: 0, apart: 0.36,
  fist: [0.2, -0.4, 0.24], point: [-0.4, 0.66, 0.64], edge: [-0.1, -0.68, 0.72],
}
/** A breath: a little down and up again. */
const breath = (at: Moment, [x, y, z] = at.fist!): Told['moments'] => [
  [0, at],
  [1.5, { ...at, hips: [at.hips![0] + 0.006, at.hips![1] - 0.011, at.hips![2] + 0.004], lean: at.lean! + 1.6, chest: at.chest! - 1.5, fist: [x, y - 0.012, z + 0.006] }],
  [3, at],
]

// Struck in the body: doubled up over it.
const doubled: Told = {
  moments: [
    [0, { ...ready, arm: [20, 95] }],
    [0.12, { hips: [0, -0.11, -0.12], turn: -4, chest: -6, lean: 27, side: -3, fist: [0.26, -0.4, 0.24], arm: [15, 90], free: [-0.05, -0.4, 0.22] }],
    [0.32, { hips: [0, -0.14, -0.12], turn: -6, chest: -10, lean: 31, fist: [0.27, -0.42, 0.22], arm: [12, 88], free: [-0.03, -0.42, 0.2] }],
    [0.6, { hips: [0, -0.11, -0.07], turn: -9, chest: -16, lean: 19, side: 0, fist: [0.25, -0.35, 0.25], arm: [15, 92] }],
    [0.92, ready],
  ],
}
// Struck in the head: thrown round and back.
const rocked: Told = {
  moments: [
    [0, { ...ready, arm: [20, 95] }],
    [0.1, { hips: [0.03, -0.05, -0.09], turn: 6, chest: 22, lean: -7, side: 7, fist: [0.3, -0.3, 0.36], arm: [16, 96], free: [-0.3, -0.16, 0.24] }],
    [0.28, { hips: [0.03, -0.09, -0.11], turn: 4, chest: 16, lean: -3, side: 8, fist: [0.3, -0.35, 0.3], arm: [16, 94], free: [-0.24, -0.1, 0.27] }],
    [0.58, { hips: [0.01, -0.11, -0.05], turn: -6, chest: -10, lean: 11, side: 2, fist: [0.27, -0.33, 0.25], arm: [20, 94], free: [-0.18, -0.22, 0.3] }],
    [0.92, ready],
  ],
}
// Beaten aside: open and off balance.
const reeled: Told = {
  moments: [
    [0, { ...ready, arm: [20, 95] }],
    [0.14, { hips: [0.02, -0.04, -0.12], turn: -20, chest: -44, lean: -10, side: 5, fist: [0.46, -0.1, 0.08], arm: [42, 80], free: [-0.42, -0.12, 0.2] }],
    [0.42, { hips: [0.03, -0.1, -0.14], turn: -22, chest: -46, lean: -3, side: 7, fist: [0.45, -0.24, 0.06], arm: [40, 78], free: [-0.4, -0.22, 0.2] }],
    [0.8, { hips: [0.01, -0.13, -0.08], turn: -16, chest: -34, lean: 14, side: 3, fist: [0.36, -0.4, 0.14], arm: [24, 86], free: [-0.27, -0.3, 0.26] }],
    [1.1, { hips: [0, -0.11, -0.04], turn: -12, chest: -25, lean: 14, side: 0, fist: [0.29, -0.35, 0.21], arm: [20, 92] }],
    [1.45, ready],
  ],
}
/** The same with both hands on a haft that is held like `base`; `share` of the way it is thrown. */
const held = ({ moments }: Told, base: Moment, share = 0.5): Told => {
  let last: Moment = ready
  return {
    both: true,
    moments: moments.map(([t, told]) => {
      last = { ...last, ...told }
      const { hips, turn, chest, lean, side, fist } = last
      const [x, y, z] = base.fist!
      return [t, t === moments.at(-1)![0] ? base : {
        ...base, hips, turn, lean, side, chest: base.chest! + (chest! - ready.chest) * share,
        fist: [x, y + (fist![1] - ready.fist[1]) * 0.5, z - 0.04],
      }]
    }),
  }
}

/** Level with the shaft of a spear, from the left and across. */
const shaftSweep: Told = {
  both: true, step: { foot: 'left', from: 0.1, to: 0.3 }, swing: [2, 4],
  moments: [
    [0, { hips: [-0.01, -0.09, -0.01], turn: 18, chest: 34, lean: 9, side: 0, apart: 0.42, fist: [0.019, -0.534, 0.176], point: [-0.64, 0.77, 0.01] }],
    [0.15, { hips: [-0.03, -0.13, -0.04], turn: 32, chest: 60, lean: 9, side: -4, apart: 0.42, fist: [-0.23, -0.326, 0.325], point: [-0.48, 0.71, -0.52] }],
    [0.22, { hips: [-0.02, -0.15, 0.03], turn: 6, chest: 34, lean: 11, side: -4, apart: 0.42, fist: [-0.025, -0.355, 0.181], point: [-0.78, 0.62, 0.13] }],
    [0.29, { hips: [0, -0.16, 0.08], turn: -14, chest: -6, lean: 14, side: 0, apart: 0.42, fist: [0.241, -0.297, 0.191], point: [-0.56, 0.29, 0.78] }],
    [0.355, { hips: [0.01, -0.16, 0.08], turn: -22, chest: -30, lean: 14, side: 0, apart: 0.42, fist: [0.095, -0.376, 0.362], point: [0.26, 0.78, 0.57] }],
    [0.45, { hips: [0.01, -0.14, 0.06], turn: -26, chest: -43, lean: 12, side: 3, apart: 0.42, fist: [0.07, -0.375, 0.404], point: [0.68, 0.71, 0.2] }],
    [0.56, { hips: [0.01, -0.13, 0.05], turn: -24, chest: -40, lean: 12, side: 3, apart: 0.42, fist: [0.191, -0.404, 0.288], point: [-0.33, 0.56, 0.76] }],
    [1, levelled],
  ],
}

const told = {
  // Standing with a weapon out.
  stand: { rest: true, moments: breath(ready) },
  standHaft: { rest: true, both: true, moments: breath(shouldered) },
  standPike: { rest: true, both: true, moments: breath(levelled) },
  portPike: { rest: true, both: true, moments: breath(ported) },
  // The blade held across in front, or the haft in both hands.
  parry: {
    rest: true,
    moments: breath({
      ...ready, hips: [0, -0.1, -0.04], turn: -14, chest: -16, lean: 6,
      fist: [0.17, -0.06, 0.38], point: [-0.72, 0.66, 0.2], edge: [0.1, -0.18, 0.98], free: [-0.12, -0.16, 0.34],
    }),
  },
  bar: {
    rest: true, both: true,
    moments: breath({
      ...shouldered, hips: [0, -0.11, -0.04], turn: -8, chest: -6, lean: 5, apart: 0.46,
      fist: [0.22, -0.1, 0.36], point: [-0.88, 0.45, 0.12], edge: [0, -0.2, 0.98],
    }),
  },
  // Behind a raised shield, the weapon back and ready.
  wall: {
    rest: true,
    moments: breath({
      ...ready, hips: [0, -0.13, -0.03], turn: -16, chest: -26, lean: 13, fist: [0.33, -0.3, 0.12], arm: [22, 95],
    }),
  },
  // The shield driven ahead with the shoulder and the hips behind it.
  shove: {
    step: { foot: 'left', from: 0.05, to: 0.28 },
    moments: [
      [0, { ...ready, arm: [20, 95] }],
      [0.14, { hips: [0.01, -0.13, -0.03], turn: -6, chest: -8, lean: 8, fist: [0.35, -0.33, 0.1], arm: [32, 98] }],
      [0.28, { hips: [0, -0.14, 0.12], turn: -26, chest: -44, lean: 19, fist: [0.36, -0.36, 0.04], arm: [24, 98] }],
      [0.4, { hips: [0, -0.15, 0.13], turn: -27, chest: -46, lean: 20, fist: [0.36, -0.37, 0.03], arm: [24, 98] }],
      [0.62, { hips: [0, -0.12, 0.06], turn: -18, chest: -31, lean: 14, fist: [0.35, -0.34, 0.1], arm: [26, 98] }],
      [0.78, { hips: [0, -0.09, 0.02], turn: -13, chest: -25, lean: 11, fist: [0.32, -0.31, 0.18], arm: [28, 97] }],
      [0.95, ready],
    ],
  },
  doubled,
  rocked,
  haftDoubled: held(doubled, shouldered),
  haftRocked: held(rocked, shouldered),
  shaftDoubled: held(doubled, levelled),
  shaftRocked: held(rocked, levelled),
  reeled,
  haftReeled: held(reeled, shouldered, 0.8),
  // The point is knocked up and away to the left, and the front hand with it.
  shaftReeled: {
    both: true,
    moments: [
      [0, levelled],
      [0.14, { hips: [0.02, -0.05, -0.1], turn: -22, chest: -30, lean: -6, side: 4, fist: [0.25, -0.24, 0.13], point: [-0.45, 0.5, 0.74], edge: [0, -0.83, 0.56] }],
      [0.42, { hips: [0.03, -0.1, -0.13], turn: -24, chest: -34, lean: 0, side: 5, fist: [0.26, -0.3, 0.1], point: [-0.42, 0.42, 0.8], edge: [0, -0.89, 0.47] }],
      [0.8, { hips: [0.01, -0.13, -0.08], turn: -27, chest: -42, lean: 12, side: 2, fist: [0.26, -0.33, 0.02], point: [-0.3, 0.25, 0.92], edge: [0, -0.96, 0.26] }],
      [1.45, levelled],
    ],
  },
  // Down across the front, from over the right shoulder past the left knee.
  hew: {
    step: { foot: 'right', from: 0.08, to: 0.28 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.05, -0.02], turn: -18, chest: -36, lean: 5, fist: [.36, -.04, .26], point: [0.17, 0.99, -0.07], arm: [30, 92] }],
      [0.13, { hips: [0.02, -0.05, -0.04], turn: -26, chest: -54, lean: 2, side: 3, fist: [.43, .08, .05], point: [0.2, 0.67, -0.71], arm: [35, 92], free: [-0.12, -0.1, 0.4] }],
      [0.2, { hips: [0.02, -0.07, 0.03], turn: -4, chest: -32, lean: 7, fist: [.34, .1, .16], point: [0.25, 0.97, -0.03], arm: [45, 92], free: [-0.18, -0.14, 0.32] }],
      [0.265, { hips: [0, -0.1, 0.09], turn: 14, chest: 4, lean: 13, side: 0, fist: [.12, -.06, .54], point: [0.13, 0.54, 0.83], arm: [50, 42], free: [-0.25, -0.24, 0.16] }],
      [0.33, { hips: [-0.01, -0.12, 0.1], turn: 20, chest: 25, lean: 18, fist: [-.08, -.36, .47], point: [-0.47, -0.06, 0.88], arm: [40, 20] }],
      [0.42, { hips: [-0.01, -0.12, 0.09], turn: 22, chest: 35, lean: 19, side: -3, fist: [-.24, -.47, .24], point: [-0.91, -0.17, 0.38], arm: [15, 28], free: [-0.27, -0.27, 0.06] }],
      [0.54, { hips: [-0.01, -0.11, 0.07], turn: 21, chest: 33, lean: 17, fist: [-.22, -.44, .24], point: [-0.9, -0.15, 0.41], arm: [10, 42] }],
      [0.95, ready],
    ],
  },
  // Back from the left at the height of the chest.
  backhand: {
    step: { foot: 'left', from: 0.06, to: 0.25 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.09, 0.02], turn: 20, chest: 34, lean: 12, fist: [-.04, -.16, .38], point: [-0.99, 0.11, 0.05], arm: [-25, 92], free: [-0.27, -0.28, 0.05] }],
      [0.11, { hips: [-0.02, -0.08, 0], turn: 26, chest: 46, lean: 8, side: -2, fist: [-.23, -.12, .34], point: [-0.61, 0.71, -0.35], arm: [-55, 96] }],
      [0.18, { hips: [-0.01, -0.09, 0.04], turn: 8, chest: 30, lean: 10, fist: [-.15, -.1, .38], point: [-0.76, 0.59, 0.27], arm: [-70, 95] }],
      [0.24, { hips: [0, -0.1, 0.08], turn: -8, chest: 4, lean: 12, fist: [0.1, -0.1, 0.5], point: [-0.13, 0.41, 0.9], arm: [-80, 45], free: [-0.26, -0.24, 0.14] }],
      [0.305, { hips: [0.01, -0.1, 0.08], turn: -16, chest: -20, lean: 12, fist: [.44, -.1, .38], point: [0.78, 0.41, 0.47], arm: [-80, 28], free: [-0.22, -0.2, 0.26] }],
      [0.39, { hips: [0.01, -0.1, 0.06], turn: -20, chest: -36, lean: 10, side: 2, fist: [.6, -.08, .2], point: [0.78, 0.62, -0.08], arm: [-70, 30], free: [-0.18, -0.18, 0.32] }],
      [0.5, { hips: [0.01, -0.09, 0.05], turn: -19, chest: -36, lean: 10, fist: [.54, -.14, .2], point: [0.8, 0.6, -0.01], arm: [-55, 46] }],
      [0.92, ready],
    ],
  },
  // Level from the right, low in the knees.
  sweep: {
    step: { foot: 'right', from: 0.1, to: 0.3 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.09, -0.01], turn: -18, chest: -34, lean: 9, fist: [0.36, -0.16, 0.14], point: [0.61, 0.79, 0.1], arm: [30, 85] }],
      [0.15, { hips: [0.03, -0.13, -0.04], turn: -32, chest: -60, lean: 9, side: 4, fist: [0.42, -0.08, -0.05], point: [0.42, 0.58, -0.7], arm: [40, 102], free: [-0.1, -0.14, 0.4] }],
      [0.22, { hips: [0.02, -0.15, 0.03], turn: -6, chest: -34, lean: 11, fist: [0.41, -0.12, 0.17], point: [0.85, 0.51, 0.12], arm: [65, 95], free: [-0.18, -0.18, 0.3] }],
      [0.29, { hips: [0, -0.16, 0.08], turn: 14, chest: 6, lean: 14, side: 0, fist: [0.13, -0.17, 0.5], point: [0.34, 0.23, 0.91], arm: [85, 45], free: [-0.26, -0.25, 0.14] }],
      [0.355, { hips: [-0.01, -0.16, 0.08], turn: 22, chest: 30, lean: 14, fist: [-0.14, -0.18, 0.42], point: [-0.58, 0.4, 0.71], arm: [80, 28] }],
      [0.45, { hips: [-0.01, -0.14, 0.06], turn: 26, chest: 43, lean: 12, side: -3, fist: [-0.26, -0.15, 0.24], point: [-0.82, 0.56, 0.11], arm: [35, 42], free: [-0.27, -0.28, 0.05] }],
      [0.56, { hips: [-0.01, -0.13, 0.05], turn: 24, chest: 40, lean: 12, fist: [-0.25, -0.18, 0.245], point: [-0.86, 0.5, 0.12], arm: [-5, 62] }],
      [1, ready],
    ],
  },
  // Up from beside the right knee and out over the left shoulder.
  riser: {
    step: { foot: 'left', from: 0.1, to: 0.28 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.02, -0.12, -0.01], turn: -16, chest: -30, lean: 15, fist: [0.31, -0.42, 0.14], point: [1, -0.06, 0.04], arm: [60, 60], edge: [0.1, -0.7, 0.6] }],
      [0.14, { hips: [0.03, -0.17, -0.03], turn: -26, chest: -46, lean: 18, side: 5, fist: [0.31, -0.49, 0.02], point: [0.21, -0.4, -0.89], arm: [75, 75], free: [-0.14, -0.18, 0.38] }],
      [0.21, { hips: [0.02, -0.16, 0.04], turn: -4, chest: -28, lean: 16, fist: [0.27, -0.46, 0.22], point: [-0.73, -0.66, -0.16], arm: [90, 75], free: [-0.2, -0.22, 0.28] }],
      [0.275, { hips: [0, -0.1, 0.09], turn: 12, chest: 4, lean: 9, side: 0, fist: [0.09, -0.2, 0.5], point: [-0.19, 0.28, 0.94], arm: [92, 40], free: [-0.27, -0.28, 0.12] }],
      [0.34, { hips: [-0.01, -0.05, 0.09], turn: 18, chest: 20, lean: 2, fist: [-0.06, 0.08, 0.44], point: [0.01, 0.91, 0.41], arm: [80, 30] }],
      [0.43, { hips: [-0.01, -0.04, 0.07], turn: 20, chest: 30, lean: -2, side: -4, fist: [-.17, .15, .34], point: [-0.39, 0.8, -0.46], arm: [45, 42], free: [-0.29, -0.32, 0.02] }],
      [0.54, { hips: [-0.01, -0.05, 0.05], turn: 18, chest: 28, lean: 1, fist: [-.14, .06, .36], point: [-0.53, 0.84, -0.1], arm: [30, 52] }],
      [0.98, ready],
    ],
  },
  // Down the other way, from the left shoulder past the right knee.
  cross: {
    step: { foot: 'right', from: 0.06, to: 0.26 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.05, 0], turn: 18, chest: 30, lean: 2, fist: [.04, -.06, .43], point: [-0.5, 0.86, -0.07], arm: [-25, 90], free: [-0.28, -0.3, 0.04] }],
      [0.11, { hips: [-0.01, -0.05, -0.01], turn: 22, chest: 40, lean: 1, side: -3, fist: [-.2, 0, .37], point: [-0.46, 0.72, -0.52], arm: [-45, 84] }],
      [0.185, { hips: [0, -.08, .035], turn: 4, chest: 26, lean: 7, fist: [-.16, 0, .36], point: [-0.46, 0.88, 0.14], arm: [-50, 84] }],
      [0.25, { hips: [.01, -.11, .08], turn: -8, chest: 2, lean: 14, side: 0, fist: [.08, -.06, .55], point: [-0.04, 0.49, 0.87], arm: [-55, 42], free: [-0.27, -0.26, 0.1] }],
      [0.315, { hips: [.02, -.13, .08], turn: -16, chest: -18, lean: 18, fist: [.34, -.34, .45], point: [0.63, 0, 0.78], arm: [-55, 22], free: [-0.23, -0.22, 0.22] }],
      [0.41, { hips: [0.02, -0.13, 0.07], turn: -20, chest: -32, lean: 18, side: 4, fist: [.5, -.44, .26], point: [0.99, -0.04, -0.15], arm: [-40, 28], free: [-0.18, -0.18, 0.32] }],
      [0.52, { hips: [0.02, -0.12, 0.06], turn: -19, chest: -31, lean: 16, fist: [.46, -.42, .22], point: [0.21, -0.2, 0.96], arm: [-28, 44] }],
      [0.95, ready],
    ],
  },
  // Straight down from over the head, all the weight behind it.
  smash: {
    step: { foot: 'right', from: 0.16, to: 0.4 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.05, -0.02], turn: -14, chest: -26, lean: 3, fist: [0.358, 0.046, 0.233], point: [0.04, 0.98, -0.17], arm: [35, 73] }],
      [0.2, { hips: [0.01, -0.02, -0.06], turn: -14, chest: -26, lean: -8, side: 2, fist: [0.304, 0.355, 0.062], point: [-0.06, 0.45, -0.89], arm: [67, 80], free: [-0.14, 0.02, 0.38] }],
      [0.315, { hips: [0.01, -0.05, 0.03], turn: -4, chest: -14, lean: 0, fist: [0.336, 0.336, 0.252], point: [-0.01, 0.93, -0.35], arm: [57, 72], free: [-0.18, -0.04, 0.34] }],
      [0.39, { hips: [0, -0.15, 0.11], turn: 6, chest: 4, lean: 18, side: 0, fist: [0.158, -0.031, 0.507], point: [0.07, 0.68, 0.73], arm: [47, 45], free: [-0.24, -0.22, 0.18] }],
      [0.46, { hips: [0, -.18, .12], turn: 8, chest: 10, lean: 28, fist: [0.018, -0.4, 0.422], point: [0.18, -0.14, 0.97], arm: [27, 19] }],
      [0.57, { hips: [0, -.2, .11], turn: 9, chest: 12, lean: 31, fist: [-0.022, -0.498, 0.321], point: [-0.54, -0.16, 0.83], arm: [9, 16], free: [-0.27, -0.27, 0.1] }],
      [0.82, { hips: [0, -.17, .08], turn: 6, chest: 6, lean: 25, fist: [0.039, -0.5, 0.329], point: [-0.37, -0.22, 0.9], arm: [10, 20] }],
      [1.3, ready],
    ],
  },
  // A jump into the same blow, landing deep in the knees.
  leap: {
    step: { foot: 'right', from: 0.2, to: 0.45 }, swing: [3, 5],
    moments: [
      [0, { hips: [0.01, -0.1, -0.03], turn: -16, chest: -30, lean: 8, fist: [0.303, -0.103, 0.159], point: [0.08, 0.99, 0], arm: [42, 85] }],
      [0.17, { hips: [0.01, -0.2, -0.05], turn: -20, chest: -40, lean: 14, side: 2, fist: [0.324, 0.126, 0.032], point: [0.07, 0.74, -0.67], arm: [66, 88], free: [-0.16, -0.12, 0.38] }],
      [0.31, { hips: [0.01, 0.03, 0.02], turn: -14, chest: -28, lean: -4, air: 0.2, fist: [0.299, 0.34, 0.059], point: [0.06, 0.48, -0.88], arm: [73, 78], free: [-0.16, 0.1, 0.36] }],
      [0.41, { hips: [0.01, -0.02, 0.06], turn: -4, chest: -14, lean: 4, air: 0.1, fist: [0.343, 0.329, 0.257], point: [-0.06, 0.96, -0.26], arm: [55, 70], free: [-0.18, -0.02, 0.34] }],
      [0.475, { hips: [0, -0.18, 0.11], turn: 6, chest: 4, lean: 20, side: 0, air: 0, fist: [0.157, -0.044, 0.499], point: [0.05, 0.67, 0.74], arm: [44, 44], free: [-0.25, -0.22, 0.16] }],
      [0.54, { hips: [0, -.25, .12], turn: 8, chest: 10, lean: 32, air: 0, fist: [0.021, -0.382, 0.427], point: [-0.11, -0.12, 0.99], arm: [20, 19] }],
      [0.66, { hips: [0, -.27, .1], turn: 9, chest: 12, lean: 34, air: 0, fist: [0.007, -0.513, 0.331], point: [-0.31, -0.23, 0.92], arm: [18, 16], free: [-0.27, -0.27, 0.08] }],
      [0.92, { hips: [0, -.21, .08], turn: 6, chest: 6, lean: 27, air: 0, fist: [0.017, -0.483, 0.32], point: [-0.36, -0.22, 0.91], arm: [13, 20] }],
      [1.45, ready],
    ],
  },
  // The point straight ahead from the hip, with the shoulder behind it.
  thrust: {
    step: { foot: 'right', from: 0.12, to: 0.3 },
    moments: [
      [0, { hips: [0, -0.08, -0.02], turn: -18, chest: -32, lean: 7, fist: [0.272, -0.286, 0.153], point: [-.1, .26, .96], edge: [0, -0.96, 0.26], arm: [0, 48] }],
      [0.15, { hips: [0.01, -0.1, -0.06], turn: -28, chest: -50, lean: 5, side: 2, fist: [0.407, -0.314, -0.031], point: [-.12, .08, .99], edge: [0, -1, 0.08], free: [-0.1, -0.12, 0.42], arm: [2, 35] }],
      [0.24, { hips: [0, -0.12, 0.06], turn: -2, chest: -20, lean: 11, fist: [0.315, -0.387, 0.401], point: [-.12, .05, .99], edge: [0, -1, 0.05], free: [-0.2, -0.18, 0.28], arm: [23, 16] }],
      [0.31, { hips: [0, -0.15, 0.15], turn: 18, chest: 28, lean: 17, side: 0, fist: [0.187, -0.294, 0.75], point: [-.11, 0, .99], edge: [0, -1, 0], free: [-0.27, -0.28, 0.02], arm: [13, 16] }],
      [0.4, { hips: [0, -0.15, 0.15], turn: 19, chest: 31, lean: 18, fist: [0.207, -0.295, 0.755], point: [-.11, .01, .99], edge: [0, -1, 0.01], free: [-0.28, -0.3, -0.02], arm: [7, 17] }],
      [0.54, { hips: [0, -0.12, 0.07], turn: 4, chest: 2, lean: 13, fist: [0.37, -0.296, 0.318], point: [-.11, .2, .97], edge: [0, -0.97, 0.2], free: [-0.22, -0.24, 0.18], arm: [7, 16] }],
      [0.92, ready],
    ],
  },
  // The same from beside the ear, over a shield.
  highThrust: {
    step: { foot: 'left', from: 0.12, to: 0.3 },
    moments: [
      [0, { hips: [0, -0.07, -0.02], turn: -18, chest: -34, lean: 5, fist: [0.387, -0.114, 0.084], point: [-.1, .2, .97], edge: [0, -0.97, 0.2], arm: [-86, 16] }],
      [0.16, { hips: [0.01, -0.05, -0.06], turn: -26, chest: -52, lean: 1, side: 3, fist: [0.409, 0.019, 0.012], point: [-.13, .02, .99], edge: [0.1, -1, 0.02], free: [-0.12, -0.06, 0.42], arm: [-86, 22] }],
      [0.25, { hips: [0, -0.07, 0.05], turn: -4, chest: -22, lean: 9, fist: [.42, .145, .43], point: [-.18, -.06, .98], edge: [0.06, -1, -0.06], free: [-0.2, -0.16, 0.28], arm: [-98, 26] }],
      [0.32, { hips: [0, -0.1, 0.13], turn: 14, chest: 26, lean: 16, side: 0, fist: [.3, .1, .7], point: [-.18, -.12, .98], edge: [0, -0.99, -0.12], free: [-0.27, -0.28, 0.02], arm: [-94, 25] }],
      [0.41, { hips: [0, -0.1, 0.13], turn: 15, chest: 28, lean: 17, fist: [.27, .08, .74], point: [-.18, -.13, .98], edge: [0, -0.99, -0.13], free: [-0.28, -0.3, -0.02], arm: [-90, 20] }],
      [0.55, { hips: [0, -0.09, 0.06], turn: 2, chest: 0, lean: 11, fist: [0.459, -0.06, 0.293], point: [-.12, .14, .98], edge: [0, -0.98, 0.14], free: [-0.22, -0.24, 0.18], arm: [-86, 16] }],
      [0.95, ready],
    ],
  },
  // Up from the knee with the whole body, to go through a guard.
  lowThrust: {
    step: { foot: 'right', from: 0.18, to: 0.4 },
    moments: [
      [0, { hips: [0, -0.1, -0.03], turn: -18, chest: -34, lean: 11, fist: [0.305, -0.36, 0.06], point: [-.1, .2, .97], edge: [0, -0.97, 0.2], arm: [15, 31] }],
      [0.21, { hips: [0.02, -0.19, -0.09], turn: -30, chest: -56, lean: 12, side: 4, fist: [0.309, -0.39, -0.018], point: [-.12, .12, .99], edge: [0, -0.99, 0.12], free: [-0.1, -0.16, 0.42], arm: [17, 39] }],
      [0.32, { hips: [0, -0.2, 0.06], turn: -4, chest: -24, lean: 16, fist: [0.292, -0.364, 0.32], point: [-.12, .14, .99], edge: [0, -0.99, 0.14], free: [-0.2, -0.2, 0.26], arm: [33, 16] }],
      [0.4, { hips: [0, -0.2, 0.2], turn: 22, chest: 34, lean: 20, side: 0, fist: [0.192, -0.354, 0.644], point: [-.1, .16, .98], edge: [0, -0.99, 0.16], free: [-0.28, -0.32, -0.04], arm: [42, 16] }],
      [0.52, { hips: [0, -0.2, 0.2], turn: 23, chest: 36, lean: 21, fist: [0.191, -0.36, 0.633], point: [-.1, .17, .98], edge: [0, -0.98, 0.17], free: [-0.28, -0.33, -0.06], arm: [43, 16] }],
      [0.72, { hips: [0, -0.15, 0.1], turn: 6, chest: 4, lean: 15, fist: [0.264, -0.307, 0.328], point: [-.11, .26, .96], edge: [0, -0.96, 0.26], free: [-0.22, -0.26, 0.16], arm: [45, 19] }],
      [1.15, ready],
    ],
  },
  // With both hands, side on: the left foot and hand in front all the way,
  // the rear hand pushes and the shaft slides a little through the front one.
  pike: {
    both: true,
    step: { foot: 'left', from: 0.12, to: 0.3 },
    moments: [
      [0, levelled],
      [0.15, { hips: [0.02, -0.12, -0.08], turn: -42, chest: -62, lean: 3, side: 2, apart: 0.5, fist: [0.27, -0.258, -0.15], point: [-0.21, -0.01, 0.98], edge: [0, -1, 0.08] }],
      [0.24, { hips: [0.01, -0.14, 0.05], turn: -34, chest: -52, lean: 8, apart: 0.44, fist: [0.23, -0.254, 0.04], point: [-0.14, 0.13, 0.98], edge: [0, -1, 0.05] }],
      [0.31, { hips: [0, -0.17, 0.17], turn: -24, chest: -32, lean: 15, side: 0, apart: 0.33, fist: [0.138, -0.28, 0.261], point: [-0.11, 0.13, 0.99], edge: [0, -1, 0.02] }],
      [0.4, { hips: [0, -0.17, 0.17], turn: -23, chest: -30, lean: 16, apart: 0.32, fist: [0.132, -0.28, 0.274], point: [-0.12, 0.13, 0.99], edge: [0, -1, 0.03] }],
      [0.56, { hips: [0, -0.13, 0.06], turn: -30, chest: -44, lean: 11, apart: 0.42, fist: [0.213, -0.275, 0.038], point: [-0.22, 0.16, 0.96], edge: [0, -0.99, 0.12] }],
      [0.92, levelled],
    ],
  },
  // The cuts with both hands, the left one in front: from the left shoulder,
  // the back way from the right, level, over the head and in a jump. First with
  // an axe on a long haft, then with a spear used like a staff.
  haftHew: {
    both: true, step: { foot: 'left', from: 0.08, to: 0.28 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.05, -0.02], turn: 18, chest: 36, lean: 5, side: 0, apart: 0.36, fist: [-0.247, -0.364, 0.15], point: [-0.19, 0.98, -0.09] }],
      [0.13, { hips: [-0.02, -0.05, -0.04], turn: 26, chest: 54, lean: 2, side: -3, apart: 0.36, fist: [-0.291, -0.117, 0.241], point: [-0.2, 0.69, -0.7] }],
      [0.2, { hips: [-0.02, -0.07, 0.03], turn: 4, chest: 32, lean: 7, side: -3, apart: 0.36, fist: [-0.252, -0.261, 0.18], point: [-0.18, 0.96, 0.1] }],
      [0.265, { hips: [0, -0.1, 0.09], turn: -14, chest: -4, lean: 13, side: 0, apart: 0.36, fist: [-0.078, -0.273, 0.23], point: [-0.09, 0.57, 0.82] }],
      [0.33, { hips: [0.01, -0.12, 0.1], turn: -20, chest: -25, lean: 18, side: 0, apart: 0.36, fist: [-0.091, -0.367, 0.118], point: [0.54, 0, 0.84] }],
      [0.42, { hips: [0.01, -0.12, 0.09], turn: -22, chest: -35, lean: 19, side: 3, apart: 0.36, fist: [-0.11, -0.409, 0.068], point: [0.83, -0.24, 0.5] }],
      [0.54, { hips: [0.01, -0.11, 0.07], turn: -21, chest: -33, lean: 17, side: 3, apart: 0.36, fist: [-0.093, -0.404, 0.126], point: [0.95, 0.09, 0.29] }],
      [0.95, shouldered],
    ],
  },
  haftBack: {
    both: true, step: { foot: 'right', from: 0.06, to: 0.25 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.09, 0.02], turn: -20, chest: -34, lean: 12, side: 0, apart: 0.36, fist: [.04, -.38, .32], point: [.3, .9, .3] }],
      [0.11, { hips: [0.02, -0.08, 0], turn: -26, chest: -46, lean: 8, side: 2, apart: 0.36, fist: [0.033, -0.369, 0.406], point: [.5, .86, .05] }],
      [0.18, { hips: [0.01, -0.09, 0.04], turn: -8, chest: -30, lean: 10, side: 2, apart: 0.36, fist: [-0.092, -0.348, 0.28], point: [.5, .8, .35] }],
      [0.24, { hips: [0, -0.1, 0.08], turn: 8, chest: -4, lean: 12, side: 2, apart: 0.36, fist: [-0.152, -0.282, 0.217], point: [0.14, 0.4, 0.9] }],
      [0.305, { hips: [-0.01, -0.1, 0.08], turn: 16, chest: 20, lean: 12, side: 2, apart: 0.36, fist: [-0.058, -0.283, 0.265], point: [-0.68, 0.6, 0.42] }],
      [0.39, { hips: [-0.01, -0.1, 0.06], turn: 20, chest: 36, lean: 10, side: -2, apart: 0.36, fist: [-0.165, -0.334, 0.212], point: [-0.79, 0.62, -0.05] }],
      [0.5, { hips: [-0.01, -0.09, 0.05], turn: 19, chest: 36, lean: 10, side: -2, apart: 0.36, fist: [-0.128, -0.345, 0.177], point: [-0.68, 0.73, -0.07] }],
      [0.92, shouldered],
    ],
  },
  haftSweep: {
    both: true, step: { foot: 'left', from: 0.1, to: 0.3 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.09, -0.01], turn: 18, chest: 34, lean: 9, side: 0, apart: 0.36, fist: [-0.141, -0.442, 0.091], point: [-0.59, 0.81, 0.05] }],
      [0.15, { hips: [-0.03, -0.13, -0.04], turn: 32, chest: 60, lean: 9, side: -4, apart: 0.36, fist: [-0.266, -0.297, 0.19], point: [-0.55, 0.67, -0.5] }],
      [0.22, { hips: [-0.02, -0.15, 0.03], turn: 6, chest: 34, lean: 11, side: -4, apart: 0.36, fist: [-0.101, -0.322, 0.164], point: [-0.81, 0.55, 0.19] }],
      [0.29, { hips: [0, -0.16, 0.08], turn: -14, chest: -6, lean: 14, side: 0, apart: 0.36, fist: [0.016, -0.267, 0.241], point: [-0.39, 0.27, 0.88] }],
      [0.355, { hips: [0.01, -0.16, 0.08], turn: -22, chest: -30, lean: 14, side: 0, apart: 0.36, fist: [-0.1, -0.347, 0.202], point: [0.6, 0.4, 0.7] }],
      [0.45, { hips: [0.01, -0.14, 0.06], turn: -26, chest: -43, lean: 12, side: 3, apart: 0.36, fist: [-0.039, -0.364, 0.175], point: [0.86, 0.51, 0.08] }],
      [0.56, { hips: [0.01, -0.13, 0.05], turn: -24, chest: -40, lean: 12, side: 3, apart: 0.36, fist: [-0.051, -0.36, 0.194], point: [0.84, 0.54, 0.05] }],
      [1, shouldered],
    ],
  },
  haftCross: {
    both: true, step: { foot: 'left', from: 0.06, to: 0.26 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.05, 0], turn: -18, chest: -30, lean: 2, side: 0, apart: 0.36, fist: [-0.098, -0.388, 0.384], point: [0.47, 0.84, -0.29] }],
      [0.11, { hips: [0.01, -0.05, -0.01], turn: -22, chest: -40, lean: 1, side: 3, apart: 0.36, fist: [0.091, -0.289, 0.457], point: [0.37, 0.7, -0.61] }],
      [0.185, { hips: [0, -0.08, 0.04], turn: -4, chest: -26, lean: 7, side: 3, apart: 0.36, fist: [0.017, -0.322, 0.266], point: [0.51, 0.83, 0.23] }],
      [0.25, { hips: [-0.01, -0.11, 0.09], turn: 8, chest: -2, lean: 14, side: 0, apart: 0.36, fist: [-0.089, -0.264, 0.261], point: [0.07, 0.54, 0.84] }],
      [0.315, { hips: [-0.02, -0.13, 0.09], turn: 16, chest: 18, lean: 18, side: 0, apart: 0.36, fist: [-0.022, -0.382, 0.185], point: [-0.72, 0.21, 0.66] }],
      [0.41, { hips: [-0.02, -0.13, 0.07], turn: 20, chest: 32, lean: 18, side: -4, apart: 0.36, fist: [-0.017, -0.43, 0.241], point: [-0.89, 0.32, -0.31] }],
      [0.52, { hips: [-0.02, -0.12, 0.06], turn: 19, chest: 31, lean: 16, side: -4, apart: 0.36, fist: [-0.007, -0.422, 0.22], point: [-0.91, 0.33, -0.25] }],
      [0.95, shouldered],
    ],
  },
  haftSmash: {
    both: true, step: { foot: 'left', from: 0.16, to: 0.4 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.05, -0.02], turn: 14, chest: 26, lean: 3, side: 0, apart: 0.36, fist: [-0.292, -0.299, 0.278], point: [0, 0.99, -0.09] }],
      [0.2, { hips: [-0.01, -0.02, -0.06], turn: 14, chest: 26, lean: -8, side: -2, apart: 0.36, fist: [-0.344, 0.17, 0.354], point: [-0.03, 0.51, -0.86] }],
      [0.315, { hips: [-0.01, -0.05, 0.03], turn: 4, chest: 14, lean: 0, side: -2, apart: 0.36, fist: [-0.29, 0.006, 0.354], point: [0.06, 0.99, -0.16] }],
      [0.39, { hips: [0, -0.15, 0.11], turn: -6, chest: -4, lean: 18, side: 0, apart: 0.36, fist: [-0.069, -0.261, 0.256], point: [-0.05, 0.71, 0.7] }],
      [0.46, { hips: [0, -0.18, 0.12], turn: -8, chest: -10, lean: 28, side: 0, apart: 0.36, fist: [-0.083, -0.352, 0.13], point: [0.27, 0, 0.96] }],
      [0.57, { hips: [0, -0.2, 0.11], turn: -9, chest: -12, lean: 31, side: 0, apart: 0.36, fist: [-0.176, -0.42, 0.018], point: [0.51, -0.15, 0.85] }],
      [0.82, { hips: [0, -0.17, 0.08], turn: -6, chest: -6, lean: 25, side: 0, apart: 0.36, fist: [-0.172, -0.391, 0.122], point: [0.62, 0.28, 0.73] }],
      [1.3, shouldered],
    ],
  },
  haftLeap: {
    both: true, step: { foot: 'left', from: 0.2, to: 0.45 }, swing: [3, 5],
    moments: [
      [0, { hips: [-0.01, -0.1, -0.03], turn: 16, chest: 30, lean: 8, side: 0, apart: 0.36, fist: [-0.279, -0.458, 0.176], point: [-0.13, 0.98, 0.15] }],
      [0.17, { hips: [-0.01, -0.2, -0.05], turn: 20, chest: 40, lean: 14, side: -2, apart: 0.36, fist: [-0.302, -0.158, 0.283], point: [-0.34, 0.69, -0.64] }],
      [0.31, { hips: [-0.01, 0.03, 0.02], turn: 14, chest: 28, lean: -4, side: -2, air: 0.2, apart: 0.36, fist: [-0.279, 0.189, 0.348], point: [-0.03, 0.46, -0.89] }],
      [0.41, { hips: [-0.01, -0.02, 0.06], turn: 4, chest: 14, lean: 4, side: -2, air: 0.1, apart: 0.36, fist: [-0.302, -0.03, 0.322], point: [0.23, 0.98, -0.01] }],
      [0.475, { hips: [0, -0.18, 0.11], turn: -6, chest: -4, lean: 20, side: 0, apart: 0.36, fist: [-0.079, -0.276, 0.241], point: [-0.01, 0.7, 0.72] }],
      [0.54, { hips: [0, -0.25, 0.12], turn: -8, chest: -10, lean: 32, side: 0, apart: 0.36, fist: [-0.123, -0.35, 0.068], point: [0.19, -0.04, 0.98] }],
      [0.66, { hips: [0, -0.27, 0.1], turn: -9, chest: -12, lean: 34, side: 0, apart: 0.36, fist: [-0.114, -0.388, -0.008], point: [0.35, -0.31, 0.88] }],
      [0.92, { hips: [0, -0.21, 0.08], turn: -6, chest: -6, lean: 27, side: 0, apart: 0.36, fist: [-0.152, -0.404, 0.13], point: [0.39, 0.24, 0.89] }],
      [1.45, shouldered],
    ],
  },
  shaftBack: {
    both: true, step: { foot: 'right', from: 0.06, to: 0.25 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.09, 0.02], turn: -20, chest: -34, lean: 12, side: 0, apart: 0.42, fist: [0.179, -0.301, 0.306], point: [0.22, 0.85, 0.48] }],
      [0.11, { hips: [0.02, -0.08, 0], turn: -26, chest: -46, lean: 8, side: 2, apart: 0.42, fist: [.15, -.22, .46], point: [.42, .9, .1] }],
      [0.18, { hips: [0.01, -0.09, 0.04], turn: -8, chest: -30, lean: 10, side: 2, apart: 0.42, fist: [.12, -.3, .4], point: [.5, .8, .33] }],
      [0.24, { hips: [0, -0.1, 0.08], turn: 8, chest: -4, lean: 12, side: 2, apart: 0.42, fist: [0.285, -0.304, 0.146], point: [-0.24, 0.42, 0.87] }],
      [0.305, { hips: [-0.01, -0.1, 0.08], turn: 16, chest: 20, lean: 12, side: 2, apart: 0.42, fist: [0.268, -0.323, 0.21], point: [-0.67, 0.33, 0.67] }],
      [0.39, { hips: [-0.01, -0.1, 0.06], turn: 20, chest: 36, lean: 10, side: -2, apart: 0.42, fist: [0.218, -0.349, 0.24], point: [-0.81, 0.53, 0.24] }],
      [0.5, { hips: [-0.01, -0.09, 0.05], turn: 19, chest: 36, lean: 10, side: -2, apart: 0.42, fist: [0.22, -0.37, 0.302], point: [-0.88, 0.43, 0.18] }],
      [0.92, levelled],
    ],
  },
  shaftSweep,
  // A raider's own, clear of his longer thighs.
  staff: {
    ...shaftSweep,
    moments: shaftSweep.moments.map(([t, at]) => [t, t === 0.45 ? { ...at, fist: [0.07, -0.355, 0.42] } : t === 0.56 ? { ...at, fist: [0.23, -0.36, 0.3], point: [-0.45, 0.5, 0.74] } : at]),
  },
  shaftSmash: {
    both: true, step: { foot: 'left', from: 0.16, to: 0.4 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.05, -0.02], turn: 14, chest: 26, lean: 3, side: 0, apart: 0.42, fist: [-0.076, -0.462, 0.444], point: [-0.38, 0.89, -0.22] }],
      [0.2, { hips: [-0.01, -0.02, -0.06], turn: 14, chest: 26, lean: -8, side: -2, apart: 0.42, fist: [-0.359, 0.143, 0.521], point: [-0.11, 0.69, -0.72] }],
      [0.315, { hips: [-0.01, -0.05, 0.03], turn: 4, chest: 14, lean: 0, side: -2, apart: 0.42, fist: [-0.238, -0.044, 0.433], point: [-0.08, 0.95, -0.21] }],
      [0.39, { hips: [0, -0.15, 0.11], turn: -6, chest: -4, lean: 18, side: 0, apart: 0.42, fist: [0.077, -0.355, 0.215], point: [-0.45, 0.66, 0.6] }],
      [0.46, { hips: [0, -0.18, 0.12], turn: -8, chest: -10, lean: 28, side: 0, apart: 0.42, fist: [0.178, -0.339, 0.099], point: [-0.38, -0.03, 0.93] }],
      [0.57, { hips: [0, -0.2, 0.11], turn: -9, chest: -12, lean: 31, side: 0, apart: 0.42, fist: [0.28, -0.398, 0.04], point: [-0.3, -0.21, 0.93] }],
      [0.82, { hips: [0, -0.17, 0.08], turn: -6, chest: -6, lean: 25, side: 0, apart: 0.42, fist: [0.25, -0.361, 0.015], point: [-0.31, -0.02, 0.95] }],
      [1.3, levelled],
    ],
  },
  // Up from the knee with the whole body, to go through a guard.
  lowPike: {
    both: true,
    step: { foot: 'left', from: 0.16, to: 0.4 },
    moments: [
      [0, { ...levelled, fist: [0.26, -0.343, -0.038], point: [-0.18, 0.2, 0.96] }],
      [0.22, { hips: [0.03, -0.21, -0.11], turn: -48, chest: -68, lean: 10, side: 4, apart: 0.5, fist: [0.259, -0.362, -0.17], point: [-0.18, 0.1, 0.98], edge: [0, -0.99, 0.12] }],
      [0.33, { hips: [0.01, -0.22, 0.06], turn: -36, chest: -52, lean: 14, apart: 0.44, fist: [0.222, -0.339, 0.027], point: [-0.13, 0.11, 0.99], edge: [0, -0.99, 0.16] }],
      [0.41, { hips: [0, -0.22, 0.22], turn: -20, chest: -26, lean: 19, side: 0, apart: 0.32, fist: [0.123, -0.27, 0.278], point: [-0.13, 0.2, 0.97], edge: [0, -0.98, 0.2] }],
      [0.53, { hips: [0, -0.22, 0.22], turn: -19, chest: -24, lean: 20, apart: 0.31, fist: [0.123, -0.259, 0.286], point: [-0.12, 0.23, 0.97], edge: [0, -0.98, 0.21] }],
      [0.74, { hips: [0, -0.16, 0.09], turn: -28, chest: -40, lean: 14, apart: 0.42, fist: [0.209, -0.313, 0.044], point: [-0.09, 0.21, 0.97], edge: [0, -0.98, 0.2] }],
      [1.15, levelled],
    ],
  },
  // A spear thrown over the shoulder.
  cast: {
    step: { foot: 'left', from: 0.14, to: 0.42 },
    moments: [
      [0, { hips: [0.01, -0.07, -0.02], turn: -24, chest: -40, lean: 4, fist: [0.3, 0, 0.1], point: [-0.06, 0.3, 0.95], edge: [0, -0.95, 0.3] }],
      [0.26, { hips: [0.03, -0.09, -0.09], turn: -44, chest: -72, lean: -4, side: 4, fist: [0.4, 0.13, -0.2], point: [-0.12, 0.2, 0.97], edge: [0, -0.98, 0.2], free: [-0.08, 0.05, 0.46] }],
      [0.41, { hips: [0.01, -0.08, 0.05], turn: -14, chest: -38, lean: 4, fist: [0.31, 0.22, 0.08], point: [-0.05, 0.12, 0.99], edge: [0, -0.99, 0.12], free: [-0.2, -0.06, 0.34] }],
      [0.51, { hips: [0, -0.11, 0.14], turn: 10, chest: 14, lean: 16, side: 0, fist: [0.15, 0.18, 0.48], point: [0, 0.04, 1], edge: [0, -1, 0.04], free: [-0.28, -0.24, 0.1] }],
      [0.63, { hips: [0, -0.15, 0.16], turn: 20, chest: 34, lean: 25, fist: [-0.04, -0.18, 0.47], point: [-0.2, -0.45, 0.87], edge: [0, -0.88, -0.45], free: [-0.29, -0.31, 0] }],
      [0.8, { hips: [0, -0.15, 0.14], turn: 21, chest: 36, lean: 25, fist: [-0.09, -0.29, 0.37], point: [-0.3, -0.4, 0.86], edge: [0, -0.9, -0.4] }],
      [1.25, ready],
    ],
  },
} as const satisfies Record<string, Told>

export type StrokePose = keyof typeof told

/**
 * Everything a body needs at a moment. `lead` is 1 while the edge has to go
 * first; for the rest the weapon rolls as the hand likes it.
 */
export const channels = 25
const at = { hips: 0, turn: 3, chest: 4, lean: 5, side: 6, fist: 7, point: 10, edge: 13, free: 16, air: 19, apart: 20, lead: 21, arm: 22 } as const
export { at as channel }

const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
const unit = (a: number[]) => {
  const l = Math.hypot(...a) || 1
  return a.map((v) => v / l)
}
/** `v` with its part along the unit vector `n` taken out. */
const square = (v: number[], n: number[]) => {
  const d = dot(v, n)
  return unit(v.map((x, i) => x - d * n[i]!))
}

interface Track {
  times: number[]
  rows: number[][]
  slopes: number[][]
}

/** Slopes through each moment, so that the body never stops on the way. */
function slopes(times: number[], rows: number[][]) {
  return rows.map((row, i) => row.map((v, c) => {
    if (!i || i === rows.length - 1) return 0
    const h0 = times[i]! - times[i - 1]!, h1 = times[i + 1]! - times[i]!
    const s0 = (v - rows[i - 1]![c]!) / h0, s1 = (rows[i + 1]![c]! - v) / h1
    // Turning back, it rests there; going on, it does not overshoot.
    if (s0 * s1 <= 0) return 0
    const w = (2 * h1 + h0) / (3 * (h0 + h1))
    return (s0 * s1) / ((1 - w) * s0 + w * s1)
  }))
}

function build({ moments, swing }: Told): Track {
  const times = moments.map(([t]) => t)
  type Whole = Omit<Required<Moment>, 'arm'> & Pick<Moment, 'arm'>
  let last: Whole = ready
  const full = moments.map(([, m]) => (last = { ...last, ...m, edge: m.edge ?? [0, 0, 0], arm: m.arm }))
  const rows = full.map((m) => [
    ...m.hips, m.turn, m.chest, m.lean, m.side, ...m.fist, ...unit([...m.point]), ...m.edge, ...m.free, m.air, m.apart, 0, ...(m.arm ? [...m.arm, 1] : [0, 60, 0]),
  ])
  if (swing) {
    // In the swing the edge goes first; before and after, the weapon keeps
    // the roll it has there.
    const track = { times, rows, slopes: slopes(times, rows) }
    const tip = (t: number) => {
      const p = read(track, t, [])
      const d = unit(p.slice(at.point, at.point + 3))
      return d.map((v, i) => v * 0.7 + p[at.fist + i]!)
    }
    const [a, b] = swing
    const lead = (i: number) => {
      const [p, q] = [tip(times[i]! - 0.012), tip(times[i]! + 0.012)]
      return square(q.map((v, k) => v - p[k]!), rows[i]!.slice(at.point, at.point + 3))
    }
    const put = (i: number, e: number[]) => { for (let k = 0; k < 3; k++) rows[i]![at.edge + k] = e[k]! }
    for (let i = a; i <= b; i++) {
      put(i, lead(i))
      rows[i]![at.lead] = 1
    }
    const carry = (i: number, from: number) => {
      if (moments[i]![1].edge) return
      // Turned with the weapon from one moment to the other.
      const d0 = rows[from]!.slice(at.point, at.point + 3), d1 = rows[i]!.slice(at.point, at.point + 3)
      const e = rows[from]!.slice(at.edge, at.edge + 3)
      const n = [d0[1]! * d1[2]! - d0[2]! * d1[1]!, d0[2]! * d1[0]! - d0[0]! * d1[2]!, d0[0]! * d1[1]! - d0[1]! * d1[0]!]
      const c = dot(d0, d1), k = dot(n, e) / (1 + c)
      const ne = [n[1]! * e[2]! - n[2]! * e[1]!, n[2]! * e[0]! - n[0]! * e[2]!, n[0]! * e[1]! - n[1]! * e[0]!]
      put(i, square(e.map((v, j) => v * c + ne[j]! + n[j]! * k), d1))
    }
    for (let i = a - 1; i >= 0; i--) carry(i, i + 1)
    for (let i = b + 1; i < rows.length; i++) carry(i, i - 1)
  }
  return { times, rows, slopes: slopes(times, rows) }
}

function read({ times, rows, slopes }: Track, t: number, out: number[]) {
  const n = times.length
  let i = 1
  while (i < n - 1 && t > times[i]!) i++
  const h = times[i]! - times[i - 1]!
  const u = Math.min(1, Math.max(0, (t - times[i - 1]!) / h))
  const uu = u * u, uuu = uu * u
  const a = 2 * uuu - 3 * uu + 1, b = (uuu - 2 * uu + u) * h, c = 3 * uu - 2 * uuu, d = (uuu - uu) * h
  for (let k = 0; k < rows[0]!.length; k++)
    out[k] = a * rows[i - 1]![k]! + b * slopes[i - 1]![k]! + c * rows[i]![k]! + d * slopes[i]![k]!
  return out
}

const tracks = Object.fromEntries(Object.entries(told).map(([id, t]) => [id, build(t)])) as Record<StrokePose, Track>

/** The body at `t` seconds into a stroke, written to `out`. */
export function strokePose(id: StrokePose, t: number, out: number[]) {
  const track = tracks[id]
  return read(track, (told[id] as Told).rest ? t % track.times.at(-1)! : t, out)
}

/** A stance to stand in, not a movement. */
export const rests = (id: StrokePose) => !!(told[id] as Told).rest

/** How a weapon is held: in one hand, or in both by a long haft or a spear. */
export type Grip = 'one' | 'haft' | 'shaft'
const both: Record<Exclude<Grip, 'one'>, Partial<Record<StrokePose, StrokePose>>> = {
  haft: { hew: 'haftHew', backhand: 'haftBack', sweep: 'haftSweep', cross: 'haftCross', smash: 'haftSmash', leap: 'haftLeap', doubled: 'haftDoubled', rocked: 'haftRocked', reeled: 'haftReeled' },
  shaft: { backhand: 'shaftBack', sweep: 'shaftSweep', smash: 'shaftSmash', doubled: 'shaftDoubled', rocked: 'shaftRocked', reeled: 'shaftReeled' },
}
/** The same stroke as told for that grip. */
export const inGrip = (id: StrokePose, grip: Grip): StrokePose => (grip !== 'one' && both[grip][id]) || id

/** How far the shield goes ahead of its place, in metres, so long into a shove. */
export function driven(t: number) {
  const u = (from: number, to: number) => {
    const s = Math.min(1, Math.max(0, (t - from) / (to - from)))
    return s * s * (3 - 2 * s)
  }
  return -0.05 * u(0, 0.13) + 0.23 * u(0.15, 0.28) - 0.18 * u(0.4, 0.75)
}

/** The step that goes with a stroke. */
export const footing = (id: StrokePose): Footing | undefined => (told[id] as Told).step
