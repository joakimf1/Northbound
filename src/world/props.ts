// TEMPORARY blockout furniture for the residents' posts: a bench and a bait
// bucket (the smith and shipwright work at the forge and boatyard in
// waterfront.ts). Simple primitives sized
// by `furnitureSize` (which also sizes their colliders); replace with Meshy
// props when they exist (docs/ASSET_INTAKE.md).
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Scene,
} from 'three'
import { furniture, furnitureSize, type Furniture } from './roster.ts'

const wood = new MeshStandardMaterial({ color: 0x6b4f36, roughness: 0.9 })
const dark = new MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 })
const iron = new MeshStandardMaterial({
  color: 0x3b3d40,
  roughness: 0.55,
  metalness: 0.7,
})

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material = wood,
) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  return mesh
}

function build(kind: Furniture['kind']) {
  const { w, h, d } = furnitureSize[kind]
  const g = new Group()
  if (kind === 'bench') {
    g.add(box(w, 0.07, d, 0, h - 0.035, 0))
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2])
      g.add(box(0.09, h - 0.07, d * 0.8, x, (h - 0.07) / 2, 0, dark))
  } else {
    const bucket = new Mesh(new CylinderGeometry(w / 2, w * 0.42, h, 12), wood)
    bucket.position.y = h / 2
    g.add(bucket)
    const hoop = new Mesh(new CylinderGeometry(w / 2 + 0.01, w / 2 + 0.01, 0.03, 12), iron)
    hoop.position.y = h * 0.8
    g.add(hoop)
  }
  return g
}

/** Adds every furniture piece; `height` places those on the land. */
export function addProps(scene: Scene, height: (x: number, z: number) => number) {
  const group = new Group()
  group.name = 'ravnhavn:props'
  for (const f of furniture) {
    const prop = build(f.kind)
    prop.name = f.id
    prop.userData.temporary = true
    prop.position.set(f.x, f.y ?? height(f.x, f.z), f.z)
    prop.rotation.y = f.yaw
    prop.traverse((node) => {
      node.castShadow = true
      node.receiveShadow = true
    })
    group.add(prop)
  }
  // Small furniture: drawn in the main view only, not the water reflection.
  group.traverse((part) => part.layers.set(1))
  scene.add(group)
  return group
}
