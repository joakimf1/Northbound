// Sculpts an animal's body as one continuous skin: rounded muscles and bones
// blended into a distance field, meshed once and weighted to a skeleton.
// Pure (no three.js). Frame: metres, feet at y = 0, +Z forward, +X its left.
// Species are in beast-kinds.ts, motion in beast-pose.ts, drawing in beasts.ts.

export type V = readonly [number, number, number]

/** One muscle or bone: a tapered capsule from `a` to `b`, hair lying a → b. */
export interface Flesh {
  bone: string
  a: V
  b: V
  ra: number
  rb: number
  /** Width over height of the section (squash along `across`). */
  wide?: number
  /** Direction of the squash; sideways by default. */
  across?: V
  /** How softly it blends with its neighbours, metres. */
  blend?: number
  /** Linear RGB. */
  tone: V
  /** Hair length, metres. */
  hair?: number
  /** Skin gloss 0–1 (nose, hooves, horn). */
  gloss?: number
}

export interface Skin {
  position: Float32Array
  normal: Float32Array
  color: Float32Array
  /** Hair length (m), gloss, occlusion. */
  coat: Float32Array
  /** The way the hair lies. */
  comb: Float32Array
  joints: Uint8Array
  weights: Float32Array
  index: Uint32Array
}

export type Painter = (p: V, n: V, tone: [number, number, number]) => void

interface Lobe {
  ax: number; ay: number; az: number
  dx: number; dy: number; dz: number
  l2: number
  ra: number; rb: number
  squash: number
  sx: number; sy: number; sz: number
  blend: number
  flesh: Flesh
}

function lobe(f: Flesh): Lobe {
  const [ax, ay, az] = f.a, [bx, by, bz] = f.b
  const w = f.wide ?? 1
  const s = f.across ?? [1, 0, 0]
  const l = Math.hypot(s[0], s[1], s[2])
  const dx = bx - ax, dy = by - ay, dz = bz - az
  return {
    ax, ay, az, dx, dy, dz, l2: dx * dx + dy * dy + dz * dz,
    ra: f.ra, rb: f.rb, squash: 1 / w - 1, sx: s[0] / l, sy: s[1] / l, sz: s[2] / l,
    blend: f.blend ?? Math.min(f.ra, f.rb) * 0.7,
    flesh: f,
  }
}

/** Distance to one lobe (exact enough near the surface). */
function near(o: Lobe, x: number, y: number, z: number) {
  const px = x - o.ax, py = y - o.ay, pz = z - o.az
  let t = o.l2 ? (px * o.dx + py * o.dy + pz * o.dz) / o.l2 : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  let ex = px - o.dx * t, ey = py - o.dy * t, ez = pz - o.dz * t
  const r = o.ra + (o.rb - o.ra) * t
  if (o.squash) {
    const along = ex * o.sx + ey * o.sy + ez * o.sz
    const before = Math.hypot(ex, ey, ez)
    const k = along * o.squash
    ex += k * o.sx
    ey += k * o.sy
    ez += k * o.sz
    const after = Math.hypot(ex, ey, ez)
    // Undo the stretch so a flattened lobe keeps honest distances.
    return after < 1e-9 ? -r : (after - r) * (before / after)
  }
  return Math.hypot(ex, ey, ez) - r
}

/** Mirrored across x = 0 with a rounded crease, so left meets right smoothly. */
const fold = (x: number, soft: number) => Math.sqrt(x * x + soft * soft)

function field(lobes: readonly Lobe[], x: number, y: number, z: number) {
  let d = 1
  for (const o of lobes) {
    const e = near(o, x, y, z)
    const k = o.blend
    if (d === 1) {
      d = e
      continue
    }
    const h = k - Math.abs(d - e)
    d = Math.min(d, e) - (h > 0 ? (h * h) / (4 * k) : 0)
  }
  return d
}

/** Grid lines from `from` to `to`, spaced by `step(at)`. */
export function gridLines(from: number, to: number, step: (at: number) => number) {
  const lines = [from]
  while (lines[lines.length - 1]! < to) {
    const at = lines[lines.length - 1]!
    lines.push(at + step(at))
  }
  return lines
}

