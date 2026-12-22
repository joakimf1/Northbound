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
const ready: Required<Moment> = {
  hips: [0, -0.07, 0], turn: -10, chest: -20, lean: 9, side: 0,
  fist: [0.24, -0.29, 0.27], point: [-0.12, 0.74, 0.66], edge: [0.05, -0.66, 0.75],
  free: [-0.16, -0.2, 0.33], air: 0, apart: 0.34,
}
/** The same with a spear in both hands, its point toward the opponent. */
const levelled: Moment = {
  hips: [0.01, -0.09, -0.02], turn: -30, chest: -48, lean: 7, side: 0, air: 0, apart: 0.42,
  fist: [0.25, -0.3, 0], point: [-0.16, 0.24, 0.95], edge: [0, -0.97, 0.24],
}

/** A dane axe in both hands, its head up in front. */
const shouldered: Moment = {
  hips: [0, -0.08, 0], turn: -6, chest: -10, lean: 8, side: 0, air: 0, apart: 0.36,
  fist: [0.17, -0.42, 0.17], point: [-0.4, 0.66, 0.64], edge: [-0.1, -0.68, 0.72],
}
/** A breath: a little down and up again. */
const breath = (at: Moment, [x, y, z] = at.fist!): Told['moments'] => [
  [0, at],
  [1.5, { ...at, hips: [at.hips![0] + 0.006, at.hips![1] - 0.011, at.hips![2] + 0.004], lean: at.lean! + 1.6, chest: at.chest! - 1.5, fist: [x, y - 0.012, z + 0.006] }],
  [3, at],
]

