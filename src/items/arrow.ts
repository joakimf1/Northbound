// The traveller's arrows: birch with three grey goose feathers, one of them
// dyed red to nock it by, bound on with red thread, and a nock of horn. Here
// the nock is up at the origin and the shaft goes down from it, as it stands
// in his quiver (src/character/quiver.ts).
import { BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const birch = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
export const goose = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: DoubleSide })
/** Metres from the nock to either end of the feathers. */
const fletched = [0.02, 0.135] as const

const tinted = (g: BufferGeometry, hex: number) => {
  const { r, g: green, b } = new Color(hex), n = g.getAttribute('position').count
  return g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [r, green, b][i % 3]!), 3))
}
/** `long` metres of the wood, with the nock and the thread. */
export function shaft(long: number) {
  const rod = (from: number, to: number, r: number, hex: number, sides = 10) => tinted(new CylinderGeometry(r, r, to - from, sides).translate(0, (from + to) / 2, 0), hex)
  const [end, front] = fletched, horn = 0x3b2a1f, thread = 0x7a221c
  const parts = [rod(-long, -0.012, 0.0035, 0xb98e60), rod(-0.0165, -0.006, 0.0043, horn), rod(-end, -end + 0.0045, 0.0041, thread), rod(-front - 0.011, -front + 0.002, 0.0041, thread)]
  // The string goes in between two horns.
  for (const side of [-1, 1]) parts.push(tinted(new CylinderGeometry(0.0013, 0.0017, 0.0065, 6).translate(side * 0.0027, -0.0032, 0), horn))
  return mergeGeometries(parts)
}

/** Its feathers, cut low in front, slanting off behind and barred across. */
export function feathers() {
  const position: number[] = [], colour: number[] = [], index: number[] = [], rows = 23, cols = 3, [end, front] = fletched
  const pale = new Color(0xcfc7b8), bar = new Color(0x5d5348), red = new Color(0x8f2f24), dark = new Color(0x4f1a15), c = new Color()
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI * 2, first = position.length / 3
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      for (let j = 0; j <= cols; j++) {
        const out = j / cols, tall = 0.0165 * Math.min(1, t * 1.5) ** 0.62 * (1 - 0.1 * t) - (i % 2 && j === cols ? 0.0009 : 0)
        const r = 0.0032 + out * tall, bend = angle + 0.16 * out
        // Barbs lie back from the quill, and so does the cut behind.
        const y = -front + t * (front - end) + out * (0.0055 + 0.006 * t)
        position.push(Math.cos(bend) * r, y, Math.sin(bend) * r)
        const barred = 0.5 + 0.5 * Math.sin((y - r * 1.15) * 470 + k)
        c.copy(k ? pale : red).lerp(k ? bar : dark, 0.75 * Math.max(0, barred - 0.45) / 0.55 + (j ? 0 : 0.35)).multiplyScalar(i % 2 ? 0.94 : 1.04)
        colour.push(c.r, c.g, c.b)
      }
      if (i) for (let j = 0; j < cols; j++) { const p = first + i * (cols + 1) + j; index.push(p - cols - 1, p, p - cols, p - cols, p, p + 1) }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('color', new Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A whole one for the bow and the air: its nock at the origin and the point, `head`, along +Y. */
export function arrow(head?: Object3D) {
  const whole = new Group(), wood = new Mesh(shaft(0.7), birch), vanes = new Mesh(feathers(), goose)
  for (const part of [wood, vanes]) part.rotation.x = Math.PI
  whole.add(wood, vanes)
  if (head) whole.add(head)
  whole.name = 'arrow'
  return whole
}
