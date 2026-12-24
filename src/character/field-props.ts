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
const ash = new T.MeshStandardMaterial({ color: 0x75624a, roughness: 0.82 })
const forged = new T.MeshStandardMaterial({ color: 0x5b5f63, metalness: 0.6, roughness: 0.46 })
const twine = new T.MeshStandardMaterial({ color: 0xb9ab8c, roughness: 0.95 })

/** The chisel's length, from its edge to the top of the pole. */
export const chiselLength = 1.62
/** The ice chisel with its edge at the origin, pointing up along +Y. */
export function chisel(g: T.Group) {
  // The blade: a socket that flattens and spreads into a broad edge.
  const blade = new T.CylinderGeometry(0.021, 0.021, 0.34, 28, 24)
  const a = blade.attributes.position!
  for (let i = 0; i < a.count; i++) {
    const t = Math.min(1, Math.max(0, (0.05 - a.getY(i)) / 0.22)), k = t * t * (3 - 2 * t)
    const across = a.getX(i), through = a.getZ(i)
    // Round at the socket, square-shouldered at the edge.
    const square = Math.sign(across) * Math.min(0.021, Math.abs(across) * (1 + 0.5 * k))
    a.setX(i, square * (1 + 0.62 * k))
    a.setZ(i, through * (1 - 0.94 * k))
  }
  blade.computeVertexNormals()
  part(g, blade, forged, 0, 0.17)
  part(g, new T.TorusGeometry(0.0205, 0.0036, 10, 28).rotateX(Math.PI / 2), forged, 0, 0.325)
  // The pole swells a little where hands have not worn it.
  const pole = new T.CylinderGeometry(0.0165, 0.0185, chiselLength - 0.31, 22, 40)
  const b = pole.attributes.position!
  for (let i = 0; i < b.count; i++) {
    const y = b.getY(i), wear = 1 + 0.035 * Math.sin(y * 7.3 + 0.6) + 0.018 * Math.sin(y * 23)
    b.setXYZ(i, b.getX(i) * wear + 0.004 * Math.sin(y * 3.1), y, b.getZ(i) * wear + 0.003 * Math.cos(y * 2.3))
  }
  pole.computeVertexNormals()
  part(g, pole, ash, 0, 0.31 + (chiselLength - 0.31) / 2)
  part(g, new T.SphereGeometry(0.0175, 20, 12), ash, 0, chiselLength)
  part(g, new T.TorusGeometry(0.05, 0.0034, 8, 32).scale(0.55, 1, 1), leather, 0.024, chiselLength - 0.13)
}
/** A hand-long stick that thins toward a notched tip. */
function stick() {
  const g = new T.CylinderGeometry(0.0045, 0.0105, 0.42, 16, 28)
  const a = g.attributes.position!
  for (let i = 0; i < a.count; i++) {
    const y = a.getY(i)
    a.setX(i, a.getX(i) * (1 + 0.09 * Math.sin(y * 61)) + 0.004 * Math.sin(y * 9))
  }
  g.computeVertexNormals()
  return g.translate(0, 0.13, 0)
}
/** The rod's tip, in the prop's own frame. */
export const rodTip = 0.34
/** Where each of them is held, up along +Y from its origin, and half its thickness there. */
const holds: Partial<Record<Gesture, readonly [up: number, radius: number]>> = {
  horn: [-0.012, 0.0345], skin: [0.045, 0.043], stew: [0, 0.112], fish: [-0.034, 0.027], meat: [-0.034, 0.028],
  chisel: [chiselLength - 0.2, 0.0178], angle: [0, 0.0093], dress: [0, 0.0152],
}
function make(kind: Gesture) {
  const g = new T.Group(), [up, radius] = holds[kind] ?? [0, 0.016]
  g.name = 'traveller:' + kind
  g.userData.handle = { at: [0, up, 0], along: [0, 1, 0], radius }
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
  } else if (kind === 'chisel') {
    // Ottar's ice chisel, its edge at the origin: an ash pole in an iron
    // socket, a wrist loop at the top.
    chisel(g)
  } else if (kind === 'angle') {
    // A short stick with a notch, the line wound on it; the line itself is a
    // child that field-pose.ts stretches to the hole.
    part(g, stick(), wood)
    for (let i = 0; i < 9; i++)
      part(g, new T.TorusGeometry(0.0125, 0.0017, 6, 20).rotateX(Math.PI / 2 + 0.22 * (i % 2 ? 1 : -1)), twine, 0, 0.05 + i * 0.0045)
    const drop = part(g, new T.CylinderGeometry(0.0011, 0.0011, 1, 6).translate(0, 0.5, 0), twine)
    drop.name = 'line'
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
