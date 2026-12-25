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
  Euler,
  Matrix4,
  Quaternion,
  type Object3D,
} from 'three'
import type { Equipment } from '../items/equipment.ts'
import type { ItemDefinition, SlotKind } from '../items/definitions.ts'
import { heldProps } from '../items/ravnhavn-set.ts'
import { findBone, grips, holsters, sockets, type Carried, type Holster, type Socket } from './sockets.ts'
import { baldric, lay } from './baldric.ts'
import { against, hanger, suspend, underneath } from './sling.ts'
import { overCloak, underCloak } from './cloth-motion.ts'
import { hipsAndThighs, outside, trunk } from './outside.ts'
import { shieldBar } from '../items/item-models.ts'
import { seatIn } from './grasp.ts'
import { ironHelmet } from '../items/helmet.ts'
import { tuckCloth, tuckHair, type HairShell, type Tube } from './tuck.ts'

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
      g.add(part(box(0.012, 0.8, 0.05), 0, 0.46, 0))
      g.add(part(box(0.03, 0.025, 0.12, leather), 0, 0.06, 0))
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

/** A shield held by its bar, facing −x like the authored one. */
function shield() {
  const g = new Group()
  g.userData.handle = shieldBar
  const disc = new Mesh(new CylinderGeometry(0.4, 0.4, 0.035, 20), paint)
  disc.rotation.z = Math.PI / 2
  disc.position.set(-0.04, 0.12, 0)
  disc.castShadow = true
  const boss = new Mesh(new SphereGeometry(0.07, 10, 8), steel)
  boss.position.set(-0.075, 0.12, 0)
  g.add(disc, boss)
  return g
}

/** A temporary stand-in shape for an item without a model, or undefined. */
export function blockout(item: Readonly<ItemDefinition>): Object3D | undefined {
  const equip = item.equip
  if (!equip) return undefined
  let shape: Object3D | undefined
  if (equip.slot === 'mainHand') shape = weapon(equip.family, !!equip.twoHanded)
  else if (equip.slot === 'offHand') shape = shield()
  else if (equip.slot === 'head') shape = ironHelmet()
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
  const outermost = new Map<SlotKind, number>()
  for (const { position, stack } of equipment.entries()) {
    const [slot, layer] = position.split('/') as [SlotKind, string]
    // The outermost layer wins where several share a slot.
    if (!slots[slot] || +layer < (outermost.get(slot) ?? 0)) continue
    outermost.set(slot, +layer)
    out.set(slot, equipment.registry.get(stack.item))
  }
  return out
}

/** The left and the right one of a model worn in pairs, taken apart. */
function sides(node: Object3D) {
  return (['_left', '_right'] as const).map((end) => {
    const one = node.children.find((child) => child.name.endsWith(end))
    one?.position.set(0, 0, 0)
    return one && new Group().add(one)
  })
}
const mirrored = ({ position, rotation: [a, b, c] }: Socket, bone: string): Socket => ({
  bone,
  position: position === 'fist' ? position : [-position[0], position[1], position[2]],
  rotation: [a, -b, -c],
})

const degrees = Math.PI / 180
const held = new Matrix4(),
  unit = new Vector3(1, 1, 1),
  turn = new Quaternion(),
  euler = new Euler()

/** How `node` is turned on `bone`, and where it is, in the bone's own frame and in metres. */
function lies(node: Object3D, bone: Object3D, { position, rotation }: Socket, at: Vector3, to: Quaternion) {
  const [x, y, z] = rotation
  to.setFromEuler(euler.set(x * degrees, y * degrees, z * degrees))
  if (position === 'fist') seatIn(bone, node, to, at)
  else at.set(...position)
}

/** Places `node` on `bone` at `socket`, in metres whatever the bone's scale. */
export function mount(node: Object3D, bone: Object3D, socket: Socket) {
  const scale = bone.getWorldScale(new Vector3()).x || 1
  lies(node, bone, socket, node.position, turn)
  node.position.divideScalar(scale)
  node.quaternion.copy(turn)
  node.scale.setScalar(1 / scale)
  bone.add(node)
}

/**
 * A worn item that has a sheath (`userData.sheath` on its model, with a
 * `userData.seat`) and a holster on this rig: the sheath stays on the
 * holster and the item moves between the seat and the hand.
 */
