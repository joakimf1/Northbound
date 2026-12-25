// Shapes for the war gear (build.mjs): sheets, bands along a line, turned
// pieces and rivets, in metres with y up. A model gathers triangles by
// material. `finish` rounds every edge softer than a crease and darkens what
// lies in corners, so that seams, rivets and folds sit in their own shade.
export const { PI, sin, cos, abs, hypot, max, min, sqrt, exp } = Math
export const tau = PI * 2
export const lerp = (a, b, t) => a + (b - a) * t
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
/** 0 below `a`, 1 above `b`, or the other way round. */
export const ease = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a, b) => add(a, b, -1)
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const long = (a) => hypot(a[0], a[1], a[2])
export const unit = (a) => mul(a, 1 / (long(a) || 1))
export const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))
export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i))

/** The same numbers every time. */
export function random(seed) {
  let s = (Math.imul(seed, 0x9e3779b1) ^ 0x5bd1e995) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth noise in space, 0 to 1. */
export function noise(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const [a, b, c] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t))
  let sum = 0
  for (let n = 0; n < 8; n++) {
    const p = n & 1, q = (n >> 1) & 1, r = n >> 2
    sum += hash(i + p, j + q, k + r) * (p ? a : 1 - a) * (q ? b : 1 - b) * (r ? c : 1 - c)
  }
  return sum
}

export class Model {
  parts = new Map()
  constructor(name) { this.name = name }
  part(material) {
    if (!this.parts.has(material)) this.parts.set(material, { p: [], uv: [], t: [], tone: [] })
    return this.parts.get(material)
  }

  /**
   * A sheet of `cols` by `rows` squares: `at(u, v)` is a place on it and `uv`
   * its place in the picture. It faces the way u turns to v; `flip` turns it.
   */
  sheet(material, cols, rows, at, uv, { flip = false, tone = 1 } = {}) {
    const part = this.part(material), first = part.p.length
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows, p = at(u, v)
      part.p.push(p)
      part.uv.push(uv(u, v, p))
      part.tone.push(typeof tone === 'function' ? tone(u, v, p) : tone)
      if (i && j) {
        const d = first + j * (cols + 1) + i, c = d - 1, b = d - cols - 1, a = b - 1
        part.t.push(...(flip ? [a, d, b, a, c, d] : [a, b, d, a, d, c]))
      }
    }
    return this
  }

  /**
   * A section drawn along a line. `line` are places, `out` the way up from the
   * surface it lies on. The section is a row of [across, up]. `scale(t)` gives
   * its width and height along the way. `uv` is how many pictures a metre
   * takes along and across, or a function of the way along and across (0–1).
   */
  sweep(material, line, out, section, { closed = false, uv = [5, 5], scale, caps = false, tone = 1, flip = false } = {}) {
    const n = line.length, ways = [0], wide = [0]
    for (let i = 1; i <= n; i++) ways.push(ways[i - 1] + long(sub(line[i % n], line[i - 1])))
    for (let j = 1; j < section.length; j++) wide.push(wide[j - 1] + hypot(section[j][0] - section[j - 1][0], section[j][1] - section[j - 1][1]))
    const all = closed ? ways[n] : ways[n - 1], across = wide.at(-1)
    const frames = range(closed ? n + 1 : n, (i) => {
      const ahead = closed ? line[(i + 1) % n] : line[min(n - 1, i + 1)], behind = closed ? line[(i - 1 + n) % n] : line[max(0, i - 1)]
      const along = unit(sub(ahead, behind)), o = out[i % n], up = unit(add(o, along, -dot(o, along)))
      return { at: line[i % n], up, side: cross(along, up), t: ways[i] / all }
    })
    const place = (i, j) => {
      const { at, up, side, t } = frames[i], [w, h] = scale?.(t) ?? [1, 1]
      return add(add(at, side, section[j][0] * w), up, section[j][1] * h)
    }
    const m = frames.length - 1, k = section.length - 1
    this.sheet(material, k, m, (u, v) => place(Math.round(v * m), Math.round(u * k)), (u, v) => {
      const i = Math.round(v * m), j = Math.round(u * k)
      return typeof uv === 'function' ? uv(ways[i] / all, wide[j] / across, ways[i]) : [ways[i] * uv[0], wide[j] * uv[1]]
    }, { flip, tone: typeof tone === 'function' ? (u, v) => tone(v, u) : tone })
    if (caps && !closed) for (const i of [0, m]) {
      const part = this.part(material), first = part.p.length
      section.forEach((_, j) => {
        part.p.push(place(i, j))
        part.uv.push([wide[j] * 5, 0.1])
        part.tone.push(typeof tone === 'function' ? tone(i / m, 0.5) : tone)
      })
      for (let j = 1; j < k; j++) part.t.push(...(!i !== flip ? [first, first + j + 1, first + j] : [first, first + j, first + j + 1]))
    }
    return this
  }

  /** Turned on a lathe round `out` at `at`: `profile` is a row of [radius, height]. */
  turned(material, at, out, profile, sides = 24, { uv = 5, tone = 1, start = 0, oval = 1 } = {}) {
    const o = unit(out), side = unit(cross(abs(o[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], o)), other = cross(o, side)
    const ways = [0]
    for (let i = 1; i < profile.length; i++) ways.push(ways[i - 1] + hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]))
    const widest = max(...profile.map(([r]) => r)), k = profile.length - 1
    return this.sheet(material, sides, k, (u, v) => {
      const [r, h] = profile[Math.round(v * k)], a = start + u * tau
      return add(add(add(at, side, cos(a) * r), other, sin(a) * r * oval), o, h)
    }, (u, v) => typeof uv === 'function' ? uv(u, v, profile[Math.round(v * k)]) : [u * widest * tau * uv, ways[Math.round(v * k)] * uv],
    { tone: typeof tone === 'function' ? (u, v) => tone(v) : tone })
  }

  /** The hammered head of a rivet. */
  rivet(material, at, out, r = 0.0036, h = r * 0.62, { sides = 9, tone = 1 } = {}) {
    const k = 0.9 + 0.2 * noise(at[0] * 900, at[1] * 900, at[2] * 900)
    return this.turned(material, at, out, [[r * 1.04, -h * 0.4], [r, h * 0.35], [r * 0.6, h * 0.88], [0, h * 1.03]].map(([a, b]) => [a * k, b]),
      sides, { start: at[0] * 700, tone: (v) => tone * lerp(0.72, 1.12, v) })
  }

  /** Every place moved, in all that has been made so far or in one material. */
  bend(move, only) {
    for (const [name, part] of this.parts) if (!only || name === only) part.p = part.p.map((p) => move(p))
    return this
  }

  /** Another model's triangles, moved. `mirror` when the move turns them inside out. */
  join(other, move = (p) => p, mirror = false) {
    for (const [material, from] of other.parts) {
      const part = this.part(material), first = part.p.length
      for (const p of from.p) part.p.push(move(p))
      part.uv.push(...from.uv)
      part.tone.push(...from.tone)
      for (let i = 0; i < from.t.length; i += 3) {
        const [a, b, c] = [from.t[i] + first, from.t[i + 1] + first, from.t[i + 2] + first]
        part.t.push(a, ...(mirror ? [c, b] : [b, c]))
      }
    }
    return this
  }

  get triangles() { return [...this.parts.values()].reduce((n, { t }) => n + t.length / 3, 0) }
}

