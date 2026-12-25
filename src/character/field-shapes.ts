// What is eaten and drunk out on the road, seen at arm's length: a horn, a
// waterskin, dried fish, meat on the bone and a turned bowl. Each stands along
// y with the end that goes to the mouth up. The shapes are drawn as rings and
// coloured point by point, so they need no files.
import {
  BufferAttribute, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, Group, LatheGeometry,
  Material, MathUtils, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, TorusGeometry, Vector2, Vector3, type BufferGeometry,
} from 'three'
import { skin } from '../world/workpieces.ts'

const { lerp, smoothstep, clamp } = MathUtils
/** From 1 at `low` down to 0 at `high`. */
const fall = (x: number, low: number, high: number) => 1 - smoothstep(x, low, high)
type Point = readonly [number, number, number]
type Tone = readonly [number, number, number]

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
/** Soft noise, 0–1. */
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const u = smoothstep(x - i, 0, 1), v = smoothstep(y - j, 0, 1), w = smoothstep(z - k, 0, 1)
  const row = (b: number, c: number) => lerp(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u)
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w)
}
/** The same with finer noise on top. */
const cloud = (x: number, y: number, z: number) =>
  0.57 * noise(x, y, z) + 0.28 * noise(x * 2.1 + 5, y * 2.1, z * 2.1) + 0.15 * noise(x * 4.3, y * 4.3 + 9, z * 4.3)
const mix = (a: Tone, b: Tone, t: number): Tone => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const tone = (hex: number): Tone => new Color(hex).toArray() as [number, number, number]
const shade = (c: Tone, k: number): Tone => [c[0] * k, c[1] * k, c[2] * k]

/** A closed skin through rings from the foot (t = 0) to the top (1), `a` running round, with its colours. */
function turned(along: number, round: number, at: (t: number, a: number) => Point, colour: (t: number, a: number, at: Point) => Tone) {
  const rows = Array.from({ length: along + 1 }, (_, j) => Array.from({ length: round }, (_, i) => at(j / along, -(i / round) * Math.PI * 2)))
  const g = skin(rows, true), tones = new Float32Array((along + 1) * round * 3), uv = new Float32Array((along + 1) * round * 2)
  for (let j = 0; j <= along; j++)
    for (let i = 0; i < round; i++) {
      tones.set(colour(j / along, -(i / round) * Math.PI * 2, rows[j]![i]!), (j * round + i) * 3)
      // Mirrored half way round, so that the grain has no seam.
      uv.set([Math.abs((i / round) * 2 - 1) * 2, (j / along) * 2], (j * round + i) * 2)
    }
  g.setAttribute('color', new BufferAttribute(tones, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  return g
}

let grains: DataTexture | undefined
/** Fine pores and creases, for hide, horn and meat. */
function grain() {
  if (grains) return grains
  const size = 128, data = new Uint8Array(size * size * 4)
  // Pebbles: how far it is to the nearest of the points strewn over a tile.
  const cells = 22, spots = Array.from({ length: cells * cells }, (_, i) => [hash(i, 1, 3), hash(i, 5, 2)] as const)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells, v = (y / size) * cells, i = Math.floor(u), j = Math.floor(v)
      let near = 9
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const s = spots[((j + b + cells) % cells) * cells + ((i + a + cells) % cells)]!
          near = Math.min(near, Math.hypot(i + a + s[0] - u, j + b + s[1] - v))
        }
      const k = 255 * clamp(1.05 - near * near * 1.1, 0, 1)
      data.set([k, k, k, 255], (y * size + x) * 4)
    }
  grains = new DataTexture(data, size, size)
  grains.wrapS = grains.wrapT = RepeatWrapping
  grains.generateMipmaps = true
  grains.needsUpdate = true
  return grains
}
const painted = (roughness: number, bump = 0) =>
  new MeshStandardMaterial({ vertexColors: true, roughness, ...(bump ? { bumpMap: grain(), bumpScale: bump } : {}) })
