import * as T from 'three'
import { random } from './cove.ts'

type Finish = 'earth' | 'wood' | 'rock' | 'hide' | 'cloth' | 'bark'
const sets = new Map<Finish, ReturnType<typeof maps>>()

// Derive colour, tangent-space normals and roughness from a single periodic
// height field. Sample neighbours across tile edges to keep the lighting seamless.
function maps(kind: Finish) {
  const size = kind === 'cloth' ? 128 : 512
  const rng = random(515)
  const levels = [2, 4, 8, 16, 32, 64, 128, 256].map((w) =>
    Float32Array.from({ length: w * w }, () => rng() - 0.5),
  )
  function noise(x: number, y: number, i: number) {
    const cells = levels[i]!,
      w = 2 << i
    const a = Math.floor(x * w),
      b = Math.floor(y * w)
    const fx = x * w - a,
      fy = y * w - b
    const at = (u: number, v: number) =>
      cells[(u & (w - 1)) + (v & (w - 1)) * w]!
    return (
      (at(a, b) * (1 - fx) + at(a + 1, b) * fx) * (1 - fy) +
      (at(a, b + 1) * (1 - fx) + at(a + 1, b + 1) * fx) * fy
    )
  }
  // The scales of old spruce bark, a little longer than wide: how far a spot is
  // from the crack round its scale, and what sets the scale off from the next.
  const wide = 46, long = 30
  const spots = kind === 'bark' ? Float32Array.from({ length: wide * long * 3 }, () => rng()) : new Float32Array(0)
  function scale(x: number, y: number) {
    const u = x * long, v = y * wide, a = Math.floor(u), b = Math.floor(v)
    let first = 9, second = 9, tone = 0, lift = 0
    for (let i = a - 1; i <= a + 1; i++)
      for (let k = b - 1; k <= b + 1; k++) {
        const at = (((i + long) % long) * wide + ((k + wide) % wide)) * 3
        const du = u - i - spots[at]!, dv = v - k - spots[at + 1]!
        const d = du * du + dv * dv
        if (d < first) {
          second = first
          first = d
          tone = spots[at + 2]!
          lift = du
        } else if (d < second) second = d
      }
    return { crack: Math.min(1, (Math.sqrt(second) - Math.sqrt(first)) * 3.2), tone, lift }
  }
  const data = new Float32Array(size * size)
  const color = new Uint8ClampedArray(size * size * 4),
    normal = new Uint8ClampedArray(color.length)
  const tau = Math.PI * 2
  for (let i = 0; i < data.length; i++) {
    const x = (i % size) / size,
      y = Math.floor(i / size) / size
    const broad = noise(x, y, 1) + noise(x, y, 3) * 0.64
    const medium = noise(x, y, 4) + noise(x, y, 5) * 0.68
    const fine = noise(x, y, 6) + noise(x, y, 7) * 0.7
    let h = broad * 0.36 + medium * 0.35 + fine * 0.37 + (rng() - 0.5) * 0.2
    if (kind === 'wood') {
      const grain = y + 0.042 * noise(x, y, 2) + 0.009 * medium
      const split = noise(x, grain * 8, 4)
      h =
        0.16 * broad +
        0.1 * medium +
        0.09 * fine +
        0.32 * split +
        0.074 * Math.sin(52 * tau * grain) +
        0.075 * Math.sin(111 * tau * grain)
    } else if (kind === 'rock') {
      h =
        0.46 * broad +
        0.26 * medium +
        0.21 * fine -
        0.35 * Math.exp(-Math.abs(8 * medium + 3 * broad))
    } else if (kind === 'cloth') {
      h = 0.072 * Math.sin(tau * 32 * x) * Math.sin(tau * 32 * y) + fine * 0.11
    } else if (kind === 'hide') h = h * 0.58
    else if (kind === 'bark') {
      // Every scale comes loose at its lower edge.
      const { crack, tone, lift } = scale(x + 0.021 * medium + 0.004 * fine, y + 0.012 * medium + 0.004 * fine)
      const ridge = noise(x, y * 4, 2), deep = Math.max(0.12, 0.5 + 1.1 * noise(x, y, 3) + 0.8 * noise(x, y, 4))
      h = 0.16 * broad + 0.16 * medium + 0.36 * fine + 0.3 * ridge + deep * (Math.sqrt(crack) - 1) + 0.3 * (tone - 0.5) - 0.2 * lift
    }
    data[i] = h
    const value = (kind === 'cloth' ? 224 : 180) + h * 146
    color.set([value, value, value, 255], i * 4)
  }
  const get = (x: number, y: number) =>
    data[(x & (size - 1)) + size * (y & (size - 1))]!
  const strength = kind === 'earth' ? 1.38 : kind === 'bark' ? 1.7 : 1.05
  for (let i = 0; i < data.length; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const dx = (get(x - 1, y) - get(x + 1, y)) * strength,
      dy = (get(x, y - 1) - get(x, y + 1)) * strength
    const scale = 127 / Math.hypot(dx, dy, 1)
    normal.set([128 + dx * scale, 128 + dy * scale, 128 + scale, 255], i * 4)
  }
  function texture(p: Uint8ClampedArray) {
    const map = new T.DataTexture(new Uint8Array(p.buffer), size, size)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.generateMipmaps = true
    map.minFilter = T.LinearMipmapLinearFilter
    map.magFilter = T.LinearFilter
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  const map = texture(color)
  return { map, normalMap: texture(normal), roughnessMap: map }
}

export function surface(kind: Finish) {
  if (!sets.has(kind)) sets.set(kind, maps(kind))
  return sets.get(kind)!
}
/** Where the earth's grain lies on the ground: turned away from the axes of
 * its picture, but as long as it is wide, or the soil would look like fur. */
export const earthGrain = (x: number, y: number, z: number) =>
  [(x * 0.83 + z * 0.56) * 0.62, (z * 0.83 - x * 0.56) * 0.62 + y * 0.3] as const
/** Lays the earth's grain on open ground. */
export function projectGround(geometry: T.BufferGeometry) {
  const p = geometry.attributes.position!, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) uv.set(earthGrain(p.getX(i), p.getY(i), p.getZ(i)), i * 2)
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geometry
}
export function project(geometry: T.BufferGeometry, wood = false) {
  const p = geometry.attributes.position!,
    uv = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    uv.push(
      (x + z * 0.56) * 0.56,
      wood
        ? y * 0.92 + 0.11 * z + 0.026 * Math.sin(4 * x + z)
        : z * 0.68 + y * 0.25,
    )
  }
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return geometry
}

