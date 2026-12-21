import { BufferGeometry, Float32BufferAttribute, Color } from 'three'
import { random } from './cove.ts'

// Small folded, tapered leaves in loose rosettes. Share one geometry across
// the floor batch. Low stems stay anchored while outer tips bend in gusts.
export function woodSorrel() {
  const rng = random(17319)
  const vertices: number[] = [],
    colours: number[] = [],
    index: number[] = []
  const dark = new Color(0x304223),
    pale = new Color(0x9fa049)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399 + rng() * 0.37,
      c = Math.cos(a),
      s = Math.sin(a)
    const length = 0.085 + rng() * 0.17,
      width = length * (0.13 + rng() * 0.11)
    const lift = 0.048 + rng() * 0.145,
      tone = 0.28 + rng() * 0.46
    const curl = (rng() - 0.5) * 0.085
    for (let row = 0; row <= 6; row++) {
      const t = row / 6
      const spread = width * (0.03 + Math.sin(Math.PI * t) ** 0.67 * (0.52 + 0.8 * t))
      for (let k = -1; k <= 1; k++) {
        const along = t * length,
          across = k * spread + curl * t * t
        const h = lift * (1.92 * t - 1.05 * t * t) + Math.abs(k) * spread * 0.34
        const v = vertices.length / 3
        vertices.push(along * c - across * s, h, along * s + across * c)
        colours.push(
          ...dark
            .clone()
            .lerp(pale, t * tone + (k === 0 ? 0.12 : 0))
            .toArray(),
        )
        if (k > -1 && row) index.push(v - 4, v - 1, v, v - 4, v, v - 3)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3))
  geometry.computeVertexNormals()
  return geometry
}
