// Food, goods and clothes for the pictures of the inventory. Everything here
// is only looked at once, by tools/item-pictures.mjs, so it can be as finely
// made as it likes. Metres; the camera looks along −z.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion,
  RepeatWrapping, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, TubeGeometry, Vector2, Vector3, Vector4,
  type MeshStandardMaterialParameters, type SkinnedMesh, type Texture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { fillQuiver } from '/src/character/quiver.ts'
import { ironHelmet } from '/src/items/helmet.ts'
import { itemModel } from '/src/items/item-models.ts'
import type { Lay } from '/src/items/picture-light.ts'

export const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const mixed = (a: number, b: number, t: number) => a + (b - a) * t
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

let seed = 7
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth noise, 0 to 1. */
function noise(x: number, y: number, z: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [a, b, c] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)) as [number, number, number]
  let sum = 0
  for (let n = 0; n < 8; n++) {
    const [p, q, r] = [n & 1, (n >> 1) & 1, n >> 2]
    sum += hash(i + p, j + q, k + r) * (p ? a : 1 - a) * (q ? b : 1 - b) * (r ? c : 1 - c)
  }
  return sum
}
const cloud = (x: number, y: number, z: number, octaves = 4) => {
  let sum = 0, size = 0.5, total = 0
  for (let i = 0; i < octaves; i++) { sum += size * noise(x, y, z); total += size; size /= 2; x = x * 2.03 + 5; y = y * 2.03 + 9; z = z * 2.03 + 3 }
  return sum / total
}

const textures = new TextureLoader()
async function haven(name: string, map: string, repeat: [number, number], colour = false) {
  const texture = await textures.loadAsync(`/ph/${name}/${map}.jpg`)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(...repeat)
  texture.anisotropy = 8
  if (colour) texture.colorSpace = SRGBColorSpace
  return texture
}
async function stuff(name: string, repeat: [number, number], more: MeshStandardMaterialParameters = {}, relief = 1) {
  const [map, normalMap, roughnessMap] = await Promise.all([haven(name, 'Diffuse', repeat, true), haven(name, 'nor_gl', repeat), haven(name, 'Rough', repeat)])
  return new MeshStandardMaterial({ map, normalMap, roughnessMap, normalScale: new Vector2(relief, relief), side: DoubleSide, ...more })
}
function painted(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!, size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

type Shape = (p: Vector3, n: Vector3) => void
/** A ball pushed into shape: `shape` moves the point `p` of the unit ball. */
function lump(shape: Shape, colour?: (p: Vector3, unit: Vector3) => Color, wide = 260, high = 170) {
  const g = new SphereGeometry(1, wide, high), at = g.attributes.position as BufferAttribute
  const colours = new Float32Array(at.count * 3), p = v(), unit = v()
  for (let i = 0; i < at.count; i++) {
    unit.fromBufferAttribute(at, i)
    p.copy(unit)
    shape(p, unit)
    at.setXYZ(i, p.x, p.y, p.z)
    if (colour) colour(p, unit).toArray(colours, i * 3)
  }
  if (colour) g.setAttribute('color', new BufferAttribute(colours, 3))
  g.computeVertexNormals()
  // The seam of the ball: the same normal on both sides.
  const normal = g.attributes.normal as BufferAttribute
  for (let y = 0; y <= high; y++) {
    const a = y * (wide + 1), b = a + wide
    const n = v().fromBufferAttribute(normal, a).add(p.fromBufferAttribute(normal, b)).normalize()
    normal.setXYZ(a, n.x, n.y, n.z)
    normal.setXYZ(b, n.x, n.y, n.z)
  }
  return g
}
/** A strip of rings along a line, each from `ring(t, angle)`. */
function loft(ring: (t: number, a: number) => Vector3, along: number, round: number, closed = true) {
  const position: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= along; i++) for (let k = 0; k <= round; k++) {
    position.push(...ring(i / along, closed && k === round ? 0 : (k / round) * Math.PI * 2).toArray())
    uv.push(k / round, i / along)
  }
  for (let i = 0; i < along; i++) for (let k = 0; k < round; k++) {
    const a = i * (round + 1) + k, b = a + round + 1
    index.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  if (closed) {
    const n = g.attributes.normal as BufferAttribute, a = v(), b = v()
    for (let i = 0; i <= along; i++) {
      const first = i * (round + 1), last = first + round
      a.fromBufferAttribute(n, first).add(b.fromBufferAttribute(n, last)).normalize()
      n.setXYZ(first, a.x, a.y, a.z)
      n.setXYZ(last, a.x, a.y, a.z)
    }
  }
  return g
}
const tube = (points: Vector3[], radius: number, material: MeshStandardMaterial, along = 80, round = 14) =>
  new Mesh(new TubeGeometry(new CatmullRomCurve3(points), along, radius, round), material)
const group = (...parts: Object3D[]) => { const g = new Group(); g.add(...parts); return g }
const placed = <T extends Object3D>(node: T, at: [number, number, number], turn: [number, number, number] = [0, 0, 0], size = 1) => {
  node.position.set(...at)
  node.rotation.set(...turn)
  node.scale.multiplyScalar(size)
  return node
}
const twine = () => new MeshStandardMaterial({ color: 0xa88c5c, roughness: 0.95, bumpMap: painted(64, (c, s) => {
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const k = Math.floor(128 + 120 * Math.sin(((x + y) / s) * Math.PI * 4)); c.fillStyle = `rgb(${k},${k},${k})`; c.fillRect(x, y, 1, 1) }
}), bumpScale: 2 })
const bone = () => new MeshStandardMaterial({ color: 0xe3d3b0, roughness: 0.62 })
const wet = (rough = 0.42) => new MeshPhysicalMaterial({ vertexColors: true, roughness: rough, clearcoat: 0.35, clearcoatRoughness: 0.35 })
const tone = (hex: number) => new Color(hex)

// --- Meat ------------------------------------------------------------------

/** A joint sawn through: lean, a rim of fat, and the bone in the middle. */
function joint({ lean, fat, skin, size, rim, rough }: { lean: number; fat: number; skin: number; size: [number, number, number]; rim: number; rough: number }) {
  const cut = 0.42, L = tone(lean), F = tone(fat), S = tone(skin)
  const g = lump((p) => {
    const bulge = 1 + 0.16 * (cloud(p.x * 1.6 + 4, p.y * 1.6, p.z * 1.6) - 0.5) * 2
    // Thinner toward the shank.
    const thin = mixed(1, 0.4, step(0.1, -1, p.x))
    p.set(p.x, p.y * thin * bulge, p.z * thin * bulge)
    if (p.x > cut) { p.x = cut + 0.012 * (cloud(p.y * 6, p.z * 6, 2) - 0.5) }
    p.x -= 0.02 * cloud(p.x * 9, p.y * 9, p.z * 9)
    p.multiply(v(...size))
  }, (p, unit) => {
    if (unit.x > cut + 0.003) {
      // Across the cut: how far out from the bone.
      const out = Math.hypot(unit.y, unit.z) / Math.sqrt(1 - cut * cut)
      const wave = 0.08 * (noise(Math.atan2(unit.y, unit.z) * 2.2, 3, 1) - 0.5)
      const grain = cloud(unit.y * 11, unit.z * 11, 7), vein = step(0.64, 0.72, cloud(unit.y * 5 + 3, unit.z * 5, 11))
      const c = L.clone().multiplyScalar(0.72 + 0.6 * grain).lerp(F, 0.75 * vein)
      const seam = step(0.03, 0.0, Math.abs(out - 0.55 - wave * 1.7)) * 0.7
      return c.lerp(F, Math.max(seam, step(1 - rim - 0.05, 1 - rim, out + wave)))
    }
    const m = cloud(unit.x * 4, unit.y * 4, unit.z * 4)
    return S.clone().multiplyScalar(0.7 + 0.55 * m).lerp(F, 0.35 * step(0.55, 0.75, cloud(unit.x * 7 + 2, unit.y * 3, unit.z * 3)))
  }, 420, 260)
  const body = new Mesh(g, wet(rough))
  const marrow = new Mesh(new CylinderGeometry(0.013, 0.013, 0.01, 40), new MeshStandardMaterial({ color: 0x9c5a44, roughness: 0.6 }))
  const ring = new Mesh(new CylinderGeometry(0.021, 0.022, 0.012, 48), bone())
  for (const m of [marrow, ring]) m.rotation.z = Math.PI / 2
  ring.position.set(cut * size[0] - 0.004, 0.006, 0)
  marrow.position.set(cut * size[0] - 0.0015, 0.006, 0)
  const shank = new Mesh(loft((t, a) => {
    const r = 0.0125 + 0.012 * step(0.72, 0.95, t) - 0.012 * step(0.94, 1, t) + 0.002 * noise(t * 9, a, 1) + 0.006 * step(0.7, 1, t) * Math.cos(2 * a)
    return v(-size[0] * 0.8 - t * 0.105, r * Math.cos(a) + 0.002, r * Math.sin(a))
  }, 60, 40), bone())
  return group(body, marrow, ring, shank)
}
const slab = (lean: number, fat: number, at: [number, number, number], turn: [number, number, number]) => {
  const L = tone(lean), F = tone(fat)
  const outline = (a: number) => 1 + 0.14 * Math.cos(a + 0.6) + 0.1 * Math.cos(2 * a + 1.1) + 0.05 * Math.cos(3 * a)
  const g = lump((p) => {
    const a = Math.atan2(p.y, p.x), flat = Math.hypot(p.x, p.y), r = Math.pow(flat, 0.55) * outline(a)
    p.set(Math.cos(a) * r * 0.085, Math.sin(a) * r * 0.066, Math.sign(p.z) * Math.pow(Math.abs(p.z), 0.5) * 0.013 + 0.0022 * (cloud(p.x * 7, p.y * 7, p.z * 2) - 0.5))
  }, (_, unit) => {
    const a = Math.atan2(unit.y, unit.x), out = Math.pow(Math.hypot(unit.x, unit.y), 0.55)
    const vein = step(0.62, 0.69, cloud(unit.x * 4.4 + 3, unit.y * 7, 11)), grain = cloud(unit.x * 16, unit.y * 5, 7)
    const rim = step(0.86, 0.9, out + 0.05 * Math.cos(a * 2 + 1)) * step(-0.75, 0.1, Math.sin(a + 0.4))
    return L.clone().multiplyScalar(0.7 + 0.6 * grain).lerp(F, Math.max(0.8 * vein, rim))
  }, 360, 240)
  return placed(new Mesh(g, wet(0.36)), at, turn)
}

