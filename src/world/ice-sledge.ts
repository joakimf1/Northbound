// Ottar's hand sledge on the winter ice: bent runners, a slatted bed, a
// sheepskin to kneel on, a basket and the drawing rope. y 0 is the ice; the
// sledge points along +x.
import { Color, Vector3 } from 'three'
import { hide } from './hall-interior.ts'
import { palette, type Joinery } from './joinery.ts'
import { basket, blend, cord } from './wares.ts'

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

/** A runner: a plank on edge whose front has been steamed and bent up. */
function runner(j: Joinery, z: number) {
  const steps = j.plain ? 6 : 34, c = j.tone(palette.warm, 0.08)
  const line = (t: number) => {
    const x = -0.68 + 1.42 * t, bend = Math.max(0, (t - 0.72) / 0.28)
    return [x - 0.05 * bend ** 3, 0.31 * bend ** 2.1, 0.036 + 0.018 * (1 - bend)] as const
  }
  const half = 0.016
  const rows = Array.from({ length: steps + 1 }, (_, k) => {
    const [x, y, tall] = line(k / steps), [x2, y2] = line(Math.min(1, k / steps + 0.01)), [x1, y1] = line(Math.max(0, k / steps - 0.01))
    const l = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / l, ny = (x2 - x1) / l
    // Round the edges: eight points about the section.
    return [[-1, 0.12], [-0.8, 0], [0.8, 0], [1, 0.12], [1, 0.88], [0.8, 1], [-0.8, 1], [-1, 0.88], [-1, 0.12]].map(([s, h]) =>
      v(x + nx * h! * tall * 2, y + ny * h! * tall * 2, z + s! * half))
  })
  j.sheet('wood', rows, (k, i) => c.clone().multiplyScalar((i === 1 || i === 2 ? 0.6 : 0.95) * (0.93 + 0.07 * Math.sin(k * 1.7))))
}

export function iceSledge(j: Joinery) {
  const deck = 0.265
  for (const s of [-1, 1]) runner(j, s * 0.2)
  for (const x of [-0.5, -0.12, 0.28]) {
    for (const s of [-1, 1]) j.log(v(x, 0.07, s * 0.2), v(x, deck - 0.04, s * 0.185), 0.015, j.tone(palette.warm, 0.12), { sides: 12, joints: 3, crook: 0.05, groove: 0.1 })
    j.piece('wood', v(x, deck - 0.036, -0.25), v(x, deck - 0.036, 0.25), v(1, 0, 0), v(0, 1, 0), [0.021, 0.016], j.tone(palette.warm, 0.1))
    for (const s of [-1, 1]) cord(j, Array.from({ length: 15 }, (_, i) => v(x + 0.026 * Math.cos(i * 0.9), deck - 0.05 + 0.024 * Math.sin(i * 0.9), s * (0.172 + i * 0.0022))), 0.0036, new Color(0x5a3a24), { fine: 2, sides: 5 })
  }
  for (let i = 0; i < 6; i++) {
    const z = -0.215 + i * 0.086
    j.piece('wood', v(-0.66 + 0.02 * j.rng(), deck - 0.008, z), v(0.44 + 0.03 * j.rng(), deck - 0.008, z), v(0, 0, 1), v(0, 1, 0), [0.034, 0.0085], j.tone(palette.grey, 0.12), { rough: 0.003 })
  }
  j.log(v(0.7, 0.33, -0.23), v(0.7, 0.33, 0.23), 0.014, j.tone(palette.warm, 0.1), { sides: 12, joints: 4, crook: 0.06, groove: 0.1 })
  if (!j.plain) hide(j, v(0.12, deck + 0.004, 0), 0.31, 0.25, 0xb9ac90)
  basket(j, v(-0.42, deck, 0.01), 0.15, 0.2, { handle: true })
  // Three cod from this morning, stiff with frost.
  if (!j.plain) for (const [x, z, a, l] of [[-0.45, -0.05, 0.4, 0.33], [-0.4, 0.05, -0.5, 0.3], [-0.42, 0.01, 1.7, 0.27]] as const) cod(j, v(x - Math.cos(a) * 0.05, deck + 0.17 + 0.012 * l * 10 * 0.3, z), a, l)
  // The drawing rope lies where it was dropped.
  cord(j, [[0.72, 0.33, 0.15], [0.8, 0.2, 0.17], [0.88, 0.03, 0.2], [1.02, 0.012, 0.26], [1.2, 0.012, 0.16], [1.28, 0.012, -0.03], [1.12, 0.012, -0.2], [0.94, 0.02, -0.18], [0.8, 0.18, -0.16], [0.72, 0.33, -0.15]].map(([x, y, z]) => v(x, y, z)), 0.0062, new Color(0xa98a58), { fine: 7 })
}

/** A whole cod, head to tail along its `yaw`, belly down, `long` metres. */
export function cod(j: Joinery, at: Vector3, yaw: number, long: number) {
  const ahead = v(Math.cos(yaw), 0, Math.sin(yaw)), side = v(-ahead.z, 0, ahead.x), sides = 14
  const body = [[0, 0.012, 0.012], [0.03, 0.05, 0.045], [0.1, 0.085, 0.075], [0.24, 0.115, 0.09], [0.4, 0.105, 0.08], [0.58, 0.072, 0.052], [0.74, 0.042, 0.03], [0.86, 0.026, 0.016], [0.92, 0.05, 0.008], [1, 0.105, 0.004]] as const
  const rings = 30
  const at2 = (t: number) => {
    let k = 1
    while (k < body.length - 1 && body[k]![0] < t) k++
    const a = body[k - 1]!, b = body[k]!, f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), s = f * f * (3 - 2 * f)
    return [a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s] as const
  }
  const bow = 0.05 * (j.rng() - 0.5), seed = j.rng() * 9
  const rows = Array.from({ length: rings + 1 }, (_, k) => {
    const t = k / rings, [tall, wide] = at2(t), x = (t - 0.5) * long, fork = t > 0.93 ? (t - 0.93) * 0.5 : 0
    return Array.from({ length: sides + 1 }, (_, i) => {
      const a = turn(i, sides), y = Math.cos(a), z = Math.sin(a)
      return at.clone().addScaledVector(ahead, x - fork * long * (1 - Math.abs(y))).addScaledVector(side, z * wide * long * 0.9 + bow * Math.sin(Math.PI * t)).add(v(0, y * tall * long * 0.62, 0))
    })
  })
  j.sheet('plain', rows, (k, i) => {
    const t = k / rings, up = Math.cos(turn(i, sides))
    // Olive and mottled above, a pale line along the side, white below.
    const spots = Math.sin(t * 61 + seed) * Math.sin(turn(i, sides) * 9 + t * 23)
    const back = blend(0x5f6044, 0x35382a, 0.5 + 0.5 * spots)
    return back.lerp(new Color(0xc9c6b4), Math.min(1, Math.max(0, 0.55 - 1.1 * up))).multiplyScalar(t > 0.9 ? 0.75 : 1)
  }, true)
  for (const s of [-1, 1]) j.ball('plain', at.clone().addScaledVector(ahead, -0.42 * long).addScaledVector(side, s * 0.056 * long).add(v(0, 0.028 * long, 0)), 0.013 * long, new Color(0x14150f), { sides: 10 })
}
const turn = (i: number, sides: number) => ((i % sides) / sides) * Math.PI * 2
