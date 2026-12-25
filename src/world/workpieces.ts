// What people work at in the harbour and the mining village: a boat on the
// stocks, an anvil, a bin of ore, and the tools for them. Seen from an arm's
// length, so nothing here is a bare box: edges are worn, curves are smooth.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { stone } from './fjord-forms.ts'
import type { Yard } from './fjord-carpentry.ts'
import { projectTimber } from './grain.ts'

type Point = readonly [number, number, number]

/** A box with worn edges. `radius` is how much wear there is, in metres. */
export function worn(w: number, h: number, d: number, radius = 0.012) {
  return new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, Math.min(w, h, d) * 0.3))
}

/** The same as a board, with the grain along it; `seed` tells one from the next. */
const lath = (w: number, h: number, d: number, radius?: number, seed = w * 7 + h * 3 + d * 5) => projectTimber(worn(w, h, d, radius), seed)

/**
 * A skin through rows of points. Every row has as many points; `closed` rows
 * run in a ring. The front is to the left of a row, seen toward the next one.
 */
export function skin(rows: readonly (readonly Point[])[], closed = false) {
  const n = rows[0]!.length, index: number[] = []
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n)
      index.push(a, b, a + n, b, b + n, a + n)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A section across a forged or carved piece: its middle along x, and how high and deep it is. */
type Section = readonly [x: number, y: number, high: number, deep: number]

/**
 * A solid drawn through sections along x. `square` runs from 2, a round bar,
 * to about 9, a square one with soft corners.
 */
export function drawn(sections: readonly Section[], square: number, sides = 32) {
  const pow = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / square)
  // Turned with the way it is drawn, so that the front is always outside.
  const way = sections.at(-1)![0] > sections[0]![0] ? -1 : 1
  const ring = ([x, y, high, deep]: Section): Point[] => Array.from({ length: sides }, (_, i) => {
    const a = (way * i / sides) * Math.PI * 2
    return [x, y + (high / 2) * pow(Math.sin(a)), (deep / 2) * pow(Math.cos(a))]
  })
  // The ends are rounded off and closed in the middle.
  const first = sections[0]!, last = sections.at(-1)!
  const cap = ([x, y, high, deep]: Section, out: number): Section[] => {
    const r = Math.min(high, deep) * 0.12
    return [[x + out * r, y, 0, 0], [x + out * r, y, high - 2 * r, deep - 2 * r], [x + out * r * 0.7, y, high - 0.6 * r, deep - 0.6 * r]]
  }
  const all = [...cap(first, way), ...sections, ...cap(last, -way).reverse()]
  return skin(all.map(ring), true)
}

/** An anvil 0.8 m from heel to horn, the horn toward −x. Its face is at 0, its foot at −0.38. */
export function anvil() {
  const body = drawn([
    [0.38, -0.05, 0.08, 0.15], [0.2, -0.055, 0.108, 0.165], [0.1, -0.062, 0.124, 0.17], [-0.12, -0.062, 0.124, 0.17],
    [-0.135, -0.066, 0.106, 0.166], [-0.2, -0.066, 0.1, 0.142], [-0.28, -0.062, 0.078, 0.1], [-0.35, -0.054, 0.05, 0.06], [-0.41, -0.043, 0.02, 0.022],
  ], 7, 40)
  // The waist stands on end: drawn along x and turned up.
  const waist = drawn([
    [-0.37, 0, 0.36, 0.27], [-0.33, 0, 0.36, 0.27], [-0.3, 0, 0.3, 0.21], [-0.25, 0, 0.21, 0.14],
    [-0.19, 0, 0.19, 0.125], [-0.14, 0, 0.24, 0.145], [-0.1, 0, 0.32, 0.16],
  ], 5, 36).rotateZ(Math.PI / 2)
  return [body, waist] as const
}

/** A smith's cross-peen hammer head: the shaft goes through along x, the striking face is at +y. */
export function hammerHead() {
  return drawn([
    [-0.064, 0, 0.05, 0.05], [-0.053, 0, 0.055, 0.055], [-0.036, 0, 0.046, 0.046], [-0.02, 0, 0.056, 0.05],
    [0.02, 0, 0.056, 0.05], [0.034, 0, 0.05, 0.042], [0.05, 0, 0.047, 0.024], [0.066, 0, 0.044, 0.011],
  ], 4.5, 28).rotateZ(-Math.PI / 2)
}