const bronze = new MeshStandardMaterial({ color: 0xa57a3c, metalness: 0.72, roughness: 0.42 })
const cord = new MeshStandardMaterial({ color: 0x3a2417, roughness: 0.92 })

function add(g: Group, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  g.add(mesh)
  return mesh
}

/** How wide the mouth of the horn is, and how high it stands over the middle. */
export const hornMouth = { up: 0.108, radius: 0.05 } as const
/** An ox horn with a bronze mouthpiece and a knob at the tip. */
export function horn(g: Group) {
  const path = new CatmullRomCurve3([new Vector3(0, -0.176, 0.112), new Vector3(0, -0.118, 0.043), new Vector3(0, -0.045, 0.006), new Vector3(), new Vector3(0, hornMouth.up, 0)])
  const right = new Vector3(1, 0, 0), side = new Vector3(), way = new Vector3(), p = new Vector3()
  const dark = tone(0x2b1c12), honey = tone(0x8d6236), pale = tone(0xc8ae84)
  const wide = (t: number) => 0.0065 + 0.0435 * Math.sin((Math.min(1, t) * Math.PI) / 2) ** 1.15
  const spot = (t: number, a: number, off = 0): Point => {
    path.getPointAt(clamp(t, 0, 1), p)
    path.getTangentAt(clamp(t, 0, 1), way)
    side.crossVectors(right, way).normalize()
    // Growth rings, low and uneven, and a horn is never quite round.
    const r = wide(t) * (1 + 0.012 * Math.sin(t * 74 + 1.3 * Math.sin(a)) * smoothstep(t, 0.3, 0.7) + 0.03 * Math.cos(2 * a + t * 3)) + off
    return [p.x + r * Math.cos(a), p.y + r * Math.sin(a) * side.y, p.z + r * Math.sin(a) * side.z]
  }
  const streaks = (t: number, a: number): Tone => {
    const line = cloud(Math.cos(a) * 5 + 3, Math.sin(a) * 5, t * 1.7 + 0.4 * Math.sin(a))
    const c = mix(mix(dark, honey, smoothstep(t + 0.2 * (line - 0.5), 0.05, 0.42)), pale, smoothstep(t + 0.55 * (line - 0.5), 0.42, 1))
    return shade(c, 0.72 + 0.5 * line)
  }
  add(g, turned(64, 44, (t, a) => spot(t, a), streaks), painted(0.38, 0.12))
  // The inside, and what is in it.
  add(g, turned(12, 44, (t, a) => spot(1 - 0.34 * t, -a, -0.0028), (t) => shade(honey, 0.5 - 0.3 * t)), painted(0.6))
  add(g, new CircleGeometry(0.0445, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x5d3510, roughness: 0.12 }), 0, 0.081)
  // The mouthpiece folds over the edge.
  const fold = [[0.0525, -0.03], [0.0535, -0.029], [0.0525, -0.024], [0.0528, -0.007], [0.0545, -0.004], [0.0545, 0.0005], [0.052, 0.003], [0.0488, 0.002], [0.0478, -0.002], [0.0478, -0.012]] as const
  add(g, new LatheGeometry(fold.map(([x, y]) => new Vector2(x, y)), 56), new MeshStandardMaterial({ ...{ color: 0xa57a3c, metalness: 0.72, roughness: 0.42 }, side: DoubleSide }), 0, hornMouth.up)
  const tip = add(g, new LatheGeometry([[0, -0.016], [0.005, -0.015], [0.0078, -0.009], [0.005, -0.004], [0.0082, -0.001], [0.0092, 0.004], [0.0088, 0.012]].map(([x, y]) => new Vector2(x, y)), 24), bronze)
  tip.position.copy(path.getPointAt(0))
  tip.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), path.getTangentAt(0))
}

