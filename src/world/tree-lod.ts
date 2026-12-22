// Which detail levels draw a tree, and how much of each. Inside a band
// around each switch distance both levels draw with complementary dither,
// so a tree dissolves from one shape into the other instead of popping.
//
// Each modelled level gets a coverage code for the shader (see grove.ts):
//   0..1  keep fragments whose dither value is below the code
//   2..3  keep fragments whose dither value is at least (code − 2)
// A level that does not draw gets undefined.

/** Past this a tree is a card (tree-cards.ts), out to the horizon. */
export const farSwitch = 76
export const band = 4
/** Trees beyond this have no modelled level left. */
export const cutoff = farSwitch + band

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** How far the full crowns reach when trees are modelled out to `range`;
 * from there on a third of the triangles looks the same. */
export const closeRange = (range: number) => Math.max(12, range * 0.42)

export interface TreeLevels {
  near?: number
  far?: number
}

/** The share of a tree that its card draws; tree-cards.ts has the same curve. */
export const cardShare = (d: number) => smooth(farSwitch - band, cutoff, d)

/** Coverage codes at distance `d`, with the near/far switch at `range`. */
export function treeLevels(d: number, range: number): TreeLevels {
  const a = smooth(range - band, range + band, d) // 0 near … 1 far
  const b = cardShare(d) // 0 far … 1 card
  const out: TreeLevels = {}
  if (a < 1) out.near = 1 - a
  if (a > 0 && b < 1) out.far = a < 1 ? 2 + (1 - a) : 1 - b
  return out
}

/** The share of fragments a code keeps, for tests. */
export function share(code: number | undefined) {
  if (code === undefined) return 0
  return code >= 2 ? 1 - (code - 2) : code
}