/** The head of an oak mallet, on end along y, flared and split at the rims. */
export function malletHead() {
  return drawn([
    [-0.069, 0, 0.106, 0.106], [-0.056, 0, 0.117, 0.117], [-0.026, 0, 0.11, 0.11], [0.026, 0, 0.11, 0.11],
    [0.056, 0, 0.117, 0.117], [0.069, 0, 0.106, 0.106],
  ], 2.2, 28).rotateZ(Math.PI / 2)
}

/** A shaft along x from the butt at 0, oval, swelling at the grip and the eye. */
export function shaft(length: number, radius = 0.0145) {
  return drawn([0, 0.05, 0.2, 0.42, 0.66, 0.88, 1].map((t): Section => {
    const r = radius * [1.06, 1.24, 1.14, 0.96, 0.9, 1, 0.96][[0, 0.05, 0.2, 0.42, 0.66, 0.88, 1].indexOf(t)]!
    return [t * length, 0, r * 2.35, r * 1.75]
  }), 2.3, 16)
}

const length = 3.05, beam = 0.96
/**
 * A place on the skin of the boat: `t` from stem to stem (−1 to 1), `s` from
 * the keel (0) to the sheer (1), `out` metres off the skin.
 */
export function boatSkin(t: number, s: number, out = 0): Point {
  const fine = Math.max(0, 1 - t * t), wide = beam * fine ** 0.62
  const keel = 0.4 * Math.abs(t) ** 4.2, sheer = 0.74 + 0.34 * Math.abs(t) ** 2.6
  const a = (s * Math.PI) / 2
  // Round in the bilge amidships, a sharp V toward the stems.
  const v = Math.abs(t) ** 2, across = Math.sin(a) ** 0.86 * (1 - v) + s * v, up = (1 - Math.cos(a)) ** 1.15 * (1 - v) + s * v
  const flat = T.MathUtils.lerp(0.35, 0.9, s)
  return [wide * across + out * flat, keel + (sheer - keel) * up - out * (1 - flat), t * length * (1 + 0.09 * s * Math.abs(t) ** 3)]
}