export interface Sculpture {
  flesh: readonly Flesh[]
  bones: readonly string[]
  /** Cell size in metres at a point along each axis. */
  cell: { x: (x: number) => number; y: (y: number) => number; z: (z: number) => number }
  /** Rounds the seam down the middle. */
  soft: number
  paint?: Painter
  /** Shortens the hair at a point (0 bare … 1 full). */
  trim?: (p: V) => number
  /** Lumps on the surface (wool), metres outward at a point. */
  bump?: (p: V) => number
}

/** The mirrored bone of a left one ("foreL.upper" → "foreR.upper"). */
export const mirrored = (bone: string) => bone.replace('L.', 'R.').replace(/L$/, 'R')

/** Runs a build to its end at once. */
export function finish<Out>(work: Generator<void, Out>): Out {
  for (;;) {
    const { done, value } = work.next()
    if (done) return value
  }
}
export const sculpt = (spec: Sculpture) => finish(sculpting(spec))

/** Sculpts in short steps, so that a game can spread the work over frames. */
export function* sculpting(spec: Sculpture): Generator<void, Skin> {
  const lobes = spec.flesh.map(lobe)
  let x1 = 0, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const o of lobes) {
    const r = Math.max(o.ra, o.rb) * Math.max(1, o.flesh.wide ?? 1)
    x1 = Math.max(x1, o.ax + r, o.ax + o.dx + r)
    y0 = Math.min(y0, o.ay - r, o.ay + o.dy - r)
    y1 = Math.max(y1, o.ay + r, o.ay + o.dy + r)
    z0 = Math.min(z0, o.az - r, o.az + o.dz - r)
    z1 = Math.max(z1, o.az + r, o.az + o.dz + r)
  }
  const pad = 0.03 * (y1 - y0) + 0.01
  // The first cell straddles the middle, so the seam has one row of points.
  const c0 = spec.cell.x(0)
  const xs = [-c0 / 2, ...gridLines(c0 / 2, x1 + pad, spec.cell.x)]
  const ys = gridLines(y0 - pad, y1 + pad, spec.cell.y)
  const zs = gridLines(z0 - pad, z1 + pad, spec.cell.z)
  const nx = xs.length, ny = ys.length, nz = zs.length
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const value = new Float32Array(nx * ny * nz).fill(1)
  const bump = spec.bump
  const solid = (active: readonly Lobe[], x: number, y: number, z: number) => {
    const d = field(active, fold(x, spec.soft), y, z)
    return bump && d < 0.12 ? d - bump([Math.abs(x), y, z]) : d
  }

  // Blocks of cells far from every lobe are skipped.
  const block = 6
  const chosen: (Lobe[] | undefined)[] = []
  const bx = Math.ceil(nx / block), by = Math.ceil(ny / block), bz = Math.ceil(nz / block)
  for (let c = 0; c < bz; c++) {
    yield
    for (let b = 0; b < by; b++)
      for (let a = 0; a < bx; a++) {
        const i0 = a * block, j0 = b * block, k0 = c * block
        const i1 = Math.min(nx - 1, i0 + block), j1 = Math.min(ny - 1, j0 + block), k1 = Math.min(nz - 1, k0 + block)
        const mx = (xs[i0]! + xs[i1]!) / 2, my = (ys[j0]! + ys[j1]!) / 2, mz = (zs[k0]! + zs[k1]!) / 2
        const r = Math.hypot(xs[i1]! - mx, ys[j1]! - my, zs[k1]! - mz) + spec.soft
        const active = lobes.filter((o) => near(o, Math.abs(mx), my, mz) < r * 1.35 + o.blend + 0.02)
        chosen.push(active.length ? active : undefined)
        if (!active.length) continue
        for (let k = k0; k < Math.min(nz, k0 + block); k++)
          for (let j = j0; j < Math.min(ny, j0 + block); j++)
            for (let i = i0; i < Math.min(nx, i0 + block); i++)
              value[at(i, j, k)] = solid(active, xs[i]!, ys[j]!, zs[k]!)
      }
  }
  const activeAt = (i: number, j: number, k: number) =>
    chosen[Math.min(bx - 1, (i / block) | 0) + bx * (Math.min(by - 1, (j / block) | 0) + by * Math.min(bz - 1, (k / block) | 0))] ?? lobes

  // Surface nets: one point per cell the surface crosses.
  const cellPoint = new Int32Array(nx * ny * nz).fill(-1)
  const points: number[] = [], owners: (readonly Lobe[])[] = []
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0, sx = 0, sy = 0, sz = 0, n = 0
        for (let c = 0; c < 8; c++)
          if (value[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]! < 0) inside++
        if (!inside || inside === 8) continue
        for (let c = 0; c < 8; c++)
          for (const bit of [1, 2, 4]) {
            if (c & bit) continue
            const e = c | bit
            const u = value[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]!
            const v = value[at(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))]!
            if (u < 0 === v < 0) continue
            const t = u / (u - v)
            sx += (c & 1) + (bit === 1 ? t : 0)
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0)
            sz += (c >> 2) + (bit === 4 ? t : 0)
            n++
          }
        cellPoint[at(i, j, k)] = points.length / 3
        const x = i === 0 ? 0 : xs[i]! + (sx / n) * (xs[i + 1]! - xs[i]!)
        points.push(x, ys[j]! + (sy / n) * (ys[j + 1]! - ys[j]!), zs[k]! + (sz / n) * (zs[k + 1]! - zs[k]!))
        owners.push(activeAt(i, j, k))
      }

  const quads: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) quads.push(a, c, b, a, d, c)
    else quads.push(a, b, c, a, c, d)
  }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v = value[at(i, j, k)]! < 0
        // Edges along x, then y, then z; each is shared by four cells.
        if (v !== value[at(i + 1, j, k)]! < 0)
          quad(cellPoint[at(i, j - 1, k - 1)]!, cellPoint[at(i, j, k - 1)]!, cellPoint[at(i, j, k)]!, cellPoint[at(i, j - 1, k)]!, !v)
        if (i === 0) continue
        if (v !== value[at(i, j + 1, k)]! < 0)
          quad(cellPoint[at(i - 1, j, k - 1)]!, cellPoint[at(i, j, k - 1)]!, cellPoint[at(i, j, k)]!, cellPoint[at(i - 1, j, k)]!, v)
        if (v !== value[at(i, j, k + 1)]! < 0)
          quad(cellPoint[at(i - 1, j - 1, k)]!, cellPoint[at(i, j - 1, k)]!, cellPoint[at(i, j, k)]!, cellPoint[at(i - 1, j, k)]!, !v)
      }

  // Settle each point on the true surface; then shade, colour and weigh it.
  const half = points.length / 3
  const bones = spec.bones
  const boneOf = new Map(bones.map((b, i) => [b, i]))
  const normals = new Float32Array(half * 3), colors = new Float32Array(half * 3)
  const coats = new Float32Array(half * 3), combs = new Float32Array(half * 3)
  const joints = new Uint8Array(half * 4), weights = new Float32Array(half * 4)
  const g: [number, number, number] = [0, 0, 0]
  const e = 0.0012 + 0.0015 * (y1 - y0)
  const slope = (active: readonly Lobe[], x: number, y: number, z: number) => {
    const a = solid(active, x + e, y - e, z - e), b = solid(active, x - e, y - e, z + e)
    const c = solid(active, x - e, y + e, z - e), d = solid(active, x + e, y + e, z + e)
    g[0] = a - b - c + d
    g[1] = -a - b + c + d
    g[2] = -a + b - c + d
    const l = Math.hypot(...g) || 1
    g[0] /= l
    g[1] /= l
    g[2] /= l
    return l / (4 * e)
  }
  const share = new Float32Array(bones.length)
  for (let i = 0; i < half; i++) {
    if (i % 300 === 0) yield
    const active = owners[i]!
    const seam = points[i * 3] === 0
    for (let pass = 0; pass < 2; pass++) {
      const x = points[i * 3]!, y = points[i * 3 + 1]!, z = points[i * 3 + 2]!
      const steep = Math.max(0.4, slope(active, x, y, z))
      const d = solid(active, x, y, z) / steep
      const move = Math.max(-0.02, Math.min(0.02, d))
      points[i * 3] = seam ? 0 : Math.max(0, x - g[0] * move)
      points[i * 3 + 1] = y - g[1] * move
      points[i * 3 + 2] = z - g[2] * move
    }
    const x = points[i * 3]!, y = points[i * 3 + 1]!, z = points[i * 3 + 2]!
    slope(active, x, y, z)
    if (seam) {
      g[0] = 0
      const l = Math.hypot(g[1], g[2]) || 1
      g[1] /= l
      g[2] /= l
    }
    normals.set(g, i * 3)
    // Open sky along the normal, in two steps.
    const h = 0.035 * (y1 - y0)
    const open = (k: number) => Math.max(0, Math.min(1, field(lobes, fold(x + g[0] * k, spec.soft), y + g[1] * k, z + g[2] * k) / k))
    const sky = 0.4 + 0.6 * (0.55 * open(h) + 0.45 * open(h * 2.6))

    share.fill(0)
    let total = 0, tr = 0, tg = 0, tb = 0, hair = 0, gloss = 0, cx = 0, cy = 0, cz = 0
    for (const o of active) {
      const d = Math.max(0, near(o, fold(x, spec.soft), y, z))
      const sigma = 0.16 * Math.min(o.ra, o.rb) + 0.25 * o.blend + 0.002
      const w = Math.exp(-(d * d) / (sigma * sigma) * 0.7) + 1e-7
      share[boneOf.get(o.flesh.bone)!]! += w
      // Colour edges are a little firmer than the bending.
      const c = w * w
      total += c
      tr += c * o.flesh.tone[0]
      tg += c * o.flesh.tone[1]
      tb += c * o.flesh.tone[2]
      hair += c * (o.flesh.hair ?? 0)
      gloss += c * (o.flesh.gloss ?? 0)
      const l = Math.sqrt(o.l2) || 1
      cx += (c * o.dx) / l
      cy += (c * o.dy) / l
      cz += (c * o.dz) / l
    }
    const tone: [number, number, number] = [tr / total, tg / total, tb / total]
    spec.paint?.([x, y, z], [g[0], g[1], g[2]], tone)
    colors.set(tone, i * 3)
    coats.set([(hair / total) * (spec.trim?.([x, y, z]) ?? 1), gloss / total, sky], i * 3)
    const along = cx * g[0] + cy * g[1] + cz * g[2]
    cx -= along * g[0]
    cy -= along * g[1]
    cz -= along * g[2]
    const cl = Math.hypot(cx, cy, cz) || 1
    combs.set([cx / cl, cy / cl, cz / cl], i * 3)
    // The four strongest bones.
    let sum = 0
    for (let s = 0; s < 4; s++) {
      let best = 0
      for (let b = 1; b < bones.length; b++) if (share[b]! > share[best]!) best = b
      joints[i * 4 + s] = best
      weights[i * 4 + s] = share[best]!
      sum += share[best]!
      share[best] = 0
    }
    for (let s = 0; s < 4; s++) weights[i * 4 + s]! /= sum
  }

  // The right side is the left one mirrored; the seam is shared.
  const twin = new Int32Array(half)
  let count = half
  for (let i = 0; i < half; i++) twin[i] = points[i * 3] === 0 ? i : count++
  const other = bones.map((b) => boneOf.get(mirrored(b)) ?? boneOf.get(b)!)
  const skin: Skin = {
    position: new Float32Array(count * 3), normal: new Float32Array(count * 3),
    color: new Float32Array(count * 3), coat: new Float32Array(count * 3), comb: new Float32Array(count * 3),
    joints: new Uint8Array(count * 4), weights: new Float32Array(count * 4),
    index: new Uint32Array(quads.length * 2),
  }
  skin.position.set(points)
  skin.normal.set(normals)
  skin.color.set(colors)
  skin.coat.set(coats)
  skin.comb.set(combs)
  skin.joints.set(joints)
  skin.weights.set(weights)
  for (let i = 0; i < half; i++) {
    const t = twin[i]!
    if (t === i) continue
    for (let c = 0; c < 3; c++) {
      const s = c ? 1 : -1
      skin.position[t * 3 + c] = s * points[i * 3 + c]!
      skin.normal[t * 3 + c] = s * normals[i * 3 + c]!
      skin.comb[t * 3 + c] = s * combs[i * 3 + c]!
      skin.color[t * 3 + c] = colors[i * 3 + c]!
      skin.coat[t * 3 + c] = coats[i * 3 + c]!
    }
    for (let c = 0; c < 4; c++) {
      skin.joints[t * 4 + c] = other[joints[i * 4 + c]!]!
      skin.weights[t * 4 + c] = weights[i * 4 + c]!
    }
  }
  skin.index.set(quads)
  for (let q = 0; q < quads.length; q += 3) {
    skin.index[quads.length + q] = twin[quads[q]!]!
    skin.index[quads.length + q + 1] = twin[quads[q + 2]!]!
    skin.index[quads.length + q + 2] = twin[quads[q + 1]!]!
  }
  return skin
}

