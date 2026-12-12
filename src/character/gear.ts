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
  Vector2,
  Vector3,
  LatheGeometry,
  DoubleSide,
  type Object3D,
} from 'three'
import type { Equipment } from '../items/equipment.ts'
import type { ItemDefinition, SlotKind } from '../items/definitions.ts'
import { findBone, sockets } from './sockets.ts'
import { tuckHair, type HairShell } from './tuck.ts'

const steel = new MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.8, roughness: 0.4 })
// Matt, light metal: with no environment map a shiny one only reflects the sky.
const iron = new MeshStandardMaterial({ color: 0x6f6b66, metalness: 0.35, roughness: 0.62 })
const brass = new MeshStandardMaterial({ color: 0x9a7b3c, metalness: 0.3, roughness: 0.55, side: DoubleSide })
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

/**
 * Sized to the Meshy traveller's head, measured in the head bone's frame
 * (tools: weights > 0.8 on the Head joint): half-width 9.3 cm, nose tip 6.7 cm
 * in front, skull about 9 cm behind, brow near 15 cm and crown at 22.8 cm.
 * Origin at the head bone; +Y up, +Z forward.
 */
function helmet() {
  const g = new Group()
  const brim = 0.148
  const centre = -0.012
  const profile = [
    [0.1, 0],
    [0.099, 0.02],
    [0.091, 0.05],
    [0.074, 0.075],
    [0.046, 0.092],
    [0.018, 0.099],
    [0, 0.102],
  ].map(([r, y]) => new Vector2(r!, y!))
  // Shorter over the brow, long over the back of the skull and the knot of
  // hair, where it also reaches down toward the nape.
  const shape = (geometry: LatheGeometry) => {
    const at = geometry.attributes.position!
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i)
      const z = at.getZ(i)
      const back = z < 0 ? Math.min(1, -z / 0.1) : 0
      at.setZ(i, z < 0 ? z * 1.22 : z * 0.82)
      at.setY(i, y * 1.2 - 0.025 * back * Math.max(0, 1 - y / 0.06))
    }
    geometry.computeVertexNormals()
    return geometry
  }
  const dome = new Mesh(shape(new LatheGeometry(profile, 24)), iron)
  dome.position.set(0, brim, centre)
  dome.castShadow = true
  g.add(dome)
  // Brass brow band around the rim, shaped like the dome so it follows the
  // lowered back edge instead of disappearing inside it.
  const rim = [new Vector2(0.104, -0.003), new Vector2(0.104, 0.017)]
  const band = new Mesh(shape(new LatheGeometry(rim, 24)), brass)
  band.position.set(0, brim, centre)
  g.add(band)
  // Nose guard from the band down to the bridge of the nose.
  g.add(part(box(0.014, 0.06, 0.01, brass), 0, brim - 0.026, 0.081))
  // Hair above the band is tucked into this shell, a little inside the dome.
  const hair: HairShell = {
    centre: [0, brim, centre],
    radii: { x: 0.088, up: 0.108, front: 0.068, back: 0.108 },
    above: brim + 0.004,
    // The dome's back edge is 2.5 cm lower; tuck down to just above it.
    drop: 0.024,
    dropAt: 0.122,
  }
  g.userData.hairShell = hair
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
  const shown = new Map<
    SlotKind,
    { id: string; node: Object3D; untuck?: () => void }
  >()
  const scale = new Vector3()

  function clear(slot: SlotKind) {
    const entry = shown.get(slot)
    entry?.node.removeFromParent()
    entry?.untuck?.()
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
        const shell = node.userData.hairShell as HairShell | undefined
        const untuck = shell
          ? tuckHair(model, bone.name, shell, scale.x || 1)
          : undefined
        shown.set(slot, { id: item.id, node, untuck })
      }
    },
    /** Slots currently showing something (for tests and tooling). */
    get slots() {
      return [...shown.keys()]
    },
  }
}
