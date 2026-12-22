// Things people carry and sell, built with joinery.ts: baskets, sacks and
// whatever lies in them. Metres; `at` is the middle of the foot.
import { CatmullRomCurve3, Color, Vector3 } from 'three'
import type { Finish, Joinery } from './joinery.ts'

type V = Vector3
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const blend = (a: number | Color, b: number | Color, t: number) => new Color(a).lerp(new Color(b), Math.min(1, Math.max(0, t)))
const turn = (i: number, sides: number) => ((i % sides) / sides) * Math.PI * 2

/**
 * A shell of rings round an upright axis: `radius` and `height` at 0 to 1 up
 * the profile and at an angle round it.
 */
export function shell(j: Joinery, finish: Finish, at: V, rings: number, sides: number,
  shape: (t: number, a: number) => readonly [radius: number, height: number], color: (t: number, a: number) => Color,
  { squash = 1, yaw = 0 } = {}) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw)
  const rows = Array.from({ length: rings + 1 }, (_, k) => Array.from({ length: sides + 1 }, (_, i) => {
    const a = turn(i, sides), [r, h] = shape(k / rings, a), x = Math.cos(a) * r, z = Math.sin(a) * r * squash
    return v(at.x + x * cos + z * sin, at.y + h, at.z + z * cos - x * sin)
  }))
  j.sheet(finish, rows, (k, i) => color(k / rings, turn(i, sides)))
}

/** A cord or a rod along a curve, wound in two shades if it is rope. */
export function cord(j: Joinery, through: readonly V[], radius: number, color: Color, { rope = true, fine = 6, sides = 7 } = {}) {
  if (j.plain) return
  const curve = new CatmullRomCurve3([...through], false, 'centripetal'), rings = Math.max(4, through.length * fine)
  const long = curve.getLength(), side = v(), up = v(), start = curve.getTangent(0)
  const across = Math.abs(start.y) > 0.8 ? v(1, 0, 0) : v(0, 1, 0)
  const rows = Array.from({ length: rings + 1 }, (_, k) => {
    const at = curve.getPointAt(k / rings), ahead = curve.getTangentAt(k / rings)
    side.copy(across).addScaledVector(ahead, -across.dot(ahead)).normalize()
    up.crossVectors(ahead, side)
    return Array.from({ length: sides + 1 }, (_, i) => {
      const a = turn(i, sides)
      return at.clone().addScaledVector(side, Math.cos(a) * radius).addScaledVector(up, Math.sin(a) * radius)
    })
  })
  j.sheet('plain', rows, (k, i) => color.clone().multiplyScalar(rope ? 0.74 + 0.26 * Math.sin(2 * turn(i, sides) + ((k / rings) * long) / (radius * 2.2)) : 0.8 + 0.2 * Math.sin(turn(i, sides) * 2)), true)
}

/** Woven of split root or willow, over and under round upright stakes. */
export function basket(j: Joinery, at: V, radius: number, height: number, { color = 0x9a7646, handle = false, wide = 1.18 } = {}) {
  const c = j.tone(color, 0.1), seed = j.rng() * 9
  if (j.plain) {
    j.turned('wood', at.x, at.y, at.z, [[radius * 0.86, 0], [radius * wide, height], [radius * wide * 0.9, height * 0.94], [0, height * 0.7]], c, 8)
    return
  }
  // Big ones are woven of thicker withies.
  const big = radius > 0.2
  const stakes = big ? 21 : Math.max(11, Math.round(radius * 90) | 1), courses = Math.max(6, Math.round(height / (big ? 0.024 : 0.017))), sides = stakes * 4
  const wall = (t: number) => radius * (0.86 + (wide - 0.86) * t ** 0.8 + 0.05 * Math.sin(Math.PI * t))
  const weave = (t: number, a: number) => {
    const course = Math.min(courses - 1, Math.floor(t * courses)), across = t * courses - course
    const over = Math.cos(a * stakes + Math.PI * course)
    return { over, round: Math.sin(Math.PI * across), course }
  }
  shell(j, 'wood', at, courses * (big ? 2 : 3), sides, (t, a) => {
    const { over, round } = weave(Math.min(0.9999, t), a)
    return [wall(t) + 0.0042 * over * round + 0.002 * round, t * height + 0.004 * Math.sin(2 * a + seed) * t]
  }, (t, a) => {
    const { over, round, course } = weave(Math.min(0.9999, t), a)
    return c.clone().multiplyScalar((0.5 + 0.5 * round) * (0.86 + 0.16 * over) * (0.9 + 0.2 * Math.abs(Math.sin(course * 5.1 + seed))))
  })
  // Inside, dark; then the bound rim.
  shell(j, 'wood', at, 6, 24, (t) => [wall(1 - t) - 0.008 - (t > 0.99 ? wall(0) - 0.01 : 0), Math.max(0.012, (1 - t) * height)], (t) => c.clone().multiplyScalar(0.5 - 0.26 * t))
  const rim = Array.from({ length: 25 }, (_, i) => {
    const a = turn(i, 24)
    return at.clone().add(v(Math.cos(a) * wall(1), height + 0.004 * Math.sin(2 * a + seed), Math.sin(a) * wall(1)))
  })
  cord(j, rim, 0.0085, c.clone().multiplyScalar(1.12), { fine: 4 })
  if (handle) {
    const r = wall(1)
    cord(j, [-1, -0.92, -0.55, 0, 0.55, 0.92, 1].map((x) => at.clone().add(v(x * r, height - 0.04 + Math.sqrt(Math.max(0, 1 - x * x)) * r * 1.15, 0))), 0.0095, c, { fine: 6 })
  }
}

/** A sack of coarse cloth, tied at the neck, slumped over its foot. */
export function sack(j: Joinery, at: V, radius: number, height: number, { color = 0xa8977a, yaw = 0 } = {}) {
  const c = j.tone(color, 0.1), seed = j.rng() * 9, sides = j.plain ? 7 : 40, rings = j.plain ? 4 : 24
  shell(j, 'cloth', at, rings, sides, (t, a) => {
    const body = t < 0.74 ? 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t / 0.62 + 0.12) ** 0.8) : 0
    const neck = 0.3 + 0.5 * Math.max(0, (t - 0.84) / 0.16)
    const k = Math.min(1, Math.max(0, (t - 0.56) / 0.24)), r = (body || 0.55) * (1 - k * k * (3 - 2 * k)) + neck * k * k * (3 - 2 * k)
    const folds = (0.02 + 0.13 * k) * Math.sin(a * 7 + seed + 2 * t) + 0.035 * Math.sin(a * 3 - seed + 4 * t) + 0.012 * Math.sin(a * 13 + 9 * t)
    return [t === 0 ? radius * 0.4 : radius * r * (1 + folds), t * height * (1 - 0.03 * Math.sin(a + seed))]
  }, (t, a) => c.clone().multiplyScalar((0.62 + 0.38 * Math.min(1, t * 3)) * (0.88 + 0.14 * Math.sin(a * 7 + seed + 2 * t) + 0.05 * Math.sin(a * 17 + t * 21))), { yaw, squash: 0.86 })
  const y = at.y + height * 0.82
  cord(j, Array.from({ length: 27 }, (_, i) => v(at.x + Math.cos((i / 9) * Math.PI * 2) * radius * 0.33, y + (i / 27 - 0.5) * 0.018, at.z + Math.sin((i / 9) * Math.PI * 2) * radius * 0.29)), 0.0042, new Color(0x7a6540), { fine: 2, sides: 5 })
}
