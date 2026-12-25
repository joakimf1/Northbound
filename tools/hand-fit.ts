// Fits MakeHuman's hand (hand-template.json, CC0) to the hand of a figure, so
// that the figure gets finger joints where its own fingers bend and weights
// that a person has painted. The pattern is posed and scaled joint by joint
// until its skin lies on the figure's: an articulated closest-point fit,
// solved with damped least squares.
// Pure: metres in the hand bone's frame. Left hands are mirrored first, so
// that everything here is a right hand.
import { Matrix4, Quaternion, Vector3 } from 'three'
import pattern from './hand-template.json' with { type: 'json' }

export const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const
export type Finger = (typeof fingers)[number]
export interface Skin { spots: Vector3[]; normals: Vector3[]; triangles: [number, number, number][] }

const vec = (p: readonly number[]) => new Vector3(p[0], p[1], p[2])
const lines = pattern.joints.map((line) => line.map(vec))
const own = pattern.points.map(vec)
const faces = Array.from({ length: pattern.triangles.length / 3 }, (_, t) => pattern.triangles.slice(t * 3, t * 3 + 3) as [number, number, number])

/** Each bone's frame in the pattern: y along it, −x the axis it curls about, z out of the back of the finger. */
const frames = lines.map((line) => {
  const curl = line[1]!.clone().sub(line[0]!).cross(line[3]!.clone().sub(line[1]!)).normalize()
  return [0, 1, 2].map((k) => {
    const y = line[k + 1]!.clone().sub(line[k]!), long = y.length()
    y.divideScalar(long)
    const x = curl.clone().negate().addScaledVector(y, curl.dot(y)).normalize()
    return { at: line[k]!, long, turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y))) }
  })
})

// What can change: the whole hand, then each finger from its root.
const whole = 9, each = 13
export const size = whole + each * 5
/** How far each may stray from the pattern, as a rough standard deviation. */
const loose = [
  0.5, 0.5, 0.5, 0.02, 0.02, 0.02, 0.18, 0.18, 0.2,
  ...fingers.flatMap((f) => (f === 'Thumb'
    //  root            its three turns   middle, tip  sideways lengths          thick
    ? [0.008, 0.008, 0.008, 0.45, 0.45, 0.4, 0.4, 0.4, 0.12, 0.14, 0.14, 0.14, 0.16]
    : [0.006, 0.007, 0.006, 0.45, 0.22, 0.16, 0.45, 0.35, 0.05, 0.14, 0.12, 0.12, 0.16])),
]

const scaled = new Vector3()
/** The pose that the numbers `at` describe: where each bone is, and the pattern's points. */
export function pose(at: ArrayLike<number>, out: Vector3[] = own.map(() => new Vector3())) {
  const turn = new Quaternion().setFromAxisAngle(scaled.set(1, 0, 0), at[0]!)
    .premultiply(new Quaternion().setFromAxisAngle(scaled.set(0, 0, 1), at[1]!))
    .multiply(new Quaternion().setFromAxisAngle(scaled.set(0, 1, 0), at[2]!))
  const move = new Vector3(at[3], at[4], at[5]), stretch = new Vector3(Math.exp(at[6]!), Math.exp(at[7]!), Math.exp(at[8]!))
  const place = (p: Vector3) => p.multiply(stretch).applyQuaternion(turn).add(move)
  const bones = frames.map((line, f) => {
    const o = whole + f * each
    const root = line[0]!.at.clone().add(new Vector3(at[o], at[o + 1], at[o + 2]))
    const way = line[0]!.turn.clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), at[o + 4]!))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -at[o + 3]!))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), at[o + 5]!))
    const thick = Math.exp(at[o + 12]!)
    return line.map((bone, k) => {
      if (k) {
        way.multiply(line[k - 1]!.turn.clone().invert().multiply(bone.turn))
          .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -at[o + 5 + k]!))
        if (k === 1) way.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), at[o + 8]!))
      }
      const long = Math.exp(at[o + 9 + k]!)
      const here = { at: root.clone(), turn: way.clone(), long: bone.long * long, along: long, thick, rest: bone }
      root.add(new Vector3(0, bone.long * long, 0).applyQuaternion(way))
      return here
    })
  })
  const flat = bones.flat().map((b) => {
    const m = new Matrix4().compose(b.at, b.turn, new Vector3(b.thick, b.along, b.thick))
    return m.multiply(new Matrix4().compose(b.rest.at, b.rest.turn, new Vector3(1, 1, 1)).invert())
  })
  const sum = new Vector3(), one = new Vector3()
  own.forEach((p, i) => {
    const w = pattern.weights[i]!
    sum.set(0, 0, 0)
    for (let k = 0; k < w.length; k += 2) sum.addScaledVector(w[k] ? one.copy(p).applyMatrix4(flat[w[k]! - 1]!) : p, w[k + 1]!)
    place(out[i]!.copy(sum))
  })
  // The bones themselves, in the figure's hand.
  const joints = bones.map((line) => {
    const ends = [...line.map((b) => b.at.clone()), line[2]!.at.clone().add(new Vector3(0, line[2]!.long, 0).applyQuaternion(line[2]!.turn))]
    return ends.map(place)
  })
  const backs = bones.map((line) => line.map((b) => new Vector3(0, 0, 1).applyQuaternion(b.turn).divide(stretch).applyQuaternion(turn).normalize()))
  return { points: out, joints, backs, turn, stretch }
}

