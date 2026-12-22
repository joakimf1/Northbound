// Stones set up long ago: the ship setting and the memorial stone by the
// mound, the ledge and the cairn at the falls, and the waymarkers and the
// arch along the trail above them. Places come from routes.ts; the colliders
// are in motor.ts.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { n, random, trail, type Land } from './cove.ts'
import { stone as broken } from './fjord-forms.ts'
import { regionHeight } from './region.ts'
import { bautaStone, cairn, fallsLedge, oldArch, shipStones, type Stone } from './routes.ts'
import { exposed } from './weather.ts'

const slate = new T.Color(0x827d74), pale = new T.Color(0x9a958a), moss = new T.Color(0x5d6a38), lichen = new T.Color(0xa3a27c)

/** Weathered: moss at the foot and on what faces the sky, lichen in spots. */
function weathered(g: T.BufferGeometry, seed: number, foot: number) {
  g.computeVertexNormals()
  const p = g.attributes.position!, up = g.attributes.normal!, tone = slate.clone().lerp(pale, (seed * 0.37) % 1).multiplyScalar(0.88 + ((seed * 0.73) % 1) * 0.24)
  const colors = new Float32Array(p.count * 3), c = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const spots = n(x * 3.1 + z, y * 3.4 - z), low = 1 - T.MathUtils.smoothstep(y - foot + spots * 0.4, 0.05, 0.75)
    c.copy(tone).multiplyScalar(0.94 + 0.3 * n(x * 1.7, y * 2.3 + z))
      .lerp(lichen, 0.5 * T.MathUtils.smoothstep(spots, 0.12, 0.42))
      .lerp(moss, Math.min(1, 0.85 * low + 0.8 * T.MathUtils.smoothstep(up.getY(i) + spots * 0.7, 0.62, 1.05)))
    c.toArray(colors, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  return g
}

/** One stone, `size` across each way, turned and set down. */
function block(seed: number, at: T.Vector3, size: readonly [number, number, number], turn: T.Euler, foot: number, detail = 4) {
  const g = broken(seed, detail).scale(size[0] / 2, size[1] / 2, size[2] / 2)
  g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(turn))
  return weathered(g.translate(at.x, at.y, at.z), seed, foot)
}

/** A standing stone: a slab, narrower at the top, that has begun to lean. */
function standing({ x, z, h, r }: Stone, seed: number, ground: number) {
  const g = broken(seed, 7), p = g.attributes.position!, rng = random(seed * 31), lean = (rng() - 0.5) * 0.11, bend = (rng() - 0.5) * 0.1
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, (p.getY(i) + 1) / 2), narrow = 1 - 0.36 * t ** 1.6
    p.setXYZ(i, p.getX(i) * r * narrow * 1.06 + lean * t * h + bend * t * t * r, (t - 0.5) * h * 1.12, p.getZ(i) * r * 0.62 * (1 - 0.2 * t))
  }
  // Sunk a little so no gap shows on a slope.
  return weathered(g.rotateY(rng() * Math.PI).translate(x, ground + h / 2 - 0.15, z), seed, ground)
}

/** Flat stones, the largest at the bottom, stacked by people passing by. */
function stacked(seed: number, x: number, z: number, radius: number, height: number, ground: number) {
  const rng = random(seed), count = 7, parts: T.BufferGeometry[] = []
  let y = ground - 0.07
  for (let i = 0; i < count; i++) {
    const r = radius * (1 - (0.68 * i) / count), h = (height / count) * (1.12 - 0.05 * i + 0.16 * (rng() - 0.5))
    parts.push(block(seed + i * 3, new T.Vector3(x + (rng() - 0.5) * 0.16 * r, y + h / 2, z + (rng() - 0.5) * 0.16 * r), [2.1 * r, h * 1.24, 1.8 * r],
      new T.Euler((rng() - 0.5) * 0.09, rng() * 6.28, (rng() - 0.5) * 0.09), ground, 4))
    y += h
  }
  // Small ones that have slid off or were never put on.
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.28, d = radius * (1.1 + rng() * 0.6), size = radius * (0.3 + 0.3 * rng())
    parts.push(block(seed + 40 + i, new T.Vector3(x + Math.cos(a) * d, ground + size * 0.14, z + Math.sin(a) * d), [size, size * 0.5, size * 0.8], new T.Euler(0.1, a, 0.12), ground, 3))
  }
  return parts
}

