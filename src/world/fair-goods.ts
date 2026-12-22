// What the market-day traders lay out (fair-stalls.ts): bread and cheese,
// cloth and wool, salt and stockfish, furs, iron. Built with joinery.ts and
// wares.ts; metres, `at` is the middle of the foot unless said otherwise.
import { Color, Vector3 } from 'three'
import type { Joinery } from './joinery.ts'
import { blend, cord, shell } from './wares.ts'

type V = Vector3
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const up = v(0, 1, 0)
const turn = (i: number, sides: number) => ((i % sides) / sides) * Math.PI * 2
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }

/** A limb that tapers along a curve of points with their own radii. */
export function limb(j: Joinery, points: readonly (readonly [V, number])[], color: (t: number, a: number) => Color, sides = 12, fine = 5) {
  if (j.plain) { sides = 5; fine = 1 }
  const rings = (points.length - 1) * fine
  const spot = (t: number): [V, number] => {
    const k = Math.min(points.length - 2, Math.floor(t)), f = t - k
    const p = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))]!
    const [a, b, c, d] = [p(k - 1)[0], p(k)[0], p(k + 1)[0], p(k + 2)[0]]
    // Catmull and Rom's spline.
    const q = v().addScaledVector(b, 2).addScaledVector(v().subVectors(c, a), f)
      .addScaledVector(v().addScaledVector(a, 2).addScaledVector(b, -5).addScaledVector(c, 4).sub(d), f * f)
      .addScaledVector(v().addScaledVector(b, 3).sub(a).addScaledVector(c, -3).add(d), f ** 3).multiplyScalar(0.5)
    return [q, p(k)[1] + (p(k + 1)[1] - p(k)[1]) * f]
  }
  const side = v(), over = v(), ahead = v()
  const rows = Array.from({ length: rings + 1 }, (_, k) => {
    const t = (k / rings) * (points.length - 1), [at, r] = spot(t)
    ahead.subVectors(spot(Math.min(points.length - 1, t + 0.05))[0], spot(Math.max(0, t - 0.05))[0]).normalize()
    if (!k) side.crossVectors(ahead, Math.abs(ahead.y) > 0.8 ? v(1, 0, 0) : up)
    side.addScaledVector(ahead, -side.dot(ahead)).normalize()
    over.crossVectors(ahead, side)
    return Array.from({ length: sides + 1 }, (_, i) => at.clone().addScaledVector(side, Math.cos(turn(i, sides)) * r).addScaledVector(over, Math.sin(turn(i, sides)) * r))
  })
  j.sheet('plain', rows, (k, i) => color(k / rings, turn(i, sides)), true)
}

/** A flat round loaf, scored across, floured in the cuts. */
export function loaf(j: Joinery, at: V, radius: number, { tall = 0.42, color = 0x9a5f2c, dark = 0x5a2f16, yaw = 0 } = {}) {
  const seed = j.rng() * 9, rings = j.plain ? 4 : 18, sides = j.plain ? 8 : 48
  const crust = j.tone(color, 0.1), burnt = new Color(dark), flour = new Color(0xdac7a0)
  const cut = (t: number, a: number) => {
    const r = Math.cos((t * Math.PI) / 2), x = Math.cos(a + yaw) * r, z = Math.sin(a + yaw) * r
    const near = Math.min(...[-0.42, 0, 0.42].map((c) => Math.abs(x - c + 0.12 * z)))
    return t > 0.3 ? 1 - ease(near / 0.1) : 0
  }
  shell(j, 'plain', at, rings, sides, (t, a) => {
    const lump = 1 + 0.025 * Math.sin(3 * a + seed) + 0.02 * Math.sin(5 * a - seed + 4 * t)
    const r = t < 0.12 ? 0.86 + 1.1 * t : Math.cos(((t - 0.12) / 0.88) * (Math.PI / 2)) ** 0.62
    const h = t < 0.12 ? t * 1.6 : 0.19 + 0.81 * Math.sin(((t - 0.12) / 0.88) * (Math.PI / 2))
    return [radius * r * lump, radius * tall * (h - 0.13 * cut(t, a))]
  }, (t, a) => blend(blend(burnt, crust, 0.35 + 0.65 * Math.min(1, t * 2.4)), burnt, 0.45 * ease((t - 0.45) * 2) * (0.6 + 0.4 * Math.sin(a * 6 + t * 13 + seed)))
    .lerp(flour, 0.6 * cut(t, a) * (0.6 + 0.4 * Math.sin(a * 17 + t * 29 + seed))).multiplyScalar(0.94 + 0.07 * Math.sin(a * 23 + t * 37)))
}

