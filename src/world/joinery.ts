// The carpenter's bench for the houses of Ravnhavn and beyond: hewn logs that
// cross at the corners, split shakes laid in courses, turf roofs on birch
// bark, rubble footings and carved gables. Everything is written straight
// into a few vertex lists, one per surface, with the grain running along each
// piece and its shade in the vertex colour. Pure geometry; no materials.
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three'
import { random } from './cove.ts'
import { stone as roughStone } from './fjord-forms.ts'

export type Finish = 'wood' | 'stone' | 'sod' | 'plain' | 'cloth'
type V = Vector3
export type Point = readonly [number, number, number]
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
/** Texture repeats per metre along and across the grain. */
const along = 0.56,
  across = 0.92

interface List {
  position: number[]
  normal: number[]
  color: number[]
  uv: number[]
  index: number[]
}

/** Timber as it weathers: under the eaves, in the open, and tarred. */
export const palette = {
  warm: 0x87643f,
  grey: 0x7f7565,
  dark: 0x4e3727,
  tar: 0x33251c,
  pale: 0xb08a5c,
  shake: 0x6d5f50,
  bark: 0x9c8f7a,
  sod: 0x5d6237,
  soil: 0x4a3a28,
  stone: 0x78756c,
} as const

export interface RoofSpot {
  at: Vector3
  up: Vector3
  tone: Color
}
export interface Roof {
  /** Middle of the ridge; the ridge runs along x. */
  x: number
  y: number
  z: number
  /** Length along the ridge and the depth of the house, overhangs included. */
  length: number
  depth: number
  /** Drop from the ridge to the edge of the eaves. */
  drop: number
  /** How far the old ridge has settled in the middle. */
  sag?: number
}

export class Joinery {
  private lists = new Map<Finish, List>()
  readonly rng: () => number
  /** Plain work leaves out what cannot be seen from afar. */
  readonly plain: boolean
  constructor(seed: number, plain = false) {
    this.rng = random(seed)
    this.plain = plain
  }
  private list(finish: Finish) {
    let list = this.lists.get(finish)
    if (!list) this.lists.set(finish, (list = { position: [], normal: [], color: [], uv: [], index: [] }))
    return list
  }
  /** A colour near `hex`: no two pieces of timber have the same tone. */
  tone(hex: number, spread = 0.2) {
    const c = new Color(hex)
    const light = 1 + (this.rng() - 0.5) * 2 * spread
    const warm = 1 + (this.rng() - 0.5) * 0.12
    return c.setRGB(c.r * light * warm, c.g * light, (c.b * light) / warm)
  }

  /** A flat face, turned away from `inside`. The first edge follows the grain.
   * `lit` is the way it takes the light, if not its own (hair on a pelt). */
  face(finish: Finish, corners: readonly V[], inside: V, colors: Color | readonly Color[], offset = 0, lit?: V) {
    const list = this.list(finish)
    const [a, b, , d] = corners as [V, V, V, V]
    const e = v().subVectors(b, a), f = v().subVectors(d ?? corners[2]!, a)
    const n = v().crossVectors(e, f).normalize()
    const flip = n.dot(v().subVectors(inside, a)) > 0
    if (flip) n.negate()
    const u = e.clone().normalize(), w = v().crossVectors(n, u)
    const base = list.position.length / 3
    corners.forEach((p, i) => {
      list.position.push(p.x, p.y, p.z)
      const l = lit ?? n
      list.normal.push(l.x, l.y, l.z)
      const c = colors instanceof Color ? colors : colors[i]!
      list.color.push(c.r, c.g, c.b)
      const q = v().subVectors(p, a)
      list.uv.push(offset + q.dot(u) * along, offset * 1.7 + q.dot(w) * across)
    })
    for (let i = 2; i < corners.length; i++)
      if (flip) list.index.push(base, base + i, base + i - 1)
      else list.index.push(base, base + i - 1, base + i)
  }