// --- Fish ------------------------------------------------------------------

function fish({ dry }: { dry: boolean }) {
  const length = 0.62
  const back = (t: number) => (dry ? 0.055 : 0.078) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.012 + t * 0.95)), 0.6) * (1 - 0.68 * step(0.42, 0.98, t))
  const thick = (t: number) => back(t) * (dry ? 0.36 : 0.62)
  const bend = (t: number) => (dry ? 0.012 * Math.sin(t * 5) : 0.02 * Math.sin(t * 2.4 + 0.3))
  const skin = painted(1024, (c, s) => {
    // Across: once round from the back; down: from the head to the tail.
    const data = c.createImageData(s, s)
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const t = y / s, a = (x / s) * Math.PI * 2, up = Math.cos(a)
      const spots = step(0.52, 0.66, cloud(a * 5, t * 26, 3, 5)), fine = cloud(a * 20, t * 90, 1, 3)
      const scale = 0.5 + 0.5 * Math.sin(t * 620 + (x % 16 < 8 ? 0 : Math.PI)) * Math.sin((x / s) * 400)
      let r, g, b
      if (dry) {
        const k = 0.62 + 0.55 * cloud(a * 3, t * 12, 5, 5) + 0.12 * (fine - 0.5)
        ;[r, g, b] = [196 * k, 158 * k, 98 * k]
        const dark = step(0.1, 0.9, up) * 0.45 + 0.25 * step(0.6, 0.7, cloud(a * 4, t * 40, 9))
        r *= 1 - dark; g *= 1 - dark * 1.05; b *= 1 - dark * 1.1
      } else {
        const side = step(-0.35, 0.35, up)
        const dark = [98, 92, 58], pale = [206, 200, 178]
        ;[r, g, b] = dark.map((d, i) => mixed(pale[i]!, d * (1.25 - 0.62 * spots), side)) as [number, number, number]
        // The light line along the side of a cod.
        const line = step(0.05, 0.02, Math.abs(up - 0.34 - 0.24 * step(0.5, 0.15, t))) * step(0.2, 0.26, t)
        r = mixed(r, 216, line * 0.8); g = mixed(g, 210, line * 0.8); b = mixed(b, 176, line * 0.8)
        const k = 0.9 + 0.16 * (fine - 0.5) + 0.06 * scale
        r *= k; g *= k; b *= k
        const gill = step(0.008, 0.002, Math.abs(t - 0.215 - 0.035 * up * up)) * step(-0.95, -0.5, up) * step(0.75, 0.4, up)
        r *= 1 - 0.65 * gill; g *= 1 - 0.7 * gill; b *= 1 - 0.7 * gill
        const mouth = step(0.006, 0.002, Math.abs(up + 0.12 + t * 1.4)) * step(0.075, 0.06, t)
        r *= 1 - 0.7 * mouth; g *= 1 - 0.75 * mouth; b *= 1 - 0.75 * mouth
      }
      const i = (y * s + x) * 4
      data.data.set([r, g, b, 255], i)
    }
    c.putImageData(data, 0, 0)
  })
  skin.flipY = false
  const body = new Mesh(loft((t, a) => {
    const wrinkle = dry ? 1 + 0.17 * (cloud(t * 22, Math.cos(a) * 2, Math.sin(a) * 2 + 4) - 0.5) : 1
    const belly = Math.cos(a) < 0 ? 1.06 : 0.94
    return v((t - 0.5) * length, back(t) * Math.cos(a) * belly * wrinkle, thick(t) * Math.sin(a) * wrinkle + bend(t))
  }, 220, 96), new MeshPhysicalMaterial(dry ? { map: skin, roughness: 0.8 } : { map: skin, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.3 }))
  const rays = painted(256, (c, s) => {
    c.fillStyle = dry ? '#8c6a3e' : '#6f6a49'
    c.fillRect(0, 0, s, s)
    for (let i = 0; i < 60; i++) { c.strokeStyle = i % 2 ? (dry ? '#5d4425' : '#4c4930') : (dry ? '#b48d58' : '#a19a76'); c.lineWidth = 2; const x = (i / 60) * s; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 6, s); c.stroke() }
  })
  const finned = new MeshStandardMaterial({ map: rays, roughness: 0.55, side: DoubleSide })
  /** A fin along the back or the belly from `a` to `b`, `h` high. */
  const fin = (a: number, b: number, h: number, below = false) => {
    const g = new PlaneGeometry(1, 1, 70, 10), at = g.attributes.position as BufferAttribute
    for (let i = 0; i < at.count; i++) {
      const s = at.getX(i) + 0.5, up = at.getY(i) + 0.5, t = mixed(a, b, s)
      const high = h * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + s * 0.84)), 0.8) * (0.93 + 0.07 * Math.cos(s * 60))
      const y = back(t) * 0.9 + high * up
      at.setXYZ(i, (t - 0.5) * length + up * h * 0.35, below ? -y * 1.05 : y, bend(t) + 0.004 * Math.sin(s * 22) * up)
    }
    g.computeVertexNormals()
    return new Mesh(g, finned)
  }
  const tail = new PlaneGeometry(1, 1, 24, 48), at = tail.attributes.position as BufferAttribute, turned = tail.attributes.uv as BufferAttribute
  for (let i = 0; i < at.count; i++) {
    const s = at.getX(i) + 0.5, side = at.getY(i) * 2
    at.setXYZ(i, length / 2 - 0.012 + s * (0.075 - 0.014 * (1 - side * side)), side * mixed(back(1), 0.062, Math.pow(s, 0.8)), bend(1) + 0.004 * Math.sin(side * 14) * s)
    turned.setXY(i, side * 0.5 + 0.5, s)
  }
  tail.computeVertexNormals()
  const parts: Object3D[] = [body, new Mesh(tail, finned), fin(0.27, 0.42, 0.045), fin(0.44, 0.66, 0.04), fin(0.69, 0.87, 0.03), fin(0.46, 0.66, 0.034, true), fin(0.69, 0.86, 0.028, true)]
  if (!dry) {
    for (const side of [1, -1]) {
      const t = 0.095, z = thick(t) * 0.86
      const white = new Mesh(new SphereGeometry(0.0125, 40, 30), new MeshPhysicalMaterial({ color: 0xb7a76a, roughness: 0.2, clearcoat: 1 }))
      const black = new Mesh(new SphereGeometry(0.0085, 40, 30), new MeshPhysicalMaterial({ color: 0x0a0c0d, roughness: 0.08, clearcoat: 1 }))
      parts.push(placed(white, [(t - 0.5) * length, 0.02, bend(t) + side * (z - 0.007)]), placed(black, [(t - 0.5) * length, 0.02, bend(t) + side * (z - 0.0022)]))
      const breast = new PlaneGeometry(1, 1, 24, 24), b = breast.attributes.position as BufferAttribute
      for (let i = 0; i < b.count; i++) {
        const s = b.getX(i) + 0.5, w = b.getY(i) * 2
        b.setXYZ(i, s * 0.075, w * 0.022 * Math.pow(Math.sin(Math.PI * (0.18 + s * 0.72)), 0.7) - s * 0.02, side * (0.002 + s * 0.02))
      }
      breast.computeVertexNormals()
      parts.push(placed(new Mesh(breast, finned), [(0.255 - 0.5) * length, -0.012, bend(0.25) + side * thick(0.25) * 0.97]))
    }
  }
  return group(...parts)
}

// --- Sacks and pouches -----------------------------------------------------

/** A sack of cloth, tied (`neck`) or open with its mouth rolled down. */
async function sack({ cloth, wide, high, tied, tint }: { cloth: string; wide: number; high: number; tied: boolean; tint: number }) {
  const material = await stuff(cloth, [5, 3], { color: tint }, 1.3)
  const profile = (t: number) => {
    if (tied) {
      const belly = wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.66)), 0.45) * (1 - 0.08 * t), neck = wide * 0.24
      return t < 0.79 ? mixed(belly, neck, step(0.52, 0.79, t)) : neck + wide * 0.5 * Math.pow((t - 0.79) / 0.21, 1.2)
    }
    return wide * Math.pow(Math.sin(Math.PI * Math.min(0.5, 0.035 + t * 0.8)), 0.42) * (1 - 0.1 * step(0.5, 1, t))
  }
  const smooth = profile
  const body = new Mesh(loft((t, a) => {
    const gather = tied ? step(0.45, 0.8, t) : 0
    const fold = 1 + gather * 0.17 * Math.sin(a * 11 + 2 * Math.sin(a * 2)) + 0.09 * (cloud(Math.cos(a) * 1.8, t * 4, Math.sin(a) * 1.8 + 6) - 0.5) + 0.035 * Math.sin(a * 5 + t * 7) * step(0.1, 0.5, t)
    const r = smooth(t) * fold
    const y = high * t - 0.05 * high * step(0.2, 0, t) * Math.cos(a * 4) * 0.2 + (tied ? step(0.86, 1, t) * 0.014 * Math.sin(a * 7 + 1) : 0)
    return v(r * Math.cos(a), y, r * Math.sin(a) * 0.9)
  }, 160, 220), material)
  const parts: Object3D[] = [body]
  if (tied) for (const [y, r] of [[0.778, 0.262], [0.8, 0.258], [0.79, 0.275]] as const) {
    const cord = new Mesh(new TorusGeometry(wide * r, 0.0042, 14, 90), twine())
    parts.push(placed(cord, [0, high * y, 0], [Math.PI / 2 + 0.05, 0.03, 0]))
  }
  if (tied) for (const s of [1, -1]) parts.push(tube([v(0.006 * s, high * 0.79, wide * 0.27), v(0.022 * s, high * 0.77, wide * 0.42), v(0.03 * s, high * 0.7, wide * 0.68), v(0.034 * s, high * 0.6, wide * 0.93), v(0.046 * s, high * 0.5, wide * 1.0)], 0.0036, twine()))
  else {
    const roll = new Mesh(loft((t, a) => {
      const b = t * Math.PI * 2, r = smooth(1) * (1 + 0.02 * Math.sin(b * 5)) + 0.013 * Math.cos(a)
      return v(r * Math.cos(b), high + 0.016 * Math.sin(a) + 0.006 * Math.sin(b * 3), r * Math.sin(b) * 0.9)
    }, 220, 24), material)
    parts.push(roll)
  }
  return { item: group(...parts), mouth: smooth(1) }
}
/** Grains heaped in a round of radius r. */
function heap(r: number, high: number, count: number, size: Vector3, colours: number[]) {
  const grain = new SphereGeometry(1, 12, 8)
  const mesh = new InstancedMesh(grain, new MeshStandardMaterial({ roughness: 0.62 }), count)
  const m = new Matrix4(), q = new Quaternion(), c = new Color()
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2, d = Math.sqrt(random()) * r
    q.setFromAxisAngle(v(random() - 0.5, (random() - 0.5) * 3, random() - 0.5).normalize(), random() * 7)
    m.compose(v(d * Math.cos(a), high * (1 - (d / r) ** 2) + random() * 0.003, d * Math.sin(a)), q, size)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, c.set(colours[Math.floor(random() * colours.length)]!).multiplyScalar(0.8 + 0.35 * random()))
  }
  const under = new Mesh(new SphereGeometry(r, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, high / r, 1), new MeshStandardMaterial({ color: colours[0], roughness: 0.9 }))
  return group(mesh, placed(under, [0, -0.002, 0]))
}