export function normalsOf(points: Vector3[], triangles: readonly (readonly [number, number, number])[]) {
  const out = points.map(() => new Vector3()), a = new Vector3(), b = new Vector3()
  for (const [i, j, k] of triangles) {
    a.subVectors(points[j]!, points[i]!).cross(b.subVectors(points[k]!, points[i]!))
    out[i]!.add(a), out[j]!.add(a), out[k]!.add(a)
  }
  for (const n of out) n.normalize()
  return out
}

/** Nearest place on a surface among the sides that face the same way as `n`. */
export class Surface {
  private readonly centre: Float64Array
  private readonly wide: Float64Array
  readonly flats: Vector3[]
  readonly points: Vector3[]
  readonly triangles: readonly (readonly [number, number, number])[]
  readonly normals: Vector3[]
  constructor(points: Vector3[], triangles: readonly (readonly [number, number, number])[], normals = normalsOf(points, triangles)) {
    this.points = points, this.triangles = triangles, this.normals = normals
    this.centre = new Float64Array(triangles.length * 3), this.wide = new Float64Array(triangles.length)
    this.flats = triangles.map(([i, j, k], t) => {
      const [a, b, c] = [points[i]!, points[j]!, points[k]!]
      const m = a.clone().add(b).add(c).divideScalar(3)
      m.toArray(this.centre, t * 3)
      this.wide[t] = Math.max(m.distanceTo(a), m.distanceTo(b), m.distanceTo(c))
      return b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    })
  }
  nearest(p: Vector3, n: Vector3, facing = 0.25, within = Infinity, allowed?: (t: number) => boolean) {
    let best = within, found = -1
    const at = new Vector3(), here = new Vector3(), share = [0, 0, 0] as [number, number, number], part = [0, 0, 0] as [number, number, number]
    const { centre, wide, flats, triangles, points } = this
    for (let t = 0; t < triangles.length; t++) {
      const d = Math.hypot(centre[t * 3]! - p.x, centre[t * 3 + 1]! - p.y, centre[t * 3 + 2]! - p.z)
      if (d - wide[t]! >= best || flats[t]!.dot(n) < facing || (allowed && !allowed(t))) continue
      const [i, j, k] = triangles[t]!
      onTriangle(p, points[i]!, points[j]!, points[k]!, here, part)
      const e = here.distanceTo(p)
      if (e >= best) continue
      best = e, found = t, at.copy(here), share[0] = part[0], share[1] = part[1], share[2] = part[2]
    }
    return found < 0 ? undefined : { triangle: found, at, share, far: best }
  }
  /** Where a line out from `from` along `way` leaves the surface, as near `far` along it as can be. */
  leaves(from: Vector3, way: Vector3, far: number) {
    let best = Infinity, found = -1
    const share = [0, 0, 0] as [number, number, number], a = new Vector3(), b = new Vector3(), p = new Vector3(), q = new Vector3(), s = new Vector3()
    for (let t = 0; t < this.triangles.length; t++) {
      if (this.flats[t]!.dot(way) <= 0) continue
      const [i, j, k] = this.triangles[t]!
      a.subVectors(this.points[j]!, this.points[i]!), b.subVectors(this.points[k]!, this.points[i]!)
      const whole = a.dot(p.crossVectors(way, b))
      if (Math.abs(whole) < 1e-14) continue
      const u = s.subVectors(from, this.points[i]!).dot(p) / whole
      if (u < -1e-4 || u > 1.0001) continue
      const v = way.dot(q.crossVectors(s, a)) / whole
      if (v < -1e-4 || u + v > 1.0001) continue
      const d = b.dot(q) / whole
      if (d < 0 || Math.abs(d - far) >= best) continue
      best = Math.abs(d - far), found = t, share[0] = 1 - u - v, share[1] = u, share[2] = v
    }
    return found < 0 ? undefined : { triangle: found, share, far: best }
  }
}