/** A clinker-built boat under repair, 6 m long, along z with its keel at y = 0. */
export function boatOnStocks(b: Yard) {
  const rows = 7, stations = 40, thick = 0.02
  const tarred = [0x3a291e, 0x46301f, 0x3f2c20, 0x4d3623, 0x443020, 0x513925, 0x5a4029]
  const iron = 0x2d2a28
  const plank = (side: 1 | -1, row: number, from: number, to: number, color: number) => {
    // Each strake laps the one below, its lower edge standing proud.
    const low = row / rows - (row ? 0.022 : 0), high = (row + 1) / rows
    const n = Math.max(6, Math.round(((to - from) / 2) * stations))
    const at = (i: number, s: number, out: number): Point => {
      const t = from + ((to - from) * i) / n, [x, y, z] = boatSkin(t, s, out * (1 - t ** 6))
      return [side * x, y, z]
    }
    const strip = (edges: readonly (readonly [number, number])[], flip = false) => {
      const g = Array.from({ length: n + 1 }, (_, i) => edges.map(([s, out]) => at(i, s, out)))
      if (flip === (side === 1)) for (const row of g) row.reverse()
      b.part(skin(g), color)
    }
    const lip = row ? thick : 0, mid = (low + high) / 2
    strip([[low, lip + thick], [mid, lip / 2 + thick], [high, thick]])
    strip([[low, lip], [mid, lip / 2], [high, 0]], true)
    strip([[low, lip], [low, lip + thick]], true)
    strip([[high, 0], [high, thick]])
    // Clench nails along the lap.
    if (row) for (let i = 1; i < n; i++) {
      const [x, y, z] = at(i + 0.5 * (row % 2), low + 0.012, lip + thick)
      if (Math.abs(z) < length * 0.93) b.part(new T.SphereGeometry(0.009, 6, 4).translate(x, y, z), iron, 'rock')
    }
  }
  for (const side of [-1, 1] as const)
    for (let row = 0; row < rows; row++)
      // The boat builder is replacing the sheer strake on the near side.
      if (side < 0 && row === rows - 1) {
        plank(side, row, -0.985, -0.18, tarred[row]!)
        plank(side, row, -0.17, 0.985, 0xb58a5b)
      } else plank(side, row, -0.985, 0.985, tarred[row]!)
  // Keel, and stems that rise out of it past the sheer.
  const ends = (t: number): Point => {
    const s = Math.min(1, Math.max(0, (Math.abs(t) - 1) * 2)), over = Math.max(0, Math.abs(t) - 1.5)
    const [, y, z] = boatSkin(Math.sign(t) * Math.min(1, Math.abs(t)), s)
    return [0, y + over * 0.95, z + Math.sign(t) * over * 0.1]
  }
  const back = Array.from({ length: 61 }, (_, i) => ends(((i - 30) / 30) * 1.78))
  b.part(skin(back.map(([, y, z], i) => {
    const [, y0, z0] = back[Math.max(0, i - 1)]!, [, y1, z1] = back[Math.min(60, i + 1)]!
    const d = Math.hypot(y1 - y0, z1 - z0) || 1, ny = (z1 - z0) / d, nz = -(y1 - y0) / d
    const taper = 1 - 0.55 * T.MathUtils.smoothstep(Math.abs(i - 30) / 30, 0.86, 1)
    return Array.from({ length: 16 }, (_, k): Point => {
      const a = (k / 16) * Math.PI * 2, p = (q: number) => Math.sign(q) * Math.abs(q) ** 0.45
      const out = 0.052 * taper * p(Math.sin(a)) - 0.03
      return [0.034 * taper * p(Math.cos(a)), y + out * ny, z + out * nz]
    })
  }), true), 0x4a3423)
  for (const end of [back[0]!, back[60]!]) b.part(new T.SphereGeometry(0.03, 14, 10).scale(1, 0.75, 1.5).translate(0, end[1], end[2]), 0x4a3423)
  // Grown frames, gunwales and thwarts.
  const tube = (points: readonly Point[], r: number, color: number) =>
    b.part(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), points.length * 3, r, 8), color)
  for (const t of [-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72]) {
    const half = [0.04, 0.2, 0.4, 0.6, 0.8, 0.97].map((s) => boatSkin(t, s, -0.022))
    tube([...half.map(([x, y, z]): Point => [-x, y, z]).reverse(), ...half], 0.028, 0x7d5d3e)
  }
  for (const side of [-1, 1])
    tube(Array.from({ length: 15 }, (_, i) => {
      const [x, y, z] = boatSkin(-0.95 + (i / 14) * 1.9, 0.985, -0.012)
      return [side * x, y, z] as Point
    }), 0.026, 0x6d4f34)
  for (const t of [-0.48, 0, 0.48]) {
    const [x, y, z] = boatSkin(t, 0.72)
    b.part(lath(x * 2 - 0.02, 0.036, 0.2).translate(0, y, z), 0x8c6a47, 'wood', true)
  }
  // Wooden clamps hold the new strake until it is riveted.
  for (const t of [-0.1, 0.12, 0.36, 0.6]) {
    const [x, y, z] = boatSkin(t, 0.97)
    for (const [dx, tilt] of [[0.052, 0.07], [-0.052, -0.07]] as const)
      b.part(lath(0.034, 0.3, 0.044, 0.008).rotateZ(tilt).translate(-(x + dx), y + 0.04, z), 0xa37c51, 'wood', true)
    b.part(lath(0.13, 0.026, 0.03, 0.006).translate(-x, y + 0.13, z), 0x7a5a3b, 'wood', true)
  }
}

