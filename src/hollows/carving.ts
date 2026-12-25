import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { n } from '../world/cove.ts'
import { projectSides } from '../world/grain.ts'
import { Joinery } from '../world/joinery.ts'
import { villageMaterials } from '../world/village-materials.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

// Rounded, tapered slabs with a dressed oval on the front. Weld the seams
// before displacing the rock so the light rolls across its weathered edges.
export function stele(seed: number) {
  const raw = new T.IcosahedronGeometry(1, 23)
  raw.deleteAttribute('uv')
  raw.deleteAttribute('normal')
  const shape = mergeVertices(raw),
    p = shape.attributes.position!
  const colours: number[] = []
  const at = new T.Vector3(),
    mineral = new T.Color(0x8a8174),
    lichen = new T.Color(0x646543)
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i)
    const k = (at.x ** 4 + at.y ** 4 + at.z ** 4) ** -0.25
    at.multiplyScalar(k)
    const y = at.y
    const vein = n(seed + at.x * 3 + at.z, y * 6 + at.x * 0.92)
    const seam = n(seed + at.x * 8, y * 25 - at.x * 8 + at.z * 5)
    const grain = n(seed + at.x * 17 + at.z * 13, y * 19)
    const wear = 0.081 * vein + 0.023 * seam + 0.017 * grain
    const px = 0.58 * at.x * (1 - y * 0.14 + wear) + 0.043 * Math.sin(seed + y * 3)
    const py = 0.83 * y + 0.145 * at.x * Math.sin(seed) + wear
    const oval = Math.hypot(px / 0.385, (py - 0.13) / 0.49)
    const hewn = at.z > 0 ? T.MathUtils.smoothstep(oval, 1, 1.28) : 1
    const z = 0.328 + 0.003 * grain + (0.438 * at.z + wear - 0.328) * hewn
    p.setXYZ(i, px, py, z)
    const c = mineral.clone().lerp(lichen, T.MathUtils.smoothstep(y + grain * 0.66, 0.38, 0.87))
    c.multiplyScalar(
      (0.83 + 0.31 * vein + 0.17 * grain + 0.3 * seam) * (0.65 + 0.35 * T.MathUtils.smoothstep(y, -0.92, 0.03)),
    )
    if (at.z > 0 && Math.abs(oval - 1) < 0.064) c.multiplyScalar(0.46)
    colours.push(c.r, c.g, c.b)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  shape.computeVertexNormals()
  return projectSides(shape.toNonIndexed(), 1.12)
}

// Twin strands cut into the face, crossing over and under at each turn.
export function braid() {
  const ring = new T.Group()
  const copper = new T.MeshStandardMaterial({ color: 0xb28251, metalness: 0.45, roughness: 0.63 })
  for (const side of [-1, 1]) {
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 144 }, (_, i) => {
        const a = (Math.PI * i) / 72,
          r = 0.858 + side * 0.041 * Math.sin(12 * a)
        return v(0.385 * r * Math.cos(a), 0.49 * r * Math.sin(a), side * 0.006 * Math.cos(12 * a))
      }),
      true,
    )
    ring.add(new T.Mesh(new T.TubeGeometry(curve, 216, 0.009, 8, true), copper))
  }
  return ring
}

export function cofferLid(side: number) {
  const j = new Joinery(side + 415),
    lid = new T.Group()
  const span = 0.78
  const arc = (a: number, lift = 0) =>
    v(0, Math.cos(a) * (0.59 + lift) - 0.41, side * (0.405 + (0.59 + lift) * Math.sin(a)))
  for (let i = 0; i < 10; i++) {
    const a = span * ((i + 0.5) / 5 - 1)
    const center = arc(a)
    j.piece(
      'wood',
      center.clone().setX(-0.75),
      center.clone().setX(0.75),
      v(0, -Math.sin(a), side * Math.cos(a)),
      v(0, Math.cos(a), side * Math.sin(a)),
      [0.045, 0.049],
      j.tone(0x78462a),
      { rough: 0.0025 },
    )
  }
  for (const s of [-1, 1]) {
    // Close the end grain with a curved cheek. Rivets sit proud of the binding.
    for (let i = 0; i < 16; i++) {
      const a = span * ((i + 0.5) / 8 - 1),
        point = arc(a)
      j.board(s * 0.684, point.y * 0.5 - 0.02, point.z, 0.095, point.y + 0.05, 0.061 * Math.cos(a), 0x583524)
      const left = arc(a - span / 16, 0.058).setX(s * 0.47),
        right = arc(a + span / 16, 0.058).setX(s * 0.47)
      j.piece(
        'plain',
        left,
        right,
        v(1, 0, 0),
        v(0, Math.cos(a), side * Math.sin(a)),
        [0.049, 0.012],
        j.tone(0x957044),
      )
      if (i % 3 === 1) {
        const cap = arc(a, 0.081).setX(s * 0.47)
        j.log(arc(a, 0.062).setX(s * 0.47), cap, 0.018, j.tone(0xc99450), { sides: 14, joints: 1, crook: 0 })
      }
    }
  }
  for (const [finish, g] of j.build()) lid.add(new T.Mesh(g, villageMaterials()[finish]))
  return lid
}