const ab = new Vector3(), ac = new Vector3(), ap = new Vector3()
function onTriangle(p: Vector3, a: Vector3, b: Vector3, c: Vector3, out: Vector3, share: [number, number, number]) {
  ab.subVectors(b, a), ac.subVectors(c, a), ap.subVectors(p, a)
  const d1 = ab.dot(ap), d2 = ac.dot(ap)
  const set = (u: number, v: number, w: number) => {
    share[0] = u, share[1] = v, share[2] = w
    out.set(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(c, w)
  }
  if (d1 <= 0 && d2 <= 0) return set(1, 0, 0)
  const aa = ab.dot(ab), bb = ac.dot(ac), m = ab.dot(ac)
  const d3 = d1 - aa, d4 = d2 - m
  if (d3 >= 0 && d4 <= d3) return set(0, 1, 0)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(1 - d1 / (d1 - d3), d1 / (d1 - d3), 0)
  const d5 = d1 - m, d6 = d2 - bb
  if (d6 >= 0 && d5 <= d6) return set(0, 0, 1)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(1 - d2 / (d2 - d6), 0, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return set(0, 1 - w, w)
  }
  const whole = 1 / (va + vb + vc)
  return set(1 - vb * whole - vc * whole, vb * whole, vc * whole)
}

/** Solves A x = b for a symmetric positive matrix, in place. */
function solve(A: Float64Array, b: Float64Array, n: number) {
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) {
      const l = A[j * n + k]!
      for (let i = j; i < n; i++) A[i * n + j]! -= A[i * n + k]! * l
    }
    const d = Math.sqrt(Math.max(A[j * n + j]!, 1e-12))
    for (let i = j; i < n; i++) A[i * n + j]! /= d
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) b[i]! -= A[i * n + k]! * b[k]!
    b[i]! /= A[i * n + i]!
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) b[i]! -= A[k * n + i]! * b[k]!
    b[i]! /= A[i * n + i]!
  }
  return b
}

export interface Free { finger: Finger; tip: Vector3; spots: Set<number> }

/** Which bone of the pattern a point belongs to most. */
const chief = pattern.weights.map((w) => {
  let bone = 0, most = 0
  for (let k = 0; k < w.length; k += 2) if (w[k + 1]! > most) most = w[k + 1]!, bone = w[k]!
  return bone
})
export const fingerOf = (bone: number): Finger | undefined => (bone ? fingers[Math.floor((bone - 1) / 3)] : undefined)

/** The outermost point of each finger of the pattern. */
const ends = fingers.map((_, f) => {
  const way = lines[f]![3]!.clone().sub(lines[f]![2]!).normalize()
  let best = 0, far = -Infinity
  own.forEach((p, i) => {
    if (chief[i] !== 3 + f * 3) return
    const d = p.clone().sub(lines[f]![2]!).dot(way)
    if (d > far) far = d, best = i
  })
  return best
})

