import * as T from 'three'
import type { Gesture } from './field-actions.ts'

const brass = new T.MeshStandardMaterial({
  color: 0xc49852,
  metalness: 0.52,
  roughness: 0.39,
})
const wood = new T.MeshStandardMaterial({ color: 0x805034, roughness: 0.82 })
const leather = new T.MeshStandardMaterial({ color: 0x603522, roughness: 0.9 })
const steel = new T.MeshStandardMaterial({
  color: 0xa0aaae,
  metalness: 0.67,
  roughness: 0.3,
})
function part(
  g: T.Group,
  geometry: T.BufferGeometry,
  material: T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new T.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  g.add(mesh)
  return mesh
}
function rim(g: T.Group, y: number, r: number, w = 0.004) {
  part(g, new T.TorusGeometry(r, w, 8, 32).rotateX(Math.PI / 2), brass, 0, y)
}
function lathe(g: T.Group, profile: number[][], material: T.Material) {
  part(
    g,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      32,
    ),
    material,
  )
}
function make(kind: Gesture) {
  const g = new T.Group()
  g.name = 'traveller:' + kind
  if (kind === 'horn') {
    const path = new T.CatmullRomCurve3([
      new T.Vector3(0, -0.17, 0.095),
      new T.Vector3(0, -0.1, 0.023),
      new T.Vector3(),
      new T.Vector3(0, 0.108, 0),
    ])
    const horn = new T.TubeGeometry(path, 22, 1, 20, false)
    const a = horn.attributes.position!
    for (let i = 0; i < a.count; i++) {
      const t = Math.floor(i / 21) / 22
      const p = path.getPointAt(t)
      const v = new T.Vector3()
        .fromBufferAttribute(a, i)
        .sub(p)
        .multiplyScalar(0.006 + 0.047 * t)
        .add(p)
      a.setXYZ(i, v.x, v.y, v.z)
    }
    horn.computeVertexNormals()
    part(
      g,
      horn,
      new T.MeshStandardMaterial({
        color: 0x997653,
        roughness: 0.42,
        side: T.DoubleSide,
      }),
    )
    rim(g, 0.107, 0.053)
    rim(g, 0.091, 0.05, 0.002)
    rim(g, 0.014, 0.039, 0.003)
    part(
      g,
      new T.CircleGeometry(0.048, 32).rotateX(-Math.PI / 2),
      leather,
      0,
      0.098,
    )
  } else if (kind === 'skin') {
    lathe(
      g,
      [
        [0, -0.15],
        [0.064, -0.134],
        [0.087, -0.075],
        [0.083, 0.001],
        [0.03, 0.072],
        [0.016, 0.092],
        [0.016, 0.133],
        [0, 0.133],
      ],
      leather,
    )
    g.children[0]!.scale.z = 0.66
    part(g, new T.CylinderGeometry(0.021, 0.021, 0.054, 20), wood, 0, 0.112)
    rim(g, 0.136, 0.021)
    rim(g, 0.093, 0.022)
    for (const s of [-1, 1])
      part(
        g,
        new T.TorusGeometry(0.024, 0.005, 8, 24),
        leather,
        0.056 * s,
        0.035,
      )
  } else if (kind === 'stew') {
    lathe(
      g,
      [
        [0, -0.045],
        [0.072, -0.043],
        [0.107, -0.012],
        [0.122, 0.052],
        [0.113, 0.052],
        [0.108, 0.025],
        [0, 0.02],
      ],
      wood,
    )
    part(
      g,
      new T.CircleGeometry(0.11, 32).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0xb77b3f }),
      0,
      0.033,
    )
    rim(g, 0.034, 0.117, 0.002)
    for (let i = 0; i < 15; i++)
      part(
        g,
        new T.SphereGeometry(0.009, 9, 6),
        i % 2 ? wood : brass,
        0.08 * Math.sin(i * 2),
        0.033,
        0.052 * Math.cos(i * 5),
      )
  } else if (kind === 'fish' || kind === 'meat') {
    const fish = kind === 'fish'
    const food = new T.SphereGeometry(1, 22, 14)
    const a = food.attributes.position!
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i),
        k = 1 + 0.075 * Math.sin(y * 21 + a.getX(i) * 4)
      a.setXYZ(
        i,
        a.getX(i) * 0.04 * k * (fish ? 1 + 0.55 * y : 1),
        y * (fish ? 0.118 : 0.071),
        a.getZ(i) * 0.023 * k,
      )
    }
    food.computeVertexNormals()
    part(
      g,
      food,
      new T.MeshStandardMaterial({
        color: fish ? 0xb39a73 : 0x763c27,
        roughness: 0.83,
      }),
    )
    if (fish)
      part(
        g,
        new T.ConeGeometry(0.035, 0.054, 14).scale(1, 1, 0.19),
        wood,
        0,
        -0.117,
      )
  } else if (kind === 'dress') {
    part(g, new T.CylinderGeometry(0.016, 0.014, 0.132, 16), wood)
    for (const y of [-0.062, 0.063]) rim(g, y, 0.016)
    const edge = new T.Shape()
    edge.moveTo(-0.016, 0.065)
    edge.lineTo(-0.016, 0.232)
    edge.quadraticCurveTo(0.024, 0.205, 0.018, 0.066)
    part(
      g,
      new T.ExtrudeGeometry(edge, {
        depth: 0.003,
        bevelSize: 0.001,
        bevelThickness: 0.001,
      }),
      steel,
    )
  }
  return g
}
export function fieldProps(parent: T.Object3D) {
  const objects = new Map<Gesture, T.Group>()
  let shown: T.Group | undefined
  return (kind?: Gesture) => {
    if (shown) shown.visible = false
    if (!kind) return
    shown = objects.get(kind)
    if (!shown) {
      shown = make(kind)
      objects.set(kind, shown)
      parent.add(shown)
    }
    shown.visible = true
    return shown
  }
}
