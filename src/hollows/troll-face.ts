import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { project, surface } from '../world/grain.ts'

// Sculpt the granite in one continuous surface. Coordinates are metres in
// the chief's rest pose, with the origin on the bridge between the eyes.
export function trollFace() {
  const raw = new T.IcosahedronGeometry(1, 42)
  raw.deleteAttribute('normal')
  raw.deleteAttribute('uv')
  const g = mergeVertices(raw)
  const p = g.attributes.position!
  const colours: number[] = []
  const granite = new T.Color(0x938c7e)
  const bump = (a: number, b: number) => Math.exp(-(a * a + b * b))
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i),
      w = p.getZ(i)
    const grain =
      Math.sin(16 * u + 9 * v) * Math.cos(18 * v + 6 * w) + 0.45 * Math.sin(33 * u - 11 * v + 12 * w)
    const x = 0.17 * u * (1.12 - 0.14 * u * u + 0.06 * v + 0.014 * grain)
    const y = 0.197 * v - 0.011
    const side = Math.abs(x)
    const front = T.MathUtils.smoothstep(w, 0.05, 0.68)
    const brow = bump((side - 0.076) / 0.069, (y - 0.025 - 0.24 * side) / 0.026)
    const socket = bump((side - 0.067) / 0.041, (y - 0.003) / 0.018)
    const cheek = bump((side - 0.103) / 0.047, (y + 0.042) / 0.033)
    const nose = bump((x + 0.005) / 0.034, (y + 0.028) / 0.078) + 0.43 * bump(x / 0.052, (y + 0.068) / 0.024)
    const chin = bump(x / 0.095, (y + 0.149) / 0.046)
    const mouth = bump(x / 0.08, (y + 0.095 + 2.4 * x * x) / 0.007)
    const crease = bump((side - 0.049 + 0.33 * (y + 0.053)) / 0.009, (y + 0.073) / 0.03)
    const fold = Math.sin(299 * y + 3 * Math.cos(25 * x)) * bump(x / 0.102, (y - 0.08) / 0.035)
    const relief =
      0.048 * brow -
      0.022 * socket +
      0.029 * cheek +
      0.072 * nose +
      0.046 * chin -
      0.013 * mouth -
      0.011 * crease +
      0.003 * fold
    const z = 0.024 + 0.165 * w * (1.39 - 0.39 * w * w) + front * relief + 0.002 * grain
    p.setXYZ(i, x, y + 1.77, z)
    const shade =
      (0.88 + 0.09 * grain) * (1 - front * (0.62 * socket + 0.59 * mouth + 0.32 * crease - 0.07 * fold))
    colours.push(granite.r * shade, granite.g * shade, granite.b * shade)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  g.computeVertexNormals()
  const mesh = new T.Mesh(project(g), new T.MeshStandardMaterial({ ...surface('rock'), vertexColors: true }))
  mesh.castShadow = true
  return mesh
}