const told = {
  // Standing with a weapon out.
  stand: { rest: true, moments: breath(ready) },
  standHaft: { rest: true, both: true, moments: breath(shouldered) },
  standPike: { rest: true, both: true, moments: breath(levelled) },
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
  // Down across the front, from over the right shoulder past the left knee.
  hew: {
    step: { foot: 'right', from: 0.08, to: 0.28 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.05, -0.02], turn: -18, chest: -36, lean: 5, fist: [0.31, -0.02, 0.12], point: [0.14, 0.93, 0.05] }],
      [0.13, { hips: [0.02, -0.05, -0.04], turn: -26, chest: -54, lean: 2, side: 3, fist: [0.34, 0.14, 0], point: [0.24, 0.66, -0.7], free: [-0.12, -0.1, 0.4] }],
      [0.2, { hips: [0.02, -0.07, 0.03], turn: -4, chest: -32, lean: 7, fist: [0.31, 0.13, 0.16], point: [0.42, 0.78, -0.3], free: [-0.18, -0.14, 0.32] }],
      [0.265, { hips: [0, -0.1, 0.09], turn: 14, chest: 4, lean: 13, side: 0, fist: [0.1, -0.03, 0.49], point: [0.08, 0.3, 0.95], free: [-0.25, -0.24, 0.16] }],
      [0.33, { hips: [-0.01, -0.12, 0.1], turn: 20, chest: 25, lean: 18, fist: [-0.13, -0.27, 0.41], point: [-0.5, -0.3, 0.8] }],
      [0.42, { hips: [-0.01, -0.12, 0.09], turn: 22, chest: 35, lean: 19, side: -3, fist: [-0.24, -0.37, 0.24], point: [-0.84, -0.42, 0.3], free: [-0.27, -0.27, 0.06] }],
      [0.54, { hips: [-0.01, -0.11, 0.07], turn: 21, chest: 33, lean: 17, fist: [-0.23, -0.36, 0.23], point: [-0.82, -0.32, 0.36] }],
      [0.95, ready],
    ],
  },
  // Back from the left at the height of the chest.
  backhand: {
    step: { foot: 'left', from: 0.06, to: 0.25 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.09, 0.02], turn: 20, chest: 34, lean: 12, fist: [-0.22, -0.28, 0.24], point: [-0.86, 0.1, 0.2], free: [-0.27, -0.28, 0.05] }],
      [0.11, { hips: [-0.02, -0.08, 0], turn: 26, chest: 46, lean: 8, side: -2, fist: [-0.22, -0.09, 0.22], point: [-0.84, 0.38, -0.35] }],
      [0.18, { hips: [-0.01, -0.09, 0.04], turn: 8, chest: 30, lean: 10, fist: [-0.13, -0.09, 0.35], point: [-0.9, 0.24, 0.2] }],
      [0.24, { hips: [0, -0.1, 0.08], turn: -8, chest: 4, lean: 12, fist: [0.1, -0.1, 0.5], point: [-0.12, 0.12, 1], free: [-0.26, -0.24, 0.14] }],
      [0.305, { hips: [0.01, -0.1, 0.08], turn: -16, chest: -20, lean: 12, fist: [0.34, -0.12, 0.38], point: [0.78, 0.06, 0.6], free: [-0.22, -0.2, 0.26] }],
      [0.39, { hips: [0.01, -0.1, 0.06], turn: -20, chest: -36, lean: 10, side: 2, fist: [0.45, -0.1, 0.17], point: [0.97, 0.14, 0.02], free: [-0.18, -0.18, 0.32] }],
      [0.5, { hips: [0.01, -0.09, 0.05], turn: -19, chest: -36, lean: 10, fist: [0.43, -0.12, 0.17], point: [0.9, 0.28, 0.1] }],
      [0.92, ready],
    ],
  },
  // Level from the right, low in the knees.
  sweep: {
    step: { foot: 'right', from: 0.1, to: 0.3 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.09, -0.01], turn: -18, chest: -34, lean: 9, fist: [0.36, -0.16, 0.14], point: [0.55, 0.72, 0.2] }],
      [0.15, { hips: [0.03, -0.13, -0.04], turn: -32, chest: -60, lean: 9, side: 4, fist: [0.42, -0.08, -0.05], point: [0.66, 0.3, -0.68], free: [-0.1, -0.14, 0.4] }],
      [0.22, { hips: [0.02, -0.15, 0.03], turn: -6, chest: -34, lean: 11, fist: [0.41, -0.12, 0.17], point: [0.95, 0.16, 0], free: [-0.18, -0.18, 0.3] }],
      [0.29, { hips: [0, -0.16, 0.08], turn: 14, chest: 6, lean: 14, side: 0, fist: [0.13, -0.17, 0.5], point: [0.22, 0.04, 0.97], free: [-0.26, -0.25, 0.14] }],
      [0.355, { hips: [-0.01, -0.16, 0.08], turn: 22, chest: 30, lean: 14, fist: [-0.14, -0.18, 0.42], point: [-0.76, 0, 0.62] }],
      [0.45, { hips: [-0.01, -0.14, 0.06], turn: 26, chest: 43, lean: 12, side: -3, fist: [-0.26, -0.15, 0.22], point: [-0.98, 0.08, 0.02], free: [-0.27, -0.28, 0.05] }],
      [0.56, { hips: [-0.01, -0.13, 0.05], turn: 24, chest: 40, lean: 12, fist: [-0.25, -0.18, 0.23], point: [-0.92, 0.2, 0.14] }],
      [1, ready],
    ],
  },
  // Up from beside the right knee and out over the left shoulder.
  riser: {
    step: { foot: 'left', from: 0.1, to: 0.28 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.02, -0.12, -0.01], turn: -16, chest: -30, lean: 15, fist: [0.31, -0.42, 0.14], point: [0.5, -0.4, 0.4], edge: [0.1, -0.7, 0.6] }],
      [0.14, { hips: [0.03, -0.17, -0.03], turn: -26, chest: -46, lean: 18, side: 5, fist: [0.31, -0.49, 0.02], point: [0.46, -0.66, -0.55], free: [-0.14, -0.18, 0.38] }],
      [0.21, { hips: [0.02, -0.16, 0.04], turn: -4, chest: -28, lean: 16, fist: [0.27, -0.46, 0.22], point: [0.36, -0.82, 0.36], free: [-0.2, -0.22, 0.28] }],
      [0.275, { hips: [0, -0.1, 0.09], turn: 12, chest: 4, lean: 9, side: 0, fist: [0.09, -0.2, 0.5], point: [0.02, 0.08, 1], free: [-0.27, -0.28, 0.12] }],
      [0.34, { hips: [-0.01, -0.05, 0.09], turn: 18, chest: 20, lean: 2, fist: [-0.06, 0.08, 0.44], point: [-0.3, 0.86, 0.38] }],
      [0.43, { hips: [-0.01, -0.04, 0.07], turn: 20, chest: 30, lean: -2, side: -4, fist: [-0.13, 0.2, 0.27], point: [-0.5, 0.82, -0.2], free: [-0.29, -0.32, 0.02] }],
      [0.54, { hips: [-0.01, -0.05, 0.05], turn: 18, chest: 28, lean: 1, fist: [-0.12, 0.15, 0.27], point: [-0.5, 0.85, -0.1] }],
      [0.98, ready],
    ],
  },
  // Down the other way, from the left shoulder past the right knee.
  cross: {
    step: { foot: 'right', from: 0.06, to: 0.26 }, swing: [2, 4],
    moments: [
      [0, { hips: [-0.01, -0.05, 0], turn: 18, chest: 30, lean: 2, fist: [-0.13, 0.13, 0.26], point: [-0.5, 0.85, -0.1], free: [-0.28, -0.3, 0.04] }],
      [0.11, { hips: [-0.01, -0.05, -0.01], turn: 22, chest: 40, lean: 1, side: -3, fist: [-0.14, 0.17, 0.2], point: [-0.46, 0.7, -0.52] }],
      [0.185, { hips: [0, -0.08, 0.04], turn: 4, chest: 26, lean: 7, fist: [-0.07, 0.13, 0.32], point: [-0.5, 0.85, 0.12] }],
      [0.25, { hips: [0.01, -0.11, 0.09], turn: -8, chest: 2, lean: 14, side: 0, fist: [0.09, -0.05, 0.49], point: [-0.1, 0.28, 0.95], free: [-0.27, -0.26, 0.1] }],
      [0.315, { hips: [0.02, -0.13, 0.09], turn: -16, chest: -18, lean: 18, fist: [0.27, -0.28, 0.38], point: [0.46, -0.34, 0.8], free: [-0.23, -0.22, 0.22] }],
      [0.41, { hips: [0.02, -0.13, 0.07], turn: -20, chest: -32, lean: 18, side: 4, fist: [0.35, -0.41, 0.18], point: [0.74, -0.58, 0.2], free: [-0.18, -0.18, 0.32] }],
      [0.52, { hips: [0.02, -0.12, 0.06], turn: -19, chest: -31, lean: 16, fist: [0.34, -0.4, 0.18], point: [0.72, -0.48, 0.3] }],
      [0.95, ready],
    ],
  },
  // Straight down from over the head, all the weight behind it.
  smash: {
    step: { foot: 'right', from: 0.16, to: 0.4 }, swing: [2, 4],
    moments: [
      [0, { hips: [0.01, -0.05, -0.02], turn: -14, chest: -26, lean: 3, fist: [0.27, 0.05, 0.18], point: [0.05, 0.98, -0.1] }],
      [0.2, { hips: [0.01, -0.02, -0.06], turn: -14, chest: -26, lean: -8, side: 2, fist: [0.17, 0.33, 0.06], point: [0.06, 0.42, -0.9], free: [-0.14, 0.02, 0.38] }],
      [0.315, { hips: [0.01, -0.05, 0.03], turn: -4, chest: -14, lean: 0, fist: [0.14, 0.33, 0.2], point: [0.05, 0.93, -0.36], free: [-0.18, -0.04, 0.34] }],
      [0.39, { hips: [0, -0.15, 0.11], turn: 6, chest: 4, lean: 18, side: 0, fist: [0.06, 0.02, 0.5], point: [0, 0.34, 0.94], free: [-0.24, -0.22, 0.18] }],
      [0.46, { hips: [0, -0.22, 0.12], turn: 8, chest: 10, lean: 28, fist: [0.01, -0.3, 0.43], point: [-0.03, -0.42, 0.9] }],
      [0.57, { hips: [0, -0.25, 0.11], turn: 9, chest: 12, lean: 31, fist: [-0.01, -0.39, 0.36], point: [-0.06, -0.58, 0.8], free: [-0.27, -0.27, 0.1] }],
      [0.82, { hips: [0, -0.21, 0.08], turn: 6, chest: 6, lean: 25, fist: [0.02, -0.37, 0.34], point: [-0.05, -0.36, 0.92] }],
      [1.3, ready],
    ],
  },
  // A jump into the same blow, landing deep in the knees.
  leap: {
    step: { foot: 'right', from: 0.2, to: 0.45 }, swing: [3, 5],
    moments: [
      [0, { hips: [0.01, -0.1, -0.03], turn: -16, chest: -30, lean: 8, fist: [0.3, -0.1, 0.16], point: [0.1, 0.95, 0] }],
      [0.17, { hips: [0.01, -0.2, -0.05], turn: -20, chest: -40, lean: 14, side: 2, fist: [0.31, 0.12, 0.02], point: [0.16, 0.72, -0.68], free: [-0.16, -0.12, 0.38] }],
      [0.31, { hips: [0.01, 0.03, 0.02], turn: -14, chest: -28, lean: -4, air: 0.2, fist: [0.18, 0.34, 0.06], point: [0.06, 0.4, -0.91], free: [-0.16, 0.1, 0.36] }],
      [0.41, { hips: [0.01, -0.02, 0.06], turn: -4, chest: -14, lean: 4, air: 0.1, fist: [0.14, 0.32, 0.22], point: [0.05, 0.94, -0.33], free: [-0.18, -0.02, 0.34] }],
      [0.475, { hips: [0, -0.18, 0.11], turn: 6, chest: 4, lean: 20, side: 0, air: 0, fist: [0.06, 0, 0.5], point: [0, 0.32, 0.95], free: [-0.25, -0.22, 0.16] }],
      [0.54, { hips: [0, -0.3, 0.12], turn: 8, chest: 10, lean: 32, air: 0, fist: [0.01, -0.31, 0.43], point: [-0.03, -0.42, 0.9] }],
      [0.66, { hips: [0, -0.33, 0.1], turn: 9, chest: 12, lean: 34, air: 0, fist: [-0.01, -0.38, 0.36], point: [-0.06, -0.5, 0.86], free: [-0.27, -0.27, 0.08] }],
      [0.92, { hips: [0, -0.26, 0.08], turn: 6, chest: 6, lean: 27, air: 0, fist: [0.02, -0.36, 0.34], point: [-0.05, -0.3, 0.94] }],
      [1.45, ready],
    ],
  },
  // The point straight ahead from the hip, with the shoulder behind it.
  thrust: {
    step: { foot: 'right', from: 0.12, to: 0.3 },
    moments: [
      [0, { hips: [0, -0.08, -0.02], turn: -18, chest: -32, lean: 7, fist: [0.27, -0.27, 0.14], point: [-0.04, 0.26, 0.96], edge: [0, -0.96, 0.26] }],
      [0.15, { hips: [0.01, -0.1, -0.06], turn: -28, chest: -50, lean: 5, side: 2, fist: [0.28, -0.25, 0], point: [-0.06, 0.08, 1], edge: [0, -1, 0.08], free: [-0.1, -0.12, 0.42] }],
      [0.24, { hips: [0, -0.12, 0.06], turn: -2, chest: -20, lean: 11, fist: [0.18, -0.17, 0.32], point: [-0.02, 0.05, 1], edge: [0, -1, 0.05], free: [-0.2, -0.18, 0.28] }],
      [0.31, { hips: [0, -0.15, 0.15], turn: 18, chest: 28, lean: 17, side: 0, fist: [0.05, -0.09, 0.6], point: [0, 0, 1], edge: [0, -1, 0], free: [-0.27, -0.28, 0.02] }],
      [0.4, { hips: [0, -0.15, 0.15], turn: 19, chest: 31, lean: 18, fist: [0.05, -0.09, 0.61], point: [0, 0.01, 1], edge: [0, -1, 0.01], free: [-0.28, -0.3, -0.02] }],
      [0.54, { hips: [0, -0.12, 0.07], turn: 4, chest: 2, lean: 13, fist: [0.16, -0.19, 0.36], point: [-0.03, 0.2, 0.97], edge: [0, -0.97, 0.2], free: [-0.22, -0.24, 0.18] }],
      [0.92, ready],
    ],
  },
  // The same from beside the ear, over a shield.
  highThrust: {
    step: { foot: 'left', from: 0.12, to: 0.3 },
    moments: [
      [0, { hips: [0, -0.07, -0.02], turn: -18, chest: -34, lean: 5, fist: [0.3, -0.1, 0.12], point: [-0.05, 0.2, 0.97], edge: [0, -0.97, 0.2] }],
      [0.16, { hips: [0.01, -0.05, -0.06], turn: -26, chest: -52, lean: 1, side: 3, fist: [0.33, 0.06, 0], point: [-0.08, 0.02, 1], edge: [0.1, -1, 0.02], free: [-0.12, -0.06, 0.42] }],
      [0.25, { hips: [0, -0.07, 0.05], turn: -4, chest: -22, lean: 9, fist: [0.22, 0.09, 0.32], point: [-0.04, -0.06, 1], edge: [0.06, -1, -0.06], free: [-0.2, -0.16, 0.28] }],
      [0.32, { hips: [0, -0.1, 0.13], turn: 14, chest: 26, lean: 16, side: 0, fist: [0.08, 0.05, 0.59], point: [-0.02, -0.12, 0.99], edge: [0, -0.99, -0.12], free: [-0.27, -0.28, 0.02] }],
      [0.41, { hips: [0, -0.1, 0.13], turn: 15, chest: 28, lean: 17, fist: [0.08, 0.04, 0.6], point: [-0.02, -0.13, 0.99], edge: [0, -0.99, -0.13], free: [-0.28, -0.3, -0.02] }],
      [0.55, { hips: [0, -0.09, 0.06], turn: 2, chest: 0, lean: 11, fist: [0.2, -0.08, 0.34], point: [-0.05, 0.14, 0.98], edge: [0, -0.98, 0.14], free: [-0.22, -0.24, 0.18] }],
      [0.95, ready],
    ],
  },
  // Up from the knee with the whole body, to go through a guard.
  lowThrust: {
    step: { foot: 'right', from: 0.18, to: 0.4 },
    moments: [
      [0, { hips: [0, -0.1, -0.03], turn: -18, chest: -34, lean: 11, fist: [0.28, -0.36, 0.12], point: [-0.04, 0.2, 0.97], edge: [0, -0.97, 0.2] }],
      [0.21, { hips: [0.02, -0.19, -0.09], turn: -30, chest: -56, lean: 12, side: 4, fist: [0.29, -0.4, -0.02], point: [-0.06, 0.12, 0.99], edge: [0, -0.99, 0.12], free: [-0.1, -0.16, 0.42] }],
      [0.32, { hips: [0, -0.2, 0.06], turn: -4, chest: -24, lean: 16, fist: [0.2, -0.34, 0.32], point: [-0.02, 0.14, 0.99], edge: [0, -0.99, 0.14], free: [-0.2, -0.2, 0.26] }],
      [0.4, { hips: [0, -0.2, 0.2], turn: 22, chest: 34, lean: 20, side: 0, fist: [0.05, -0.17, 0.6], point: [0, 0.16, 0.99], edge: [0, -0.99, 0.16], free: [-0.28, -0.32, -0.04] }],
      [0.52, { hips: [0, -0.2, 0.2], turn: 23, chest: 36, lean: 21, fist: [0.05, -0.16, 0.61], point: [0, 0.17, 0.98], edge: [0, -0.98, 0.17], free: [-0.28, -0.33, -0.06] }],
      [0.72, { hips: [0, -0.15, 0.1], turn: 6, chest: 4, lean: 15, fist: [0.17, -0.25, 0.35], point: [-0.03, 0.26, 0.96], edge: [0, -0.96, 0.26], free: [-0.22, -0.26, 0.16] }],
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
      [0.15, { hips: [0.02, -0.12, -0.08], turn: -42, chest: -62, lean: 3, side: 2, apart: 0.5, fist: [0.27, -0.26, -0.15], point: [-0.2, 0.08, 0.97], edge: [0, -1, 0.08] }],
      [0.24, { hips: [0.01, -0.14, 0.05], turn: -34, chest: -52, lean: 8, apart: 0.44, fist: [0.22, -0.25, 0.04], point: [-0.14, 0.05, 0.99], edge: [0, -1, 0.05] }],
      [0.31, { hips: [0, -0.17, 0.17], turn: -24, chest: -32, lean: 15, side: 0, apart: 0.33, fist: [0.13, -0.22, 0.26], point: [-0.08, 0.02, 1], edge: [0, -1, 0.02] }],
      [0.4, { hips: [0, -0.17, 0.17], turn: -23, chest: -30, lean: 16, apart: 0.32, fist: [0.12, -0.22, 0.27], point: [-0.07, 0.03, 1], edge: [0, -1, 0.03] }],
      [0.56, { hips: [0, -0.13, 0.06], turn: -30, chest: -44, lean: 11, apart: 0.42, fist: [0.21, -0.27, 0.04], point: [-0.14, 0.12, 0.98], edge: [0, -0.99, 0.12] }],
      [0.92, levelled],
    ],
  },
  // From beside the ear, slanting down past the cheek.
  highPike: {
    both: true,
    step: { foot: 'left', from: 0.13, to: 0.32 },
    moments: [
      [0, { ...levelled, fist: [0.33, -0.2, 0.06], point: [-0.16, 0.18, 0.97] }],
      [0.17, { hips: [0.03, -0.09, -0.09], turn: -48, chest: -70, lean: 0, side: 3, apart: 0.46, fist: [0.41, 0.13, -0.08], point: [-0.22, -0.09, 0.97], edge: [0, -1, -0.09] }],
      [0.26, { hips: [0.02, -0.11, 0.04], turn: -40, chest: -58, lean: 6, apart: 0.45, fist: [0.33, 0.13, 0.02], point: [-0.18, -0.14, 0.97], edge: [0, -0.99, -0.14] }],
      [0.33, { hips: [0, -0.15, 0.16], turn: -30, chest: -40, lean: 14, side: 0, apart: 0.36, fist: [0.25, 0.09, 0.24], point: [-0.14, -0.2, 0.97], edge: [0, -0.98, -0.2] }],
      [0.42, { hips: [0, -0.15, 0.16], turn: -29, chest: -38, lean: 15, apart: 0.35, fist: [0.24, 0.08, 0.25], point: [-0.13, -0.21, 0.97], edge: [0, -0.98, -0.21] }],
      [0.58, { hips: [0, -0.12, 0.06], turn: -32, chest: -46, lean: 10, apart: 0.42, fist: [0.27, -0.12, 0.05], point: [-0.15, 0, 0.99], edge: [0, -1, 0] }],
      [0.96, levelled],
    ],
  },
  // Up from the knee with the whole body, to go through a guard.
  lowPike: {
    both: true,
    step: { foot: 'left', from: 0.16, to: 0.4 },
    moments: [
      [0, { ...levelled, fist: [0.26, -0.34, -0.03], point: [-0.16, 0.18, 0.97] }],
      [0.22, { hips: [0.03, -0.21, -0.11], turn: -48, chest: -68, lean: 10, side: 4, apart: 0.5, fist: [0.27, -0.36, -0.17], point: [-0.22, 0.12, 0.97], edge: [0, -0.99, 0.12] }],
      [0.33, { hips: [0.01, -0.22, 0.06], turn: -36, chest: -52, lean: 14, apart: 0.44, fist: [0.22, -0.34, 0.03], point: [-0.13, 0.16, 0.98], edge: [0, -0.99, 0.16] }],
      [0.41, { hips: [0, -0.22, 0.22], turn: -20, chest: -26, lean: 19, side: 0, apart: 0.32, fist: [0.12, -0.27, 0.28], point: [-0.07, 0.2, 0.98], edge: [0, -0.98, 0.2] }],
      [0.53, { hips: [0, -0.22, 0.22], turn: -19, chest: -24, lean: 20, apart: 0.31, fist: [0.11, -0.26, 0.29], point: [-0.06, 0.21, 0.98], edge: [0, -0.98, 0.21] }],
      [0.74, { hips: [0, -0.16, 0.09], turn: -28, chest: -40, lean: 14, apart: 0.42, fist: [0.2, -0.31, 0.04], point: [-0.13, 0.2, 0.97], edge: [0, -0.98, 0.2] }],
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
export const channels = 24
const at = { hips: 0, turn: 3, chest: 4, lean: 5, side: 6, fist: 7, point: 10, edge: 13, free: 16, air: 19, apart: 20, lead: 21 } as const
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
  let last: Required<Moment> = ready
  const full = moments.map(([, m]) => (last = { ...last, ...m, edge: m.edge ?? [0, 0, 0] }))
  const rows = full.map((m) => [
    ...m.hips, m.turn, m.chest, m.lean, m.side, ...m.fist, ...unit([...m.point]), ...m.edge, ...m.free, m.air, m.apart, 0, 0, 0,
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
export function strokePose(id: StrokePose, t: number, out: number[], mirrored = false) {
  const track = tracks[id]
  read(track, (told[id] as Told).rest ? t % track.times.at(-1)! : t, out)
  if (mirrored) for (const c of [at.hips, at.turn, at.chest, at.side, at.fist, at.point, at.edge, at.free]) out[c] = -out[c]!
  return out
}

/** True where the left hand is told in front on the haft. */
export const forBoth = (id: StrokePose) => !!(told[id] as Told).both

/** The step that goes with a stroke. */
export function footing(id: StrokePose, mirrored = false): Footing | undefined {
  const { step } = told[id] as Told
  if (!step) return
  const { foot, from, to } = step
  return { from, to, foot: mirrored ? (foot === 'right' ? 'left' : 'right') : foot }
}