/** Fits the pattern to `skin`. `free` are the fingers that are known already, by their tips. */
export function fit(skin: Skin, free: readonly Free[], start: ArrayLike<number>, { passes = 44, reach: wide = 0.026 } = {}) {
  const at = Float64Array.from(start), target = new Surface(skin.spots, skin.triangles, skin.normals)
  const known = new Map<number, Finger>()
  for (const f of free) for (const i of f.spots) known.set(i, f.finger)
  const told = fingers.map((f) => free.some((one) => one.finger === f))
  const inside = skin.triangles.map((t) => known.get(t[0]) ?? known.get(t[1]) ?? known.get(t[2]))
  const kin = faces.map((t) => fingerOf(chief[t[0]]!) ?? fingerOf(chief[t[1]]!) ?? fingerOf(chief[t[2]]!))
  const moved = own.map(() => new Vector3()), other = own.map(() => new Vector3())
  let error = 0
  for (let pass = 0; pass < passes; pass++) {
    const near = pass / (passes - 1), reach = wide * (1 - near) ** 1.5 + 0.004
    const now = pose(at, moved), surface = new Surface(now.points, faces)
    // Each residual: a direction, a goal and up to three points of the pattern.
    const rows: { points: readonly (readonly [number, number])[]; way: Vector3; goal: number; weight: number }[] = []
    const add = (points: readonly (readonly [number, number])[], goal: Vector3, way: Vector3, far: number, weight: number) =>
      rows.push({ points, way, goal: goal.dot(way), weight: weight / (1 + (far / reach) ** 2) })
    let sum = 0, count = 0
    now.points.forEach((p, i) => {
      if (own[i]!.y < 0.03) return
      const mine = fingerOf(chief[i]!)
      const hit = target.nearest(p, surface.normals[i]!, 0.2, 0.05, mine && ((t) => !inside[t] || inside[t] === mine))
      if (!hit) return
      const n = target.flats[hit.triangle]!
      add([[i, 1]], hit.at, n, hit.far, mine ? 1 : 0.4)
      // A little pull to the place itself keeps a finger from sliding off.
      const pull = mine ? 0.12 : 0.03
      for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) add([[i, 1]], hit.at, axis, hit.far, pull)
      if (mine) sum += hit.far, count++
    })
    skin.spots.forEach((p, i) => {
      if (p.y < 0.035) return
      const mine = known.get(i)
      const hit = surface.nearest(p, skin.normals[i]!, 0.2, 0.05, (t) => !mine || !kin[t] || kin[t] === mine)
      if (!hit) return
      const [a, b, c] = faces[hit.triangle]!
      add([[a, hit.share[0]], [b, hit.share[1]], [c, hit.share[2]]], p, surface.flats[hit.triangle]!, hit.far, mine ? 2.2 : 1)
    })
    for (const f of free) {
      const weight = 60 * (1 - near) + 4, i = ends[fingers.indexOf(f.finger)]!
      for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) rows.push({ points: [[i, 1]], way: axis, goal: f.tip.dot(axis), weight })
    }
    error = sum / Math.max(1, count)

    const J = new Float64Array(rows.length * size), r = new Float64Array(rows.length)
    rows.forEach((row, q) => {
      let v = -row.goal
      for (const [i, share] of row.points) v += moved[i]!.dot(row.way) * share
      r[q] = v
    })
    const d = new Vector3()
    for (let k = 0; k < size; k++) {
      const was = at[k]!, step = loose[k]! < 0.03 ? 2e-4 : 2e-3
      at[k] = was + step
      pose(at, other)
      at[k] = was
      rows.forEach((row, q) => {
        let v = 0
        for (const [i, share] of row.points) v += d.subVectors(other[i]!, moved[i]!).dot(row.way) * share
        J[q * size + k] = v / step
      })
    }
    const A = new Float64Array(size * size), g = new Float64Array(size)
    rows.forEach((row, q) => {
      const w = row.weight
      for (let i = 0; i < size; i++) {
        const a = J[q * size + i]! * w
        if (!a) continue
        g[i]! -= a * r[q]!
        for (let j = 0; j <= i; j++) A[i * size + j]! += a * J[q * size + j]!
      }
    })
    // Fingers that nothing tells apart keep in step with their neighbours,
    // or two of them would slip into one and the same.
    for (let f = 1; f < 4; f++) {
      const sure = Number(told[f]) + Number(told[f + 1])
      const bond = rows.length * [0.0011, 0.0005, 0.0001][sure]!** 2 * 0.02
      for (let k = 0; k < each; k++) {
        const a = whole + f * each + k, b = a + each, w = bond / (loose[a]! * (k < 3 ? 1.5 : 0.5)) ** 2
        g[a]! -= w * (at[a]! - at[b]!), g[b]! += w * (at[a]! - at[b]!)
        A[a * size + a]! += w, A[b * size + b]! += w, A[b * size + a]! -= w
      }
    }
    // The pattern's own shape, and small steps.
    const stiff = 0.0022 * (1 - 0.6 * near)
    for (let i = 0; i < size; i++) {
      const own = i < whole || told[Math.floor((i - whole) / each)] ? 1 : 3
      const s = rows.length * ((stiff * own) / loose[i]!) ** 2 * 0.02
      if (i >= 6) g[i]! -= s * at[i]!
      A[i * size + i]! += (i >= 6 ? s : 0) + rows.length * (0.0012 / loose[i]!) ** 2 * 0.02
      for (let j = 0; j < i; j++) A[j * size + i] = A[i * size + j]!
    }
    const change = solve(A, g, size)
    for (let i = 0; i < size; i++) at[i]! += Math.max(-loose[i]! * 0.8, Math.min(loose[i]! * 0.8, change[i]!))
  }
  return { at, error, ...pose(at) }
}

