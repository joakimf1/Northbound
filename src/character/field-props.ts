import * as T from 'three'
import type { Gesture } from './field-actions.ts'
import { horn, shank, stewBowl, stockfish, waterskin } from './field-shapes.ts'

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
  horn: [-0.012, 0.0375], skin: [0.036, 0.046], stew: [0, 0.114], fish: [-0.04, 0.0235], meat: [-0.078, 0.0105],
  chisel: [chiselLength - 0.2, 0.0178], angle: [0, 0.0093], dress: [0, 0.0152],
}
function make(kind: Gesture) {
  const g = new T.Group(), [up, radius] = holds[kind] ?? [0, 0.016]
  g.name = 'traveller:' + kind
  g.userData.handle = { at: [0, up, 0], along: [0, 1, 0], radius }
  if (kind === 'horn') horn(g)
  else if (kind === 'skin') waterskin(g)
  else if (kind === 'stew') stewBowl(g)
  else if (kind === 'fish') stockfish(g)
  else if (kind === 'meat') shank(g)
  else if (kind === 'chisel') {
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