/** Joins skins (body, ears, horns) that share a skeleton. */
export function joinSkins(skins: readonly Skin[]): Skin {
  const total = (pick: (s: Skin) => number) => skins.reduce((n, s) => n + pick(s), 0)
  const n = total((s) => s.position.length / 3)
  const out: Skin = {
    position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3),
    coat: new Float32Array(n * 3), comb: new Float32Array(n * 3), joints: new Uint8Array(n * 4),
    weights: new Float32Array(n * 4), index: new Uint32Array(total((s) => s.index.length)),
  }
  let v = 0, f = 0
  for (const s of skins) {
    for (const key of ['position', 'normal', 'color', 'coat', 'comb'] as const) out[key].set(s[key], v * 3)
    out.joints.set(s.joints, v * 4)
    out.weights.set(s.weights, v * 4)
    for (let i = 0; i < s.index.length; i++) out.index[f + i] = s.index[i]! + v
    v += s.position.length / 3
    f += s.index.length
  }
  return out
}

/** A swept tube (horns, antlers, tusks) fixed to one bone; radius per point. */
export function tube(bone: number, path: readonly V[], radius: readonly number[], tone: (t: number) => V, sides = 7, gloss = 0.35): Skin {
  const n = path.length, count = n * sides + 1
  const s: Skin = {
    position: new Float32Array(count * 3), normal: new Float32Array(count * 3), color: new Float32Array(count * 3),
    coat: new Float32Array(count * 3), comb: new Float32Array(count * 3), joints: new Uint8Array(count * 4),
    weights: new Float32Array(count * 4), index: new Uint32Array(((n - 1) * 2 + 1) * sides * 3),
  }
  let ux = 0.31, uy = 0.17, uz = 0.93
  let f = 0
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(n - 1, i + 1)]!, p = path[i]!
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]
    const tl = Math.hypot(tx, ty, tz) || 1
    tx /= tl
    ty /= tl
    tz /= tl
    // Carry the frame along the path without twisting.
    const d = ux * tx + uy * ty + uz * tz
    ux -= d * tx
    uy -= d * ty
    uz -= d * tz
    const ul = Math.hypot(ux, uy, uz) || 1
    ux /= ul
    uy /= ul
    uz /= ul
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux
    const c = tone(i / (n - 1))
    for (let k = 0; k < sides; k++) {
      const w = (k / sides) * Math.PI * 2, cos = Math.cos(w), sin = Math.sin(w), o = i * sides + k
      const nxv = ux * cos + vx * sin, nyv = uy * cos + vy * sin, nzv = uz * cos + vz * sin
      s.position.set([p[0] + nxv * radius[i]!, p[1] + nyv * radius[i]!, p[2] + nzv * radius[i]!], o * 3)
      s.normal.set([nxv, nyv, nzv], o * 3)
      s.color.set(c, o * 3)
      s.coat.set([0, gloss, 1], o * 3)
      s.comb.set([tx, ty, tz], o * 3)
      const k2 = (k + 1) % sides
      if (i < n - 1) {
        const q = o + sides, o2 = i * sides + k2
        s.index.set([o, o2, q, o2, o2 + sides, q], f)
        f += 6
      } else {
        s.index.set([o, i * sides + k2, count - 1], f)
        f += 3
      }
    }
    if (i === n - 1) {
      const o = count - 1, r = radius[i]!
      s.position.set([p[0] + tx * r, p[1] + ty * r, p[2] + tz * r], o * 3)
      s.normal.set([tx, ty, tz], o * 3)
      s.color.set(c, o * 3)
      s.coat.set([0, gloss, 1], o * 3)
      s.comb.set([tx, ty, tz], o * 3)
    }
  }
  for (let i = 0; i < count; i++) {
    s.joints[i * 4] = bone
    s.weights[i * 4] = 1
  }
  return s
}