  /**
   * A sawn or hewn piece between two ends. Each end is a rectangle given by
   * its centre and half sizes along `side` and `up`.
   */
  piece(finish: Finish, from: V, to: V, side: V, up: V, half: readonly [number, number], color: Color,
    { end = half, rough = 0, hidden = '' }: { end?: readonly [number, number]; rough?: number; hidden?: string } = {}) {
    const r = () => (this.rng() - 0.5) * 2 * rough
    const corner = (p: V, [s, u]: readonly [number, number], i: number, j: number) =>
      p.clone().addScaledVector(side, i * s + r()).addScaledVector(up, j * u + r())
    const A = [corner(from, half, -1, -1), corner(from, half, 1, -1), corner(from, half, 1, 1), corner(from, half, -1, 1)]
    const B = [corner(to, end, -1, -1), corner(to, end, 1, -1), corner(to, end, 1, 1), corner(to, end, -1, 1)]
    const inside = from.clone().add(to).multiplyScalar(0.5)
    const offset = this.rng() * 7
    const names = 'bsta' // bottom, side (+), top, away (-)
    for (let k = 0; k < 4; k++) {
      if (hidden.includes(names[k]!)) continue
      const l = (k + 1) % 4
      const shade = color.clone().multiplyScalar(k === 0 ? 0.72 : k === 2 ? 1.05 : 0.93)
      this.face(finish, [A[k]!, B[k]!, B[l]!, A[l]!], inside, shade, offset)
    }
    const grain = color.clone().multiplyScalar(1.12)
    if (!hidden.includes('0')) this.face(finish, [A[0]!, A[1]!, A[2]!, A[3]!], inside, grain, offset)
    if (!hidden.includes('1')) this.face(finish, [B[0]!, B[1]!, B[2]!, B[3]!], inside, grain, offset)
  }
  /** An upright box by its middle and full sizes; the grain follows the longest side. */
  board(x: number, y: number, z: number, w: number, h: number, d: number, color: number, finish: Finish = 'wood', rough = 0.004) {
    if (this.plain && Math.max(w, h, d) < 0.24) return
    const c = this.tone(color, 0.13)
    const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1), p = v(x, y, z)
    if (w >= h && w >= d) this.piece(finish, p.clone().addScaledVector(X, -w / 2), p.addScaledVector(X, w / 2), Z, Y, [d / 2, h / 2], c, { rough })
    else if (h >= d) this.piece(finish, p.clone().addScaledVector(Y, -h / 2), p.addScaledVector(Y, h / 2), X, Z, [w / 2, d / 2], c, { rough })
    else this.piece(finish, p.clone().addScaledVector(Z, -d / 2), p.addScaledVector(Z, d / 2), X, Y, [w / 2, h / 2], c, { rough })
  }

  /** A round log, a little crooked, with its year rings at the ends. */
  log(from: V, to: V, radius: number, color: Color, { sides = radius < 0.07 ? 9 : 12, joints = 3, crook = 0.06, caps = true, groove = 0.45 } = {}) {
    if (this.plain) {
      if (from.distanceTo(to) < 0.5) return
      sides = 5
      joints = 1
    }
    // No flat broader than 5.5 cm, so the end of a thick log is round close up.
    else sides = Math.max(sides, Math.min(18, Math.round(radius * 114)))
    const list = this.list('wood')
    const axis = v().subVectors(to, from), length = axis.length()
    axis.normalize()
    const side = v().crossVectors(axis, Math.abs(axis.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0)).normalize()
    const up = v().crossVectors(side, axis)
    const taper = 1 + (this.rng() - 0.5) * 0.12, offset = this.rng() * 9
    const base = list.position.length / 3
    const n = v(), p = v()
    const ripple = Array.from({ length: (joints + 1) * 2 }, () => (this.rng() - 0.5) * 2 * crook)
    for (let j = 0; j <= joints; j++) {
      const t = j / joints
      const r = radius * (1 + (t - 0.5) * (taper - 1) * 2 + ripple[j * 2]!)
      for (let i = 0; i <= sides; i++) {
        const a = ((i + 0.5) / sides) * Math.PI * 2
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
        p.copy(from).addScaledVector(axis, t * length).addScaledVector(n, r).addScaledVector(side, ripple[j * 2 + 1]! * radius * 0.5)
        list.position.push(p.x, p.y, p.z)
        list.normal.push(n.x, n.y, n.z)
        // Dark where the next log lies close.
        const shade = 1 - groove * n.y * n.y
        list.color.push(color.r * shade, color.g * shade, color.b * shade)
        list.uv.push(offset + t * length * along, offset + (i / sides) * Math.PI * 2 * radius * across)
      }
    }
    const row = sides + 1
    for (let j = 0; j < joints; j++)
      for (let i = 0; i < sides; i++) {
        const a = base + j * row + i, b = a + row
        list.index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    if (!caps) return
    // Poles and pegs are too thin to show their years.
    const thin = this.plain || radius < 0.07
    for (const end of [0, joints]) {
      const dir = end ? 1 : -1, first = list.position.length / 3, middle = end ? to : from
      // A point of the sawn end: `q` from the pith to the bark, at side `i`.
      // The grain is laid in rings, so that the years show.
      const point = (i: number, q: number, tone: number, turn = i / sides) => {
        const k = (base + end * row + Math.floor(i)) * 3, bulge = 0.012 * (1 - q * q) * dir
        p.set(list.position[k]!, list.position[k + 1]!, list.position[k + 2]!).sub(middle).multiplyScalar(q).add(middle).addScaledVector(axis, bulge)
        list.position.push(p.x, p.y, p.z)
        list.normal.push(axis.x * dir, axis.y * dir, axis.z * dir)
        list.color.push(color.r * tone, color.g * tone * 0.96, color.b * tone * 0.9)
        list.uv.push(offset + turn, offset + q * radius * across * 1.8)
      }
      const face = (a: number, b: number, c: number) => (dir < 0 ? list.index.push(a, b, c) : list.index.push(a, c, b))
      const rings = thin ? [1] : [1, 0.8]
      for (const q of rings) for (let i = 0; i <= sides; i++) point(i, q, q < 1 || thin ? 1.24 : 0.74)
      const inner = first + (rings.length - 1) * row, pith = first + rings.length * row
      for (let i = 0; i < sides; i++) {
        point(i, 0, 0.86, (i + 0.5) / sides)
        face(pith + i, inner + i, inner + i + 1)
        if (rings.length < 2) continue
        face(inner + i, first + i, first + i + 1)
        face(inner + i, first + i + 1, inner + i + 1)
      }
      if (thin) continue
      // Split from the pith as it dried.
      const at = Math.floor(offset * 97) % sides, split = list.position.length / 3
      for (const [i, q] of [[at, 0.12], [at, 0.97], [at + 1, 0.97]] as const) point(i, q, 0.3)
      const wide = 0.007 / radius, tip = split * 3 + 6
      for (let c = 0; c < 3; c++) {
        list.position[tip + c] = list.position[tip + c - 3]! + (list.position[tip + c]! - list.position[tip + c - 3]!) * Math.min(1, wide * 1.6)
        for (const v of [0, 3, 6]) list.position[split * 3 + v + c]! += axis.getComponent(c) * dir * 0.003
      }
      face(split, split + 1, split + 2)
    }
  }

  /** Four walls of crossing logs on a footprint; returns the top of the wall. */
  logWalls(x: number, z: number, w: number, d: number, floor: number, h: number,
    { radius = 0.125, reach = 0.2, tones = [palette.grey, palette.warm] as readonly [number, number] } = {}) {
    const step = radius * 1.72, rows = Math.ceil(h / step)
    const low = new Color(tones[0]), high = new Color(tones[1])
    for (let k = 0; k < rows; k++) {
      const y = floor + radius * 0.8 + ((k + 0.1) * (h - radius)) / rows
      // Bleached near the ground, warm where the eaves keep the rain off.
      const c = () => {
        const t = this.tone(0xffffff, 0.15)
        const under = Math.min(1, k / rows / 0.85)
        return t.multiply(low.clone().lerp(high, under * under * 0.85 + 0.15 * this.rng()))
          .multiplyScalar(k > rows - 3 ? 0.78 : 1)
      }
      for (const side of [-1, 1]) {
        this.log(v(x - w / 2 - reach, y, z + (side * d) / 2), v(x + w / 2 + reach, y, z + (side * d) / 2), radius, c())
        // The other pair lies half a log higher, notched over the first.
        const lift = step / 2
        if (k < rows - 1 || lift < 0.02)
          this.log(v(x + (side * w) / 2, y + lift, z - d / 2 - reach), v(x + (side * w) / 2, y + lift, z + d / 2 + reach), radius, c())
      }
    }
    // Moss and boards behind the chinks.
    const back = 0.05
    for (const side of [-1, 1]) {
      this.board(x, floor + h / 2, z + side * (d / 2 - 0.02), w, h, back, 0x2f2a1d, 'wood', 0)
      this.board(x + side * (w / 2 - 0.02), floor + h / 2, z, back, h, d, 0x2f2a1d, 'wood', 0)
    }
    return floor + h
  }

  /** Upright boards in the triangle between the wall and the roof. */
  gable(x: number, z: number, d: number, base: number, rise: number, out: 1 | -1, color: number = palette.warm) {
    const count = Math.max(6, Math.round(d / (this.plain ? 0.5 : 0.21)) & ~1), wide = d / count
    // Dark boards behind, for whoever looks up from inside.
    this.face('wood', [v(x - out * 0.05, base - 0.1, z - d / 2), v(x - out * 0.05, base - 0.1, z + d / 2), v(x - out * 0.05, base + rise - 0.04, z)], v(x + out, base, z), new Color(0x4a3524))
    for (let i = 0; i < count; i++) {
      const a = -d / 2 + i * wide, b = a + wide
      const top = (q: number) => rise * (1 - Math.abs(q) / (d / 2))
      const h = Math.max(top(a), top(b))
      if (h < 0.04) continue
      const proud = i % 2 && !this.plain ? 0.024 : 0
      const c = this.tone(color, 0.17)
      const X = x + out * proud, thick = 0.05
      const y0 = base - 0.16 - this.rng() * 0.03
      const inside = v(X - out * thick, base, z + (a + b) / 2)
      const at = (q: number, y: number, dx = 0) => v(X + out * (thick / 2) - out * dx, y, z + q)
      const A = at(a + 0.004, y0), B = at(b - 0.004, y0)
      // The board that meets the ridge has a point.
      const peak = a < 0 && b > 0 ? [at(0, base + rise)] : []
      const faceColour = c, dark = c.clone().multiplyScalar(0.6)
      const outline = [A, at(a + 0.004, base + top(a)), ...peak, at(b - 0.004, base + top(b)), B]
      this.face('wood', outline, inside, faceColour, this.rng() * 5)
      if (proud) {
        this.face('wood', [A, at(a + 0.004, base + top(a)), at(a + 0.004, base + top(a), 0.03), at(a + 0.004, y0, 0.03)], inside, dark)
        this.face('wood', [B, at(b - 0.004, base + top(b)), at(b - 0.004, base + top(b), 0.03), at(b - 0.004, y0, 0.03)], inside, dark)
      }
    }
  }

  /** Points on a roof: `u` along the ridge, `s` down the slope, `lift` off it. */
  onRoof(roof: Roof, side: 1 | -1, u: number, s: number, lift: number) {
    const run = roof.depth / 2, slope = Math.hypot(run, roof.drop)
    const c = run / slope, k = roof.drop / slope
    const along = Math.min(1, Math.abs(u) / (roof.length / 2))
    const sag = (roof.sag ?? 0) * (1 - along * along)
    return v(roof.x + u, roof.y - s * k + lift * c - sag, roof.z + side * (s * c + lift * k))
  }
  slope(roof: Roof) {
    return Math.hypot(roof.depth / 2, roof.drop)
  }

  /** The boarding and rafters under any roof, seen from below the eaves. */
  private under(roof: Roof, side: 1 | -1) {
    const s = this.slope(roof), spans = 4
    for (let i = 0; i < spans; i++) {
      const a = roof.length * (i / spans - 0.5), b = roof.length * ((i + 1) / spans - 0.5)
      const at = (u: number, q: number) => this.onRoof(roof, side, u, q, -0.05)
      const above = this.onRoof(roof, side, (a + b) / 2, s / 2, 1)
      this.face('wood', [at(a, 0), at(b, 0), at(b, s), at(a, s)], above, new Color(0x3b2b1f), i)
    }
  }

  /**
   * Split shakes in overlapping courses. `gap` leaves holes: it is asked for
   * the place of each shake, from 0 to 1 along and down the slope. `tint`
   * gives single shakes another colour, such as new ones in a mended roof.
   */
  shakes(roof: Roof, { color = palette.shake as number, exposure = 0.3, wide: broad = 0.195, moss = 0.2,
    gap = undefined as ((u: number, t: number, side: number) => boolean) | undefined,
    tint = undefined as ((u: number, t: number, side: number) => number | undefined) | undefined } = {}) {
    const s = this.slope(roof), rows = Math.ceil(s / exposure), step = s / rows
    const green = new Color(0x4c5528)
    for (const side of [-1, 1] as const) {
      if (!gap) this.under(roof, side)
      for (let k = 0; k < rows; k++) {
        const bottom = s - k * step + 0.04
        if (this.plain) {
          // One board for each metre of a course.
          const parts = Math.max(1, Math.round(roof.length)), wide = roof.length / parts
          for (let i = 0; i < parts; i++) {
            const a = i * wide - roof.length / 2, spot = [(i + 0.5) / parts, (bottom - step / 2) / s, side] as const
            if (gap?.(...spot)) continue
            const c = this.tone(tint?.(...spot) ?? color, 0.12)
            if (this.rng() < moss) c.lerp(green, 0.2)
            const p = (x: number, q: number, y: number) => this.onRoof(roof, side, x, q, y)
            const top = Math.max(0, bottom - step), inside = p(a + wide / 2, bottom - step / 2, -0.4)
            this.face('wood', [p(a, bottom, 0.055), p(a, top, 0.02), p(a + wide, top, 0.02), p(a + wide, bottom, 0.055)], inside, [c, c.clone().multiplyScalar(0.72), c.clone().multiplyScalar(0.72), c], i)
            if (gap) this.face('wood', [p(a, bottom, 0.03), p(a, top, 0), p(a + wide, top, 0), p(a + wide, bottom, 0.03)], p(a, bottom, 1), c.clone().multiplyScalar(0.6), i)
          }
          continue
        }
        let u = -roof.length / 2 - this.rng() * 0.05
        while (u < roof.length / 2 - 0.02) {
          const wide = Math.min(broad * (0.67 + this.rng() * 0.66), roof.length / 2 + 0.03 - u)
          const a = u + 0.004, b = u + wide - 0.004
          u += wide
          const spot = [(a + b) / 2 / roof.length + 0.5, (bottom - step / 2) / s, side] as const
          if (gap?.(...spot)) continue
          const own = tint?.(...spot)
          const ragged = (this.rng() - 0.5) * 0.07, thick = 0.026 + this.rng() * 0.018
          const low = bottom + ragged, high = Math.max(-0.01, bottom - step * 1.75)
          const lift = 0.052 + this.rng() * 0.012, tilt = (this.rng() - 0.5) * 0.012
          const p = (x: number, q: number, y: number) => this.onRoof(roof, side, x, q, y)
          const c = this.tone(own ?? color, own === undefined ? 0.26 : 0.12)
          if (this.rng() < moss * (0.4 + k / rows) && own === undefined) c.lerp(green, 0.25 + 0.4 * this.rng())
          const worn = c.clone().multiplyScalar(1.12), shadow = c.clone().multiplyScalar(0.62)
          const inside = p((a + b) / 2, (low + high) / 2, -0.4)
          const A = p(a, low, lift + tilt), B = p(b, low, lift - tilt), C = p(b, high, 0.012), D = p(a, high, 0.012)
          const a0 = p(a, low, lift + tilt - thick), b0 = p(b, low, lift - tilt - thick)
          // Grain down the slope; the lower end catches the light.
          this.face('wood', [A, D, C, B], inside, [worn, shadow, shadow, worn], this.rng() * 6)
          this.face('wood', [A, B, b0, a0], p((a + b) / 2, low - 0.3, lift), c.clone().multiplyScalar(0.55), this.rng() * 6)
          const middle = p((a + b) / 2, low - 0.05, lift - thick / 2)
          this.face('wood', [A, a0, D], middle, shadow)
          this.face('wood', [B, b0, C], middle, shadow)
          if (gap) this.face('wood', [a0, D, C, b0], p((a + b) / 2, (low + high) / 2, 0.4), shadow)
        }
      }
    }
    // Two boards nailed over the ridge.
    for (const side of [-1, 1] as const)
      for (let i = 0; i < 3; i++) {
        const a = roof.length * (i / 3 - 0.5) - (i ? 0 : 0.04), b = roof.length * ((i + 1) / 3 - 0.5) + (i === 2 ? 0.04 : 0)
        const c = this.tone(palette.dark, 0.12)
        const p = (u: number, q: number, y: number) => this.onRoof(roof, side, u, q, y)
        const inside = p((a + b) / 2, 0.1, 0)
        this.face('wood', [p(a, -0.03, 0.115), p(b, -0.03, 0.115), p(b, 0.2, 0.085), p(a, 0.2, 0.085)], inside, c, i)
        this.face('wood', [p(a, 0.2, 0.085), p(b, 0.2, 0.085), p(b, 0.2, 0.05), p(a, 0.2, 0.05)], inside, c.clone().multiplyScalar(0.6), i)
        for (const [u, off] of [[a, i === 0], [b, i === 2]] as const)
          if (off) this.face('wood', [p(u, -0.03, 0.115), p(u, 0.2, 0.085), p(u, 0.2, 0.03), p(u, -0.03, 0.03)], inside, c)
      }
  }

  /**
   * Living turf on birch bark, held at the eaves by a log on wooden hooks.
   * Returns the places where grass should stand, with the slope's normal.
   */
  sod(roof: Roof, { thick = 0.17, spacing = 0.34 } = {}) {
    const s = this.slope(roof)
    const list = this.list('sod')
    const nu = this.plain ? 5 : Math.max(6, Math.round(roof.length / 0.4)), ns = this.plain ? 4 : Math.max(5, Math.round(s / 0.36))
    const bump = (u: number, q: number) =>
      0.032 * Math.sin(u * 2.3 + q * 1.1) + 0.026 * Math.sin(u * 5.1 - q * 3.7 + 1.3) + 0.018 * Math.cos(q * 7.3 + u * 1.7)
    const green = new Color(palette.sod), moss = new Color(0x6c7336), straw = new Color(0x807347), soil = new Color(palette.soil)
    const spots: RoofSpot[] = []
    for (const side of [-1, 1] as const) {
      this.under(roof, side)
      const base = list.position.length / 3
      const colour = (u: number, q: number) => {
        const a = 0.5 + 0.5 * Math.sin(u * 1.9 + 0.8 * Math.sin(q * 2.1)), b = 0.5 + 0.5 * Math.cos(q * 2.7 + u * 0.9)
        return green.clone().lerp(moss, a * 0.8).lerp(straw, b * b * 0.35)
      }
      for (let j = 0; j <= ns; j++)
        for (let i = 0; i <= nu; i++) {
          const u = roof.length * (i / nu - 0.5), q = (s * j) / ns
          // Rounded off along the edges and thicker over the ridge.
          const edge = Math.min(1, Math.min(roof.length / 2 - Math.abs(u), s - q + 0.02) / 0.2)
          const p = this.onRoof(roof, side, u, q, thick * (0.62 + 0.38 * Math.sqrt(Math.max(0, edge))) + bump(u, q) * edge)
          list.position.push(p.x, p.y, p.z)
          list.normal.push(0, 0, 0)
          const c = colour(u, q).multiplyScalar(0.72 + 0.28 * edge)
          list.color.push(c.r, c.g, c.b)
          list.uv.push(u * along, q * along)
        }
      const row = nu + 1
      const from = list.index.length
      for (let j = 0; j < ns; j++)
        for (let i = 0; i < nu; i++) {
          const a = base + j * row + i, b = a + row
          if (side > 0) list.index.push(a, b, a + 1, a + 1, b, b + 1)
          else list.index.push(a, a + 1, b, b, a + 1, b + 1)
        }
      this.smooth(list, from, base)
      // The cut edge: soil and roots over two layers of bark.
      const rim = (pts: V[], low: V[], inside: V) => {
        for (let i = 0; i + 1 < pts.length; i++) {
          this.face('sod', [pts[i]!, pts[i + 1]!, low[i + 1]!, low[i]!], inside,
            [green.clone().multiplyScalar(0.7), green.clone().multiplyScalar(0.7), soil, soil], i * 0.3)
        }
      }
      const at = (u: number, q: number, y: number) => this.onRoof(roof, side, u, q, y)
      const surface = (i: number, j: number) => {
        const k = (base + j * row + i) * 3
        return v(list.position[k], list.position[k + 1], list.position[k + 2])
      }
      const us = Array.from({ length: nu + 1 }, (_, i) => roof.length * (i / nu - 0.5))
      const qs = Array.from({ length: ns + 1 }, (_, j) => (s * j) / ns)
      rim(us.map((_, i) => surface(i, ns)), us.map((u) => at(u, s, 0)), at(0, s * 0.5, 0))
      for (const end of [0, nu])
        rim(qs.map((_, j) => surface(end, j)), qs.map((q) => at(us[end]!, q, 0)), at(0, s * 0.5, 0))
      // Bark curls out under the turf.
      for (let i = 0; !this.plain && i < roof.length / 0.34; i++) {
        const a = -roof.length / 2 + i * 0.34, b = Math.min(roof.length / 2, a + 0.4)
        const out = 0.05 + 0.05 * this.rng(), c = this.tone(palette.bark, 0.18)
        this.face('wood', [at(a, s - 0.1, 0.012), at(b, s - 0.1, 0.012), at(b, s + out, -0.01), at(a, s + out + 0.02, -0.014)], at(a, s / 2, -1), c, i)
      }
      // The turf log and its hooks.
      const r = 0.075
      this.log(at(-roof.length / 2 - 0.08, s + 0.03, 0.085), at(roof.length / 2 + 0.08, s + 0.03, 0.085), r, this.tone(palette.grey), { sides: 12, joints: 4, groove: 0.1 })
      for (let i = 0; !this.plain && i < Math.max(3, roof.length / 1.5); i++) {
        const n = Math.max(3, Math.ceil(roof.length / 1.5))
        const u = roof.length * ((i + 0.5) / n - 0.5) * 0.98
        const c = this.tone(palette.dark, 0.15), X = v(1, 0, 0)
        const up = at(0, 0, 1).sub(at(0, 0, 0)).normalize()
        this.piece('wood', at(u, s - 0.5, -0.05), at(u, s + 0.14, -0.05), X, up, [0.03, 0.03], c)
        this.piece('wood', at(u, s + 0.115, -0.05), at(u, s + 0.125, 0.19), X, up.clone().cross(X), [0.03, 0.027], c)
      }
      const up = at(0, 0, 1).sub(at(0, 0, 0)).normalize()
      for (let q = spacing * 0.5; !this.plain && q < s - 0.05; q += spacing)
        for (let u = -roof.length / 2 + spacing * 0.4; u < roof.length / 2 - 0.05; u += spacing) {
          const a = u + (this.rng() - 0.5) * spacing, b = q + (this.rng() - 0.5) * spacing
          if (Math.abs(a) > roof.length / 2 - 0.06 || b > s - 0.04) continue
          spots.push({ at: at(a, b, thick * 0.9 + bump(a, b)), up: up.clone(), tone: colour(a, b) })
        }
    }
    return spots
  }

  /** Normals of the triangles written since `from`, averaged at each vertex. */
  private smooth(list: List, from: number, base: number) {
    const a = v(), b = v(), c = v()
    const at = (o: V, i: number) => o.set(list.position[i * 3]!, list.position[i * 3 + 1]!, list.position[i * 3 + 2]!)
    for (let k = from; k < list.index.length; k += 3) {
      const [i, j, l] = [list.index[k]!, list.index[k + 1]!, list.index[k + 2]!]
      at(a, i); at(b, j).sub(a); at(c, l).sub(a)
      b.cross(c)
      for (const m of [i, j, l]) {
        list.normal[m * 3]! += b.x
        list.normal[m * 3 + 1]! += b.y
        list.normal[m * 3 + 2]! += b.z
      }
    }
    for (let m = base; m < list.position.length / 3; m++) {
      a.set(list.normal[m * 3]!, list.normal[m * 3 + 1]!, list.normal[m * 3 + 2]!).normalize()
      list.normal[m * 3] = a.x
      list.normal[m * 3 + 1] = a.y
      list.normal[m * 3 + 2] = a.z
    }
  }

  /** Boards along the gable edges that cross over the ridge. */
  bargeboards(roof: Roof, { wide = 0.2, cross = 0.42, color = palette.dark as number, carved = false, cover = 0.1 } = {}) {
    const s = this.slope(roof)
    for (const end of [-1, 1])
      for (const side of [-1, 1] as const) {
        const proud = side > 0 ? 0.034 : 0
        const x = (end * roof.length) / 2 + end * (0.02 + proud)
        const u = x
        const at = (q: number, y: number) => {
          const p = this.onRoof({ ...roof, sag: 0 }, side, 0, q, y)
          return v(roof.x + u, p.y, p.z)
        }
        const up = at(0, 1).sub(at(0, 0)).normalize()
        const c = this.tone(color, 0.1)
        this.piece('wood', at(s + 0.1, cover - wide / 2), at(-cross, cover - wide / 2 + 0.03), v(end, 0, 0), up, [0.018, wide / 2], c,
          { end: [0.018, carved ? wide * 0.42 : wide * 0.3], rough: 0.002 })
        if (carved) {
          this.braid([at(s - 0.1, cover - wide / 2), at(0.2, cover - wide / 2)], v(end, 0, 0), up, wide * 0.27, 0.42, this.tone(palette.pale, 0.05))
          if (cross > 0.1) this.dragon(at(-cross + 0.05, cover - wide / 2 + 0.02), up.clone(), at(-1, 0).sub(at(0, 0)).normalize(), wide * 2.2, c)
        }
      }
  }

  /** Two strands that weave over and under each other along a line. */
  braid([from, to]: readonly [V, V], out: V, up: V, amplitude: number, pitch: number, color: Color, radius = 0.013) {
    if (this.plain) return
    const length = from.distanceTo(to), axis = v().subVectors(to, from).normalize()
    const turns = Math.max(1, Math.round(length / pitch)), steps = turns * 7
    const list = this.list('wood')
    for (const strand of [0, 1]) {
      const base = list.position.length / 3
      const sides = 3
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, a = t * turns * Math.PI * 2 + strand * Math.PI
        const lift = 0.026 + 0.012 * Math.sin(2 * a + 0.6 + strand * Math.PI * 0.5)
        const p = from.clone().addScaledVector(axis, t * length).addScaledVector(up, amplitude * Math.sin(a)).addScaledVector(out, lift)
        const tangent = axis.clone().multiplyScalar(length).addScaledVector(up, amplitude * Math.cos(a) * turns * Math.PI * 2).normalize()
        const flat = v().crossVectors(out, tangent).normalize()
        for (let k = 0; k <= sides; k++) {
          const b = (k / sides) * Math.PI
          const n = flat.clone().multiplyScalar(Math.cos(b)).addScaledVector(out, Math.sin(b))
          list.position.push(p.x + n.x * radius * 1.5, p.y + n.y * radius * 1.5, p.z + n.z * radius * 1.5)
          list.normal.push(n.x, n.y, n.z)
          const shade = 0.55 + 0.5 * Math.sin(b)
          list.color.push(color.r * shade, color.g * shade, color.b * shade)
          list.uv.push(t * length * along, k * 0.02)
        }
      }
      const row = sides + 1
      for (let i = 0; i < steps; i++)
        for (let k = 0; k < sides; k++) {
          const a = base + i * row + k, b = a + row
          list.index.push(a, a + 1, b, a + 1, b + 1, b)
        }
    }
  }

  /**
   * A carved beast's neck and head, cut from a thick plank: it rises from
   * `at`, looks `ahead` and is `size` metres long.
   */
  dragon(at: V, up: V, ahead: V, size: number, color: Color, thick = 0.05) {
    const outline = [
      [0, -0.12], [0.35, -0.04], [0.6, 0.12], [0.73, 0.38], [0.76, 0.6], [0.9, 0.65], [1.05, 0.6], [1.2, 0.65], [1.1, 0.72],
      [0.96, 0.745], [0.9, 0.785], [1.03, 0.8], [1.22, 0.85], [1.33, 0.96], [1.25, 1.04], [1.16, 0.975], [1.02, 0.98], [0.94, 1.06],
      [0.88, 1.27], [0.79, 1.11], [0.7, 1.0], [0.59, 1.1], [0.58, 0.88], [0.45, 0.94], [0.49, 0.72], [0.35, 0.74], [0.39, 0.53], [0.27, 0.43], [0, 0.2],
    ].map(([x, y]) => new Vector2(x, y))
    const list = this.list('wood'), out = v().crossVectors(ahead, up).normalize()
    const place = (x: number, y: number, side: number) =>
      at.clone().addScaledVector(ahead, x * size).addScaledVector(up, y * size).addScaledVector(out, (side * thick) / 2)
    const triangles = ShapeUtils.triangulateShape(outline, []) as [number, number, number][]
    for (const side of [-1, 1]) {
      const base = list.position.length / 3
      for (const p of outline) {
        const w = place(p.x, p.y, side)
        list.position.push(w.x, w.y, w.z)
        list.normal.push(out.x * side, out.y * side, out.z * side)
        list.color.push(color.r, color.g, color.b)
        list.uv.push(p.x * size * along, p.y * size * across)
      }
      // The outline runs counter-clockwise seen from `out`.
      for (const [a, b, c] of triangles)
        if (side > 0) list.index.push(base + a, base + b, base + c)
        else list.index.push(base + a, base + c, base + b)
      const eye = out.clone().multiplyScalar(side)
      this.ring(place(1, 0.9, side * 1.12), eye, up, ahead, size * 0.055, size * 0.026, new Color(palette.pale))
      this.braid([place(0.08, 0.05, side), place(0.5, 0.3, side)], eye, v().crossVectors(eye, v().subVectors(place(0.5, 0.3, 0), place(0.08, 0.05, 0)).normalize()),
        size * 0.07, size * 0.3, new Color(palette.pale), size * 0.014)
    }
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i]!, b = outline[(i + 1) % outline.length]!
      const n = new Vector2(b.y - a.y, a.x - b.x).normalize().multiplyScalar(0.05)
      const inside = place((a.x + b.x) / 2 - n.x, (a.y + b.y) / 2 - n.y, 0)
      this.face('wood', [place(a.x, a.y, -1), place(b.x, b.y, -1), place(b.x, b.y, 1), place(a.x, a.y, 1)], inside, color.clone().multiplyScalar(0.8))
    }
  }

  /** A round board shield flat against a wall that faces `out`. */
  shield(at: V, out: V, up: V, radius: number, paint: number, second: number, turn = 0) {
    const side = v().crossVectors(up, out).normalize(), count = this.plain ? 8 : 20
    const p = (a: number, r: number, h: number) =>
      at.clone().addScaledVector(up, Math.sin(a) * r).addScaledVector(side, Math.cos(a) * r).addScaledVector(out, h)
    const back = p(0, 0, -1), a0 = turn
    const one = this.tone(paint, 0.08), two = this.tone(second, 0.08), rim = new Color(0x4a3524), iron = new Color(0x55524c)
    for (let i = 0; i < count; i++) {
      const a = a0 + (i / count) * Math.PI * 2, b = a0 + ((i + 1) / count) * Math.PI * 2
      const c = Math.floor((i / count) * 4) % 2 ? one : two
      this.face('wood', [p(a, 0.07 * radius, 0.045), p(a, radius, 0.02), p(b, radius, 0.02), p(b, 0.07 * radius, 0.045)], back, c, i)
      this.face('wood', [p(a, radius * 0.94, 0.032), p(b, radius * 0.94, 0.032), p(b, radius * 1.03, 0.028), p(a, radius * 1.03, 0.028)], back, rim, i)
      this.face('wood', [p(a, radius * 1.03, 0.028), p(b, radius * 1.03, 0.028), p(b, radius * 1.03, -0.01), p(a, radius * 1.03, -0.01)], at, rim, i)
      if (i % 2 || this.plain) continue
      const e = a0 + ((i + 2) / count) * Math.PI * 2
      this.face('plain', [p(a, radius * 0.26, 0.05), p(e, radius * 0.26, 0.05), p(e, radius * 0.16, 0.09), p(a, radius * 0.16, 0.09)], back, iron)
      this.face('plain', [p(a, radius * 0.16, 0.09), p(e, radius * 0.16, 0.09), p(0, 0, 0.115)], back, iron.clone().multiplyScalar(1.2))
    }
  }

  /** A flat ring facing `out`. */
  ring(at: V, out: V, up: V, side: V, radius: number, wide: number, color: Color, finish: Finish = 'wood') {
    if (this.plain) return
    const count = 12
    for (let i = 0; i < count; i++) {
      const p = (a: number, r: number) => at.clone().addScaledVector(up, Math.sin(a) * r).addScaledVector(side, Math.cos(a) * r)
      const a = (i / count) * Math.PI * 2, b = ((i + 1) / count) * Math.PI * 2
      this.face(finish, [p(a, radius), p(b, radius), p(b, radius - wide), p(a, radius - wide)], at.clone().addScaledVector(out, -1), color)
    }
  }

  /** One rough stone; the side turned `hidden` way is left out. */
  rock(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0, hidden?: V, detail = 1) {
    if (this.plain) {
      if (Math.max(w, h, d) > 0.2) this.piece('stone', v(x, y - h * 0.45, z), v(x, y + h * 0.45, z), v(1, 0, 0), v(0, 0, 1), [w * 0.46, d * 0.46], this.tone(color, 0.2).multiplyScalar(0.95), { hidden: '0' })
      return
    }
    const list = this.list('stone'), base = list.position.length / 3
    const g = roughStone(this.rng() * 40, false, detail).scale(w / 2, h / 2, d / 2)
    g.rotateX((this.rng() - 0.5) * 0.16).rotateY(yaw + (this.rng() - 0.5) * 0.14)
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = this.tone(color, 0.2)
    const u = this.rng() * 5
    for (let i = 0; i < p.count; i++) {
      list.position.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z)
      list.normal.push(n.getX(i), n.getY(i), n.getZ(i))
      const shade = 0.72 + 0.28 * Math.max(0, n.getY(i)) + 0.1 * n.getZ(i) * n.getX(i)
      list.color.push(c.r * shade, c.g * shade, c.b * shade)
      list.uv.push(u + (p.getX(i) + p.getZ(i) * 0.6) * 0.9, u + p.getY(i) * 0.9 + p.getZ(i) * 0.3)
    }
    const index = g.index!.array
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!]
      if (hidden && n.getX(a) * hidden.x + n.getY(a) * hidden.y + n.getZ(a) * hidden.z > 0.35) continue
      list.index.push(base + a, base + b, base + c)
    }
    g.dispose()
  }

  /** A dry-stone footing between the ground and the sill. */
  footing(x: number, z: number, w: number, d: number, top: number, ground: (x: number, z: number) => number, skip?: (x: number, z: number) => boolean) {
    for (const side of [-1, 1])
      for (const front of [true, false]) {
        const run = front ? w + 0.24 : d + 0.24, inward = (front ? v(0, -0.35, -side) : v(-side, -0.35, 0)).normalize()
        let u = -run / 2
        while (u < run / 2) {
          const wide = 0.3 + this.rng() * 0.26
          const m = Math.min(u + wide / 2, run / 2)
          u += wide * 0.93
          const px = front ? x + m : x + side * (w / 2 + 0.05), pz = front ? z + side * (d / 2 + 0.05) : z + m
          if (skip?.(px, pz)) continue
          const low = ground(px, pz) - 0.06
          let y = top - 0.01
          while (y > low) {
            const h = Math.min(0.17 + this.rng() * 0.1, Math.max(0.14, y - low + 0.05))
            const mossy = this.rng() < 0.24
            this.rock(px, y - h / 2, pz, front ? wide * 1.06 : 0.3, h * 1.12, front ? 0.3 : wide * 1.06, mossy ? 0x6b6f4f : this.rng() < 0.4 ? 0x68665f : palette.stone, 0, inward)
            y -= h * 0.93
          }
        }
      }
  }

  /** A chimney or hearth stack of courses round a soot-dark core. */
  stack(x: number, z: number, w: number, d: number, base: number, top: number, { color = palette.stone as number, taper = 0.12 } = {}) {
    const core = new Color(0x2a241f)
    this.piece('stone', v(x, base, z), v(x, top - 0.05, z), v(1, 0, 0), v(0, 0, 1), [w / 2 - 0.05, d / 2 - 0.05], core, { end: [(w / 2) * (1 - taper) - 0.05, (d / 2) * (1 - taper) - 0.05] })
    const rows = Math.max(2, Math.round((top - base) / 0.21)), h = (top - base) / rows
    for (let k = 0; k < rows; k++) {
      const t = k / rows, W = w * (1 - taper * t), D = d * (1 - taper * t), y = base + (k + 0.5) * h
      for (const side of [-1, 1])
        for (const front of [true, false]) {
          const run = front ? W : D - 0.16, count = Math.max(1, Math.round(run / 0.34))
          for (let i = 0; i < count; i++) {
            const m = run * ((i + (k % 2 ? 0.62 : 0.38)) / count - 0.5)
            const long = (run / count) * 1.08
            this.rock(front ? x + m : x + side * (W / 2 - 0.06), y, front ? z + side * (D / 2 - 0.06) : z + m,
              front ? long : 0.22, h * 1.12, front ? 0.22 : long, k > rows - 3 ? 0x4b4641 : this.rng() < 0.3 ? 0x6a6359 : color, 0, front ? v(0, 0, -side) : v(-side, 0, 0))
          }
        }
    }
  }

  /** A ball, flattened or lumpy: fruit, cabbages, coal, sacks. */
  ball(finish: Finish, at: V, radius: number, color: Color, { tall = 1, lumps = 0, sides = 8, foot = 0.62 } = {}) {
    if (this.plain) sides = 5
    const list = this.list(finish), base = list.position.length / 3, rings = Math.max(4, Math.round(sides * 0.6))
    const seed = this.rng() * 20
    for (let j = 0; j <= rings; j++)
      for (let i = 0; i <= sides; i++) {
        const a = ((i % sides) / sides) * Math.PI * 2, b = (j / rings) * Math.PI
        const n = v(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a))
        const r = radius * (1 + lumps * Math.sin(a * 5 + seed + 2 * n.y) * Math.sin(b))
        list.position.push(at.x + n.x * r, at.y + n.y * r * tall, at.z + n.z * r)
        list.normal.push(n.x, n.y, n.z)
        const shade = foot + (1 - foot) * (0.5 + 0.5 * n.y) + lumps * Math.sin(a * 5 + seed + 2 * n.y)
        list.color.push(color.r * shade, color.g * shade, color.b * shade)
        list.uv.push(seed + a * radius * along, b * radius * across)
      }
    const row = sides + 1
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < sides; i++) {
        const a = base + j * row + i, b = a + row
        if (j) list.index.push(a, a + 1, b)
        if (j < rings - 1) list.index.push(a + 1, b + 1, b)
      }
  }

  /** A surface of revolution round an upright axis; `profile` is [radius, height]. */
  turned(finish: Finish, x: number, y: number, z: number, profile: readonly (readonly [number, number])[], color: Color | ((i: number) => Color), sides = 16) {
    if (this.plain) sides = 7
    const list = this.list(finish)
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, h0] = profile[k]!, [r1, h1] = profile[k + 1]!
      const n = v(h1 - h0, r0 - r1, 0).normalize()
      for (let i = 0; i < sides; i++) {
        const c = color instanceof Color ? color : color(i), base = list.position.length / 3
        for (const [r, h, q] of [[r0, h0, i], [r0, h0, i + 1], [r1, h1, i + 1], [r1, h1, i]] as const) {
          const a = (q / sides) * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a)
          list.position.push(x + cos * r, y + h, z + sin * r)
          list.normal.push(cos * n.x, n.y, sin * n.x)
          list.color.push(c.r, c.g, c.b)
          // The grain of the staves runs up and down.
          list.uv.push((y + h) * along + i * 0.31, q * 0.09 + r)
        }
        list.index.push(base, base + 2, base + 1, base, base + 3, base + 2)
      }
    }
  }

  /** A coopered barrel with iron hoops and a recessed head. */
  barrel(x: number, y: number, z: number, height = 0.78, radius = 0.3, { color = palette.warm as number, water = false } = {}) {
    const sides = 18, r = (t: number) => radius * (0.84 + 0.16 * Math.sin(Math.PI * t))
    const staves = Array.from({ length: sides }, () => this.tone(color, 0.2))
    this.turned('wood', x, y, z, [0, 0.2, 0.5, 0.8, 1].map((t) => [r(t), t * height] as const), (i) => staves[i % sides]!, sides)
    const head = height * (water ? 0.9 : 0.95), dark = new Color(palette.dark)
    this.turned('wood', x, y, z, [[r(1), height], [r(1) - 0.025, height], [r(0.95) - 0.028, head]], dark, sides)
    this.turned(water ? 'plain' : 'wood', x, y, z, [[r(0.95) - 0.026, head], [0, head]], new Color(water ? 0x26343a : color), sides)
    for (const t of [0.09, 0.27, 0.73, 0.91])
      this.turned('plain', x, y, z, [[r(t - 0.022) + 0.006, (t - 0.022) * height], [r(t + 0.022) + 0.006, (t + 0.022) * height]], new Color(0x3b3835), sides)
  }

  /** Irregular flags laid on earth, their tops at `y`. */
  paving(x0: number, x1: number, z0: number, z1: number, y: number, size = 0.5, color = 0x716d64) {
    if (this.plain) size *= 2
    const nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size))
    const inner = (i: number, n: number) => (i > 0 && i < n ? 1 : 0)
    const nodes = Array.from({ length: (nx + 1) * (nz + 1) }, (_, k) => {
      const i = k % (nx + 1), j = Math.floor(k / (nx + 1))
      return [x0 + ((x1 - x0) * (i + inner(i, nx) * (this.rng() - 0.5) * 0.44)) / nx, z0 + ((z1 - z0) * (j + inner(j, nz) * (this.rng() - 0.5) * 0.44)) / nz] as const
    })
    const under = v((x0 + x1) / 2, y - 5, (z0 + z1) / 2)
    this.face('stone', [v(x0, y - 0.03, z0), v(x1, y - 0.03, z0), v(x1, y - 0.03, z1), v(x0, y - 0.03, z1)], under, new Color(0x2c251d))
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const at = [nodes[j * (nx + 1) + i]!, nodes[j * (nx + 1) + i + 1]!, nodes[(j + 1) * (nx + 1) + i + 1]!, nodes[(j + 1) * (nx + 1) + i]!]
        const mx = at.reduce((s, p) => s + p[0], 0) / 4, mz = at.reduce((s, p) => s + p[1], 0) / 4
        const tilt = (this.rng() - 0.5) * 0.012, c = this.tone(color, 0.24)
        const ring = (k: number, h: number) => at.map(([px, pz]) => v(mx + (px - mx) * k, y + h + tilt * (px - mx > 0 ? 1 : -1), mz + (pz - mz) * k))
        const top = ring(0.86, 0), low = ring(0.97, -0.028)
        this.face('stone', top, under, c, this.rng() * 5)
        for (let k = 0; k < 4; k++) this.face('stone', [low[k]!, low[(k + 1) % 4]!, top[(k + 1) % 4]!, top[k]!], v(mx, y - 1, mz), c.clone().multiplyScalar(0.7))
      }
  }

  /**
   * A strip of surface through rows of points, smooth. `lay` places the
   * weave or grain by the point, for rows that run in rings.
   */
  sheet(finish: Finish, rows: readonly (readonly V[])[], color: (row: number, i: number) => Color, flip = false, lay?: (p: V) => readonly [number, number]) {
    const list = this.list(finish), base = list.position.length / 3, from = list.index.length, row = rows[0]!.length
    rows.forEach((points, j) => points.forEach((p, i) => {
      list.position.push(p.x, p.y, p.z)
      list.normal.push(0, 0, 0)
      const c = color(j, i)
      list.color.push(c.r, c.g, c.b)
      const a = rows[j]![0]!, b = rows[0]![i]!
      if (lay) list.uv.push(...lay(p))
      else list.uv.push(p.distanceTo(a) * along, p.distanceTo(b) * across)
    }))
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i + 1 < row; i++) {
        const a = base + j * row + i, b = a + row
        if (flip) list.index.push(a, b, a + 1, a + 1, b, b + 1)
        else list.index.push(a, a + 1, b, b, a + 1, b + 1)
      }
    this.smooth(list, from, base)
  }

  /** A piece that was shaped elsewhere (workpieces.ts), already in its place. */
  form(finish: Finish, g: BufferGeometry, color: Color) {
    const list = this.list(finish), base = list.position.length / 3
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      list.position.push(p.getX(i), p.getY(i), p.getZ(i))
      list.normal.push(n.getX(i), n.getY(i), n.getZ(i))
      list.color.push(color.r, color.g, color.b)
      list.uv.push((p.getX(i) + p.getZ(i) * 0.6) * along, p.getY(i) * across + p.getZ(i) * 0.3)
    }
    for (const i of g.index?.array ?? Array.from({ length: p.count }, (_, i) => i)) list.index.push(base + i)
    g.dispose()
  }

  /** What has been built, one geometry per surface, moved into `frame`. */
  build(frame?: Matrix4): Map<Finish, BufferGeometry> {
    return new Map([...this.lists].map(([finish, list]) => {
      const g = new BufferGeometry()
      g.setAttribute('position', new Float32BufferAttribute(list.position, 3))
      g.setAttribute('normal', new Float32BufferAttribute(list.normal, 3))
      g.setAttribute('color', new Float32BufferAttribute(list.color, 3))
      g.setAttribute('uv', new Float32BufferAttribute(list.uv, 2))
      g.setIndex(new BufferAttribute(new Uint32Array(list.index), 1))
      if (frame) g.applyMatrix4(frame)
      return [finish, g]
    }))
  }
}