/** A cheese in its rind; `open` is the angle of the wedge cut out of it. */
export function cheese(j: Joinery, at: V, radius: number, height: number, { rind = 0xb07a34, open = 0, yaw = 0 } = {}) {
  const c = j.tone(rind, 0.08), paste = new Color(0xe3c883), seed = j.rng() * 9, sides = j.plain ? 9 : 44
  const profile = [[0, 0], [0.9, 0], [0.975, 0.05], [1, 0.16], [1.015, 0.5], [1, 0.84], [0.975, 0.95], [0.9, 1], [0.45, 1.01], [0, 1.01]] as const
  const spot = (r: number, h: number, a: number) => {
    const k = 1 + 0.008 * Math.sin(5 * a + seed) + 0.006 * Math.sin(9 * a + 7 * h)
    return v(at.x + Math.cos(a + yaw) * radius * r * k, at.y + height * h, at.z + Math.sin(a + yaw) * radius * r * k)
  }
  const angle = (i: number) => open + (i / sides) * (Math.PI * 2 - open)
  j.sheet('plain', profile.map(([r, h]) => Array.from({ length: sides + 1 }, (_, i) => spot(r, h, angle(i)))),
    (k, i) => c.clone().multiplyScalar((k < 3 ? 0.62 : k > 6 ? 1.06 : 0.92) * (0.93 + 0.035 * Math.sin(angle(i) * 5 + k * 2 + seed) + 0.035 * Math.sin(angle(i) * 31 + k * 4))))
  if (!open) return
  // The cut faces, paler inside and with a few holes.
  for (const [a, flip] of [[0, false], [open, true]] as const) {
    const n = j.plain ? 2 : 9
    j.sheet('plain', Array.from({ length: n + 1 }, (_, k) => Array.from({ length: n + 1 }, (_, i) => spot((i / n) * 0.985, 0.01 + (k / n) * 0.99, a))),
      (k, i) => (i === n || k === 0 || k === n ? c.clone().multiplyScalar(0.95) : paste.clone().multiplyScalar(0.92 + 0.1 * Math.sin(k * 2.3 + i * 3.1 + seed))), flip)
  }
}

/** A glazed or plain clay pot with a cloth tied over it. */
export function crock(j: Joinery, at: V, radius: number, height: number, { color = 0x7a5238, cloth = 0 } = {}) {
  const c = j.tone(color, 0.1), seed = j.rng() * 9, rings = j.plain ? 5 : 26, sides = j.plain ? 7 : 32
  const line = [[0.62, 0], [0.8, 0.08], [0.98, 0.34], [1, 0.5], [0.9, 0.74], [0.66, 0.88], [0.64, 0.93], [0.74, 1]] as const
  shell(j, 'plain', at, rings, sides, (t, a) => {
    const k = Math.min(line.length - 2, Math.floor(t * (line.length - 1))), f = ease(t * (line.length - 1) - k), [r0, h0] = line[k]!, [r1, h1] = line[k + 1]!
    return [radius * (r0 + (r1 - r0) * f) * (1 + 0.008 * Math.sin(a * 3 + seed) + 0.006 * Math.sin(t * 60)), height * (h0 + (h1 - h0) * f)]
  }, (t, a) => c.clone().multiplyScalar((0.7 + 0.3 * Math.min(1, t * 3)) * (0.94 + 0.08 * Math.sin(t * 60) + 0.06 * Math.sin(a * 2 + seed + t * 5))))
  if (!cloth) {
    shell(j, 'plain', at, 3, sides, (t) => [radius * (0.74 - 0.2 * Math.min(1, t * 2)), height * (1 - 0.1 * t)], (t) => c.clone().multiplyScalar(0.8 - 0.6 * t))
    return
  }
  const wrap = j.tone(cloth, 0.08)
  shell(j, 'cloth', at, j.plain ? 3 : 10, sides, (t, a) => {
    const skirt = ease((0.45 - t) / 0.45), folds = 1 + skirt * (0.1 * Math.sin(a * 9 + seed) + 0.05 * Math.sin(a * 14))
    return [radius * (t < 0.45 ? 0.72 + 0.16 * skirt : 0.75 * Math.cos(((t - 0.45) / 0.55) * (Math.PI / 2))) * folds, height * (t < 0.45 ? 0.86 + 0.32 * t : 1.005 + 0.035 * Math.sin(((t - 0.45) / 0.55) * (Math.PI / 2)))]
  }, (t, a) => wrap.clone().multiplyScalar(0.84 + 0.14 * Math.sin(a * 9 + seed) * ease((0.5 - t) * 3) + 0.08 * t))
  cord(j, Array.from({ length: 19 }, (_, i) => v(at.x + Math.cos((i / 9) * Math.PI * 2) * radius * 0.73, at.y + height * (0.925 + i * 0.0012), at.z + Math.sin((i / 9) * Math.PI * 2) * radius * 0.73)), 0.0036, new Color(0x6d5636), { fine: 2, sides: 5 })
}