// --- Sections -------------------------------------------------------------

/** A flat strip with its edges broken, a little higher along the middle. */
export const strip = (w, h, { edge = min(w, h) * 0.4, crown = 0, deep = h * 0.6 } = {}) => [
  [-w / 2, -deep], [-w / 2, h - edge], [-w / 2 + edge, h], [0, h + crown], [w / 2 - edge, h], [w / 2, h - edge], [w / 2, -deep],
]
export const round = (r, sides = 9, flat = 1) => range(sides + 1, (i) => [sin((i / sides) * tau) * r, cos((i / sides) * tau) * r * flat])
export const half = (r, high = r, sides = 7) => range(sides + 1, (i) => [-cos((i / sides) * PI) * r, sin((i / sides) * PI) * high])

// --- Normals and shade ------------------------------------------------------

/** Corners with their own normal wherever two faces meet more sharply than `crease` degrees. */
function normals(part, crease) {
  const limit = cos((crease * PI) / 180), key = (p) => p.map((v) => Math.round(v * 2e5)).join()
  const faces = [], round = new Map()
  for (let i = 0; i < part.t.length; i += 3) {
    const corners = part.t.slice(i, i + 3), [a, b, c] = corners.map((k) => part.p[k])
    const n = cross(sub(b, a), sub(c, a)), area = long(n)
    if (area < 1e-12) continue
    const face = { corners, n: mul(n, 1 / area), weight: n }
    faces.push(face)
    for (const p of [a, b, c]) {
      const k = key(p)
      if (!round.has(k)) round.set(k, [])
      round.get(k).push(face)
    }
  }
  const out = { p: [], uv: [], n: [], t: [], tone: [] }, known = new Map()
  for (const face of faces) for (const k of face.corners) {
    let n = [0, 0, 0]
    for (const other of round.get(key(part.p[k]))) if (dot(other.n, face.n) > limit) n = add(n, other.weight)
    n = unit(n)
    const id = k + '|' + n.map((v) => Math.round(v * 200)).join()
    if (!known.has(id)) {
      known.set(id, out.p.length)
      out.p.push(part.p[k]); out.uv.push(part.uv[k]); out.n.push(n); out.tone.push(part.tone[k])
    }
    out.t.push(known.get(id))
  }
  return out
}

