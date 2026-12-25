// Mushrooms and fireweed of the forest floor, modelled gill by gill and
// petal by petal: they stand right by the trail and are seen from a kneeling
// hunter's height.
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'
import { random } from './cove.ts'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

class Plant {
  position: number[] = []
  color: number[] = []
  index: number[] = []
  point(p: Vector3, c: Color) {
    this.position.push(p.x, p.y, p.z)
    this.color.push(c.r, c.g, c.b)
    return this.position.length / 3 - 1
  }
  /** Rings of `around` points each, joined into a skin. */
  skin(rings: readonly (readonly [Vector3, number, Color, ((i: number) => number)?])[], around: number) {
    const start = this.position.length / 3
    rings.forEach(([middle, radius, colour, ruffle]) => {
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2, r = radius * (ruffle?.(i) ?? 1)
        this.point(v(middle.x + Math.cos(a) * r, middle.y, middle.z + Math.sin(a) * r), colour)
      }
    })
    for (let k = 1; k < rings.length; k++)
      for (let i = 0; i < around; i++) {
        const a = start + (k - 1) * around + i, b = start + (k - 1) * around + ((i + 1) % around)
        this.index.push(a, a + around, b, b, a + around, b + around)
      }
  }
  /** A pointed leaf or petal from `from`, `length` along `out`, folded along its middle. */
  blade(from: Vector3, out: Vector3, up: Vector3, length: number, width: number, droop: number, root: Color, tip: Color, { blunt = 0, rows = 3 } = {}) {
    const side = v(0, 0, 0).crossVectors(up, out).normalize(), start = this.position.length / 3, c = new Color()
    for (let k = 0; k <= rows; k++) {
      const t = k / rows, half = (width / 2) * Math.max(blunt * (t > 0.99 ? 0.5 : 1) * t, Math.sin(Math.PI * Math.min(1, 0.08 + 0.92 * t)) ** 0.8)
      c.copy(root).lerp(tip, t)
      const middle = from.clone().addScaledVector(out, t * length).addScaledVector(up, -droop * t * t * length)
      this.point(middle.clone().addScaledVector(side, -half).addScaledVector(up, half * 0.3), c)
      this.point(middle, c.clone().multiplyScalar(0.86))
      this.point(middle.addScaledVector(side, half).addScaledVector(up, half * 0.3), c)
      if (k) {
        const b = start + k * 3
        this.index.push(b - 3, b, b - 2, b - 2, b, b + 1, b - 2, b + 1, b - 1, b - 1, b + 1, b + 2)
      }
    }
  }
  build() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.color, 3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}

/** A cluster of birch boletes: brown caps, pale scaly stems. About .2 m wide. */
export function mushrooms() {
  const plant = new Plant(), rng = random(4021)
  const caps = [0x7a4424, 0x9a5c30, 0x673a20]
  for (const [i, [x, z, size]] of ([[0, 0, 1], [0.085, 0.045, 0.66], [-0.05, 0.08, 0.46]] as const).entries()) {
    const cap = new Color(caps[i]!), under = new Color(0xb9a77f), stem = new Color(0xc9bfa6), scaly = new Color(0x8b7e69)
    const lean = v((rng() - 0.5) * 0.034, 0, (rng() - 0.5) * 0.034), high = 0.125 * size, r = 0.066 * size
    const at = (t: number) => v(x + lean.x * t * t, high * t - 0.012, z + lean.z * t * t)
    plant.skin([0, 0.18, 0.45, 0.75, 1].map((t, k) => [at(t), r * (0.36 - 0.13 * t + 0.09 * Math.sin(t * 3)), stem.clone().lerp(scaly, k % 2 ? 0.42 : 0.1)] as const), 8)
    // The cap, from the pores under it, round the rim and over the top.
    const top = at(1), wavy = (j: number) => 1 + 0.035 * Math.sin(j * 2.3 + i) + 0.02 * Math.sin(j * 5.1)
    const profile = [[0.22, -0.02, 0], [0.62, -0.1, 0], [0.93, -0.12, 0.25], [1.02, 0, 1], [0.96, 0.21, 1], [0.76, 0.44, 1], [0.44, 0.6, 1], [0.02, 0.67, 1]] as const
    plant.skin(profile.map(([out, up, brown], k) => [
      v(top.x, top.y + up * r * 1.12, top.z), r * out, under.clone().lerp(cap, brown).multiplyScalar(brown === 1 ? 0.82 + 0.09 * (k - 3) : 0.9), wavy,
    ] as const), 14)
  }
  return plant.build()
}

/** Ling, a span and a half high: wiry twigs with leaves like scales, and small
 * bells on all sides of their upper half. */