/** A skin bottle: two halves of hide sewn together and tied round a wooden spout. */
export const spout = 0.138
export function waterskin(g: Group) {
  const hide = tone(0x5b351d), worn = tone(0x9a6a3e), deep = tone(0x26150c)
  const low = -0.158, top = 0.092
  // How wide it is from the foot up: a full belly that draws in under the spout.
  const shape = new CatmullRomCurve3([[0.0, 0], [0.034, 0.018], [0.072, 0.1], [0.09, 0.3], [0.084, 0.5], [0.061, 0.72], [0.034, 0.88], [0.021, 0.955], [0.0245, 1]].map(([x, y]) => new Vector3(x, y, 0)))
  const widths = Array.from({ length: 81 }, (_, i) => shape.getPoint(i / 80))
  const wide = (t: number) => {
    const i = Math.max(1, widths.findIndex((w) => w.y >= t)), a = widths[i - 1]!, b = widths[i]!
    return lerp(a.x, b.x, clamp((t - a.y) / Math.max(1e-6, b.y - a.y), 0, 1))
  }
  const seam = (a: number) => Math.exp(-((Math.sin(a) / 0.055) ** 2))
  const pleats = (t: number, a: number) => smoothstep(t, 0.5, 0.9) * Math.sin(a * 9 + 1.6 * Math.sin(2 * a))
  add(g, turned(96, 84, (t, a) => {
    const dent = cloud(Math.cos(a) * 1.5 + 2, t * 3.4, Math.sin(a) * 1.5) - 0.5
    const r = wide(t) * (1 + 0.15 * dent * smoothstep(t, 0, 0.2) + 0.085 * pleats(t, a) * (1 - 0.6 * smoothstep(t, 0.9, 1)))
    const flat = lerp(0.62, 1, smoothstep(t, 0.6, 0.93)), edge = 0.0042 * seam(a) * smoothstep(t, 0.02, 0.1) * (1 - smoothstep(t, 0.86, 0.94))
    return [Math.max(r, 0.04 * (1 - t * 6)) * Math.cos(a) + Math.sign(Math.cos(a)) * edge, lerp(low, top, t), r * Math.sin(a) * flat]
  }, (t, a, [x, y, z]) => {
    const spots = cloud(x * 38, y * 34, z * 38 + 4)
    let c = mix(shade(hide, 0.62 + 0.75 * spots), worn, 0.5 * smoothstep(spots, 0.52, 0.8) + 0.28 * Math.max(0, pleats(t, a)))
    c = mix(c, deep, 0.5 * Math.max(0, -pleats(t, a)) + 0.45 * fall(t, 0, 0.16) + 0.4 * smoothstep(t, 0.9, 1))
    // Stitches along the seam.
    const near = Math.abs(Math.sin(a))
    return mix(c, near < 0.045 ? worn : deep, near < 0.12 ? (Math.sin(t * 190) > 0 ? 0.75 : 0.3) : 0)
  }), painted(0.66, 0.5))
  for (const [y, r] of [[0.0765, 0.0238], [0.081, 0.0232], [0.0788, 0.0252]] as const) add(g, new TorusGeometry(r, 0.0024, 10, 40).rotateX(Math.PI / 2 + 0.06), cord, 0, y)
  // The spout is turned from birch and has a peg on a cord.
  const birch = tone(0x9c7446)
  const profile = [0.0165, 0.0165, 0.0195, 0.0195, 0.0165, 0.0148, 0.0148, 0.0172, 0.0168, 0.0118, 0.0105, 0.0105]
  add(g, turned(profile.length - 1, 36, (t, a) => {
    const k = Math.round(t * (profile.length - 1)), y = [0.07, 0.096, 0.098, 0.104, 0.107, 0.112, 0.124, 0.128, spout, spout, 0.134, 0.104][k]!
    return [profile[k]! * Math.cos(a), y, profile[k]! * Math.sin(a)]
  }, (t, a) => shade(birch, (t > 0.8 ? 0.35 : 0.75) + 0.4 * cloud(Math.cos(a) * 4, t * 2, Math.sin(a) * 4))), painted(0.7))
  const hang = new CatmullRomCurve3([new Vector3(0.018, 0.102, 0.006), new Vector3(0.034, 0.09, 0.016), new Vector3(0.05, 0.05, 0.026), new Vector3(0.056, 0.026, 0.03)])
  add(g, rope(hang, 0.0016), cord)
  const peg = add(g, new CylinderGeometry(0.0085, 0.0068, 0.026, 18), new MeshStandardMaterial({ color: 0x7c5930, roughness: 0.8 }), 0.0565, 0.014, 0.0305)
  peg.rotation.z = 0.15
}
/** A cord along a curve. */
function rope(path: CatmullRomCurve3, r: number) {
  const p = new Vector3(), way = new Vector3(), x = new Vector3(), y = new Vector3(), side = new Vector3(0.3, 0.2, 1)
  return turned(28, 10, (t, a) => {
    path.getPoint(t, p)
    x.crossVectors(path.getTangent(t, way), side).normalize()
    y.crossVectors(way, x)
    return [p.x + r * (x.x * Math.cos(a) + y.x * Math.sin(a)), p.y + r * (x.y * Math.cos(a) + y.y * Math.sin(a)), p.z + r * (x.z * Math.cos(a) + y.z * Math.sin(a))]
  }, () => [1, 1, 1])
}