/** Finds whether anything is near along a ray, in a tree of boxes. */
function shadows(tris) {
  const n = tris.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), middle = new Float64Array(n * 3)
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) middle[i * 3 + k] = (tris[i * 9 + k] + tris[i * 9 + 3 + k] + tris[i * 9 + 6 + k]) / 3
  const nodes = []
  function build(from, to) {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = from; i < to; i++) for (let c = 0; c < 9; c++) {
      const v = tris[order[i] * 9 + c], k = c % 3
      if (v < box[k]) box[k] = v
      if (v > box[k + 3]) box[k + 3] = v
    }
    const id = nodes.push({ box, from, to, left: -1, right: -1 }) - 1
    if (to - from > 6) {
      const k = [0, 1, 2].sort((a, b) => box[b + 3] - box[b] - box[a + 3] + box[a])[0]
      order.subarray(from, to).sort((a, b) => middle[a * 3 + k] - middle[b * 3 + k])
      const half = (from + to) >> 1
      nodes[id].left = build(from, half)
      nodes[id].right = build(half, to)
    }
    return id
  }
  build(0, n)
  const stack = new Int32Array(64)
  /** The nearest hit within `reach`, or `reach`. */
  return (o, d, reach) => {
    let best = reach, top = 0
    stack[top++] = 0
    while (top) {
      const node = nodes[stack[--top]], { box } = node
      let near = 0, far = best
      for (let k = 0; k < 3; k++) {
        const inv = 1 / (d[k] || 1e-12)
        let a = (box[k] - o[k]) * inv, b = (box[k + 3] - o[k]) * inv
        if (a > b) [a, b] = [b, a]
        if (a > near) near = a
        if (b < far) far = b
      }
      if (near > far) continue
      if (node.left >= 0) { stack[top++] = node.left; stack[top++] = node.right; continue }
      for (let i = node.from; i < node.to; i++) {
        const t = order[i] * 9
        const e1x = tris[t + 3] - tris[t], e1y = tris[t + 4] - tris[t + 1], e1z = tris[t + 5] - tris[t + 2]
        const e2x = tris[t + 6] - tris[t], e2y = tris[t + 7] - tris[t + 1], e2z = tris[t + 8] - tris[t + 2]
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (abs(det) < 1e-16) continue
        const sx = o[0] - tris[t], sy = o[1] - tris[t + 1], sz = o[2] - tris[t + 2]
        const u = (sx * px + sy * py + sz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
        if (v < 0 || u + v > 1) continue
        const at = (e2x * qx + e2y * qy + e2z * qz) / det
        if (at > 1e-6 && at < best) best = at
      }
    }
    return best
  }
}

/**
 * The model ready to be written: normals, and in every corner a colour that
 * multiplies the picture. `grime(shade, place, normal)` says what is left of
 * the light where so much of the sky is hidden within `reach` metres.
 */
export function finish(model, { crease = 58, reach = 0.05, rays = 56, grime = {}, wear = {} } = {}) {
  const parts = new Map([...model.parts].map(([name, part]) => [name, normals(part, crease)]))
  const tris = []
  for (const part of parts.values()) for (const k of part.t) tris.push(...part.p[k])
  const nearest = shadows(new Float64Array(tris))
  // Directions over a half sphere, denser upward, turned anew for every place.
  const spread = range(rays, (i) => {
    const r = sqrt((i + 0.5) / rays), a = i * 2.39996323
    return [cos(a) * r, sin(a) * r, sqrt(1 - r * r)]
  })
  for (const [name, part] of parts) {
    const soil = grime[name] ?? grime.all ?? [0.3, 0.27, 0.24]
    part.colour = part.p.map((p, i) => {
      const n = part.n[i], from = add(p, n, 0.0004)
      const side = unit(cross(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), other = cross(n, side)
      const turn = hash(Math.round(p[0] * 1e5), Math.round(p[1] * 1e5), Math.round(p[2] * 1e5)) * tau, c = cos(turn), s = sin(turn)
      let open = 0
      for (const [a, b, up] of spread) {
        const x = a * c - b * s, y = a * s + b * c
        open += min(1, nearest(from, [side[0] * x + other[0] * y + n[0] * up, side[1] * x + other[1] * y + n[1] * up, side[2] * x + other[2] * y + n[2] * up], reach) / reach)
      }
      const shade = clamp((open / rays) * 1.12) ** 1.15, more = wear[name]?.(p, n, shade) ?? 1
      return mix(soil, [1, 1, 1], shade).map((v) => clamp(v * part.tone[i] * more))
    })
  }
  return parts
}