// --- Fur and wool ----------------------------------------------------------

/** Hairs standing on a surface: thin bent blades, lit by the surface's own normal. */
function furred(g: BufferGeometry, { count, long, thin, colours, comb, curl = 0 }: { count: number; long: number; thin: number; colours: (p: Vector3) => Color; comb: Vector3; curl?: number }) {
  const at = g.attributes.position as BufferAttribute, n = g.attributes.normal as BufferAttribute, index = g.index!
  const areas: number[] = [], a = v(), b = v(), c = v()
  let total = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(at, index.getX(i)); b.fromBufferAttribute(at, index.getX(i + 1)); c.fromBufferAttribute(at, index.getX(i + 2))
    total += b.sub(a).cross(c.sub(a)).length()
    areas.push(total)
  }
  const position: number[] = [], normal: number[] = [], colour: number[] = [], faces: number[] = []
  for (let k = 0; k < count; k++) {
    const want = random() * total
    let lo = 0, hi = areas.length - 1
    while (lo < hi) { const mid = (lo + hi) >> 1; if (areas[mid]! < want) lo = mid + 1; else hi = mid }
    let [r, s] = [random(), random()]
    if (r + s > 1) [r, s] = [1 - r, 1 - s]
    const p = v(), up = v()
    for (const [w, j] of [[1 - r - s, 0], [r, 1], [s, 2]] as const) {
      p.addScaledVector(a.fromBufferAttribute(at, index.getX(lo * 3 + j)), w)
      up.addScaledVector(b.fromBufferAttribute(n, index.getX(lo * 3 + j)), w)
    }
    up.normalize()
    const lies = comb.clone().addScaledVector(up, -comb.dot(up)).add(v(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.7 + curl))
    const side = up.clone().cross(lies).normalize().multiplyScalar(thin * (0.7 + 0.6 * random()))
    const shade = colours(p).multiplyScalar(0.7 + 0.6 * random()), l = long * (0.6 + 0.7 * random())
    const first = position.length / 3
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, w = 1 - t * 0.86
      const out = p.clone().addScaledVector(up, l * (t - 0.45 * t * t)).addScaledVector(lies, l * 0.75 * t * t)
      if (curl) out.add(v(Math.sin(t * 9 + k), Math.cos(t * 8 + k * 2), Math.sin(t * 7 + k * 3)).multiplyScalar(curl * l * 0.3 * t))
      for (const e of [-1, 1]) {
        position.push(out.x + side.x * w * e, out.y + side.y * w * e, out.z + side.z * w * e)
        const soft = up.clone().addScaledVector(side.clone().normalize(), e * 0.35).normalize()
        normal.push(soft.x, soft.y, soft.z)
        const dark = mixed(0.38, 1.12, t)
        colour.push(shade.r * dark, shade.g * dark, shade.b * dark)
      }
      if (i) { const q = first + i * 2; faces.push(q - 2, q - 1, q, q, q - 1, q + 1) }
    }
  }
  const hair = new BufferGeometry()
  hair.setAttribute('position', new Float32BufferAttribute(position, 3))
  hair.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  hair.setAttribute('color', new Float32BufferAttribute(colour, 3))
  hair.setIndex(faces)
  return new Mesh(hair, new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide }))
}
/** A skin rolled up: a spiral seen from its end, and tied. */
function rolled(outside: MeshStandardMaterial, inside: MeshStandardMaterial, radius: number, long: number, turns = 3.2, cut = 0xb98a58) {
  const spiral = (t: number, off: number) => {
    const a = t * turns * Math.PI * 2, r = radius * (0.16 + 0.84 * t) + off
    return [r * Math.cos(a), r * Math.sin(a) * 0.9] as const
  }
  const side = (off: number) => {
    const along = 420, across = 60, position: number[] = [], uv: number[] = [], index: number[] = []
    for (let i = 0; i <= along; i++) for (let k = 0; k <= across; k++) {
      const [x, y] = spiral(i / along, off + 0.0025 * (cloud(i / 24, k / 9, 3) - 0.5) * 2)
      const edge = 0.02 * (noise(i / 22, k > across / 2 ? 9 : 3, 2) - 0.5)
      position.push((k / across - 0.5) * (long + edge), y, x)
      uv.push(k / across, i / along * 3)
    }
    for (let i = 0; i < along; i++) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  const out = side(0.0022)
  // The thickness, seen on the ends.
  const ends: Mesh[] = []
  for (const x of [-0.5, 0.5]) {
    const position: number[] = [], index: number[] = []
    for (let i = 0; i <= 420; i++) for (const off of [-0.0022, 0.0022]) { const [a, b] = spiral(i / 420, off); position.push(x * long, b, a) }
    for (let i = 0; i < 420; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(position, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    ends.push(new Mesh(g, new MeshStandardMaterial({ color: cut, roughness: 0.9, side: DoubleSide })))
  }
  const cords = [-0.27, 0.27].map((x) => {
    const cord = new Mesh(new TorusGeometry(radius * 1.03, 0.0042, 14, 100).scale(1, 0.92, 1), twine())
    return placed(cord, [x * long, 0, 0], [0, Math.PI / 2, 0])
  })
  return { item: group(new Mesh(out, outside), new Mesh(side(-0.0022), inside), ...ends, ...cords), out }
}

// --- Wood, iron, silver ----------------------------------------------------

const rings = (light: string, dark: string) => painted(512, (c, s) => {
  c.fillStyle = light
  c.fillRect(0, 0, s, s)
  for (let i = 1; i < 34; i++) {
    c.strokeStyle = dark
    c.globalAlpha = 0.25 + 0.4 * random()
    c.lineWidth = 1 + 2.5 * random()
    c.beginPath()
    for (let k = 0; k <= 90; k++) { const a = (k / 90) * Math.PI * 2, r = (i / 34) * s * 0.49 * (1 + 0.035 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 7)); c.lineTo(s * 0.48 + r * Math.cos(a), s * 0.52 + r * Math.sin(a)) }
    c.stroke()
  }
  c.globalAlpha = 0.5
  for (let i = 0; i < 9; i++) { const a = random() * 7, r = s * (0.2 + 0.3 * random()); c.lineWidth = 1.5; c.beginPath(); c.moveTo(s * 0.48, s * 0.52); c.lineTo(s * 0.48 + r * Math.cos(a), s * 0.52 + r * Math.sin(a)); c.stroke() }
})
async function log(radius: number, long: number) {
  const bark = await stuff('pine_bark', [2, 3], {}, 1.6), end = new MeshStandardMaterial({ map: rings('#d3a468', '#8a5a2c'), roughness: 0.85 })
  const r = (a: number, t: number) => radius * (1 + 0.05 * Math.cos(2 * a + 1) + 0.09 * (cloud(Math.cos(a) * 3, t * 9, Math.sin(a) * 3) - 0.5))
  const body = new Mesh(loft((t, a) => v((t - 0.5) * long, r(a, t) * Math.cos(a), r(a, t) * Math.sin(a)), 140, 150), bark)
  const faces = [0, 1].map((t) => {
    const g = new CylinderGeometry(1, 1, 0.001, 150, 1), at = g.attributes.position as BufferAttribute
    for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getZ(i), at.getX(i)), d = Math.hypot(at.getX(i), at.getZ(i)); at.setXYZ(i, (t - 0.5) * long + at.getY(i), d * 0.985 * r(a, t) * Math.cos(a), d * 0.985 * r(a, t) * Math.sin(a)) }
    g.computeVertexNormals()
    return new Mesh(g, end)
  })
  return group(body, ...faces)
}
const board = (material: MeshStandardMaterial, long: number, wide: number, thick: number, shift: number) => {
  const g = new RoundedBoxGeometry(long, thick, wide, 4, 0.0025), at = g.attributes.position as BufferAttribute, n = g.attributes.normal as BufferAttribute
  const uv = g.attributes.uv as BufferAttribute
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) * 1.7 + shift, (Math.abs(n.getY(i)) > 0.5 ? at.getZ(i) : at.getY(i)) * 1.7 + shift * 2.3)
  return new Mesh(g, material)
}
function forgedBar(long: number, wide: number, thick: number) {
  const g = lump((p) => {
    const sharp = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e)
    const big = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))
    p.divideScalar(Math.pow(big, 0.86))
    p.set(sharp(p.x, 0.75), sharp(p.y, 0.8), sharp(p.z, 0.8))
    const dent = cloud(p.x * 9, p.y * 2 + 5, p.z * 3) - 0.5
    const waist = 1 - 0.13 * step(0.55, 0, Math.abs(p.x))
    p.set((p.x * long) / 2, (p.y * thick * waist) / 2 + dent * thick * 0.13, (p.z * wide * waist) / 2 + dent * wide * 0.05)
  }, (p) => {
    const k = cloud(p.x * 30, p.y * 40, p.z * 40, 5), rust = step(0.55, 0.72, cloud(p.x * 16 + 5, p.y * 30, p.z * 30 + 2, 5))
    return tone(0x7a7d84).multiplyScalar(0.6 + 0.7 * k).lerp(tone(0x6b3a20).multiplyScalar(0.6 + 0.8 * k), rust * 0.75)
  }, 420, 260)
  return new Mesh(g, new MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.42 }))
}
const silver = () => new MeshStandardMaterial({ color: 0xb4b5b2, metalness: 0.95, roughness: 0.34 })
/** A hammered penny with a cross and a ring of pellets on it. */
function penny() {
  const g = lump((p) => {
    const a = Math.atan2(p.z, p.x), d = Math.min(1, Math.hypot(p.x, p.z) * 1.02), r = Math.pow(d, 0.42)
    const across = r * (1 + 0.025 * Math.sin(a * 3) + 0.012 * Math.sin(a * 8))
    const [x, z] = [across * Math.cos(a), across * Math.sin(a)]
    const cross = Math.max(step(0.085, 0.05, Math.abs(x)) * step(0.56, 0.52, Math.abs(z)), step(0.085, 0.05, Math.abs(z)) * step(0.56, 0.52, Math.abs(x)))
    const ring = step(0.03, 0.012, Math.abs(r - 0.63)) + step(0.03, 0.012, Math.abs(r - 0.93))
    const letters = step(0.09, 0.06, Math.abs(r - 0.78)) * step(0.1, 0.5, Math.sin(a * 17) * Math.cos(r * 40 + a * 5) + 0.3 * Math.sin(a * 31))
    const high = 0.045 + 0.03 * Math.max(cross, ring, letters) + 0.018 * (cloud(x * 3, z * 3, 8) - 0.5)
    p.set(x, Math.sign(p.y) * high * Math.min(1, Math.abs(p.y) * 6), z).multiplyScalar(0.0105)
  }, (p) => tone(0xffffff).multiplyScalar(0.62 + 0.5 * cloud(p.x * 260, p.y * 260, p.z * 260)), 400, 260)
  const m = silver()
  m.vertexColors = true
  return new Mesh(g, m)
}