interface Sheathed {
  sheath: Object3D
  seat: Object3D
  hand: Object3D
  socket: Socket
  holster: Holster
  belt: Object3D
  /** That it hangs from his belt, and what in. */
  slung: boolean
  straps?: Mesh
  stowed: boolean
}
/** What is on his back in a strap. */
interface Slung { node: Object3D; bone: Object3D; socket: Carried; straps?: Mesh }
interface Shown { standIn: boolean; other?: Object3D; retuck: () => () => void; id: string; node: Object3D; untuck?: () => void; sheathed?: Sheathed; slung?: Slung }
/** How thick a cloak is under what is on his back, in metres. */
const cloth = .014

/**
 * Keeps `model`'s sockets in step with worn equipment. Call `sync` whenever
 * equipment changes.
 */
export function gear(model: Object3D, rigId: string, resolve?: ModelResolver, carryWeapons=false) {
  const bones = new Map<string, Object3D>()
  model.traverse((node) => {
    if ((node as { isBone?: boolean }).isBone) bones.set(node.name, node)
  })
  const names = [...bones.keys()]
  const shown = new Map<SlotKind, Shown>()
  const scale = new Vector3()

  function clear(slot: SlotKind) {
    const entry = shown.get(slot)
    entry?.node.removeFromParent()
    entry?.other?.removeFromParent()
    entry?.sheathed?.sheath.removeFromParent()
    if (entry?.sheathed) {
      unstrap(entry.sheathed)
      underCloak(model, undefined)
    }
    if (entry?.slung) {
      unstrap(entry.slung)
      overCloak(model, undefined)
    }
    entry?.untuck?.()
    shown.delete(slot)
  }

  /** Puts a sheath on its holster, against what he wears. */
  function hang(it: Sheathed) {
    const body = outside(model, it.belt, hipsAndThighs), at = against(it.holster, body)
    mount(it.sheath, it.belt, at)
    unstrap(it)
    if (it.slung) it.straps = suspend(it.holster, at, body)
    underCloak(model, underneath(it.holster, at, body))
  }
  /** Lays what he carries on his back against what he wears, over his cloak. */
  function sling(it: Slung) {
    const body = outside(model, it.bone, trunk), room = model.getObjectByName('traveller:cloak') ? cloth : 0
    const at = lay(it.socket, body, room)
    mount(it.node, it.bone, at)
    unstrap(it)
    let skin: MeshStandardMaterial | undefined
    it.node.traverse((n) => { if (n instanceof Mesh && n.material instanceof MeshStandardMaterial && n.material.map) skin ??= n.material })
    const { strap, held } = baldric(it.socket, at, body, skin ?? leather, !!skin, room)
    it.straps = strap
    overCloak(model, held)
  }
  function unstrap({ straps }: Sheathed | Slung) {
    straps?.removeFromParent()
    straps?.geometry.dispose()
  }

  function place(entry: { node: Object3D; sheathed?: Sheathed }) {
    const s = entry.sheathed
    if (!s) return
    if (s.stowed) {
      entry.node.position.set(0, 0, 0)
      entry.node.quaternion.identity()
      entry.node.scale.setScalar(1)
      s.seat.add(entry.node)
    } else mount(entry.node, s.hand, s.socket)
  }

  return {
    sync(equipment: Equipment) {
      const wanted = visibleGear(equipment, rigId)
      for (const slot of [...shown.keys()])
        if (wanted.get(slot)?.id !== shown.get(slot)!.id) clear(slot)
      for (const [slot, item] of wanted) {
        const old = shown.get(slot)
        if (old && !old.standIn) continue
        // Real models must be fitted to this rig; blockouts fit any.
        const fitted = !item.rigs || item.rigs.includes(rigId)
        const made = item.model && fitted ? resolve?.(item, rigId) : undefined
        // A stand-in goes when the file with the model has come.
        if (old && !made) continue
        if (old) clear(slot)
        const family = item.equip?.family ?? ''
        const carry = carryWeapons && slot==='mainHand' && heldProps.has(item.id)
        const socket = (slot === 'mainHand' ? grips[rigId]?.[family] : undefined) ??
          sockets[rigId]![slot]!
        const bone = bones.get(findBone(socket, names) ?? '')
        if (!bone) continue
        const whole = made ?? blockout(item)
        if (!whole) continue
        const [left, right] = socket.pair ? sides(whole) : []
        const node = left ?? whole
        const dress = (part: Object3D, on: Object3D, at: Socket) => {
          part.name = 'gear:' + item.id
          part.traverse((n) => {
            n.castShadow = true
          })
          mount(part, on, at)
        }
        dress(node, bone, socket)
        const far = right && bones.get(findBone({ ...socket, bone: socket.pair! }, names) ?? '')
        if (far) dress(right, far, mirrored(socket, socket.pair!))
        const retuck = () => {
          const undo: (() => void)[] = []
          const shell = whole.userData.hairShell as HairShell | undefined
          if (shell) undo.push(tuckHair(model, bone.name, shell, bone.getWorldScale(scale).x || 1, node))
          const tube = whole.userData.tube as Tube | undefined
          if (tube) {
            undo.push(tuckCloth(model, bone.name, tube, node))
            if (far) undo.push(tuckCloth(model, far.name, tube.map(([y, x, z, w, d]) => [y, -x, z, w, d]), right))
          }
          return () => undo.forEach((back) => back())
        }
        const untuck = retuck()
        // A sheath goes on its holster; the item starts sheathed.
        const sheath = (node.userData.sheath as Object3D | undefined) ?? (carry ? hanger(family) : undefined)
        if (carry && sheath) sheath.name = 'carry:'+family
        const holster = holsters[rigId]?.[family]
        const belt = holster && bones.get(findBone(holster, names) ?? '')
        let sheathed: Sheathed | undefined
        if (sheath && holster && belt) {
          sheath.traverse((n) => {
            n.castShadow = true
          })
          sheathed = {
            sheath,
            seat: (sheath.userData.seat as Object3D | undefined) ?? sheath,
            hand: bone,
            socket,
            holster,
            belt,
            slung: carry && !node.userData.sheath,
            stowed: true,
          }
          hang(sheathed)
        }
        const slung = 'rings' in socket ? { node, bone, socket: socket as Carried } : undefined
        if (slung) sling(slung)
        const entry: Shown = { slung, retuck, id: item.id, node, standIn: !!item.model && fitted && !made, other: far && right, untuck, sheathed }
        place(entry)
        shown.set(slot, entry)
      }
    },
    /** After he has got other hair or clothes: hair goes in under his helmet, and what he carries at the belt and on his back lies against his clothes. */
    refit() {
      for (const entry of shown.values()) {
        entry.untuck?.()
        entry.untuck = entry.retuck()
        if (entry.sheathed) hang(entry.sheathed)
        if (entry.slung) sling(entry.slung)
      }
    },
    /** The model shown for `slot`, if any (to hide a bow taken in hand). */
    node(slot: SlotKind) {
      return shown.get(slot)?.node
    },
    /** Keep equipment equipped while the traveller's hands are on the oars. */
    showHeld(visible: boolean) {
      for (const slot of ['mainHand', 'offHand'] as const) {
        const entry = shown.get(slot)
        if (entry) entry.node.visible = visible || entry.sheathed?.stowed === true
      }
    },
    /** Whether the item in `slot` can be sheathed on this rig. */
    canSheathe(slot: SlotKind) {
      return !!shown.get(slot)?.sheathed
    },
    /** Moves a sheathable item between its sheath and the hand. */
    stow(slot: SlotKind, stowed: boolean) {
      const entry = shown.get(slot)
      if (!entry?.sheathed || entry.sheathed.stowed === stowed) return
      entry.sheathed.stowed = stowed
      place(entry)
    },
    /**
     * The world pose the hand bone needs so that the held item would lie
     * exactly in its sheath: the target for reaching to draw or sheathe.
     * Returns false when the slot has nothing sheathable.
     */
    gripTarget(slot: SlotKind, position: Vector3, quaternion: Quaternion) {
      const { node, sheathed: s } = shown.get(slot) ?? {}
      if (!node || !s) return false
      s.seat.updateWorldMatrix(true, false)
      const size = s.hand.getWorldScale(scale).x || 1
      lies(node, s.hand, s.socket, position, turn)
      held
        .compose(position.divideScalar(size), turn, unit.setScalar(1 / size))
        .invert()
        .premultiply(s.seat.matrixWorld)
        .decompose(position, quaternion, scale)
      return true
    },
    /**
     * The held blade in `slot` in world space, from where it leaves the grip
     * to its point (`userData.blade` on the model). False when the slot has
     * no blade or it is sheathed.
     */
    bladeSegment(slot: SlotKind, base: Vector3, tip: Vector3) {
      const entry = shown.get(slot)
      const blade = entry?.node.userData.blade as
        | readonly [number, number]
        | undefined
      if (!entry || !blade || entry.sheathed?.stowed) return false
      entry.node.updateWorldMatrix(true, false)
      const offset = entry.node.userData.edgeOffset ?? 0
      base.set(0, blade[0], offset).applyMatrix4(entry.node.matrixWorld)
      tip.set(0, blade[1], offset).applyMatrix4(entry.node.matrixWorld)
      return true
    },
    /** Slots currently showing something (for tests and tooling). */
    get slots() {
      return [...shown.keys()]
    },
  }
}
