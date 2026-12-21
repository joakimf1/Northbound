import { closestSegments, type Point } from './sweep.ts'

export type Edge = readonly [Point, Point]
const travel = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const interpolate = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

// Sample both edges at the SAME time. Two blades can cross the same
// patch of air at different times without ever touching.
export function clash(a: Edge, b: Edge, c: Edge, d: Edge, until = 1) {
  const span =
    Math.max(travel(a[0], b[0]), travel(a[1], b[1])) +
    Math.max(travel(c[0], d[0]), travel(c[1], d[1]))
  if (span < 0.0001 || span > 8) return
  const steps = Math.ceil(span / 0.03)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    if (t > until) break
    const near = closestSegments(
      interpolate(a[0], b[0], t),
      interpolate(a[1], b[1], t),
      interpolate(c[0], d[0], t),
      interpolate(c[1], d[1], t),
    )
    if (near.distance2 <= 0.065 ** 2) return { at: t, point: near.blade }
  }
}
