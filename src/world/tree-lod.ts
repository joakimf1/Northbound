// Which detail levels draw a tree, and how much of each. Inside a band
// around each switch distance both levels draw with complementary dither,
// so a tree dissolves from one shape into the other instead of popping.
//
// Each level gets a coverage code for the shader (see forest.ts):
//   0..1  keep fragments whose dither value is below the code
//   2..3  keep fragments whose dither value is at least (code − 2)
// A level that does not draw gets undefined.

export const farSwitch = 76
export const band = 4
/** Trees beyond this are not drawn; the horizon level fades over `band` × 2. */
export const cutoff = 114

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export interface TreeLevels {
  near?: number
  far?: number
  horizon?: number
}

/** Coverage codes at distance `d`, with the near/far switch at `range`. */
export function treeLevels(d: number, range: number): TreeLevels {
  const a = smooth(range - band, range + band, d) // 0 near … 1 far
  const b = smooth(farSwitch - band, farSwitch + band, d) // 0 far … 1 horizon
  const out: TreeLevels = {}
  if (a < 1) out.near = 1 - a
  if (a > 0 && b < 1) out.far = a < 1 ? 2 + (1 - a) : 1 - b
  const fadeOut = 1 - smooth(cutoff - 2 * band, cutoff, d)
  if (b > 0 && fadeOut > 0) out.horizon = 2 + (1 - b * fadeOut)
  return out
}

/** The share of fragments a code keeps, for tests. */
export function share(code: number | undefined) {
  if (code === undefined) return 0
  return code >= 2 ? 1 - (code - 2) : code
}