/** A bin of split ore, boards on corner posts; `x`, `z` its middle. */
export function oreBin(b: Yard, x: number, z: number) {
  const w = 2.18, d = 1.2
  for (let i = 0; i < 3; i++) {
    const y = 0.15 + 0.245 * i, tone = [0x7a5638, 0x8a6240, 0x80593a][i]!
    for (const side of [-1, 1]) {
      b.part(lath(w, 0.225, 0.055).rotateZ(0.006 * Math.sin(i * 5 + side)).translate(x, y, z + (side * d) / 2), tone, 'wood', true)
      b.part(lath(0.055, 0.225, d - 0.05).rotateX(0.008 * Math.sin(i * 3 + side)).translate(x + side * (w / 2 - 0.05), y, z), tone, 'wood', true)
    }
  }
  for (const i of [-1, 0, 1]) for (const side of [-1, 1])
    b.part(lath(0.085, 0.82, 0.075, 0.016).translate(x + i * (w / 2 - 0.16), 0.4, z + side * (d / 2 + 0.058)), 0x5b4029, 'wood', true)
  for (let i = 0; i < 48; i++) {
    const u = (i % 8) / 7 - 0.5, v = Math.floor(i / 8) / 5 - 0.5, size = 0.125 + 0.04 * Math.sin(i * 7.3)
    const heap = 0.17 * (1 - (2 * u) ** 2) * (1 - (2 * v) ** 2)
    b.part(stone(i + 200, true).scale(size * 1.15, size * 0.85, size).rotateY(i * 1.7).rotateX(Math.sin(i * 3.1) * 0.5)
      .translate(x + u * (w - 0.52) + 0.02 * Math.sin(i * 5), 0.66 + heap + 0.03 * Math.sin(i * 2.3), z + v * (d - 0.44)),
    i % 3 ? [0x6b4432, 0x5d3b2c, 0x74503a][i % 4 % 3]! : 0x4d4b4b, 'rock')
  }
}

/** A spoked wheel with an iron tyre, `r` over the tyre, turning about x. */
export function cartWheel(b: Yard, x: number, y: number, z: number, r: number, spokes = 10) {
  // A ring with soft corners: outside, one face, inside, the other face.
  const ring = (inner: number, outer: number, half: number) => {
    const c = Math.min(outer - inner, half) * 0.35
    const profile = [
      [outer, -half + c], [outer, half - c], [outer - c, half], [inner + c, half],
      [inner, half - c], [inner, -half + c], [inner + c, -half], [outer - c, -half], [outer, -half + c],
    ].map(([a, h]) => new T.Vector2(a, h))
    return new T.LatheGeometry(profile, 56).rotateZ(Math.PI / 2).translate(x, y, z)
  }
  b.part(ring(r - 0.095, r - 0.012, 0.036), 0x6d4d34)
  b.part(ring(r - 0.014, r, 0.031), 0x3a3633, 'rock')
  const nave = [[0, -0.14], [0.05, -0.14], [0.058, -0.13], [0.07, -0.06], [0.088, -0.03], [0.09, 0.03], [0.07, 0.06], [0.058, 0.13], [0.05, 0.14], [0, 0.14]]
  b.part(new T.LatheGeometry(nave.map(([a, h]) => new T.Vector2(a, h)), 28).rotateZ(Math.PI / 2).translate(x, y, z), 0x7d5a3b)
  for (const side of [-1, 1])
    b.part(new T.TorusGeometry(0.061, 0.008, 8, 28).rotateY(Math.PI / 2).translate(x + side * 0.115, y, z), 0x3a3633, 'rock')
  for (let i = 0; i < spokes; i++) {
    const a = (i * Math.PI * 2) / spokes, at = (q: number) => [x, y + q * Math.sin(a), z + q * Math.cos(a)]
    b.beam(at(0.07), at(r - 0.09), 0.023, 0x8f6a45)
  }
}

/**
 * A ridge tent of heavy cloth over a pole along z, `wide` to each side, open
 * toward `front`. The cloth hangs between ridge and pegs, and lifts off the
 * ground between them; the far end is closed by a gable.
 */
