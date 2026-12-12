// Visible equipment: shows worn items on a character's sockets and swaps them
// when the equipment changes. Rig-agnostic: sockets come from sockets.ts by
// rig id, and models come from an optional resolver (the asset registry, once
// items have models). Items without a model get a TEMPORARY blockout shape.
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type Object3D,
} from 'three'
import type { Equipment } from '../items/equipment.ts'
import type { ItemDefinition, SlotKind } from '../items/definitions.ts'
import { findBone, sockets } from './sockets.ts'

const steel = new MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.8, roughness: 0.4 })
const wood = new MeshStandardMaterial({ color: 0x6b4f36, roughness: 0.9 })
const leather = new MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 })
const paint = new MeshStandardMaterial({ color: 0x8c2f2a, roughness: 0.8 })

function part(mesh: Mesh, x: number, y: number, z: number) {
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  return mesh
}
const box = (w: number, h: number, d: number, m = steel) =>
  new Mesh(new BoxGeometry(w, h, d), m)
const rod = (r: number, h: number, m = wood) =>
  new Mesh(new CylinderGeometry(r, r, h, 8), m)

/** A held weapon: grip at the origin, long axis along +Y. */
function weapon(family: string | undefined, twoHanded: boolean) {
  const g = new Group()
  switch (family) {
    case 'sword':
      g.add(part(box(0.05, 0.8, 0.012), 0, 0.46, 0))
      g.add(part(box(0.2, 0.025, 0.03, leather), 0, 0.06, 0))
      g.add(part(rod(0.016, 0.14, leather), 0, 0, 0))
      break
    case 'seax':
      g.add(part(box(0.04, 0.3, 0.01), 0, 0.2, 0))
      g.add(part(rod(0.016, 0.12, leather), 0, 0, 0))
      break
    case 'axe':
      g.add(part(rod(0.018, 0.55), 0, 0.2, 0))
      g.add(part(box(0.14, 0.14, 0.02), 0.06, 0.45, 0))
      break
    case 'twoHandedAxe':
      g.add(part(rod(0.02, 1.0), 0, 0.35, 0))
      g.add(part(box(0.22, 0.2, 0.025), 0.1, 0.8, 0))
      break
    case 'spear':
      g.add(part(rod(0.016, 1.7), 0, 0.5, 0))
      g.add(part(box(0.05, 0.22, 0.01), 0, 1.45, 0))
      break
    default:
      g.add(part(rod(0.02, twoHanded ? 1 : 0.5), 0, 0.2, 0))
  }
  return g
}

/** A shield held on the forearm: face outward along the hand's +X. */
function shield() {
  const g = new Group()
  const disc = new Mesh(new CylinderGeometry(0.4, 0.4, 0.035, 20), paint)
  disc.rotation.z = Math.PI / 2
  disc.position.set(0.04, 0.12, 0)
  disc.castShadow = true
  const boss = new Mesh(new SphereGeometry(0.07, 10, 8), steel)
  boss.position.set(0.075, 0.12, 0)
  g.add(disc, boss)
  return g
}

function helmet() {
  const g = new Group()
  // Covers the crown, the sides and the back of the head (hair and braid).
  const cap = new Mesh(
    new SphereGeometry(0.17, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.66),
    steel,
  )
  cap.scale.set(1, 1.05, 1.1)
  cap.position.set(0, 0.035, -0.01)
  cap.castShadow = true
  g.add(cap)
  // A brow band and a nose guard.
  const band = new Mesh(new CylinderGeometry(0.172, 0.172, 0.03, 16, 1, true), steel)
  band.position.set(0, 0.0, -0.005)
  g.add(band)
  g.add(part(box(0.02, 0.1, 0.02), 0, -0.03, 0.17))
  return g
}

/** A temporary stand-in shape for an item without a model, or undefined. */
export function blockout(item: Readonly<ItemDefinition>): Object3D | undefined {
  const equip = item.equip
  if (!equip) return undefined
  let shape: Object3D | undefined
  if (equip.slot === 'mainHand') shape = weapon(equip.family, !!equip.twoHanded)
  else if (equip.slot === 'offHand') shape = shield()
  else if (equip.slot === 'head') shape = helmet()
  if (shape) shape.userData.temporary = true
  return shape
}

export type ModelResolver = (
  item: Readonly<ItemDefinition>,
  rigId: string,
) => Object3D | undefined

/** What to show for equipment on a rig: slot → item definition. */
export function visibleGear(equipment: Equipment, rigId: string) {
  const out = new Map<SlotKind, Readonly<ItemDefinition>>()
  const slots = sockets[rigId]
  if (!slots) return out
  for (const { position, stack } of equipment.entries()) {
    const slot = position.split('/')[0] as SlotKind
    // The outermost layer wins where several share a slot.
    if (slots[slot] && !out.has(slot)) out.set(slot, equipment.registry.get(stack.item))
  }
  return out
}

/**
 * Keeps `model`'s sockets in step with worn equipment. Call `sync` whenever
 * equipment changes.
 */
export function gear(model: Object3D, rigId: string, resolve?: ModelResolver) {
  const bones = new Map<string, Object3D>()
  model.traverse((node) => {
    if ((node as { isBone?: boolean }).isBone) bones.set(node.name, node)
  })
  const names = [...bones.keys()]
  const shown = new Map<SlotKind, { id: string; node: Object3D }>()
  const scale = new Vector3()

  function clear(slot: SlotKind) {
    shown.get(slot)?.node.removeFromParent()
    shown.delete(slot)
  }

  return {
    sync(equipment: Equipment) {
      const wanted = visibleGear(equipment, rigId)
      for (const slot of [...shown.keys()])
        if (wanted.get(slot)?.id !== shown.get(slot)!.id) clear(slot)
      for (const [slot, item] of wanted) {
        if (shown.has(slot)) continue
        const socket = sockets[rigId]![slot]!
        const bone = bones.get(findBone(socket, names) ?? '')
        if (!bone) continue
        // Real models must be fitted to this rig; blockouts fit any.
        const fitted = !item.rigs || item.rigs.includes(rigId)
        const node = (item.model && fitted ? resolve?.(item, rigId) : undefined) ?? blockout(item)
        if (!node) continue
        // Cancel the bone's scale so the item is in metres.
        bone.getWorldScale(scale)
        node.scale.setScalar(1 / (scale.x || 1))
        node.position.set(...socket.position).divideScalar(scale.x || 1)
        node.rotation.set(
          (socket.rotation[0] * Math.PI) / 180,
          (socket.rotation[1] * Math.PI) / 180,
          (socket.rotation[2] * Math.PI) / 180,
        )
        node.name = 'gear:' + item.id
        node.traverse((n) => {
          n.castShadow = true
        })
        bone.add(node)
        shown.set(slot, { id: item.id, node })
      }
    },
    /** Slots currently showing something (for tests and tooling). */
    get slots() {
      return [...shown.keys()]
    },
  }
}
