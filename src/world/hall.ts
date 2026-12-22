// Ravnhavn's longhouse in the game: the outside and the room built by the
// carpenter (longhouse.ts, hall-interior.ts), lit by the long hearth.
// Placement and colliders come from hall-layout.ts.
import * as T from 'three'
import { crafted } from './craft.ts'
import { hearthGlow, underRoof } from './firelight.ts'
import { surface } from './grain.ts'
import { hallFurnishings } from './hall-furnishings.ts'
import { hallCoals, hallInterior } from './hall-interior.ts'
import { hall } from './hall-layout.ts'
import { Joinery, type Finish } from './joinery.ts'
import { footbridge, longhouse } from './longhouse.ts'
import { openFires } from './night-lights.ts'
import { regionHeight } from './region.ts'

/** The village's timber, stone and wool under a roof: neither wet nor snowed on. */
function roomMaterials() {
  const make = (options: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ vertexColors: true, ...options })
  return {
    wood: make({ ...surface('wood'), roughness: 1.15 }),
    stone: make({ ...surface('rock'), roughness: 1.2 }),
    sod: make({ ...surface('earth'), roughness: 1.6 }),
    plain: make({ side: T.DoubleSide, roughness: 0.85 }),
    cloth: make({ ...surface('cloth'), side: T.DoubleSide, roughness: 1.5 }),
  } satisfies Record<Finish, T.MeshStandardMaterial>
}

export function longhouseView(scene: T.Scene, clock: T.IUniform<number>) {
  const root = new T.Group()
  root.name = hall.id
  root.position.set(hall.x, hall.floor, hall.z)
  const room = roomMaterials()
  root.add(crafted(815, (j) => longhouse(j, (x, z) => regionHeight(x + hall.x, z + hall.z) - hall.floor), { name: hall.id + '/outside', reach: 34 }))
  scene.add(crafted(816, (j) => footbridge(j, regionHeight), { name: hall.id + '/outside' }))
  const inside = crafted(817, hallInterior, { name: hall.id + '/inside', reach: 12, materials: room, indoors: true })
  root.add(inside)

  const bed = new Joinery(818)
  hallCoals(bed)
  const embers = new T.MeshBasicMaterial({ vertexColors: true })
  const coals = new T.Mesh(bed.build().get('plain')!, embers)
  // Three fires along the bed, clear of the pot's chain.
  const flames = openFires([-1.22, -0.3, 1.1].map((x) => new T.Vector3(x, 0.36, 0)), clock)
  const indoors = new T.Group()
  indoors.add(coals, flames, hallFurnishings(room.plain))
  for (const child of indoors.children) child.layers.set(1)
  underRoof(inside)
  underRoof(indoors)
  root.add(indoors)
  scene.add(root)
  let time = 0
  return {
    root,
    /** Call each frame with the player's position. */
    update(dt: number, x: number, z: number) {
      time += dt
      const flicker =
        0.82 +
        0.1 * Math.sin(time * 7.3) +
        0.06 * Math.sin(time * 13.1 + 1.7) +
        0.04 * Math.sin(time * 23.9)
      indoors.visible = Math.hypot(x - hall.x, z - hall.z) < 40
      hearthGlow.value[0] = 0.8 + 0.24 * flicker
      embers.color.setRGB(2.3 * flicker, 1.6 * flicker, 1.2 * flicker)
    },
  }
}
