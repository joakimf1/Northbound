// The three landings, built with joinery.ts: uneven planks on stringers and
// crossheads, over piles that are green below the tide line.
import { Color, Vector3 } from 'three'
import { palette, type Joinery } from './joinery.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const weathered = 0x7b6a56, pile = 0x57402e, weed = 0x33361f, rope = 0xa98a5c

export interface Jetty {
  /** Middle of the deck, its width, and its ends in the water and ashore. */
  x: number
  width: number
  south: number
  north: number
  /** Top of the planks. */
  top: number
  /** Pairs of piles stand at these places along the deck. */
  piles: readonly number[]
  /** From the middle to a pile, and how far piles rise over the deck. */
  spread: number
  rise: number
  roped?: boolean
}

export function jetty(j: Joinery, { x, width, south, north, top, piles, spread, rise, roped }: Jetty, bed: (x: number, z: number) => number) {
  const length = north - south, count = Math.ceil(length / 0.3), step = length / count, thick = 0.075
  for (let i = 0; i < count; i++) {
    const z = south + (i + 0.5) * step, tilt = (j.rng() - 0.5) * 0.02, shift = (j.rng() - 0.5) * 0.07
    const long = width / 2 + 0.03 * j.rng(), y = top - thick / 2 - 0.006 * j.rng()
    const c = j.tone(j.rng() < 0.12 ? 0x9a7f5c : weathered, 0.2)
    // The ends are splintered and dark with wet.
    j.piece('wood', v(x - long + shift, y, z - tilt), v(x + long + shift, y, z + tilt), v(0, 0, 1), v(0, 1, 0), [step / 2 - 0.006 - 0.004 * j.rng(), thick / 2], c, { rough: 0.004 })
    // Trenails over the stringers.
    if (!j.plain) for (const s of [-1, 1]) j.board(x + s * (spread - 0.14), top + 0.001, z + tilt * s, 0.03, 0.012, 0.03, 0x3b2c20, 'plain', 0)
  }
  for (const s of [-1, 0, 1])
    j.log(v(x + s * (spread - 0.14), top - thick - 0.09, south + 0.08), v(x + s * (spread - 0.14), top - thick - 0.09, north - 0.05), 0.09, j.tone(palette.dark), { sides: 8, joints: 6 })
  for (const z of piles) {
    const under = top - thick - 0.27
    j.log(v(x - spread - 0.28, under, z + 0.17), v(x + spread + 0.28, under, z + 0.17), 0.1, j.tone(palette.dark), { sides: 8, joints: 2 })
    for (const s of [-1, 1]) {
      const px = x + s * spread, foot = Math.min(bed(px, z), 0) - 0.4, tide = 0.16 + 0.08 * j.rng()
      const lean = (j.rng() - 0.5) * 0.03
      if (foot < tide - 0.1) j.log(v(px + lean, foot, z), v(px, tide, z), 0.148, j.tone(weed, 0.2), { sides: 11, joints: 3, caps: false, groove: 0 })
      j.log(v(px, tide - 0.02, z), v(px, top + rise - 0.05, z), 0.136, j.tone(pile, 0.14), { sides: 12, joints: 3, crook: 0.05, caps: false, groove: 0 })
      // A bevelled head keeps the rain out of the grain.
      j.turned('wood', px, top + rise - 0.06, z, [[0.137, 0], [0.128, 0.03], [0.07, 0.068], [0, 0.075]], j.tone(0x8d7657, 0.1), 12)
      if (roped && rise > 0.4 && !j.plain)
        for (let k = 0; k < 5; k++) {
          const y = top + 0.25 + k * 0.042, c = j.tone(rope, 0.12), r = 0.139
          j.turned('cloth', px, y, z, [[r, 0], [r + 0.03, 0.007], [r + 0.038, 0.021], [r + 0.03, 0.035], [r, 0.042]], c, 16)
        }
    }
    // Braces crossed between the piles, out of sight but for a low eye.
    const deep = Math.max(-0.9, Math.min(bed(x - spread, z), bed(x + spread, z)) + 0.1)
    if (deep < 0) for (const s of [-1, 1]) j.log(v(x - s * spread, deep, z + s * 0.12), v(x + s * spread, under, z + s * 0.12), 0.05, j.tone(weed, 0.2), { sides: 6, joints: 2 })
  }
}

