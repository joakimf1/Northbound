import * as T from 'three'
import { random } from './cove.ts'

type Finish = 'earth' | 'wood' | 'rock' | 'hide' | 'cloth'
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
    data[i] = h
    const value = (kind === 'cloth' ? 224 : 180) + h * 146
    color.set([value, value, value, 255], i * 4)
  }
  const get = (x: number, y: number) =>
    data[(x & (size - 1)) + size * (y & (size - 1))]!
  const strength = kind === 'earth' ? 1.38 : 1.05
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