/** Lengths of cloth, folded and laid on each other, folds to the front (+z). */
export function folded(j: Joinery, at: V, wide: number, deep: number, dyes: readonly number[], each = 0.042) {
  const nx = j.plain ? 1 : 14, around = j.plain ? 6 : 18
  dyes.forEach((dye, k) => {
    const c = j.tone(dye, 0.08), y = at.y + each * (k + 0.5), w = wide * (0.94 + 0.08 * j.rng()), d = deep * (0.94 + 0.08 * j.rng())
    const seed = j.rng() * 9, slip = (j.rng() - 0.5) * 0.03
    const rows = Array.from({ length: nx + 1 }, (_, i) => {
      const x = (i / nx - 0.5) * w, end = Math.abs(i / nx - 0.5) > 0.47 ? 0.8 : 1
      return Array.from({ length: around + 1 }, (_, q) => {
        const a = turn(q, around), cos = Math.cos(a), sin = Math.sin(a)
        const z = Math.sign(cos) * Math.abs(cos) ** 0.3 * (d / 2), h = Math.sign(sin) * Math.abs(sin) ** 0.55 * (each / 2) * end
        return v(at.x + x + slip, y + h + 0.004 * Math.sin(x * 21 + seed + z * 9) * (sin > 0 ? 1 : 0.4), at.z + z + 0.004 * Math.sin(x * 17 + seed))
      })
    })
    j.sheet('cloth', rows, (i, q) => {
      const a = turn(q, around), front = Math.cos(a) > 0.86
      // Two thicknesses show in the fold, with a dark line between them.
      return c.clone().multiplyScalar((front && Math.abs(Math.sin(a)) < 0.2 ? 0.6 : 0.95) * (0.93 + 0.06 * Math.sin(i * 1.7 + seed) + 0.04 * Math.sin(q * 2.9)))
    })
    if (!j.plain) for (const s of [-1, 1]) {
      const edge = rows[s < 0 ? 0 : nx]!, middle = v(at.x + slip + (s * w) / 2, y, at.z)
      for (let q = 0; q < around; q++) j.face('cloth', [middle, edge[q]!, edge[q + 1]!], v(at.x, y, at.z), c.clone().multiplyScalar(0.62 + 0.24 * (q % 2)))
    }
  })
}

/** A hank of dyed yarn over a pole or a peg at `top`, twisted once below. */
export function hank(j: Joinery, top: V, long: number, dye: number, across = v(1, 0, 0)) {
  const c = j.tone(dye, 0.1), strands = j.plain ? 0 : 7, seed = j.rng() * 6
  if (j.plain) return j.piece('cloth', top, top.clone().add(v(0, -long, 0)), across, v().crossVectors(across, up), [0.03, 0.022], c)
  const out = v().crossVectors(across, up).normalize()
  for (let s = 0; s < strands; s++) {
    const a0 = turn(s, strands), r = 0.02 + 0.006 * (s % 3)
    const p = (t: number) => {
      const twist = a0 + 3.4 * Math.sin((t * Math.PI) / 2) + seed, open = 0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.15))
      return top.clone().add(v(0, -long * t, 0)).addScaledVector(across, Math.cos(twist) * r * open).addScaledVector(out, Math.sin(twist) * r * open * 0.8)
    }
    cord(j, Array.from({ length: 10 }, (_, i) => p(i / 9)), 0.0095, c.clone().multiplyScalar(0.84 + 0.05 * s), { fine: 4, sides: 6 })
  }
  // Tied round where it is folded.
  cord(j, Array.from({ length: 13 }, (_, i) => top.clone().add(v(0, -long * 0.16, 0)).addScaledVector(across, Math.cos(i) * 0.03).addScaledVector(out, Math.sin(i) * 0.027)), 0.0032, new Color(0xd3c39c), { fine: 2, sides: 5 })
}

/** A shorn fleece rolled up, all locks and curls. */
export function fleece(j: Joinery, at: V, radius: number, { color = 0xcfc3a6, long = 1.35, yaw = 0 } = {}) {
  const c = j.tone(color, 0.08), seed = j.rng() * 9, sides = j.plain ? 8 : 60, rings = j.plain ? 4 : 30
  const curl = (t: number, a: number) => Math.sin(a * 11 + 4 * Math.sin(t * 9 + seed)) * Math.sin(t * 27 + 3 * Math.sin(a * 3 + seed)) + 0.6 * Math.sin(a * 23 + t * 31 + seed)
  shell(j, 'cloth', at, rings, sides, (t, a) => {
    const b = t * Math.PI, r = Math.sin(Math.max(0.02, b)) ** 0.72
    return [radius * r * (1 + 0.05 * curl(t, a) * Math.sin(b) + 0.06 * Math.sin(a * 3 + seed)), radius * 0.72 * (1 - Math.cos(b)) * (1 + 0.03 * curl(t, a))]
  }, (t, a) => c.clone().multiplyScalar(0.72 + 0.2 * t + 0.13 * curl(t, a)), { squash: 1 / long, yaw })
}