/** A sawn crate with corner battens, `y` at its foot. */
export function crate(j: Joinery, x: number, y: number, z: number, w: number, h: number, d: number) {
  j.board(x, y + h / 2, z, w - 0.03, h - 0.02, d - 0.03, 0x3a2b1f, 'wood', 0)
  const rows = Math.max(2, Math.round(h / 0.13))
  for (let k = 0; k < rows; k++) {
    const at = y + ((k + 0.5) * h) / rows, tall = h / rows - 0.012
    for (const s of [-1, 1]) {
      j.board(x, at, z + (s * d) / 2, w, tall, 0.022, 0x92734d)
      j.board(x + (s * w) / 2, at, z, 0.022, tall, d, 0x92734d)
    }
  }
  const lid = Math.max(2, Math.round(d / 0.15))
  for (let k = 0; k < lid; k++) j.board(x, y + h + 0.004, z - d / 2 + ((k + 0.5) * d) / lid, w + 0.02, 0.022, d / lid - 0.01, 0x9d7d55)
  for (const a of [-1, 1])
    for (const b of [-1, 1]) j.board(x + a * (w / 2 + 0.012), y + h / 2, z + b * (d / 2 + 0.012), 0.05, h, 0.05, 0x6d5238)
}

/** A coil of rope lying on boards. */
export function coil(j: Joinery, x: number, y: number, z: number, radius = 0.24) {
  if (j.plain) return
  for (let k = 0; k < 4; k++) {
    const r = radius - k * 0.012 + 0.01 * (k % 2), c = j.tone(rope, 0.12)
    j.turned('cloth', x, y + k * 0.042, z, [[r - 0.024, 0.02], [r, 0.044], [r + 0.024, 0.02], [r, 0]], c, 20)
  }
}

/** A signpost with a carved board that points along x. */
export function harbourBoard(j: Joinery, x: number, y: number, z: number) {
  j.log(v(x, y - 0.05, z), v(x, y + 1.5, z), 0.05, j.tone(pile), { sides: 8, joints: 3 })
  j.piece('wood', v(x - 0.07, y + 1.28, z - 0.42), v(x - 0.07, y + 1.28, z + 0.42), v(1, 0, 0), v(0, 1, 0), [0.02, 0.15], j.tone(0x9a7a50))
  j.braid([v(x - 0.092, y + 1.28, z - 0.35), v(x - 0.092, y + 1.28, z + 0.35)], v(-1, 0, 0), v(0, 1, 0), 0.06, 0.3, new Color(0x6b3325), 0.012)
}

/** A keg on a chain that marks the channel, with a pole and a withy broom. */
export function buoy(j: Joinery) {
  const red = new Color(0x9c3421), pale = new Color(0xc9b48c)
  j.turned('wood', 0, -0.36, 0, [[0.22, 0], [0.36, 0.14], [0.41, 0.32], [0.36, 0.5], [0.23, 0.63], [0, 0.64]], (i) => (i % 4 === 0 ? pale : red).clone().multiplyScalar(0.8 + 0.3 * j.rng()), 20)
  for (const [y, r] of [[-0.22, 0.366], [0.06, 0.402], [0.16, 0.36]] as const)
    j.turned('plain', 0, y, 0, [[r, 0], [r + 0.014, 0.02], [r, 0.045]], new Color(0x2f2b28), 20)
  j.log(v(0, 0.2, 0), v(0.02, 1.62, 0), 0.034, j.tone(pile), { sides: 7, joints: 4 })
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.12 + 0.05 * j.rng()
    j.log(v(0.02, 1.36 + 0.004 * i, 0), v(0.02 + Math.cos(a) * r, 1.72 + 0.08 * j.rng(), Math.sin(a) * r), 0.009, j.tone(0x6a5438), { sides: 4, joints: 1, caps: false })
  }
  if (!j.plain) j.turned('cloth', 0.02, 1.37, 0, [[0.034, 0], [0.05, 0.03], [0.036, 0.07]], new Color(rope), 10)
}