/** The end that is bitten, over the middle. */
export const bite = { fish: 0.112, meat: 0.098 } as const
/** The tail half of a cod that has hung on the racks, torn off at the top. */
export function stockfish(g: Group) {
  const low = -0.116, high = bite.fish
  const tan = tone(0xa58a60), dark = tone(0x4c3c28), flesh = tone(0xd6c29a)
  const wide = (t: number) => lerp(0.012, 0.047, smoothstep(t, 0, 0.9)) * (1 - 0.1 * smoothstep(t, 0.9, 1))
  // Drying draws the skin in between the muscles, which lie in slanting bands.
  const bands = (t: number, a: number) => Math.sin(t * 52 - 7 * Math.abs(Math.cos(a) - 0.1))
  const shrunk = (t: number, a: number) => 1 + 0.2 * (cloud(t * 7, Math.cos(a) * 2.2, Math.sin(a) * 2.2 + 4) - 0.5) + 0.028 * bands(t, a)
  add(g, turned(88, 56, (t, a) => {
    const r = wide(t) * shrunk(t, a), torn = t > 0.97 ? 0.006 * (noise(Math.cos(a) * 4, Math.sin(a) * 4, 2) - 0.5) : 0
    const flat = lerp(0.5, 0.4, t)
    return [r * Math.cos(a) + 0.006 * Math.sin(t * 4.5), lerp(low, high, t) + torn, r * Math.sin(a) * flat - 0.004 * Math.sin(t * 5 + 1)]
  }, (t, a) => {
    const back = smoothstep(Math.cos(a), 0.1, 0.9), spots = cloud(t * 16, Math.cos(a) * 3, Math.sin(a) * 3)
    return shade(mix(tan, dark, 0.7 * back + 0.35 * smoothstep(spots, 0.55, 0.7) + 0.14 * bands(t, a)), 0.66 + 0.6 * cloud(t * 34, Math.cos(a) * 5, Math.sin(a) * 5 + 2))
  }), painted(0.84, 0.22))
  // Dry flakes where it is torn.
  add(g, turned(9, 56, (t, a) => {
    const r = wide(1) * shrunk(1, a) * (1 - t), y = 0.006 * (cloud(r * 90 * Math.cos(a), r * 90 * Math.sin(a), 6) - 0.4) * Math.min(1, t * 4)
    return [r * Math.cos(a) + 0.006 * Math.sin(4.5), high + y + (t ? 0 : 0.006 * (noise(Math.cos(a) * 4, Math.sin(a) * 4, 2) - 0.5)), r * Math.sin(a) * 0.4 - 0.004 * Math.sin(6)]
  }, (t, a) => shade(flesh, 0.7 + 0.5 * cloud(t * 5, Math.cos(a) * 3, Math.sin(a) * 3))), painted(0.8, 0.2))
  const ray = (s: number) => 0.62 + 0.4 * Math.max(0, Math.sin(s * 46))
  // The tail fan, and what is left of a fin on the back and on the belly.
  const fan = turned(14, 60, (t, a) => {
    const out = 1 - t, s = Math.cos(a), half = lerp(0.036, 0.0118, t ** 0.7)
    return [half * s, low + 0.004 - out * (0.042 + 0.012 * s * s), 0.0022 * (0.4 + t) * Math.sin(a) + 0.003 * Math.sin(s * 7) * out + 0.003]
  }, (_, a) => shade(dark, ray(Math.cos(a))))
  add(g, fan, painted(0.8))
  for (const side of [1, -1])
    add(g, turned(20, 16, (t, a) => {
      const from = 0.26 + 0.34 * t, high2 = 0.013 * Math.sin(Math.PI * Math.min(1, 0.1 + t)) ** 0.7
      const x = side * (wide(from) * 0.94 + high2 * (0.5 + 0.5 * Math.cos(a))) + 0.006 * Math.sin(from * 4.5)
      return [x, lerp(low, high, from) - 0.4 * high2 * (1 + Math.cos(a)), 0.0016 * Math.sin(a) - 0.004 * Math.sin(from * 5 + 1)]
    }, (t) => shade(dark, ray(t * 1.4))), painted(0.8))
}