/** The same skin on the other side of the animal, on `bone`. */
export function mirror(source: Skin, bone: number): Skin {
  const s: Skin = {
    position: source.position.slice(), normal: source.normal.slice(), color: source.color, coat: source.coat,
    comb: source.comb.slice(), joints: source.joints.slice(), weights: source.weights, index: source.index.slice(),
  }
  for (let i = 0; i < s.position.length; i += 3) {
    s.position[i]! *= -1
    s.normal[i]! *= -1
    s.comb[i]! *= -1
  }
  for (let i = 0; i < s.joints.length; i += 4) s.joints[i] = bone
  for (let i = 0; i < s.index.length; i += 3) {
    const b = s.index[i + 1]!
    s.index[i + 1] = s.index[i + 2]!
    s.index[i + 2] = b
  }
  return s
}

/**
 * An ear: a cupped leaf from `root` along `up`, opening towards `face`.
 * Furred outside, bare and paler inside.
 */
export function ear(bone: number, root: V, up: V, face: V, length: number, width: number, outside: V, inside: V, round: number, hair: number, tip?: V): Skin {
  const rows = 7, cols = 6
  const norm = (v: V): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
  const u = norm(up)
  const d = face[0] * u[0] + face[1] * u[1] + face[2] * u[2]
  const f = norm([face[0] - d * u[0], face[1] - d * u[1], face[2] - d * u[2]])
  const s: V = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]]
  const per = (rows + 1) * (cols + 1)
  const skin: Skin = {
    position: new Float32Array(per * 6), normal: new Float32Array(per * 6), color: new Float32Array(per * 6),
    coat: new Float32Array(per * 6), comb: new Float32Array(per * 6), joints: new Uint8Array(per * 8),
    weights: new Float32Array(per * 8), index: new Uint32Array(rows * cols * 12),
  }
  let q = 0
  for (const side of [0, 1])
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const o = side * per + i * (cols + 1) + j
        const t = i / rows, a = (j / cols) * 2 - 1
        // Narrow at the root, widest low down, then to a point (or a curve).
        const w = width * 0.5 * (0.62 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) ** 0.8) * Math.max(0.02, (1 - t ** (1.4 + round * 3)) ** (0.75 - round * 0.25))
        const cup = 0.62 * w * (1 - 0.35 * t)
        const x = a * w, z = cup * (a * a - 1) + side * 0.12 * w * (1 - a * a) + 0.12 * length * t * t
        const y = t * length
        const p = [0, 1, 2].map((c) => root[c]! + u[c]! * y + s[c]! * x + f[c]! * z)
        const nx = -2 * a * 0.62, nl = Math.hypot(nx, 1)
        const sign = side ? 1 : -1
        skin.position.set(p, o * 3)
        skin.normal.set([0, 1, 2].map((c) => (sign * (s[c]! * nx + f[c]!)) / nl), o * 3)
        const c = [...(side ? inside : outside)] as [number, number, number]
        const dark = tip ? Math.max(0, Math.min(1, (t - 0.7) * 8)) : 0
        for (let i = 0; i < 3; i++) c[i]! += ((tip?.[i] ?? 0) - c[i]!) * dark
        const deep = side ? 0.45 + 0.55 * Math.max(t, Math.abs(a)) : 1
        skin.color.set([c[0] * deep, c[1] * deep, c[2] * deep], o * 3)
        skin.coat.set([side ? hair * 0.4 : hair, 0, side ? deep : 1], o * 3)
        skin.comb.set(u, o * 3)
        skin.joints[o * 4] = bone
        skin.weights[o * 4] = 1
        if (i < rows && j < cols) {
          const n = o + cols + 1
          skin.index.set(side ? [o, o + 1, n, o + 1, n + 1, n] : [o, n, o + 1, o + 1, n, n + 1], q)
          q += 6
        }
      }
  return skin
}