/** Cod split, dried and stiff as a board, hung by the tail from `top`. */
export function stockfish(j: Joinery, top: V, long: number, across: V, away: V) {
  const c = j.tone(0xb39a66, 0.12), seed = j.rng() * 9
  if (j.plain) return j.piece('plain', top, top.clone().add(v(0, -long, 0)), across, away, [long * 0.03, 0.01], c, { end: [long * 0.11, 0.018] })
  for (const s of [-1, 1]) {
    // Each side of the fish curls round the gap its backbone left.
    const rows = Array.from({ length: 23 }, (_, k) => {
      const t = k / 22, wide = long * (t < 0.1 ? 0.06 - 0.32 * t : 0.028 + 0.115 * Math.sin(Math.PI * Math.min(1, (t - 0.1) / 1.04)) ** 0.8)
      const y = -long * t, curl = 0.35 + 0.5 * t
      return Array.from({ length: 9 }, (_, i) => {
        const u = i / 8, thick = 0.012 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, t + 0.06))
        return top.clone().add(v(0, y, 0)).addScaledVector(across, s * (0.004 + wide * u * (1 - 0.18 * curl * u)) + 0.006 * Math.sin(5 * t + seed))
          .addScaledVector(away, thick + curl * wide * 0.55 * u * u + 0.005 * Math.sin(t * 9 + seed + 3 * u) + 0.0025 * Math.sin(t * 41 + u * 7))
      })
    })
    j.sheet('plain', rows, (k, i) => {
      const t = k / 22, rib = 0.5 + 0.5 * Math.sin(t * 88 + i * 0.9)
      return blend(c, 0x6d5532, 0.3 * rib * (1 - i / 9) + (i > 6 ? 0.45 : 0) + (t > 0.93 ? 0.3 : 0)).multiplyScalar(0.92 + 0.1 * Math.sin(k * 1.3 + i + seed))
    })
  }
}

/** Fur: a skin through `rows` of points with hair along its edge and over it. */
function fur(j: Joinery, rows: readonly (readonly V[])[], out: (row: number, i: number) => V, down: V, color: (row: number, i: number) => Color, hair: number, tufts: number, rim = false) {
  j.sheet('cloth', rows, color)
  if (j.plain) return
  const nr = rows.length - 1, ni = rows[0]!.length - 1
  const lock = (p: V, n: V, lie: V, c: Color, long: number) => {
    const side = v().crossVectors(n, lie).normalize(), w = long * 0.09, lit = n.clone().addScaledVector(side, (j.rng() - 0.5) * 0.7).normalize(), under = p.clone().addScaledVector(n, -1)
    const mid = p.clone().addScaledVector(lie, long * 0.55).addScaledVector(n, long * 0.2), tip = p.clone().addScaledVector(lie, long).addScaledVector(n, long * 0.16)
    const a = p.clone().addScaledVector(side, -w), b = p.clone().addScaledVector(side, w)
    const c0 = c.clone().multiplyScalar(0.84), c1 = c.clone().multiplyScalar(1.12)
    j.face('plain', [a, b, mid.clone().addScaledVector(side, w * 0.8), mid.clone().addScaledVector(side, -w * 0.8)], under, [c0, c0, c, c], 0, lit)
    j.face('plain', [mid.clone().addScaledVector(side, -w * 0.8), mid.clone().addScaledVector(side, w * 0.8), tip], under, [c, c, c1], 0, lit)
  }
  const spot = (r: number, i: number) => {
    const r0 = Math.min(nr - 1, Math.floor(r)), i0 = Math.min(ni - 1, Math.floor(i)), f = r - r0, g = i - i0
    return v().addScaledVector(rows[r0]![i0]!, (1 - f) * (1 - g)).addScaledVector(rows[r0]![i0 + 1]!, (1 - f) * g).addScaledVector(rows[r0 + 1]![i0]!, f * (1 - g)).addScaledVector(rows[r0 + 1]![i0 + 1]!, f * g)
  }
  for (let k = 0; k < tufts; k++) {
    let r = j.rng() * nr, i = j.rng() * ni
    // Of a skin under others only the edge shows.
    if (rim) { const side = j.rng() < 0.5 ? 0.12 * j.rng() : 1 - 0.12 * j.rng(); if (k % 2) r = side * nr; else i = side * ni }
    const n = out(Math.round(r), Math.round(i))
    const lie = down.clone().add(v((j.rng() - 0.5) * 0.5, (j.rng() - 0.5) * 0.3, (j.rng() - 0.5) * 0.5)).addScaledVector(n, 0.12).normalize()
    lock(spot(r, i), n, lie, color(Math.round(r), Math.round(i)).multiplyScalar(0.9 + 0.2 * j.rng()), hair * (0.7 + 0.6 * j.rng()))
  }
}

/**
 * A whole pelt hung by the nose from `top`: head, fore legs, body, hind legs
 * and tail, `long` metres without the tail. `across` runs over its width.
 */
