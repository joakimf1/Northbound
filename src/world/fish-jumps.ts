// Fish leaping in the fjord around the traveller: a few channels, each with
// its own rhythm, pick a spot in open water when a leap begins and keep it
// until the rings have spread. Pure (no three.js); wildlife.ts draws them.

export interface Leap {
  channel: number
  x: number
  z: number
  /** Heading of the leap (radians, 0 = +z). */
  yaw: number
  /** Fish length scale and the arc's height and length in metres. */
  size: number
  height: number
  reach: number
  /** Seconds in the air. */
  air: number
  /** Seconds since the leap began (negative before). */
  age: number
}

export const channels = 4
/** Seconds each channel waits between chances to leap. */
const periods = [5.3, 6.9, 8.2, 9.7]
/** Seconds a leap stays visible (fish, then spreading rings). */
export const ringTime = 2.4

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export class FishJumps {
  /** Per channel: the cycle last planned and its leap, if any. */
  private readonly current: { cycle: number; leap?: Leap }[] = []

  /** Water depth (positive) at a point; ≤ 0 on land. */
  readonly depth: (x: number, z: number) => number
  /** Where no fish should leap (the pier, the boats at their berths). */
  readonly blocked: (x: number, z: number) => boolean

  constructor(
    depth: (x: number, z: number) => number,
    blocked: (x: number, z: number) => boolean = () => false,
  ) {
    this.depth = depth
    this.blocked = blocked
  }

  /** The leaps showing at time `t` (seconds) for a traveller at (x, z). */
  update(t: number, x: number, z: number, active = true): Leap[] {
    const out: Leap[] = []
    for (let c = 0; c < channels; c++) {
      const period = periods[c]!
      const offset = c * 2.17
      const cycle = Math.floor((t + offset) / period)
      let planned = this.current[c]
      if (!planned || planned.cycle !== cycle) {
        planned = { cycle, leap: this.plan(c, cycle, x, z, active) }
        this.current[c] = planned
      }
      const leap = planned.leap
      if (!leap) continue
      const start = cycle * period - offset + leap.age
      const age = t - start
      if (age < 0 || age > leap.air + ringTime) continue
      out.push({ ...leap, age })
    }
    return out
  }

  private plan(c: number, cycle: number, x: number, z: number, active: boolean): Leap | undefined {
    const random = seeded(9157 + c * 7919 + cycle * 104729)
    // About half the chances become a leap; a quiet fjord in between.
    if (!active || random() > 0.55) return undefined
    for (let tries = 0; tries < 8; tries++) {
      const a = random() * Math.PI * 2
      const r = 7 + random() * 36
      const px = x + Math.sin(a) * r,
        pz = z + Math.cos(a) * r
      if (this.depth(px, pz) < 1.6 || this.blocked(px, pz)) continue
      const size = 0.7 + random() * 0.7
      const height = (0.22 + random() * 0.5) * size
      return {
        channel: c,
        x: px,
        z: pz,
        yaw: random() * Math.PI * 2,
        size,
        height,
        reach: (0.7 + random() * 0.9) * size,
        air: 0.42 + height * 0.55,
        // Start somewhere in the first part of the period.
        age: random() * 1.5,
      }
    }
    return undefined
  }
}