/** A roasted shank, held by the bone. */
export function shank(g: Group) {
  const crust = tone(0x5a2c18), glow = tone(0x9a5630), char = tone(0x24120b), bone = tone(0xd8c6a0)
  const low = -0.03, high = bite.meat
  const wide = (t: number) => 0.0135 + 0.0355 * Math.sin(Math.PI * clamp(0.03 + t * 0.9, 0, 1)) ** 0.72 * (0.72 + 0.4 * t)
  add(g, turned(76, 60, (t, a) => {
    const lumps = cloud(Math.cos(a) * 1.7 + 1, t * 3, Math.sin(a) * 1.7) - 0.5, strands = 0.03 * Math.sin(a * 13 + 2.4 * Math.sin(t * 5))
    const r = (t >= 1 ? 0 : wide(t)) * (1 + 0.34 * lumps + strands * fall(t, 0.6, 0.95))
    return [r * Math.cos(a) * 1.08 + 0.004 * Math.sin(t * 3), lerp(low, high, 1 - (1 - t) ** 1.25), r * Math.sin(a) * 0.86]
  }, (t, a, [x, y, z]) => {
    const spots = cloud(x * 60, y * 40, z * 60 + 7), strand = 0.5 + 0.5 * Math.sin(a * 13 + 2.4 * Math.sin(t * 5))
    return shade(mix(mix(crust, glow, smoothstep(spots, 0.45, 0.75)), char, 0.75 * smoothstep(cloud(x * 44 + 9, y * 36, z * 44), 0.6, 0.76)), 0.72 + 0.4 * strand * (1 - t * 0.5) + 0.25 * spots)
  }), painted(0.5, 0.3))
  add(g, turned(40, 32, (t, a) => {
    const knuckle = fall(t, 0.02, 0.26), r = (t <= 0 || t >= 1 ? 0 : 0.0098 + 0.0072 * knuckle * (1 + 0.42 * Math.cos(2 * a)) - 0.004 * fall(t, 0, 0.03) + 0.0012 * noise(t * 9, Math.cos(a), Math.sin(a)))
    return [r * Math.cos(a), lerp(-0.142, 0.02, t), r * Math.sin(a) * 0.9]
  }, (t, a) => shade(bone, 0.62 + 0.5 * cloud(Math.cos(a) * 3, t * 9, Math.sin(a) * 3) - 0.35 * smoothstep(t, 0.6, 0.85))), painted(0.62, 0.08))
}