export function pelt(j: Joinery, top: V, long: number, wide: number, across: V, away: V, { back = 0x7a4a26, flank = 0xb98a58, tail = 0.35, tip = 0xe8dcc6, hair = 0.04 } = {}) {
  const line = [[0, 0.1], [0.05, 0.16], [0.12, 0.17], [0.16, 0.2], [0.2, 0.46], [0.26, 0.5], [0.31, 0.3], [0.5, 0.34], [0.68, 0.36], [0.76, 0.52], [0.84, 0.54], [0.9, 0.3], [0.97, 0.16], [1, 0.07]] as const
  const half = (t: number) => {
    let k = 1
    while (k < line.length - 1 && line[k]![0] < t) k++
    const a = line[k - 1]!, b = line[k]!
    return a[1] + (b[1] - a[1]) * ease((t - a[0]) / (b[0] - a[0]))
  }
  const seed = j.rng() * 9, nr = j.plain ? 8 : 40, ni = j.plain ? 4 : 16, dark = j.tone(back, 0.1), pale = j.tone(flank, 0.1)
  const rows = Array.from({ length: nr + 1 }, (_, r) => {
    const t = r / nr, w = half(t) * wide * (1 + 0.03 * Math.sin(t * 31 + seed))
    return Array.from({ length: ni + 1 }, (_, i) => {
      const u = (i / ni) * 2 - 1
      return top.clone().add(v(0, -long * t + 0.03 * u * u * Math.sin(t * 7), 0)).addScaledVector(across, u * w)
        .addScaledVector(away, 0.035 * (1 - u * u) + 0.022 * Math.sin(u * 5 + seed + t * 4) + 0.015 * Math.sin(t * 11 + seed))
    })
  })
  const dye = (r: number, i: number) => {
    const u = Math.abs((i / ni) * 2 - 1)
    return blend(dark, pale, ease(u * 1.25 - 0.1)).multiplyScalar(0.88 + 0.14 * Math.sin(r * 2.1 + i * 1.3 + seed))
  }
  fur(j, rows, () => away, v(0, -1, 0), dye, hair, Math.round(11000 * long * wide))
  if (tail) {
    const at = top.clone().add(v(0, -long * 0.98, 0)).addScaledVector(away, 0.02), brush = (t: number) => wide * (0.05 + 0.13 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)))
    const around = j.plain ? 5 : 14, steps = j.plain ? 3 : 14, white = new Color(tip)
    const tube = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps, p = at.clone().add(v(0, -tail * t, 0)).addScaledVector(across, 0.03 * Math.sin(t * 2.6 + seed))
      return Array.from({ length: around + 1 }, (_, i) => p.clone().addScaledVector(across, Math.cos(turn(i, around)) * brush(t)).addScaledVector(away, Math.sin(turn(i, around)) * brush(t)))
    })
    fur(j, tube, (_, i) => v().addScaledVector(across, Math.cos(turn(i, around))).addScaledVector(away, Math.sin(turn(i, around))), v(0, -1, 0),
      (k) => blend(dark, white, ease((k / steps - 0.72) * 5)).multiplyScalar(0.95), hair * 1.15, 700)
  }
}

/** Skins laid flat on each other, fur up. */
export function peltStack(j: Joinery, at: V, wide: number, deep: number, dyes: readonly (readonly [number, number])[]) {
  dyes.forEach(([back, flank], k) => {
    const n = j.plain ? 3 : 18, seed = j.rng() * 9, dark = j.tone(back, 0.08), pale = j.tone(flank, 0.08), y = at.y + 0.034 * (k + 1)
    const w = wide * (0.92 + 0.12 * j.rng()), d = deep * (0.92 + 0.12 * j.rng())
    const rows = Array.from({ length: n + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, i) => {
      const u = (i / n) * 2 - 1, t = (r / n) * 2 - 1, edge = Math.max(Math.abs(u), Math.abs(t))
      const ragged = 1 + 0.05 * Math.sin(5 * Math.atan2(t, u) + seed) + 0.03 * Math.sin(11 * Math.atan2(t, u))
      return v(at.x + (u * w * ragged) / 2, y + 0.012 * Math.sin(u * 4 + seed) * Math.cos(t * 3) - 0.045 * ease((edge - 0.72) / 0.28), at.z + (t * d * ragged) / 2)
    }))
    const top = k === dyes.length - 1
    fur(j, rows.toReversed(), () => up, v(0.1, -0.1, 0.9), (r, i) => blend(dark, pale, ease(Math.abs((i / n) * 2 - 1) * 1.3 - 0.2)).multiplyScalar(0.88 + 0.12 * Math.sin(r * 1.7 + i * 2.3 + seed)), 0.045, top ? 2400 : 420, !top)
  })
}