// --- Clothes ---------------------------------------------------------------

type Keep = (weights: Map<string, number>, at: Vector3, colour?: Color) => boolean
/**
 * What of a figure's skin passes `keep`, standing as it was modelled. `leave`
 * is GLSL that is true where something else shows, from the place `at` and
 * the colour there: `c`, or `soft` a little blurred.
 */
export async function cutOut(file: string, keep: Keep, light = 1, leave = '') {
  const { scene } = await loader.loadAsync('/assets/characters/' + file)
  const out = new Group()
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const { index, attributes: { position, skinIndex, skinWeight } } = mesh.geometry
    mesh.skeleton.update()
    const kept: number[] = [], passes: (boolean | undefined)[] = []
    const good = (i: number) => (passes[i] ??= (() => {
      const w = new Map<string, number>()
      for (let k = 0; k < 4; k++) {
        // Fingers count as the hand they are on.
        const name = mesh.skeleton.bones[skinIndex!.getComponent(i, k)]!.name.replace('mixamorig', '').replace(/Hand[A-Z].*/, 'Hand')
        w.set(name, (w.get(name) ?? 0) + skinWeight!.getComponent(i, k))
      }
      return keep(w, mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld))
    })())
    for (let i = 0; i < index!.count; i += 3) if ([0, 1, 2].every((k) => good(index!.getX(i + k)))) kept.push(index!.getX(i), index!.getX(i + 1), index!.getX(i + 2))
    const g = mesh.geometry.clone(), at = new Float32Array(position!.count * 3), p = v()
    for (let i = 0; i < position!.count; i++) mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3)
    g.setAttribute('position', new BufferAttribute(at, 3))
    g.deleteAttribute('skinIndex')
    g.deleteAttribute('skinWeight')
    g.setIndex(kept)
    // Only what is left, for the size of the picture.
    const used = g.toNonIndexed()
    const material = (mesh.material as MeshStandardMaterial).clone()
    material.side = DoubleSide
    material.metalness = 0
    material.metalnessMap = null
    material.roughness = Math.max(0.75, material.roughness)
    if (light !== 1) material.color.multiplyScalar(light)
    // Each cut is a program of its own.
    material.customProgramCacheKey = () => leave
    if (leave) material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {\nvAt = position;')
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 at = vAt, c = texture2D(map, vMapUv).rgb, soft = texture2D(map, vMapUv, 3.5).rgb; if (${leave}) discard; }`)
    }
    out.add(new Mesh(used, material))
  })
  return out
}
const sum = (w: Map<string, number>, ...names: string[]) => names.reduce((s, n) => s + (w.get(n) ?? 0), 0)
/** The left and the right of a pair, `by` metres nearer the middle each. */
function closer(pair: Group, by: number) {
  for (const mesh of pair.children as Mesh[]) {
    const at = mesh.geometry.attributes.position as BufferAttribute
    for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) - Math.sign(at.getX(i)) * by)
  }
  return pair
}
const garment = (low: number, high: number, reach = 9) => (w: Map<string, number>, p: Vector3) =>
  p.y > low && p.y < high && Math.abs(p.x) < reach && sum(w, 'Head', 'head', 'LeftHand', 'RightHand') < 0.45
/** Skin, by its colour: lighter than leather and redder than linen. */
const skin = 'soft.r > 0.2 && soft.r > soft.g * 1.55 && c.r > c.g * 1.4'

// ---------------------------------------------------------------------------

const antler = (side: number) => {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
  const branch = (points: Vector3[], from: number, to = 0.002) => {
    const line = new CatmullRomCurve3(points), frames = line.computeFrenetFrames(120)
    const g = loft((t, a) => {
      const i = Math.round(t * 120), r = mixed(from, to, Math.pow(t, 1.3)) * (1 + 0.14 * (noise(Math.cos(a) * 4, t * 16, Math.sin(a) * 4) - 0.5) + 0.05 * Math.sin(a * 9 + t * 3))
      return line.getPointAt(t).addScaledVector(frames.normals[i]!, r * Math.cos(a)).addScaledVector(frames.binormals[i]!, r * Math.sin(a))
    }, 120, 44)
    const at = g.attributes.position as BufferAttribute, colours = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) {
      const t = Math.floor(i / 45) / 120, k = cloud(at.getX(i) * 60, at.getY(i) * 30, at.getZ(i) * 60)
      tone(0x5a4026).lerp(tone(0xe6d8b8), Math.min(1, 0.22 + 0.55 * step(0.5, 1, t) + 0.4 * (k - 0.3))).toArray(colours, i * 3)
    }
    g.setAttribute('color', new BufferAttribute(colours, 3))
    return new Mesh(g, m)
  }
  const s = side
  return group(
    branch([v(0.02 * s, 0, 0), v(0.09 * s, 0.1, -0.03), v(0.19 * s, 0.25, -0.05), v(0.235 * s, 0.42, -0.02), v(0.19 * s, 0.58, 0.05)], 0.0185),
    branch([v(0.035 * s, 0.02, 0), v(0.07 * s, 0.05, 0.07), v(0.075 * s, 0.13, 0.14)], 0.011),
    branch([v(0.09 * s, 0.1, -0.03), v(0.14 * s, 0.13, 0.05), v(0.135 * s, 0.22, 0.11)], 0.01),
    branch([v(0.19 * s, 0.25, -0.05), v(0.25 * s, 0.29, 0.02), v(0.25 * s, 0.38, 0.08)], 0.0105),
    branch([v(0.234 * s, 0.42, -0.02), v(0.3 * s, 0.5, -0.02), v(0.31 * s, 0.6, 0.02)], 0.0105),
    branch([v(0.225 * s, 0.47, 0), v(0.24 * s, 0.56, -0.05), v(0.225 * s, 0.64, -0.06)], 0.0085),
    placed(new Mesh(new TorusGeometry(0.019, 0.007, 14, 40), new MeshStandardMaterial({ color: 0x6d5030, roughness: 0.85 })), [0.024 * s, 0.006, 0], [Math.PI / 2 - 0.3, 0.6 * s, 0]),
  )
}
const ear = () => {
  // One ear of barley: grains in rows and long beards.
  const straw = new MeshStandardMaterial({ color: 0xb98636, roughness: 0.6 })
  const parts: Object3D[] = [], grain = new SphereGeometry(1, 14, 10).scale(0.0042, 0.0085, 0.0036)
  for (let i = 0; i < 11; i++) for (const s of [-1, 0, 1]) {
    const y = i * 0.0072, x = s * 0.0052, z = s ? -0.001 : 0.0045
    parts.push(placed(new Mesh(grain, straw), [x, y, z], [0.25, 0, -s * 0.38]))
    const beard = new Mesh(new CylinderGeometry(0.00012, 0.0005, 0.085, 5).translate(0, 0.0425, 0), straw)
    parts.push(placed(beard, [x * 1.3, y + 0.005, z], [0.1, 0, -s * 0.2]))
  }
  return group(...parts)
}

// --- From Westreach ---------------------------------------------------------

/** A tusk: a long bow, oval, with the cracks of age along it and a stained root. */
function tusk(long: number, thick: number) {
  const line = new CatmullRomCurve3([v(0, 0, 0), v(0.012, long * 0.3, 0.012), v(0.045, long * 0.64, 0.02), v(0.115, long * 0.98, 0.012)])
  const frames = line.computeFrenetFrames(200), round = 120
  const radius = (t: number) => thick * (0.86 + 0.2 * step(0, 0.3, t) - 0.2 * t) * Math.pow(Math.max(0, 1 - t ** 5), 0.5)
  const crack = (t: number, a: number) => {
    let deep = 0
    for (const [at, from, to, width] of [[0.7, 0.02, 0.62, 0.05], [2.3, 0, 0.4, 0.04], [3.9, 0.1, 0.8, 0.035], [5.2, 0, 0.55, 0.05]] as const) {
      const bend = at + 0.22 * (noise(t * 7, at, 2) - 0.5), off = Math.abs(Math.atan2(Math.sin(a - bend), Math.cos(a - bend)))
      deep = Math.max(deep, Math.max(0, 1 - off / width) * step(from, from + 0.06, t) * (1 - step(to - 0.15, to, t)))
    }
    return deep
  }
  const g = loft((t, a) => {
    const i = Math.round(t * 200), r = radius(t) * (1 + 0.035 * (cloud(Math.cos(a) * 2, t * 5, Math.sin(a) * 2) - 0.5) + 0.012 * Math.sin(a * 13 + t * 3) - 0.05 * crack(t, a))
    return line.getPointAt(t).addScaledVector(frames.normals[i]!, r * Math.cos(a)).addScaledVector(frames.binormals[i]!, r * 0.76 * Math.sin(a))
  }, 200, round)
  const at = g.attributes.position as BufferAttribute, colours = new Float32Array(at.count * 3)
  for (let i = 0; i < at.count; i++) {
    const t = Math.floor(i / (round + 1)) / 200, a = ((i % (round + 1)) / round) * Math.PI * 2, k = cloud(Math.cos(a) * 3, t * 11, Math.sin(a) * 3), grain = noise(Math.cos(a) * 22, t * 9, Math.sin(a) * 22)
    tone(0xd9c190).lerp(tone(0xf1e7cf), Math.min(1, 0.2 + 0.7 * k + 0.35 * step(0.3, 1, t))).lerp(tone(0x7c5a35), (1 - step(0, 0.17, t)) * (0.35 + 0.5 * k)).multiplyScalar((0.93 + 0.12 * grain) * (1 - 0.62 * crack(t, a))).toArray(colours, i * 3)
  }
  g.setAttribute('color', new BufferAttribute(colours, 3))
  // The root is hollow: a rim of ivory round a dark pit.
  const pit = new Mesh(new SphereGeometry(thick * 0.62, 40, 20).scale(1, 0.5, 0.74), new MeshStandardMaterial({ color: 0x2b1c10, roughness: 1 }))
  const rim = new Mesh(new TorusGeometry(thick * 0.72, thick * 0.15, 20, 80).scale(1, 0.77, 1), new MeshStandardMaterial({ color: 0xb79566, roughness: 0.7 }))
  return group(new Mesh(g, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4 })), pit, placed(rim, [0, 0, 0], [Math.PI / 2, 0, 0]))
}
/**
 * A cleaved piece of clear spar. Light is followed through it as through the
 * real thing: bent on the way in, thrown about between the slanting faces and
 * let out again, with the veils of old cracks on its way.
 */
function spar() {
  const a = v(1, 0, 0), b = v(-0.21, 0.978, 0), c = v(-0.21, -0.255, 0.944)
  const slant = (p: Vector3, q: Vector3) => p.clone().cross(q).normalize()
  // Three pairs of faces, and the places where a corner came away in steps.
  const planes: [Vector3, number][] = [[slant(b, c), 0.056], [slant(b, c).negate(), 0.056], [slant(c, a), 0.034], [slant(c, a).negate(), 0.036], [slant(a, b), 0.042], [slant(a, b).negate(), 0.042],
    [v(0.72, 0.6, 0.35).normalize(), 0.073], [v(-0.6, -0.42, 0.68).normalize(), 0.077], [v(-0.75, 0.62, -0.2).normalize(), 0.071]]
  const corners: Vector3[] = []
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) for (let k = j + 1; k < planes.length; k++) {
    const [[l, d], [m, e], [n, f]] = [planes[i]!, planes[j]!, planes[k]!], det = l.dot(m.clone().cross(n))
    if (Math.abs(det) < 1e-4) continue
    const p = m.clone().cross(n).multiplyScalar(d).add(n.clone().cross(l).multiplyScalar(e)).add(l.clone().cross(m).multiplyScalar(f)).divideScalar(det)
    if (planes.every(([q, r]) => q.dot(p) < r + 1e-6)) corners.push(p)
  }
  const mesh = new Mesh(new ConvexGeometry(corners), new ShaderMaterial({
    uniforms: { faces: { value: planes.map(([n, d]) => new Vector4(n.x, n.y, n.z, d)) }, within: { value: new Matrix4() }, veils: { value: [planes[0]![0], planes[2]![0], planes[4]![0]] } },
    vertexShader: 'varying vec3 at; varying vec3 facing; void main() { at = position; facing = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec4 faces[${planes.length}]; uniform mat4 within; uniform vec3 veils[3];
      varying vec3 at, facing;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float cloud(vec3 p) { return .5 * noise(p) + .3 * noise(p * 2.1 + 4.) + .2 * noise(p * 4.3 + 9.); }
      // The room it lies in: warm below, a window and a pale wall.
      vec3 room(vec3 d) {
        vec3 c = mix(vec3(.30, .22, .14), vec3(.62, .69, .72), smoothstep(-.7, .8, d.y));
        c += vec3(2.6, 2.7, 2.7) * smoothstep(.83, .9, dot(d, normalize(vec3(-.45, .75, .5))));
        c += vec3(1.1, 1.05, .95) * smoothstep(.9, .95, dot(d, normalize(vec3(.85, .3, .45))));
        return c * (.45 + .55 * smoothstep(-.1, .25, abs(d.x + .35 * d.y)));
      }
      float edge(vec3 p) { float one = 9., two = 9.; for (int i = 0; i < ${planes.length}; i++) { float s = faces[i].w - dot(faces[i].xyz, p); if (s < one) { two = one; one = s; } else if (s < two) two = s; } return two; }
      float veil(vec3 p, int k) { float fold = k == 0 ? 21. : k == 1 ? 34. : 27.; return smoothstep(.56, .8, cloud(p * fold + float(k) * 7.)); }
      vec3 through(vec3 p, vec3 dir, vec3 n, float bend) {
        vec3 ray = refract(dir, n, 1. / bend), seen = vec3(0.), left = vec3(1.);
        for (int hop = 0; hop < 9; hop++) {
          float far = 9.; vec3 wall = vec3(0., 1., 0.);
          for (int i = 0; i < ${planes.length}; i++) { float on = dot(faces[i].xyz, ray); if (on > 1e-4) { float t = (faces[i].w - dot(faces[i].xyz, p)) / on; if (t < far) { far = max(t, 0.); wall = faces[i].xyz; } } }
          // Old cracks lie along the faces and are seen where the light meets them.
          for (int k = 0; k < 3; k++) for (int j = 0; j < 2; j++) {
            float deep = (k == 0 ? -.018 : k == 1 ? .012 : -.012) + float(j) * .027, on = dot(veils[k], ray), t = (deep - dot(veils[k], p)) / on;
            if (t > 0. && t < far) { vec3 q = p + ray * t; float w = veil(q, k) * (j == 0 ? .5 : .32);
              vec3 oil = .5 + .5 * cos(6.283 * (vec3(0., .33, .67) + cloud(q * 60.) * 2.4));
              seen += left * w * mix(vec3(.9, .95, .96), oil, .3); left *= 1. - w; }
          }
          left *= exp(-far * vec3(2.6, 1.5, 1.7));
          p += ray * far;
          float rim = 1. - smoothstep(.0003, .0016, edge(p));
          seen += left * rim * .55; left *= 1. - rim * .55;
          vec3 out_ = refract(ray, -wall, bend);
          if (dot(out_, out_) > 0.) { float f = .06 + .94 * pow(1. - abs(dot(ray, wall)), 5.); seen += left * (1. - f) * room(out_); left *= f; }
          ray = reflect(ray, -wall);
        }
        return seen + left * .3;
      }
      void main() {
        vec3 eye = (within * vec4(cameraPosition, 1.)).xyz, dir = normalize(at - eye), n = normalize(facing);
        // Never quite flat: low steps and ripples where it parted.
        float step_ = floor(cloud(at * 26.) * 7.) / 7.;
        vec3 wave = vec3(cloud(at * 90.), cloud(at * 90. + 5.), cloud(at * 90. + 11.)) - .5;
        vec3 m = normalize(n + .035 * wave + .05 * (vec3(noise(vec3(step_ * 40.)), noise(vec3(step_ * 40. + 3.)), noise(vec3(step_ * 40. + 8.))) - .5));
        vec3 c = vec3(through(at, dir, m, 1.63).r, through(at, dir, m, 1.645).g, through(at, dir, m, 1.665).b);
        float f = .06 + .94 * pow(1. - abs(dot(dir, m)), 5.);
        c = mix(c, room(reflect(dir, m)), f);
        float rim = 1. - smoothstep(.0002, .0013 * (.5 + noise(at * 300.)), edge(at));
        c = mix(c, vec3(.95, .98, .98), rim * .7);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.onBeforeRender = () => { (mesh.material as ShaderMaterial).uniforms.within!.value.copy(mesh.matrixWorld).invert() }
  return mesh
}

type Good = () => Promise<Lay & { item: Object3D }>
export const goods: Record<string, Good> = {
  // Food.
  'game-meat': async () => ({ item: joint({ lean: 0x6e1c1b, fat: 0xc9a98d, skin: 0x5f231d, size: [0.17, 0.092, 0.085], rim: 0.1, rough: 0.4 }), turn: [12, -38, 0], tilt: 28 }),
  'smoked-game': async () => {
    const meat = joint({ lean: 0x5d1f16, fat: 0xb88652, skin: 0x3c1c0f, size: [0.17, 0.088, 0.082], rim: 0.12, rough: 0.55 })
    const net = [-0.05, -0.012, 0.028].map((x) => {
      const r = 0.086 - 0.34 * Math.max(0, -x) * 0.6
      return placed(new Mesh(new TorusGeometry(r, 0.0021, 10, 90), twine()), [x, 0, 0], [0, Math.PI / 2, 0])
    })
    return { item: group(meat, ...net, tube([v(-0.236, 0.004, 0), v(-0.27, 0.03, 0.01), v(-0.3, 0.0, 0), v(-0.268, -0.022, -0.004), v(-0.236, -0.004, 0)], 0.0026, twine())), turn: [12, -38, 0], tilt: 60 }
  },
  venison: async () => ({ item: group(slab(0x5c1417, 0xc4ab94, [-0.018, 0.022, -0.03], [-0.5, 0.35, 0.35]), slab(0x64171a, 0xccb49c, [0.022, -0.02, 0.012], [-0.62, -0.18, -0.12])) }),
  'boar-meat': async () => ({ item: joint({ lean: 0x83302c, fat: 0xcdb59c, skin: 0x7d4a36, size: [0.15, 0.11, 0.1], rim: 0.24, rough: 0.42 }), turn: [14, -44, 0], tilt: 18 }),
  'barley-stew': async () => {
    const { scene } = await loader.loadAsync('/ph/wooden_bowl_02/wooden_bowl_02.gltf')
    scene.updateMatrixWorld(true)
    const { Box3 } = await import('three'), box = new Box3().setFromObject(scene), size = box.getSize(v())
    scene.position.sub(box.getCenter(v()).setY(box.min.y))
    const r = size.x * 0.41, y = size.y * 0.72
    const broth = lump((p) => { const d = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x), q = Math.pow(d, 0.6); p.set(q * Math.cos(a) * r, y + 0.0035 * (cloud(q * Math.cos(a) * 5, 2, q * Math.sin(a) * 5) - 0.5) * 2 + (p.y < 0 ? -0.01 : 0), q * Math.sin(a) * r) },
      (p) => tone(0x8c5a26).multiplyScalar(0.65 + 0.8 * cloud(p.x * 60, 4, p.z * 60)))
    const parts: Object3D[] = [scene, new Mesh(broth, wet(0.25)), placed(heap(r * 0.9, 0.004, 520, v(0.0036, 0.0025, 0.0055).multiplyScalar(r / 0.08), [0xe0c08a, 0xcfa468, 0xb98a4c]), [0, y, 0])]
    for (let i = 0; i < 26; i++) {
      const a = random() * 7, d = Math.sqrt(random()) * r * 0.82, kind = i % 3, s = r / 0.08
      const g = kind === 2 ? new SphereGeometry(0.004 * s, 12, 8).scale(1.6, 0.25, 0.8) : new RoundedBoxGeometry(0.014 * s, 0.01 * s, 0.013 * s, 5, 0.0034 * s)
      const m = new MeshPhysicalMaterial({ color: [0xe4cf9c, 0x7a3b22, 0x4f6b2c][kind], roughness: 0.45, clearcoat: 0.4 })
      parts.push(placed(new Mesh(g, m), [d * Math.cos(a), y + 0.005 * s, d * Math.sin(a)], [random(), random() * 6, random()]))
    }
    return { item: group(...parts), turn: [42, 0, 0], zoom: 1.02 }
  },
  'fresh-cod': async () => ({ item: fish({ dry: false }), turn: [0, 200, 0], tilt: 24, zoom: 1.05 }),
  'dried-fish': async () => {
    const [a, b] = [fish({ dry: true }), fish({ dry: true })]
    placed(a, [-0.04, 0, 0], [0.12, 0.05, Math.PI / 2 - 0.13])
    placed(b, [0.042, -0.01, 0.028], [-0.3, 0.1, Math.PI / 2 + 0.14])
    const y = 0.272, bind = [0, 0.012, 0.022].map((d) => placed(new Mesh(new TorusGeometry(0.031, 0.0033, 12, 60).scale(1, 0.72, 1), twine()), [0.006, y - 0.02 + d, 0.012], [Math.PI / 2, 0, 0.05]))
    return { item: group(a, b, ...bind, tube([v(0, y, 0.035), v(0.012, y + 0.05, 0.03), v(-0.005, y + 0.11, 0.02), v(-0.02, y + 0.05, 0.01), v(0, y, 0)], 0.003, twine())), tilt: 32 }
  },
  // The land.
  'barley-seed': async () => {
    const { item, mouth } = await sack({ cloth: 'hessian_230', wide: 0.12, high: 0.19, tied: false, tint: 0xe2c79a })
    item.add(placed(heap(mouth * 0.93, 0.03, 2600, v(0.0024, 0.002, 0.0044), [0xd7ac62, 0xc3924a, 0xe5c380]), [0, 0.185, 0]))
    return { item, turn: [28, 0, 0] }
  },
  barley: async () => {
    const straw = new MeshStandardMaterial({ color: 0xa8762f, roughness: 0.65 }), pale = new MeshStandardMaterial({ color: 0xc09248, roughness: 0.6 })
    const parts: Object3D[] = [], one = ear()
    for (let i = 0; i < 130; i++) {
      const a = random() * 7, d = Math.sqrt(random()), lean = v(Math.cos(a) * d, 0, Math.sin(a) * d)
      const waist = lean.clone().multiplyScalar(0.03), foot = lean.clone().multiplyScalar(-0.055).setY(-0.2 - 0.02 * random()), top = lean.clone().multiplyScalar(0.115).setY(0.2 + 0.05 * (1 - d) + 0.03 * random())
      parts.push(tube([foot, waist, top], 0.0014, i % 3 ? straw : pale, 16, 6))
      const e = one.clone()
      e.position.copy(top)
      e.quaternion.setFromUnitVectors(v(0, 1, 0), top.clone().sub(waist).normalize().add(lean.clone().multiplyScalar(0.5)).normalize())
      e.rotateY(random() * 6)
      parts.push(e)
    }
    for (const y of [-0.007, 0, 0.007]) parts.push(placed(new Mesh(new TorusGeometry(0.031, 0.0036, 12, 70), twine()), [0, y, 0], [Math.PI / 2, 0.05, 0]))
    return { item: group(...parts), tilt: -14, zoom: 1.04 }
  },
  'barley-basket': async () => {
    const { scene } = await loader.loadAsync('/assets/items/village-goods.glb')
    const { Box3 } = await import('three'), basket = scene.getObjectByName('willow-basket')!, item = group(basket)
    basket.position.set(0, 0, 0)
    item.updateMatrixWorld(true)
    const box = new Box3().setFromObject(basket, true), size = box.getSize(v()), at = box.getCenter(v())
    item.userData.size = size
    item.add(placed(heap(Math.min(size.x, size.z) * 0.4, size.y * 0.13, 4600, v(0.004, 0.0034, 0.0075), [0xd7ac62, 0xc3924a, 0xe5c380]), [at.x, box.min.y + size.y * 0.55, at.z]))
    return { item, turn: [26, 24, 0] }
  },
  salt: async () => ({ item: (await sack({ cloth: 'hessian_230', wide: 0.13, high: 0.29, tied: true, tint: 0xe6dcc6 })).item, turn: [10, 14, 0] }),
  wool: async () => {
    const lock = (x: number, y: number, z: number) => { let least = 9; const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const p = [i + a, j + b, k + c] as const; least = Math.min(least, Math.hypot(p[0] + hash(...p) - x, p[1] + hash(p[1], p[2], p[0]) - y, p[2] + hash(p[2], p[0], p[1]) - z)) } return least }
    const g = lump((p) => {
      const big = 0.42 * (cloud(p.x * 1.7 + 3, p.y * 1.7, p.z * 1.7) - 0.5) * 2, locks = lock(p.x * 3.1 + 4, p.y * 3.1, p.z * 3.1), curls = lock(p.x * 9, p.y * 9, p.z * 9)
      p.multiply(v(0.14, 0.092, 0.115)).multiplyScalar(1.12 + big - 0.24 * locks * locks - 0.055 * curls + 0.02 * (cloud(p.x * 200, p.y * 200, p.z * 200, 2) - 0.5))
    }, (_, u) => tone(0xe2d6bb).multiplyScalar(1.12 - 0.42 * lock(u.x * 3.1 + 4, u.y * 3.1, u.z * 3.1) - 0.22 * lock(u.x * 9, u.y * 9, u.z * 9)), 560, 360)
    return { item: group(new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 1 })), furred(g, { count: 60000, long: 0.0034, thin: 0.00028, colours: (p) => tone(0xefe4ca).multiplyScalar(0.7 + 0.4 * cloud(p.x * 40, p.y * 40, p.z * 40)), comb: v(0.1, -0.2, 0), curl: 2 })), turn: [16, 0, 0] }
  },
  'game-hide': async () => {
    const skin = await stuff('brown_leather', [2, 2], { color: 0xf0d2a8 })
    const under = new MeshStandardMaterial({ color: 0x4a2f1b, roughness: 1, side: DoubleSide })
    const { item, out } = rolled(under, skin, 0.068, 0.3, 2.6)
    const last = new BufferGeometry()
    last.setAttribute('position', out.attributes.position!)
    last.setAttribute('normal', out.attributes.normal!)
    const all = Array.from(out.index!.array)
    last.setIndex(all.slice(Math.floor(all.length * 0.58 / 3) * 3))
    const outward = last.attributes.normal as BufferAttribute, at = last.attributes.position as BufferAttribute, p = v(), n = v()
    // Whichever way it was wound, hair points away from the middle.
    for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i).setX(0); n.fromBufferAttribute(outward, i); if (n.dot(p) < 0) outward.setXYZ(i, -n.x, -n.y, -n.z) }
    item.add(furred(last, { count: 60000, long: 0.02, thin: 0.0005, colours: (q) => tone(0x8a5a30).lerp(tone(0xc79a63), step(0.45, 0.7, cloud(q.x * 14, q.y * 14, q.z * 14))), comb: v(0.8, -0.4, 0) }))
    return { item, turn: [24, -40, 0], tilt: 10 }
  },
  'tanned-leather': async () => ({ item: rolled(await stuff('brown_leather', [2, 2], { color: 0xb9c79a }), await stuff('brown_leather', [3, 3], { color: 0xd9d8b0 }), 0.06, 0.3, 3.4).item, turn: [24, -40, 0], tilt: 10 }),
  'stag-antlers': async () => ({ item: group(antler(1), antler(-1)), turn: [8, 24, 0] }),
  // Goods.
  'pine-timber': async () => ({
    item: group(placed(await log(0.062, 0.5), [0, 0, 0.066]), placed(await log(0.058, 0.52), [0.012, -0.002, -0.06], [1.3, 0, 0]), placed(await log(0.055, 0.47), [-0.01, 0.099, 0.004], [2.4, 0, 0])),
    turn: [20, -52, 0], zoom: 1.02,
  }),
  'pine-board': async () => {
    const m = await stuff('rough_wood', [1, 1], { color: 0xffdcae }, 0.8)
    return { item: group(...[0, 1, 2, 3].map((i) => placed(board(m, 0.56 - 0.02 * (i % 2), 0.13, 0.022, i * 0.31), [0.012 * (i % 3 - 1), i * 0.0225, 0.006 * ((i * 7) % 3 - 1)], [0, 0.05 * ((i * 5) % 3 - 1), 0]))), turn: [30, -46, 0], zoom: 1.02 }
  },
  'iron-ore': async () => {
    const rock = (s: number, k: number) => {
      const g = lump((p) => {
        // Broken faces: what lies beyond a plane is struck off.
        for (let i = 0; i < 16; i++) { const n = v(hash(i, k, 1) - 0.5, hash(i, k, 2) - 0.5, hash(i, k, 3) - 0.5).normalize(), over = p.dot(n) - (0.66 + 0.2 * hash(i, k, 4)); if (over > 0) p.addScaledVector(n, -over * 0.92) }
        p.multiplyScalar(1 + 0.14 * (cloud(p.x * 5 + k, p.y * 5, p.z * 5, 6) - 0.5)).multiply(v(1.15, 0.86, 1)).multiplyScalar(s)
      }, (p) => tone(0x2e2826).lerp(tone(0x6e3d22), step(0.4, 0.62, cloud(p.x * 26 + k, p.y * 26, p.z * 26, 6))).lerp(tone(0x9a713f), 0.45 * step(0.62, 0.74, cloud(p.x * 40, p.y * 40 + k, p.z * 40, 5))), 420, 280)
      return new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 }))
    }
    return { item: group(placed(rock(0.06, 1), [-0.03, 0.05, 0]), placed(rock(0.043, 2), [0.062, 0.034, 0.03]), placed(rock(0.03, 3), [0.012, 0.024, 0.074])), turn: [18, 0, 0] }
  },
  'iron-bar': async () => ({ item: group(placed(forgedBar(0.3, 0.034, 0.018), [0, 0, -0.02], [0, 0.07, 0]), placed(forgedBar(0.3, 0.034, 0.018), [0.008, 0.001, 0.024], [0, -0.06, 0]), placed(forgedBar(0.29, 0.034, 0.018), [0, 0.019, 0.002], [0, 0.32, 0.01])), turn: [34, -36, 0] }),
  'silver-penny': async () => {
    const { scene } = await loader.loadAsync('/assets/items/village-goods.glb')
    void scene
    const lie: [number, number, number, number, number, number][] = [[0, 0, 0, 0, 0, 0], [0.019, 0, 0.006, 0, 1, 0], [-0.016, 0, 0.012, 0, 2, 0], [0.004, 0, 0.022, 0, 0.6, 0], [0.024, 0.0002, 0.026, 0.02, 2.5, 0], [-0.013, 0, -0.012, 0, 3, 0], [0.012, 0.0017, 0.011, 0.07, 0.3, 0.05], [-0.006, 0.0018, 0.009, -0.05, 1.4, 0.08], [0.002, 0.0034, 0.013, 0.12, 2.2, -0.1], [0.02, 0.0085, -0.006, 1.02, 0.4, 0.2]]
    const one = penny()
    return { item: group(...lie.map(([x, y, z, a, b, c]) => placed(one.clone(), [x, y, z], [a, b, c]))), turn: [50, 0, 0] }
  },
  'silver-ring': async () => {
    const strand = (k: number) => new Mesh(loft((t, a) => {
      const b = t * Math.PI * 2, c = b * 15 + (k * Math.PI * 2) / 3, r = 0.0105 + 0.00085 * Math.cos(c) + 0.00095 * Math.cos(a), y = 0.00085 * Math.sin(c) + 0.00095 * Math.sin(a)
      return v(r * Math.cos(b), r * Math.sin(b), y)
    }, 500, 18), silver())
    return { item: group(strand(0), strand(1), strand(2)), turn: [-52, 24, 0], zoom: 0.92 }
  },
  'letter-to-hallvard': async () => {
    const paper = new MeshStandardMaterial({ roughness: 0.85, side: DoubleSide, map: painted(512, (c, s) => {
      const d = c.createImageData(s, s)
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const k = 0.8 + 0.26 * cloud(x / 60, y / 60, 2, 6) - 0.22 * step(0.4, 0.5, Math.max(Math.abs(x / s - 0.5), Math.abs(y / s - 0.5))); d.data.set([226 * k, 199 * k, 150 * k, 255], (y * s + x) * 4) }
      c.putImageData(d, 0, 0)
    }) })
    const sheet = (w: number, h: number, bend: (x: number, y: number) => number) => {
      const g = new PlaneGeometry(w, h, 90, 60), at = g.attributes.position as BufferAttribute
      for (let i = 0; i < at.count; i++) at.setZ(i, bend(at.getX(i) / w, at.getY(i) / h) + 0.0014 * (cloud(at.getX(i) * 50, at.getY(i) * 50, 1) - 0.5))
      g.computeVertexNormals()
      return new Mesh(g, paper)
    }
    const flap = (s: number) => placed(sheet(0.16, 0.058, (_, y) => 0.0035 + 0.004 * (0.5 - y * s) * (0.5 - y * s)), [0, 0.022 * s, 0], [0, 0, 0])
    const wax = lump((p) => { const a = Math.atan2(p.y, p.x), d = Math.hypot(p.x, p.y), r = Math.pow(d, 0.5) * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 7)); const dip = step(0.72, 0.62, r), mark = step(0.09, 0.05, Math.abs(Math.cos(a * 2) * r)) * step(0.6, 0.5, r); p.set(r * Math.cos(a) * 0.0155, r * Math.sin(a) * 0.0155, Math.max(0, p.z > 0 ? 0.0052 - 0.0022 * dip + 0.0014 * mark : 0)) }, () => tone(0x8a1512), 300, 200)
    const cord = [-0.0015, 0.0015].map((y) => tube([v(-0.081, y, 0.002), v(-0.04, y, 0.0085), v(0.04, y, 0.0085), v(0.081, y, 0.002)], 0.0011, twine()))
    return { item: group(sheet(0.16, 0.1, () => 0), flap(1), flap(-1), ...cord, placed(new Mesh(wax, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.6 })), [0, 0, 0.007])), turn: [-24, 20, 0], tilt: 14 }
  },
  'fishing-line': async () => {
    const m = await stuff('rough_wood', [1, 1], { color: 0xe2b382 }, 0.8)
    const side = (z: number) => placed(board(m, 0.21, 0.017, 0.013, 0.4), [0, 0, z], [0, 0, 0])
    const rungs = [-0.055, 0.055].map((x) => placed(new Mesh(new CylinderGeometry(0.0062, 0.0062, 0.115, 30), m), [x, 0, 0], [Math.PI / 2, 0, 0]))
    const line = new MeshStandardMaterial({ color: 0xcbb98f, roughness: 0.9 }), parts: Object3D[] = []
    for (let i = 0; i < 46; i++) {
      const z = -0.036 + (i / 45) * 0.072, d = 0.0075 + 0.0035 * Math.sin(i * 2.1) ** 2 + 0.004 * Math.cos(((i / 45) - 0.5) * Math.PI), w = 0.055 + d * 0.6
      parts.push(tube([v(-w, d, z), v(0, d + 0.001, z + 0.001), v(w, d, z + 0.0014), v(w + 0.006, 0, z), v(w, -d, z), v(0, -d, z), v(-w, -d, z), v(-w - 0.006, 0, z), v(-w, d, z)], 0.0011, line, 60, 8))
    }
    parts.push(tube([v(0.055, 0.012, 0.03), v(0.085, 0.012, 0.052), v(0.118, 0.003, 0.05), v(0.13, 0, 0.026)], 0.0011, line, 60, 8))
    const iron = new MeshStandardMaterial({ color: 0x8d9095, metalness: 0.85, roughness: 0.35 })
    parts.push(tube([v(0.13, 0, 0.026), v(0.135, 0, 0.0), v(0.138, 0, -0.03), v(0.128, 0, -0.045), v(0.114, 0, -0.04), v(0.112, 0, -0.024)], 0.0019, iron, 80, 14))
    return { item: group(side(-0.047), side(0.047), ...rungs, ...parts), turn: [48, 26, 0], tilt: 12 }
  },
  // Ammunition is a quiver full.
  arrow: async () => {
    const quiver = itemModel({ id: 'x:x', name: 'x', category: 'ammunition', weight: 0, stack: 1, model: 'northbound:quiver' })!
    fillQuiver(quiver, 18)
    return { item: quiver, turn: [14, 214, 0], tilt: -32, zoom: 1.04, at: [0.02, 0.06] }
  },
  // Clothes and armour.
  'iron-helmet': async () => ({ item: ironHelmet(), turn: [6, 240, 0] }),
  'linen-shirt': async () => ({ item: await cutOut('npc-settler-hand.glb', garment(0.7, 1.52, 0.42), 1, skin + ' || (abs(at.x) > 0.27 && at.y < 1.055)') }),
  'wool-tunic': async () => ({ item: await cutOut('npc-peasant.glb', garment(0.66, 1.5, 0.5), 1, skin + ' || (abs(at.x) > 0.33 && at.y < 1.005)') }),
  'padded-jacket': async () => ({ item: await cutOut('npc-settler-woodsman.glb', garment(0.72, 1.55), 1, skin) }),
  'mail-shirt': async () => ({ item: await cutOut('npc-guard.glb', garment(0.56, 1.55), 1, skin) }),
  'wool-trousers': async () => ({ item: await cutOut('npc-merchant.glb', (_, p) => p.y < 0.62 && p.y > 0.2), turn: [4, 14, 0] }),
  'leather-shoes': async () => ({ item: closer(await cutOut('npc-fisherman.glb', (_, p) => p.y < 0.4), 0.05), turn: [8, 24, 0] }),
  'leather-gloves': async () => {
    const { scene } = await loader.loadAsync('/ph/garden_gloves_01/garden_gloves_01.gltf'), hide = await stuff('brown_leather', [3, 3], { color: 0xa9ab80 })
    scene.traverse((node) => { const mesh = node as Mesh; if (mesh.isMesh) { const old = mesh.material as MeshStandardMaterial; mesh.material = Object.assign(old.clone(), { map: hide.map, roughness: 0.8 }); (mesh.material as MeshStandardMaterial).color.set(0xa9ab80) } })
    return { item: scene, turn: [70, 0, 0] }
  },
  'leather-belt': async () => {
    const hide = await stuff('brown_leather', [8, 0.3], { color: 0x8f8f68 }), brass = new MeshStandardMaterial({ color: 0xb08a48, metalness: 0.9, roughness: 0.36 })
    const g = loft((t, a) => { const b = -0.5 + t * Math.PI * 4.6, r = 0.062 + 0.016 * t, out = 0.0021 * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.3), up = 0.017 * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.3); return v((r + out) * Math.cos(b), up, (r + out) * Math.sin(b)) }, 420, 28)
    const end = -0.5 + Math.PI * 4.6, at = v(0.078 * Math.cos(end), 0, 0.078 * Math.sin(end)), buckle = new Group()
    buckle.add(new Mesh(new TorusGeometry(0.021, 0.0032, 18, 60).scale(0.8, 1, 1), brass), placed(new Mesh(new CylinderGeometry(0.0017, 0.0022, 0.04, 14), brass), [0.001, 0, 0.0035], [0, 0, Math.PI / 2]))
    buckle.rotation.y = Math.PI / 2 - end
    buckle.position.copy(at).add(v(-Math.sin(end), 0, Math.cos(end)).multiplyScalar(0.016)).multiplyScalar(1.03)
    return { item: group(new Mesh(g, hide), buckle), turn: [38, 40, 0] }
  },
  'wool-cloak': async () => ({ item: await cutOut('npc-merchant.glb', (w, p) => p.y > (p.z < -0.12 ? 0.9 : 1.16) && p.y < 1.56 && sum(w, 'Head') < 0.4 && sum(w, 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand') < 0.3, 1,
    // The green tunic, its golden hem, the neck and the belt.
    `soft.g > soft.r * 1.03 || soft.g > soft.r * .86 && soft.b < soft.g * .74 && (abs(at.x) < .15 && at.y > 1.2 || at.y < 1.12)
      || c.r > .4 && abs(at.x) < .1 && at.y > 1.36 && c.b < c.r * .75 || at.y < 1.15 && soft.r > soft.g * 1.85`) }),
  // The parts of the view itself.
  satchel: async () => {
    const hide = await stuff('brown_leather', [1.4, 1.1], { color: 0xb0b48a }, 1.2), dark = await stuff('brown_leather', [1, 0.4], { color: 0x8d8c68 }, 1.2)
    const soft = (w: number, h: number, d: number, material: MeshStandardMaterial, sag: number) => {
      const g = new RoundedBoxGeometry(w, h, d, 40, Math.min(w, h, d) * 0.42), at = g.attributes.position as BufferAttribute, uv = g.attributes.uv as BufferAttribute
      for (let i = 0; i < at.count; i++) {
        const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)], low = 0.5 - y / h
        uv.setXY(i, x / 0.28 + 0.5, y / 0.28 + 0.5)
        at.setXYZ(i, x * (1 + 0.1 * low * sag), y - 0.012 * sag * Math.cos((x / w) * Math.PI) * low, z * (1 + 0.38 * low * sag) + 0.007 * (cloud(x * 14, y * 14, z * 5) - 0.5))
      }
      g.computeVertexNormals()
      return new Mesh(g, material)
    }
    const flap = new PlaneGeometry(0.262, 0.17, 120, 100), at = flap.attributes.position as BufferAttribute, uv = flap.attributes.uv as BufferAttribute
    const face = (x: number, y: number) => { const s = 0.085 - y; const over = Math.min(s, 0.035); return { y: 0.104 - Math.max(0, s - 0.03) + 0.006 * Math.sin((over / 0.035) * Math.PI), z: -0.03 + 0.071 * step(0, 0.04, s) + 0.017 * step(0.03, 0.17, s) + 0.002 * Math.sin(x * 30) } }
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y0 = at.getY(i), corner = Math.pow(Math.abs(x) / 0.131, 6) * 0.03 * step(0.02, -0.085, y0)
      const { y, z } = face(x, y0)
      uv.setXY(i, x / 0.28 + 0.5, y0 / 0.28 + 0.3)
      at.setXYZ(i, x * (1 + 0.03 * step(0, -0.085, y0)), y + corner, z + 0.004 + 0.003 * (cloud(x * 16, y0 * 16, 3) - 0.5))
    }
    flap.computeVertexNormals()
    const thread = new MeshStandardMaterial({ color: 0xd9bd8a, roughness: 0.9 }), parts: Object3D[] = [soft(0.255, 0.2, 0.085, hide, 1), new Mesh(flap, dark)]
    for (let i = 0; i < 34; i++) {
      const x = -0.112 + (i / 33) * 0.224, corner = Math.pow(Math.abs(x) / 0.131, 6) * 0.03
      const { y, z } = face(x, -0.076)
      parts.push(placed(new Mesh(new CylinderGeometry(0.00095, 0.00095, 0.0045, 8), thread), [x * 1.03, y + corner, z + 0.0055], [0, 0, Math.PI / 2 + 0.25]))
    }
    for (const x of [-0.062, 0.062]) {
      const strap = new RoundedBoxGeometry(0.02, 0.1, 0.004, 6, 0.0015)
      parts.push(placed(new Mesh(strap, await stuff('brown_leather', [0.3, 1], { color: 0x6f6a4c })), [x, -0.018, 0.068], [-0.1, 0, 0]))
      const brass = new MeshStandardMaterial({ color: 0xc09a55, metalness: 0.9, roughness: 0.34 })
      const ring = new Mesh(new TorusGeometry(0.0125, 0.002, 14, 40), brass)
      parts.push(placed(ring, [x, -0.034, 0.0735], [-0.1, 0, 0]), placed(new Mesh(new CylinderGeometry(0.0014, 0.0014, 0.024, 10), brass), [x, -0.034, 0.0765], [0, 0, Math.PI / 2]))
    }
    parts.push(tube([v(-0.125, 0.08, 0), v(-0.13, 0.12, -0.01), v(-0.07, 0.165, -0.02), v(0, 0.176, -0.022), v(0.07, 0.165, -0.02), v(0.13, 0.12, -0.01), v(0.125, 0.08, 0)], 0.0065, hide, 120, 16))
    return { item: group(...parts), turn: [10, -24, 0] }
  },
  homespun: async () => {
    const cloth = (color: number) => stuff('poly_wool_herringbone', [2.4, 2.4], { color }, 1.4)
    return { item: group(
      placed(rolled(await cloth(0xc9a37c), await cloth(0xd8bc98), 0.062, 0.34, 4.6, 0x8a6a4a).item, [0, 0, 0]),
      placed(rolled(await cloth(0xf2e6cf), await cloth(0xf2e6cf), 0.052, 0.32, 4.2, 0xbfb092).item, [0.02, 0.012, -0.118], [0.4, 0.05, 0]),
    ), turn: [26, -42, 0], tilt: 8 }
  },
  eiderdown: async () => {
    const { item, mouth } = await sack({ cloth: 'hessian_230', wide: 0.13, high: 0.18, tied: false, tint: 0xf4efe2 })
    const puffs = (wide: number, high: number, deep: number) => {
      const g = lump((p) => {
        const puff = 1 + 0.34 * (cloud(p.x * 2.2 + 4, p.y * 2.2, p.z * 2.2) - 0.5) + 0.2 * (cloud(p.x * 6, p.y * 6, p.z * 6) - 0.5)
        p.multiply(v(wide, high, deep)).multiplyScalar(puff)
      }, (p) => tone(0x75624e).lerp(tone(0xa8957d), cloud(p.x * 34, p.y * 34, p.z * 34)))
      // Down has no lie: every strand curls its own way.
      return group(new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 1 })),
        furred(g, { count: Math.round(5200000 * wide * deep), long: 0.0085, thin: 0.00013, colours: (p) => tone(0x9a866e).lerp(tone(0xeadcc6), step(0.3, 0.75, cloud(p.x * 26 + 2, p.y * 26, p.z * 26))), comb: v(), curl: 2.4 }))
    }
    return { item: group(item, placed(puffs(mouth * 0.93, 0.09, mouth * 0.84), [0, 0.168, 0])), turn: [26, 18, 0] }
  },
  'walrus-ivory': async () => ({ item: group(tusk(0.42, 0.03), placed(tusk(0.37, 0.027), [0.045, 0.012, -0.05], [0.05, 2.7, -0.24])), turn: [10, 14, 0], tilt: -34 }),
  sunstone: async () => ({ item: spar(), turn: [30, -32, 0], tilt: 4, zoom: 0.9 }),
  rations: async () => ({ item: (await sack({ cloth: 'brown_leather', wide: 0.1, high: 0.2, tied: true, tint: 0xa8ae84 })).item, turn: [12, 10, 0] }),
}