export function ling() {
  const plant = new Plant(), rng = random(2217), up = v(0, 1, 0)
  const bark = new Color(0x4b3a2c), leafRoot = new Color(0x3c4a2a), leafTip = new Color(0x6d7d45), pale = new Color(0xd0a3c0)
  const bells = [0x9c5b88, 0xb0719c, 0x84496f].map((c) => new Color(c)), twigs = 9
  for (let i = 0; i < twigs; i++) {
    const a = i * 2.4 + rng() * 0.6, reach = 0.05 + 0.15 * Math.sqrt((i + 0.5) / twigs), high = 0.19 + 0.13 * rng()
    const at = (t: number) => v(Math.cos(a) * (0.015 + reach * t ** 1.5), high * t - 0.012, Math.sin(a) * (0.015 + reach * t ** 1.5))
    plant.skin([0, 0.5, 1].map((t) => [at(t), 0.0034 * (1 - 0.6 * t), bark.clone().lerp(leafRoot, t)] as const), 3)
    const outward = (k: number, rise: number) => v(Math.cos(a + k * 2.4), rise, Math.sin(a + k * 2.4)).normalize()
    for (let k = 0; k < 5; k++) plant.blade(at(0.14 + 0.1 * k), outward(k, 0.7), up, 0.026, 0.009, 0.2, leafRoot, leafTip, { rows: 1 })
    for (let k = 0; k < 10; k++) {
      const t = 0.46 + 0.056 * k, size = 0.021 * (1.15 - 0.045 * k) * (0.85 + 0.3 * rng())
      plant.blade(at(t), outward(k, 0.25), up, size, size * 0.95, 0.75, bells[(i + k) % 3]!, pale, { blunt: 1.1, rows: 1 })
    }
  }
  return plant.build()
}

/** Fireweed, knee-high: narrow leaves up the stem, flowers below the buds. */
export function fireweed() {
  const plant = new Plant(), rng = random(911), up = v(0, 1, 0)
  const stem = new Color(0x6d3f35), leafRoot = new Color(0x3f5a2b), leafTip = new Color(0x6f8743), petal = new Color(0xb5477f), pale = new Color(0xd884ad), bud = new Color(0x7e2a52)
  for (const [x, z, height, first] of [[0, 0, 0.62, 0], [0.09, -0.05, 0.47, 1.1]] as const) {
    const bow = v((rng() - 0.5) * 0.09, 0, (rng() - 0.5) * 0.09)
    const at = (t: number) => v(x + bow.x * t * t, height * t - 0.01, z + bow.z * t * t)
    plant.skin([0, 0.35, 0.7, 1].map((t) => [at(t), 0.0055 * (1 - 0.65 * t), stem] as const), 5)
    for (let i = 0; i < 14; i++) {
      const t = 0.1 + 0.037 * i, a = first + i * 2.4, out = v(Math.cos(a), 0.42, Math.sin(a)).normalize()
      plant.blade(at(t), out, up, 0.105 * (1.1 - 0.75 * t) * (0.85 + 0.3 * rng()), 0.017, 0.5, leafRoot, leafTip)
    }
    for (let i = 0; i < 10; i++) {
      const t = 0.62 + 0.028 * i, a = first + 0.8 + i * 2.4, out = v(Math.cos(a), 0.1, Math.sin(a)).normalize(), heart = at(t).addScaledVector(out, 0.034 * (1.2 - 0.6 * (i / 10)))
      plant.blade(at(t), out, up, 0.034, 0.003, 0, stem, stem, { blunt: 1, rows: 1 })
      const size = 0.021 * (1.15 - 0.4 * (i / 10)), side = v(-out.z, 0, out.x), rise = v(0, 0, 0).crossVectors(side, out).normalize()
      for (let k = 0; k < 4; k++) {
        const b = Math.PI / 4 + (k * Math.PI) / 2, along = side.clone().multiplyScalar(Math.cos(b)).addScaledVector(rise, Math.sin(b)).addScaledVector(out, 0.35).normalize()
        plant.blade(heart, along, out, size, size * 0.9, 0.12, petal, pale, { blunt: 1.1, rows: 2 })
      }
    }
    // Closed buds hang at the very top.
    for (let i = 0; i < 8; i++) {
      const t = 0.905 + 0.013 * i, a = first + i * 2.4, out = v(Math.cos(a), 0.15 + 0.15 * i, Math.sin(a)).normalize()
      plant.blade(at(t), out, up, 0.024 * (1.2 - 0.08 * i), 0.0068, 0.5, bud, petal, { blunt: 0.5, rows: 1 })
    }
  }
  return plant.build()
}