/** A cast antler lying on its curve. */
export function antler(j: Joinery, at: V, size: number, yaw: number) {
  const c = j.tone(0x8a6a48, 0.1), pale = new Color(0xdac9a6), cos = Math.cos(yaw), sin = Math.sin(yaw)
  const p = (x: number, y: number, z: number) => v(at.x + (x * cos + z * sin) * size, at.y + y * size, at.z + (z * cos - x * sin) * size)
  const shade = (t: number, a: number) => blend(c, pale, ease((t - 0.7) * 3)).multiplyScalar(0.84 + 0.16 * Math.sin(a * 5 + t * 21))
  limb(j, [[p(0, 0.05, 0), 0.05 * size], [p(0.05, 0.05, 0), 0.036 * size], [p(0.3, 0.09, 0.14), 0.031 * size], [p(0.62, 0.12, 0.13), 0.027 * size], [p(0.9, 0.08, -0.04), 0.018 * size], [p(1.06, 0.04, -0.2), 0.004 * size]], shade)
  for (const [x, y, z, dx, dy, dz, l] of [[0.07, 0.05, 0.02, 0.5, 0.2, 1, 0.26], [0.34, 0.09, 0.14, 0.35, 0.5, 1, 0.3], [0.62, 0.12, 0.13, 0.7, 0.3, 0.9, 0.27], [0.84, 0.09, 0, 0.9, 0.25, 0.5, 0.2]] as const) {
    const m = l / Math.hypot(dx, dy, dz)
    limb(j, [[p(x, y, z), 0.026 * size], [p(x + dx * m * 0.5, y + dy * m * 0.32, z + dz * m * 0.55), 0.018 * size], [p(x + dx * m * 0.8, y + dy * m, z + dz * m), 0.003 * size]], shade, 10)
  }
}

const forged = 0x47474b
/** A bar as it leaves the hammer: four-sided, dented, scaled. */
export function ironBar(j: Joinery, from: V, to: V, half = 0.014) {
  const steps = j.plain ? 1 : 16, axis = v().subVectors(to, from).normalize(), side = v().crossVectors(axis, up).normalize(), over = v().crossVectors(side, axis)
  const c = j.tone(forged, 0.16), seed = j.rng() * 9
  const section = [[-1, -0.7], [-0.7, -1], [0.7, -1], [1, -0.7], [1, 0.7], [0.7, 1], [-0.7, 1], [-1, 0.7], [-1, -0.7]] as const
  const rows = Array.from({ length: steps + 1 }, (_, k) => {
    const t = k / steps, end = k === 0 || k === steps ? 0.82 : 1
    return section.map(([s, h], i) => from.clone().lerp(to, t).addScaledVector(side, s * half * end * (1 + 0.07 * Math.sin(k * 2.4 + i + seed))).addScaledVector(over, h * half * 0.8 * end * (1 + 0.09 * Math.sin(k * 3.3 + 2 * i + seed))))
  })
  j.sheet('plain', rows, (k, i) => blend(c, 0x6e4a35, 0.25 + 0.25 * Math.sin(k * 1.9 + i * 0.8 + seed)).multiplyScalar(i > 3 && i < 7 ? 1.15 : 0.8))
  for (const [k, dir] of [[0, -1], [steps, 1]] as const) j.face('plain', rows[k]!.slice(0, 8), rows[k]![0]!.clone().addScaledVector(axis, -dir), c.clone().multiplyScalar(1.1))
}

/** An axe head lying flat, its edge ground bright. `ahead` points at the edge. */
export function axeHead(j: Joinery, at: V, size: number, yaw: number, beard = 0.35) {
  const n = j.plain ? 3 : 18, m = j.plain ? 2 : 8, c = j.tone(0x4d4d52, 0.12), bright = new Color(0xb9bcc0), seed = j.rng() * 9
  const cos = Math.cos(yaw), sin = Math.sin(yaw)
  const place = (t: number, u: number, face: number) => {
    // From the poll (0) past the eye to the edge (1).
    const flare = ease((t - 0.3) / 0.7), top = 0.2 + 0.24 * flare ** 1.6, low = 0.2 + (0.26 + beard) * flare ** 1.25
    const x = t - 0.1 * (2 * u - 1) ** 2 * flare, z = -top + u * (top + low)
    const thick = (0.13 * (1 - ease((t - 0.2) / 0.35)) + 0.045 * (1 - t) + 0.002) * (1 - 0.25 * (2 * u - 1) ** 4)
    return v(at.x + (x * cos + z * sin) * size, at.y + 0.13 * size + face * thick * size, at.z + (z * cos - x * sin) * size)
  }
  for (const face of [1, -1]) j.sheet('plain', Array.from({ length: n + 1 }, (_, k) => Array.from({ length: m + 1 }, (_, i) => place(k / n, i / m, face))),
    (k, i) => blend(c, bright, ease((k / n - 0.86) * 9)).multiplyScalar(0.86 + 0.14 * Math.sin(k * 1.7 + i * 2.1 + seed)), face < 0)
  for (const u of [0, 1]) j.sheet('plain', [1, -1].map((face) => Array.from({ length: n + 1 }, (_, k) => place(k / n, u, face))), () => c.clone().multiplyScalar(0.75), u === 1)
  j.sheet('plain', [1, -1].map((face) => Array.from({ length: m + 1 }, (_, i) => place(0, i / m, face))), () => c.clone().multiplyScalar(0.8))
}