/** Where a line from outside along -`out` through `from` first meets the skin. */
export function touch(flesh: readonly Flesh[], from: V, out: V, soft = 0): V {
  const lobes = flesh.map(lobe)
  const l = Math.hypot(...out)
  let t = 1
  for (let i = 0; i < 80; i++) {
    const x = from[0] + (out[0] / l) * t, y = from[1] + (out[1] / l) * t, z = from[2] + (out[2] / l) * t
    const d = field(lobes, fold(x, soft), y, z)
    t -= d * 0.7
    if (Math.abs(d) < 1e-5 || t < 0) break
  }
  return [from[0] + (out[0] / l) * t, from[1] + (out[1] / l) * t, from[2] + (out[2] / l) * t]
}

/** An eye: a glossy ball with a ring of iris, looking outwards. */
export function eye(bone: number, at: V, out: V, r: number, iris: V): Skin {
  const rows = 7, cols = 10, count = (rows + 1) * cols
  const l = Math.hypot(...out), o: V = [out[0] / l, out[1] / l, out[2] / l]
  let s: V = [o[2], 0, -o[0]]
  const sl = Math.hypot(...s) || 1
  s = [s[0] / sl, 0, s[2] / sl]
  const u: V = [o[1] * s[2] - o[2] * s[1], o[2] * s[0] - o[0] * s[2], o[0] * s[1] - o[1] * s[0]]
  const skin: Skin = {
    position: new Float32Array(count * 3), normal: new Float32Array(count * 3), color: new Float32Array(count * 3),
    coat: new Float32Array(count * 3), comb: new Float32Array(count * 3), joints: new Uint8Array(count * 4),
    weights: new Float32Array(count * 4), index: new Uint32Array(rows * cols * 6),
  }
  let f = 0
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = (i / rows) * Math.PI * 0.62, b = (j / cols) * Math.PI * 2, n = i * cols + j
      const x = Math.sin(a) * Math.cos(b), y = Math.sin(a) * Math.sin(b), z = Math.cos(a)
      const v = [0, 1, 2].map((c) => s[c]! * x + u[c]! * y + o[c]! * z)
      skin.position.set(v.map((c, k) => at[k]! + c * r), n * 3)
      skin.normal.set(v, n * 3)
      // A wide pupil, a ring of iris, then the dark rim of the lids.
      const ring = i === 3 ? 0.62 : i === 2 ? 0.2 : 0.012
      const c = [iris[0] * ring, iris[1] * ring, iris[2] * ring]
      skin.color.set(c, n * 3)
      skin.coat.set([0, 1, 1], n * 3)
      skin.comb.set(o, n * 3)
      skin.joints[n * 4] = bone
      skin.weights[n * 4] = 1
      if (i < rows) {
        const j2 = i * cols + ((j + 1) % cols)
        skin.index.set([n, n + cols, j2, j2, n + cols, j2 + cols], f)
        f += 6
      }
    }
  return skin
}