/** Which finger each tip is: the thumb parts from the hand first, the others follow from its side outward. */
export function named(tips: readonly { at: Vector3; from: number; free: number; spots: Set<number> }[]): Free[] {
  // Two that grow together in the same place: the thumb is the shorter.
  const least = Math.min(...tips.map((t) => t.from)) + 0.001
  const thumb = tips.filter((t) => t.from <= least).sort((a, b) => a.at.y - b.at.y)[0]
  if (!thumb) return []
  // A bump on a finger is no finger: the four that stand out most.
  const rest = tips.filter((t) => t !== thumb).sort((a, b) => b.free - a.free).slice(0, 4)
  const out: Free[] = [{ finger: 'Thumb', tip: thumb.at, spots: thumb.spots }]
  const u = across(rest.map((t) => t.at), thumb.at)
  rest.sort((a, b) => b.at.dot(u) - a.at.dot(u))
  // Of three, two have grown together: where the gap is, or the first two.
  const gap = (i: number) => rest[i]!.at.distanceTo(rest[i + 1]!.at)
  const names: Finger[] = rest.length === 4 ? ['Index', 'Middle', 'Ring', 'Pinky']
    : rest.length !== 3 ? [] : gap(1) > 1.7 * gap(0) ? ['Index', 'Middle', 'Pinky'] : ['Middle', 'Ring', 'Pinky']
  names.forEach((finger, i) => out.push({ finger, tip: rest[i]!.at, spots: rest[i]!.spots }))
  return out
}

/** The way across the fingers, toward the thumb, square to the arm. */
export function across(tips: readonly Vector3[], thumb: Vector3) {
  const middle = tips.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(Math.max(1, tips.length))
  let [xx, xz, zz] = [0, 0, 0]
  for (const p of tips) xx += (p.x - middle.x) ** 2, xz += (p.x - middle.x) * (p.z - middle.z), zz += (p.z - middle.z) ** 2
  const angle = 0.5 * Math.atan2(2 * xz, xx - zz), u = new Vector3(Math.cos(angle), 0, Math.sin(angle))
  return u.dot(thumb.clone().sub(middle)) < 0 ? u.negate() : u
}

/** Where the fit begins: turned about the arm to the thumb, and as long as the hand. */
function start(u: Vector3, far: number) {
  const at = new Float64Array(size)
  at[2] = Math.atan2(u.z, -u.x)
  at[6] = at[7] = at[8] = Math.log(far / 0.19)
  return at
}

export interface Fit extends ReturnType<typeof fit> {
  /** The fingers that stand free, by which the others were found. */
  named: Finger[]
  known: readonly Free[]
}
/** One hand to fit: its skin, how much of each spot is the hand's, and what stands free of it (hand-mesh.ts). */
export interface Job { skin: Skin; held: readonly number[]; tips: readonly { spot: number; free: number; from: number; spots: Set<number> }[] }