/** The rim of the bowl: over the middle, and from its axis. */
export const bowlRim = { up: 0.052, radius: 0.118 } as const
/** A turned bowl of barley stew. */
export function stewBowl(g: Group) {
  const wood = tone(0x7b4e2c), old = tone(0x3a2213)
  const outline = new CatmullRomCurve3([[0, -0.047], [0.046, -0.0475], [0.06, -0.046], [0.071, -0.037], [0.1, -0.014], [0.115, 0.018], [0.1205, 0.047], [0.1185, 0.0525], [0.1145, 0.0505], [0.108, 0.022], [0.09, -0.012], [0, -0.022]].map(([x, y]) => new Vector3(x, y, 0)), false, 'catmullrom', 0.35)
  add(g, turned(72, 72, (t, a) => {
    const p = outline.getPointAt(1 - t)
    return [p.x * Math.cos(-a), p.y, p.x * Math.sin(-a)]
  }, (t, a) => {
    const p = outline.getPointAt(1 - t), x = p.x * Math.cos(a), z = p.x * Math.sin(a)
    // Year rings lie through the blank, so they run in ovals over the bowl.
    const ring = 0.5 + 0.5 * Math.sin(260 * Math.hypot(x + 0.03, p.y * 1.5 - 0.09) + 5 * cloud(x * 14, p.y * 14, z * 5))
    return shade(mix(wood, old, 0.35 * ring + 0.4 * fall(p.y, -0.047, -0.03)), 0.72 + 0.5 * cloud(x * 60, p.y * 60, z * 9))
  }), painted(0.62))
  const broth = tone(0x7a4d20), fat = tone(0xa87a3a)
  const pool = turned(16, 60, (t, a) => {
    const r = 0.1085 * (1 - t)
    return [r * Math.cos(a), 0.026 + 0.0022 * (cloud(r * 46 * Math.cos(a), r * 46 * Math.sin(a), 1) - 0.5) * Math.min(1, t * 5), r * Math.sin(a)]
  }, (t, a) => mix(broth, fat, smoothstep(cloud((1 - t) * 6 * Math.cos(a), (1 - t) * 6 * Math.sin(a), 3), 0.5, 0.66)))
  add(g, pool, new MeshStandardMaterial({ vertexColors: true, roughness: 0.28 }))
  // Barley, roots and meat, half under.
  const pieces = [0xc9ab6c, 0xb98d4e, 0xb4622c, 0x6d3a22].map((color) => new MeshStandardMaterial({ color, roughness: 0.6 }))
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, r = 0.098 * Math.sqrt((i + 0.6) / 46), kind = i % 9 === 4 ? 2 : i % 7 === 3 ? 3 : i % 2
    const size = kind > 1 ? 0.0085 + 0.004 * hash(i, 2, 3) : 0.0036
    const lump = new SphereGeometry(1, 14, 10), at = lump.attributes.position!
    for (let k = 0; k < at.count; k++) {
      const s = size * (1 + (kind > 1 ? 0.5 : 0.16) * (noise(at.getX(k) * 1.6 + i, at.getY(k) * 1.6, at.getZ(k) * 1.6) - 0.5))
      at.setXYZ(k, at.getX(k) * s * (kind > 1 ? 1.25 : 1.6), at.getY(k) * s * 0.7, at.getZ(k) * s)
    }
    lump.computeVertexNormals()
    add(g, lump, pieces[kind]!, r * Math.cos(a), 0.026 + (kind > 1 ? 0.001 : 0.0005), r * Math.sin(a)).rotation.y = i * 1.7
  }
}