export function tent(b: Yard, wide: number, high: number, from: number, to: number, color: number, front: 1 | -1) {
  const across = 56, along = 48, pegs = 4
  const hem = (v: number) => 0.075 * Math.abs(Math.sin(v * pegs * Math.PI)) ** 1.3
  const at = (u: number, v: number): Point => {
    const s = Math.abs(u), side = Math.sign(u)
    // Folds run up from the pegs and die out toward the ridge.
    const fold = 0.026 * s ** 1.5 * Math.cos(v * pegs * Math.PI * 2) + 0.007 * Math.sin(v * 37 + s * 9 + side)
    const hang = 0.075 * Math.sin(Math.PI * s) + fold * Math.min(1, s * 4)
    return [
      side * (wide * s - hang * high / Math.hypot(wide, high)),
      Math.max(high * (1 - s) + hem(v) * s ** 5 - hang * wide / Math.hypot(wide, high) - 0.035 * Math.sin(Math.PI * v) * (1 - s), 0.012),
      from + (to - from) * v,
    ]
  }
  // Sewn from lengths of cloth, dark in the seams and dirty near the ground.
  const tinted = (g: T.BufferGeometry, shade: (i: number) => number) => {
    g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: g.attributes.position!.count }, (_, i) => Array(3).fill(shade(i)) as number[]).flat(), 3))
    return g
  }
  const rows = Array.from({ length: along + 1 }, (_, j) => Array.from({ length: across + 1 }, (_, i) => at((i / across) * 2 - 1, j / along)))
  b.part(tinted(skin(rows), (i) => {
    const s = Math.abs(((i % (across + 1)) / across) * 2 - 1), v = Math.floor(i / (across + 1)) / along
    const seam = 1 - 0.22 * Math.exp(-(((v * 5) % 1 - 0.5) ** 2) * 900)
    return seam * (1 - 0.4 * T.MathUtils.smoothstep(s, 0.72, 1)) * (0.94 + 0.06 * Math.sin(v * 23 + s * 5))
  }), color, 'cloth')
  // The gable hangs in soft pleats from the closed end.
  const end = front < 0 ? 1 : 0, back = front < 0 ? to : from
  const pleats = Array.from({ length: 25 }, (_, j) => Array.from({ length: across + 1 }, (_, i): Point => {
    const u = (i / across) * 2 - 1, [x, y] = at(u, end), down = j / 24
    return [x, 0.012 + (y - 0.012) * (1 - down), back + front * (0.05 + 0.03 * down * Math.sin(u * 21) + 0.05 * down)]
  }))
  b.part(tinted(skin(pleats), (i) => 0.86 - 0.34 * T.MathUtils.smoothstep(Math.floor(i / (across + 1)) / 24, 0.6, 1)), color, 'cloth')
  for (const side of [-1, 1])
    for (let i = 0; i <= pegs; i++) {
      const [x, y, z] = at(side, i / pegs)
      b.beam([x + side * 0.1, 0.12, z], [x + side * 0.02, -0.12, z], 0.016, 0x8f6a45)
      b.beam([x, y + 0.01, z], [x + side * 0.095, 0.09, z], 0.007, 0xb99a68)
    }
}

/** A horn lantern: the light, and the iron foot and cap that hold it. */
export function lantern(b: Yard, x: number, y: number, z: number, r: number, h: number, iron: number) {
  b.part(new T.CylinderGeometry(r, r, h, 28).translate(x, y, z), 0xffb34b, 'pane')
  const cap = [[0, 0.075], [0.02, 0.07], [r * 0.5, 0.045], [r * 1.18, 0.012], [r * 1.2, 0], [r * 1.12, -0.022], [0, -0.022]]
  const foot = [[0, 0.02], [r * 1.12, 0.02], [r * 1.2, 0], [r * 1.16, -0.03], [0, -0.034]]
  for (const [profile, to] of [[cap, h / 2 + 0.01], [foot, -h / 2 - 0.005]] as const)
    b.part(new T.LatheGeometry([...profile].reverse().map(([a, up]) => new T.Vector2(a, up)), 32).translate(x, y + to, z), iron, 'rock')
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3, at = (up: number) => [x + r * 1.05 * Math.sin(a), y + up, z + r * 1.05 * Math.cos(a)]
    b.beam(at(-h / 2), at(h / 2), 0.008, iron)
  }
}