/** A knife in its handle of birch and horn, lying flat. */
export function knife(j: Joinery, at: V, long: number, yaw: number) {
  if (j.plain) return
  const d = v(Math.cos(yaw), 0, -Math.sin(yaw)), side = v(-d.z, 0, d.x), p = (x: number, z = 0, y = 0) => at.clone().addScaledVector(d, x * long).addScaledVector(side, z * long).add(v(0, y, 0))
  limb(j, [[p(0, 0, 0.011), 0.006], [p(0.03, 0, 0.011), 0.0115], [p(0.2, 0.004, 0.011), 0.0095], [p(0.36, 0, 0.011), 0.0115], [p(0.4, 0, 0.011), 0.008]],
    (t, a) => blend(t < 0.12 || t > 0.86 ? 0xc7b48c : 0x8a5c33, 0x3e2718, 0.25 + 0.2 * Math.sin(a * 3 + t * 40)), 10, 4)
  const steel = new Color(0x9a9da2), edge = new Color(0xd0d3d6), n = 12
  for (const s of [1, -1]) j.sheet('plain', Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n, w = 0.055 * (1 - Math.max(0, (t - 0.62) / 0.38) ** 1.8), x = 0.4 + 0.6 * t
    return [p(x, -0.03 + 0.012 * t, 0.012 + s * 0.0022 * (1 - t)), p(x, -0.03 + w * 0.6, 0.012 + s * 0.0018 * (1 - t)), p(x, -0.03 + w * 1.15, 0.012)]
  }), (_, i) => (i === 2 ? edge : steel).clone().multiplyScalar(0.9 + 0.1 * i), s > 0)
}

/** A riveted kettle with a bail, black outside. */
export function kettle(j: Joinery, at: V, radius: number) {
  const c = new Color(0x2e2c2b), sides = j.plain ? 8 : 40, seed = j.rng() * 9
  shell(j, 'plain', at, j.plain ? 4 : 18, sides, (t, a) => {
    const b = 0.16 + (t * Math.PI * 0.42), dent = 1 + 0.012 * Math.sin(a * 5 + t * 9 + seed)
    return [radius * Math.sin(b) ** 0.75 * dent, radius * 0.86 * (1 - Math.cos(b)) * 1.12]
  }, (t, a) => blend(c, 0x5a4334, 0.3 * t + 0.14 * Math.sin(a * 4 + seed)).multiplyScalar(0.8 + 0.3 * t))
  const rim = radius * Math.sin(0.16 + Math.PI * 0.42) ** 0.75, top = radius * 0.86 * (1 - Math.cos(0.16 + Math.PI * 0.42)) * 1.12
  if (j.plain) return
  shell(j, 'plain', at, 9, sides, (t) => [rim * (1 - 0.02) * Math.cos((t * Math.PI) / 2) ** 0.7, top - t * (top - 0.02)], (t) => new Color(0x3a3532).multiplyScalar(1 - 0.6 * t))
  const ring = (r: number, y: number, thick: number) => cord(j, Array.from({ length: 25 }, (_, i) => at.clone().add(v(Math.cos(turn(i, 24)) * r, y, Math.sin(turn(i, 24)) * r))), thick, new Color(0x3f3c3a), { rope: false, fine: 2, sides: 8 })
  ring(rim, top, 0.007)
  for (let i = 0; i < 16; i++) j.ball('plain', at.clone().add(v(Math.cos(turn(i, 16)) * (rim + 0.001), top - 0.045, Math.sin(turn(i, 16)) * (rim + 0.001))), 0.006, new Color(0x55504c), { sides: 8 })
  cord(j, Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return at.clone().add(v(Math.cos(a) * rim * 1.01, top + 0.01 + Math.sin(a) * radius * 0.35, Math.sin(a) * radius * 0.72)) }), 0.0065, new Color(0x4a4643), { rope: false, fine: 3, sides: 8 })
}

/** Forged links lying or hanging along a line of points. */
export function chain(j: Joinery, path: readonly V[], link = 0.05) {
  if (j.plain) return
  const long = path.slice(1).reduce((l, p, i) => l + p.distanceTo(path[i]!), 0), count = Math.floor(long / (link * 0.72))
  const spot = (d: number): [V, V] => {
    let k = 1
    for (; k < path.length - 1 && d > path[k]!.distanceTo(path[k - 1]!); k++) d -= path[k]!.distanceTo(path[k - 1]!)
    const a = path[k - 1]!, b = path[k]!, l = a.distanceTo(b)
    return [a.clone().lerp(b, Math.min(1, d / l)), v().subVectors(b, a).normalize()]
  }
  for (let n = 0; n < count; n++) {
    const [at, ahead] = spot((n + 0.5) * link * 0.72), flat = v().crossVectors(ahead, Math.abs(ahead.y) > 0.8 ? v(0, 0, 1) : up).normalize(), over = v().crossVectors(flat, ahead)
    const side = flat.clone().multiplyScalar(n % 2 ? 0.92 : 0.38).addScaledVector(over, n % 2 ? 0.38 : -0.92)
    cord(j, Array.from({ length: 11 }, (_, i) => { const a = turn(i, 10); return at.clone().addScaledVector(ahead, Math.cos(a) * link * 0.5).addScaledVector(side, Math.sin(a) * link * 0.3) }), link * 0.085, new Color(0x55524f).multiplyScalar(0.8 + 0.3 * j.rng()), { rope: false, fine: 1, sides: 6 })
  }
}

