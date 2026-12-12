// Blade hits, kept free of three.js so they can be tested. A blade is the
// segment from where it leaves the grip to its point. Each frame it sweeps
// from last frame's segment to this frame's; the sweep is cut into steps no
// longer than half a target's radius, so a fast stroke cannot pass through
// a target between two frames. Targets are upright capsules.

export type Point = readonly [number, number, number]

export interface Capsule {
  x: number
  z: number
  /** Bottom and top of the capsule's axis. */
  y0: number
  y1: number
  radius: number
}

export interface Contact {
  /** Where the blade meets the target's surface (approximately). */
  point: [number, number, number]
  /** 0–1: how far through this frame's sweep the contact happened. */
  at: number
  /** Blade speed at the contact, metres per frame along the sweep. */
  travel: number
}

const sub = (a: Point, b: Point) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]] as const
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/**
 * Closest points between segments p1–q1 and p2–q2 (Ericson, Real-Time
 * Collision Detection 5.1.9). Returns the squared distance and both points.
 */
export function closestSegments(p1: Point, q1: Point, p2: Point, q2: Point) {
  const d1 = sub(q1, p1),
    d2 = sub(q2, p2),
    r = sub(p1, p2)
  const a = dot(d1, d1),
    e = dot(d2, d2),
    f = dot(d2, r)
  let s: number, t: number
  if (a <= 1e-12 && e <= 1e-12) {
    s = t = 0
  } else if (a <= 1e-12) {
    s = 0
    t = clamp01(f / e)
  } else {
    const c = dot(d1, r)
    if (e <= 1e-12) {
      t = 0
      s = clamp01(-c / a)
    } else {
      const b = dot(d1, d2),
        denom = a * e - b * b
      s = denom > 1e-12 ? clamp01((b * f - c * e) / denom) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = clamp01(-c / a)
      } else if (t > 1) {
        t = 1
        s = clamp01((b - c) / a)
      }
    }
  }
  const c1 = lerp(p1, q1, s),
    c2 = lerp(p2, q2, t)
  const d = sub(c1, c2)
  return { distance2: dot(d, d), blade: c1, axis: c2 }
}

/**
 * Finds the first contact of a blade sweeping from (base0, tip0) to
 * (base1, tip1) with `target`, or undefined.
 */
export function sweepHit(
  base0: Point,
  tip0: Point,
  base1: Point,
  tip1: Point,
  target: Capsule,
): Contact | undefined {
  const move = Math.max(
    Math.hypot(...sub(tip1, tip0)),
    Math.hypot(...sub(base1, base0)),
  )
  const steps = Math.min(64, Math.max(1, Math.ceil(move / (target.radius * 0.5))))
  const bottom: Point = [target.x, target.y0, target.z],
    top: Point = [target.x, target.y1, target.z]
  const r2 = target.radius * target.radius
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const near = closestSegments(lerp(base0, base1, t), lerp(tip0, tip1, t), bottom, top)
    if (near.distance2 <= r2) {
      // Push the contact out to the surface along the line from the axis.
      const out = sub(near.blade, near.axis)
      const length = Math.hypot(...out)
      const point: [number, number, number] =
        length > 1e-6
          ? [
              near.axis[0] + (out[0] / length) * target.radius,
              near.axis[1] + (out[1] / length) * target.radius,
              near.axis[2] + (out[2] / length) * target.radius,
            ]
          : [near.blade[0], near.blade[1], near.blade[2]]
      return { point, at: t, travel: move }
    }
  }
  return undefined
}

/** Remembers which targets each stroke has hit, so each is hit once. */
export class HitLog {
  private stroke = -1
  private readonly seen = new Set<string>()
  /** True the first time `target` is reported for `stroke`. */
  first(stroke: number, target: string) {
    if (stroke !== this.stroke) {
      this.stroke = stroke
      this.seen.clear()
    }
    if (this.seen.has(target)) return false
    this.seen.add(target)
    return true
  }
}
