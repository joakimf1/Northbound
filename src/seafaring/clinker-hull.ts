import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { project, surface } from '../world/grain.ts'
import { exposed } from '../world/weather.ts'

const halfLength = 1.75
export const seatHeight = 0.36

export function clinkerHull() {
  const wood = new T.MeshStandardMaterial({
    ...surface('wood'),
    vertexColors: true,
    side: T.DoubleSide,
    roughnessMap: null,
    roughness: 0.85,
  })
  exposed(wood, { absorption: 0.55, wetRoughness: 0.36, poolLight: 0.06 })
  const parts: T.BufferGeometry[] = []
  function plank(geometry: T.BufferGeometry, hex: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv') // Project the assembled hull as one surface.
    if (geometry !== g) geometry.dispose()
    const color = new T.Color(hex)
    const rgb = new Float32Array(g.attributes.position!.count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
  }
  const stations = 24
  const width = (t: number) =>
    0.69 * Math.max(0, 1 - t ** 2) ** 0.67 * (1 + t * 0.065)
  const sheer = (t: number) => 0.38 + 0.23 * t ** 4 - 0.032 * t
  const sole = (t: number) => -0.22 + 0.42 * t ** 4
  // Five overlapping strakes per side. Each has a small proud lower lip.
  const profile = [0, 0.39, 0.66, 0.83, 0.935, 1]
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      const points: number[] = [],
        indices: number[] = []
      for (let i = 0; i <= stations; i++) {
        const t = (2 * i) / stations - 1
        const w = width(t)
        for (const upper of [0, 1]) {
          const step = row + upper
          const lip = row > 0 && !upper ? 0.022 * (w / 0.69) : 0
          points.push(
            side * (w * profile[step]! + lip),
            T.MathUtils.lerp(sole(t), sheer(t), step / 5) - lip,
            t * halfLength,
          )
        }
        if (i) {
          const j = 2 * i
          indices.push(j - 2, j - 1, j, j - 1, j + 1, j)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      g.setIndex(side === 1 ? indices : indices.reverse())
      g.computeVertexNormals()
      plank(g, [0x443027, 0x65412c, 0x815537, 0x75452c, 0x8b633d][row]!)
    }
    const rail = Array.from({ length: stations + 1 }, (_, i) => {
      const t = (2 * i) / stations - 1
      return new T.Vector3(side * width(t), sheer(t), t * halfLength)
    })
    plank(
      new T.TubeGeometry(new T.CatmullRomCurve3(rail), 24, 0.036, 5, false),
      0x503424,
    )
  }
  // Floor, ribs and thwarts.
  for (let i = -2; i <= 2; i++)
    plank(
      new T.BoxGeometry(0.137, 0.045, 2.23 - Math.abs(i) * 0.19).translate(
        i * 0.142,
        0.035,
        0,
      ),
      0x846647,
    )
  for (const z of [-1.04, -0.57, 0.08, 0.57, 1.04]) {
    const t = z / halfLength
    const w = width(t)
    for (const side of [-1, 1]) {
      const path = new T.CatmullRomCurve3([
        new T.Vector3(0, 0.008, z),
        new T.Vector3(side * w * 0.69, 0.12, z),
        new T.Vector3(side * (w - 0.07), sheer(t) - 0.02, z),
      ])
      plank(new T.TubeGeometry(path, 6, 0.027, 5, false), 0x64442d)
    }
  }
  for (const z of [-0.86, -0.21, 0.94])
    plank(
      new T.BoxGeometry(width(z / halfLength) * 1.84, 0.065, 0.28).translate(
        0,
        seatHeight - 0.0325,
        z,
      ),
      0xa07950,
    )
  for (const end of [-1, 1]) {
    plank(
      new T.BoxGeometry(0.075, 0.46, 0.095)
        .rotateX(end * 0.27)
        .translate(0, 0.41, end * 1.7),
      0x4d3322,
    )
  }
  for (const side of [-1, 1])
    plank(
      new T.BoxGeometry(0.081, 0.15, 0.09).translate(side * 0.65, 0.433, 0.26),
      0x4b3528,
    )
  const hull = new T.Mesh(project(mergeGeometries(parts)!, true), wood)
  for (const g of parts) g.dispose()
  hull.castShadow = hull.receiveShadow = true
  return hull
}