/** Amber on a string along a curve of points. */
export function beads(j: Joinery, path: readonly V[], size: number, dyes: readonly number[] = [0xd07a1a, 0xb4530f, 0xe0a238]) {
  if (j.plain) return
  for (let k = 0; k + 1 < path.length; k++) {
    const a = path[k]!, b = path[k + 1]!, n = Math.max(1, Math.round(a.distanceTo(b) / (size * 1.7)))
    for (let i = 0; i < n; i++) j.ball('plain', a.clone().lerp(b, i / n), size * (0.75 + 0.5 * j.rng()), new Color(dyes[Math.floor(j.rng() * dyes.length)]!), { sides: 12, tall: 0.86, foot: 0.7 })
  }
}

/** A heap of coarse salt or meal, with grains at its foot. */
export function heap(j: Joinery, at: V, radius: number, height: number, color = 0xe9e6dc, grains = 90) {
  const c = new Color(color), seed = j.rng() * 9
  shell(j, 'plain', at, j.plain ? 3 : 16, j.plain ? 8 : 40, (t, a) => [radius * (1 - t) * (1 + 0.05 * Math.sin(3 * a + seed) + 0.03 * Math.sin(8 * a + 9 * t)), height * (1 - (1 - t) ** 1.7) * (1 + 0.05 * (1 - t) * Math.sin(5 * a + seed + 7 * t))],
    (t, a) => c.clone().multiplyScalar(0.86 + 0.08 * t + 0.09 * Math.sin(a * 17 + t * 43) * Math.sin(a * 29 - t * 31)))
  if (!j.plain) for (let i = 0; i < grains; i++) {
    const a = j.rng() * 6.28, r = radius * (0.25 + 0.75 * j.rng() ** 0.5), h = 1 - (r / radius) ** 1.7
    j.ball('plain', at.clone().add(v(Math.cos(a) * r, height * h, Math.sin(a) * r)), 0.0022 + 0.0022 * j.rng(), c, { sides: 6 })
  }
}

/** A balance on a post: two copper pans on cords. */
export function scales(j: Joinery, at: V, size: number) {
  const wood = j.tone(0x6b4a2e, 0.08), copper = new Color(0xa8683c), top = at.clone().add(v(0, size, 0))
  j.board(at.x, at.y + 0.015, at.z, 0.2, 0.03, 0.14, 0x68472d)
  j.log(at.clone(), top, 0.014, wood, { sides: 12, joints: 3, crook: 0.04, groove: 0.1 })
  if (j.plain) return
  const tilt = 0.06, arm = size * 0.55, y = size * 0.93
  const end = (s: number) => at.clone().add(v(s * arm, y - s * tilt * arm, 0.02))
  limb(j, [[end(-1), 0.004], [at.clone().add(v(-arm * 0.4, y + tilt * arm * 0.4, 0.02)), 0.007], [at.clone().add(v(0, y, 0.02)), 0.01], [at.clone().add(v(arm * 0.4, y - tilt * arm * 0.4, 0.02)), 0.007], [end(1), 0.004]], () => new Color(0x4d4a47))
  for (const s of [-1, 1]) {
    const hook = end(s), pan = hook.clone().add(v(0, -size * 0.56, 0)), r = size * 0.24
    for (let i = 0; i < 3; i++) { const a = turn(i, 3) + 0.4; cord(j, [hook, pan.clone().add(v(Math.cos(a) * r, 0.02, Math.sin(a) * r))], 0.0014, new Color(0x7d6a4a), { fine: 1, sides: 4, rope: false }) }
    shell(j, 'plain', pan, 9, 28, (t) => [r * t, 0.022 * t * t], (t, a) => copper.clone().multiplyScalar(0.75 + 0.3 * t + 0.08 * Math.sin(a * 3)))
    if (s > 0) heap(j, pan.clone().add(v(0, 0.004, 0)), r * 0.62, r * 0.36)
    else for (const [x, z] of [[0.01, 0.01], [-0.02, -0.012]] as const) j.turned('plain', pan.x + x, pan.y + 0.004, pan.z + z, [[0.011, 0], [0.012, 0.003], [0.012, 0.014], [0, 0.015]], new Color(0x6a655e), 14)
  }
}