/** Fits both hands of a figure. Where one hand is harder to read, the other shows it the way. */
export function fitPair(hands: readonly Job[]) {
  // Cloth and straps that hang by the hand are not the hand.
  const near = (p: Vector3) => Math.abs(p.x) < 0.1 && Math.abs(p.z) < 0.12
  const jobs = hands.map(({ skin, held, tips }) => {
    const far = Math.max(...skin.spots.filter((p, i) => held[i]! > 0.5 && near(p)).map((p) => p.y))
    const found = new Map<number, (typeof tips)[number] & { at: Vector3 }>()
    for (const t of [...tips].sort((a, b) => b.spots.size - a.spots.size)) {
      const at = skin.spots[t.spot]!
      if (at.y > 0.42 * far && at.y <= far + 1e-6 && near(at) && t.spots.size < skin.spots.length * 0.6) found.set(t.spot, { ...t, at })
    }
    const free = named([...found.values()])
    const thumb = free[0]!, rest = [...found.values()].filter((t) => t.at !== thumb.tip)
    const top = skin.spots.filter((p, i) => near(p) && p.y > 0.72 * far && !thumb.spots.has(i))
    const middle = top.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(top.length)
    const u = rest.length > 2 ? across(rest.map((t) => t.at), thumb.tip) : thumb.tip.clone().sub(middle).setY(0).normalize()
    const first = start(u, far)
    return { skin, free, first }
  })
  const fits: Fit[] = jobs.map(({ skin, free, first }) => ({ ...fit(skin, free, first), named: free.map((f) => f.finger), known: free }))
  if (fits.length === 2)
    for (const [i, j] of [[0, 1], [1, 0]] as const) {
      if (fits[i]!.error < fits[j]!.error * 1.12) continue
      for (const free of [jobs[i]!.free, jobs[i]!.free.slice(0, 1)]) {
        const again = fit(jobs[i]!.skin, free, fits[j]!.at, { passes: 30, reach: 0.014 })
        if (again.error < fits[i]!.error) fits[i] = { ...again, named: free.map((f) => f.finger), known: free }
      }
    }
  return fits
}

/**
 * A hand in a mitten: nothing to lay the fingers on, so the whole hand lies
 * along the bag, as long as it. The other bag stands before the palm.
 */
export function fitMitten({ skin, held, tips }: Job): Fit {
  const near = (p: Vector3) => Math.abs(p.x) < 0.1 && Math.abs(p.z) < 0.12
  const far = Math.max(...skin.spots.filter((p, i) => held[i]! > 0.5 && near(p)).map((p) => p.y))
  const bags = tips.filter((t) => near(skin.spots[t.spot]!) && t.spots.size < skin.spots.length * 0.6).sort((a, b) => b.free - a.free)
  const thumb = bags.find((t) => skin.spots[t.spot]!.y < 0.93 * far)
  if (!thumb) throw new Error('No mitten: ' + bags.length + ' bags')
  const middle = (all: readonly Vector3[]) => all.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(all.length)
  // Out of the middle of the cuff, along the middle of the bag. So few
  // points make a mitten that the edges count, not their ends.
  const slice = (y: number) => middle(skin.triangles.flatMap((t) => t.flatMap((i, k) => {
    const a = skin.spots[i]!, b = skin.spots[t[(k + 1) % 3]!]!
    return near(a) && near(b) && a.y > y !== b.y > y ? [a.clone().lerp(b, (y - a.y) / (b.y - a.y))] : []
  })))
  const cuff = slice(0.012), way = slice(0.7 * far).lerp(slice(0.85 * far), 0.5).sub(cuff).normalize()
  const wrist = cuff.clone().addScaledVector(way, -cuff.y / way.y), tip = skin.spots[thumb.spot]!
  const palm = tip.clone().sub(wrist)
  palm.addScaledVector(way, -palm.dot(way)).normalize()
  const at = start(way.clone().cross(palm), far * 0.95)
  at[0] = Math.asin(way.z), at[1] = Math.atan2(-way.x, way.y)
  wrist.toArray(at, 3)
  // The leather goes round the hand.
  at[6]! += 0.06, at[8]! += 0.1
  return { at, error: 0, ...pose(at), named: [], known: [] }
}

export { faces as patternFaces, pattern }