/** A dry-stone arch over nothing but grass; some of it lies at its foot. */
function arch() {
  const { x, z, half, spring, w, d } = oldArch, rng = random(242), parts: T.BufferGeometry[] = []
  const ground = (px: number, pz: number) => regionHeight(px, pz)
  const level = Math.max(ground(x - half, z), ground(x + half, z))
  let seed = 900
  for (const side of [-1, 1]) {
    const px = x + side * half
    let y = Math.min(ground(px - w / 2, z), ground(px + w / 2, z), ground(px, z - d / 2), ground(px, z + d / 2)) - 0.22
    for (let row = 0; y < level + spring - 0.1; row++) {
      const h = Math.min(0.26 + rng() * 0.2, level + spring - y), wide = 1 + 0.16 * Math.max(0, 1 - row / 3)
      // Whole stones and pairs by turns, so that no joint runs through.
      const cut = row % 2 ? 0.36 + 0.28 * rng() : 0
      const lengths = cut ? [cut, 1 - cut] : [1]
      let from = -0.5
      for (const part of lengths) {
        parts.push(block(seed++, new T.Vector3(px + (rng() - 0.5) * 0.05, y + h / 2, z + (from + part / 2) * d * wide),
          [w * wide * (1.04 + 0.1 * rng()), h * 1.16, d * wide * part * 1.08], new T.Euler((rng() - 0.5) * 0.05, (rng() - 0.5) * 0.09, (rng() - 0.5) * 0.05), ground(px, z), 5))
        from += part
      }
      y += h
    }
  }
  const stones = 13, top = level + spring - 0.06
  for (let i = 0; i < stones; i++) {
    const a = ((i + 0.5) * Math.PI) / stones, thick = 0.6 + 0.16 * rng(), r = half + 0.02
    // Wedges: wider on the back of the arch than underneath.
    const g = broken(seed, 5).scale(thick / 2, ((r * Math.PI) / stones) * 0.56, (d * (0.9 + 0.12 * rng())) / 2), p = g.attributes.position!
    for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) * (1 + (0.62 * p.getX(k)) / r))
    g.rotateZ(a + (rng() - 0.5) * 0.05).translate(x + r * Math.cos(a), top + r * Math.sin(a), z + (rng() - 0.5) * 0.06)
    parts.push(weathered(g, seed++, -100))
  }
  for (const [dx, dz, size] of [[-0.7, 1.25, 0.62], [0.35, 1.6, 0.44], [1.1, -1.35, 0.55], [-1.5, 1.9, 0.36], [2.9, 0.9, 0.5]] as const)
    parts.push(block(seed++, new T.Vector3(x + dx, ground(x + dx, z + dz) + size * 0.2, z + dz), [size * 1.2, size * 0.72, size], new T.Euler(0.2 * rng(), rng() * 6, 0.3 * rng()), ground(x + dx, z + dz), 4))
  return parts
}

/** Everything as one mesh for each place, so each is skipped when unseen. */
export function oldStones(land: Pick<Land, 'height'>) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  exposed(material, { rock: true })
  const ledge = regionHeight(fallsLedge.x, fallsLedge.z) + 0.12
  // The slab is wider than its collider by less than a hand.
  const slab = broken(77, 9).scale(fallsLedge.w * 0.54, 0.27, fallsLedge.d * 0.54), p = slab.attributes.position!
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.17) p.setY(i, 0.21 + (p.getY(i) - 0.17) * 0.12)
  const places = {
    ship: [...shipStones(), bautaStone].map((s, i) => standing(s, 300 + i, land.height(s.x, s.z))),
    falls: [weathered(slab.rotateY(fallsLedge.yaw).translate(fallsLedge.x, ledge - 0.21, fallsLedge.z), 77, -100),
      ...stacked(61, cairn.x, cairn.z, cairn.r, cairn.h, regionHeight(cairn.x, cairn.z))],
    trail: [173, 218, 249, 316, 408, 525].flatMap((z, i) => {
      const x = trail(z) + 3.2
      return stacked(120 + i * 50, x, z, 0.56, 1.5 + 0.2 * Math.sin(i * 2), regionHeight(x, z))
    }),
    arch: arch(),
  }
  const root = new T.Group()
  root.name = 'ravnhavn:landmarks'
  for (const [name, parts] of Object.entries(places)) {
    const mesh = new T.Mesh(mergeGeometries(parts)!, material)
    mesh.name = 'ravnhavn:stones-' + name
    mesh.castShadow = mesh.receiveShadow = true
    for (const part of parts) part.dispose()
    root.add(mesh)
  }
  return root
}