/**
 * Lines a third of a metre apart for a sheet that lies on the land, and its
 * two edges. Its folds are then those of the land (cove.ts: metres, split the
 * same way), and no turf comes up between them.
 */
export function thirds(from: number, to: number) {
  const first = Math.floor(from * 3) + 1
  return [from, ...Array.from({ length: Math.ceil(to * 3) - first }, (_, i) => (first + i) / 3), to]
}

/** How often the picture of the grain repeats in a metre: along the fibres, and across them. */
const along = 0.56,
  across = 0.92

/**
 * The grain along a board or a post, on each side of its own shape, before it
 * is turned into its place. `seed` tells one piece from the next, and `long`
 * is the way the fibres run if not along the longest side.
 */
export function projectTimber(shape: T.BufferGeometry, seed = 0, long?: 0 | 1 | 2) {
  const geometry = shape.index ? shape.toNonIndexed() : shape
  const p = geometry.attributes.position!, uv = new Float32Array(p.count * 2)
  const size = new T.Box3().setFromBufferAttribute(p as T.BufferAttribute).getSize(new T.Vector3()).toArray()
  const way = long ?? size.indexOf(Math.max(...size))
  const [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    const out = b.cross(c).toArray().map(Math.abs), facing = out.indexOf(Math.max(...out))
    const u = facing === way ? (way + 1) % 3 : way, v = 3 - facing - u
    for (let k = i; k < i + 3; k++) uv.set([p.getComponent(k, u) * along + seed, p.getComponent(k, v) * across + seed * 1.7], k * 2)
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geometry
}

/**
 * The same for what is round about its own upright axis, a pole or a cask,
 * with year rings across the ends. Its uv must count the turn from 0 to 1.
 */
export function projectRound(shape: T.BufferGeometry, radius: number, seed = 0) {
  const geometry = shape.index ? shape.toNonIndexed() : shape
  const p = geometry.attributes.position!, normal = geometry.attributes.normal!, turn = geometry.attributes.uv!
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i += 3) {
    const corners = [i, i + 1, i + 2]
    if (corners.some((k) => Math.abs(normal.getY(k)) < 0.9)) {
      for (const k of corners) uv.set([p.getY(k) * along + seed, turn.getX(k) * Math.PI * 2 * radius * across + seed * 1.7], k * 2)
      continue
    }
    // Once round the end is once across the picture, so the rings close.
    const reach = corners.map((k) => Math.hypot(p.getX(k), p.getZ(k)))
    const round = corners.map((k) => Math.atan2(p.getZ(k), p.getX(k)) / (Math.PI * 2))
    const rim = round.filter((_, j) => reach[j]! > 1e-6), wraps = Math.max(...rim) - Math.min(...rim) > 0.5
    const lay = (x: number) => (wraps && x < 0 ? x + 1 : x), middle = rim.reduce((sum, x) => sum + lay(x), 0) / rim.length
    corners.forEach((k, j) => uv.set([(reach[j]! > 1e-6 ? lay(round[j]!) : middle) + seed, reach[j]! * across], k * 2))
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geometry
}

/**
 * The grain laid on each side of a stone by itself, whichever way it faces, so
 * that upright faces are not streaked. Takes separate triangles.
 */
export function projectSides(geometry: T.BufferGeometry, perMetre = 0.8) {
  const p = geometry.attributes.position!, uv = new Float32Array(p.count * 2)
  const [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    b.cross(c)
    const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z)
    const [u, v] = x > y && x > z ? [2, 1] as const : y > z ? [0, 2] as const : [0, 1] as const
    for (let k = i; k < i + 3; k++) {
      uv[k * 2] = p.getComponent(k, u) * perMetre + v * 0.37
      uv[k * 2 + 1] = p.getComponent(k, v) * perMetre + u * 0.21
    }
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geometry
}
