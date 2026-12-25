// Small parts that helmets, shields and guards share.
import { PI, add, cos, cross, dot, half, lerp, long, mul, sin, sub, unit } from './mesh.mjs'

/** A line of short stitches, `every` metres, along places with their way out. */
export function stitches(model, material, line, out, { every = 0.0055, long: size = 0.0034, r = 0.00055, tone = 1 } = {}) {
  let left = every / 2
  for (let i = 1; i < line.length; i++) {
    const step = sub(line[i], line[i - 1]), d = long(step), along = mul(step, 1 / (d || 1))
    for (; left < d; left += every) {
      const at = add(line[i - 1], along, left), o = unit(out[i])
      const p = [-0.5, 0, 0.5].map((t) => add(add(at, along, t * size), o, r * (0.6 - 4 * t * t)))
      model.sweep(material, p, p.map(() => o), half(r * 1.1, r, 3), { uv: [40, 40], tone })
    }
    left -= d
  }
}

/** The head of a beast in half relief: `at` its brow, `way` toward the snout, `out` off the surface. */
export function beast(m, at, way, out, size, { eye = 'garnet', brass = 'brass', ears = true } = {}) {
  const o = unit(out), w = unit(add(way, o, -dot(way, o))), side = cross(w, o)
  // [along, wide, high, how far it stands off]
  const parts = [[-1.2, 0.62, 0.5, 0], [-0.75, 0.78, 0.72, 0], [-0.3, 1, 0.98, 0], [0.12, 1.02, 1.06, 0], [0.5, 0.74, 0.86, 0], [0.95, 0.52, 0.66, 0], [1.45, 0.5, 0.62, 0], [1.82, 0.62, 0.7, 0.03], [2.05, 0.5, 0.52, 0.02], [2.18, 0.12, 0.14, 0]]
  m.sheet(brass, 12, parts.length - 1, (u, v) => {
    const [y, wide, high, off] = parts[Math.round(v * (parts.length - 1))], a = u * PI
    return add(add(add(at, w, y * size), side, -cos(a) * wide * size), o, (sin(a) ** 0.8 * high + off) * size)
  }, (u, v) => [u * 0.4, v * 0.6])
  for (const k of [-1, 1]) {
    const e = add(add(add(at, w, 0.16 * size), side, k * 0.66 * size), o, 0.74 * size), look = unit(add(add(mul(side, k), o, 0.9), w, 0.25))
    m.turned(brass, e, look, [[0.4, -0.12], [0.38, 0.12], [0.3, 0.17], [0.27, 0.06]].map(([a, b]) => [a * size, b * size]), 14)
    m.turned(eye, e, look, [[0.29, 0.02], [0.24, 0.15], [0.12, 0.23], [0, 0.25]].map(([a, b]) => [a * size, b * size]), 12)
    // The brow runs back into an ear.
    if (ears) {
      const line = [[0.62, 0.3, 0.98], [0.2, 0.62, 1.12], [-0.35, 0.86, 1.02], [-1, 0.98, 0.8], [-1.55, 0.9, 0.62]].map(([a, b, c]) => add(add(add(at, w, a * size), side, k * b * size), o, c * size))
      m.sweep(brass, line, line.map(() => unit(add(o, side, k * 0.5))), half(0.17 * size, 0.2 * size, 5), { uv: [12, 12], scale: (t) => [lerp(0.55, 1.25, sin(t * PI)), 1] })
    }
  }
}
