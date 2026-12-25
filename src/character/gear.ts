// Visible equipment: shows worn items on a character's sockets and swaps them
// when the equipment changes. Rig-agnostic: sockets come from sockets.ts by
// rig id, and models come from an optional resolver (the asset registry, once
// items have models). Items without a model get a TEMPORARY blockout shape.
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  DoubleSide,
  Euler,
  Matrix4,
  Quaternion,
  type Object3D,
} from 'three'
import type { Equipment } from '../items/equipment.ts'
import type { ItemDefinition, SlotKind } from '../items/definitions.ts'
import { heldProps } from '../items/ravnhavn-set.ts'
import { haftGrip, findBone, grips, holsters, sockets, type Socket } from './sockets.ts'
import { ironHelmet } from '../items/helmet.ts'
import { tuckCloth, tuckHair, type HairShell, type Tube } from './tuck.ts'

const steel = new MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.8, roughness: 0.4 })
const brass = new MeshStandardMaterial({ color: 0x8a6c3a, metalness: 0.35, roughness: 0.5, side: DoubleSide })
const wood = new MeshStandardMaterial({ color: 0x6b4f36, roughness: 0.9 })
const leather = new MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 })
const sheathed = new MeshStandardMaterial({ color: 0x3d2516, roughness: 0.62 })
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

// Reuse fittings across equipment swaps. The scabbard and sling remain
// attached to the body as the weapon itself transfers to the hand.
const collar = new CylinderGeometry(.037,.037,.046,28,1,true)
// Two thin boards under leather, as wide and as thick as the blade needs.
const flat = .42
const sleeve = (from: number, to: number, more = 0) => {
  const wide = (y: number) => .0335 - .0085 * (y - .098) / .82
  const profile = Array.from({ length: 9 }, (_, i) => MathUtils.lerp(from, to, i / 8)).map((y) => new Vector2(wide(y) + more, y))
  // The end is round, the mouth and the edges of the bands turn in.
  if (to > .9) profile.push(...[.35, .7, .95, 1].map((t) => new Vector2((wide(to) + more) * Math.sqrt(1 - t * t), to + .022 * t)))
  else profile.push(new Vector2(wide(to) - .003, to + .0008))
  profile.unshift(new Vector2(wide(from) - .004, from - .0008))
  return new LatheGeometry(profile, 40).scale(flat, 1, 1)
}
const scabbard = sleeve(.098, .905)
const fittings = [sleeve(.096, .136, .0018), sleeve(.196, .216, .0022), sleeve(.838, .907, .0022)]
// Anchor the suspended fittings to the belt or back harness on the same
// bone as the sheath, so they stay taut through a lunge and a torso turn.
const strap = new CylinderGeometry(.018,.017,1,16).scale(1,1,.28)
function suspend(sheath: Group, family:string, holster: Socket) {
  // The sling of a long haft goes in under the cloak.
  if (family === 'spear' || family === 'twoHandedAxe') return
  const inverse = sheath.quaternion.clone().invert()
  for(const sign of [-1,1]) {
    const from = new Vector3(0,family==='sword' && sign>0 ? .19 : .13,0)
    const to = new Vector3(-.12,.19,.025+.075*sign)
    to.sub(new Vector3(...holster.position)).applyQuaternion(inverse)
    const band = new Mesh(strap,leather)
    band.position.lerpVectors(from,to,.5)
    band.scale.y=from.distanceTo(to)
    band.quaternion.setFromUnitVectors(new Vector3(0,1,0),to.sub(from).normalize())
    sheath.add(band)
  }
}
function hanger(family:string) {
  const g = new Group()
  if (family==='sword') {
    g.add(part(new Mesh(scabbard,sheathed),0,0,0))
    for (const fitting of fittings) g.add(part(new Mesh(fitting,brass),0,0,0))
  } else {
    // Nothing is left on the back when a long haft is in the hands.
    if (family==='spear' || family==='twoHandedAxe') return g
    const loop=part(new Mesh(collar,leather),0,.135,0)
    loop.scale.setScalar(.86)
    g.add(loop)
  }
  return g
}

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
const mirrored = ({ position: [x, y, z], rotation: [a, b, c] }: Socket, bone: string): Socket =>
  ({ bone, position: [-x, y, z], rotation: [a, -b, -c] })

const degrees = Math.PI / 180
const held = new Matrix4(),
  unit = new Vector3(1, 1, 1),
  turn = new Quaternion(),
  euler = new Euler()

/** Places `node` on `bone` at `socket`, in metres whatever the bone's scale. */
function mount(node: Object3D, bone: Object3D, socket: Socket) {
  const scale = bone.getWorldScale(new Vector3()).x || 1
  node.scale.setScalar(1 / scale)
  node.position.set(...socket.position).divideScalar(scale)
  node.rotation.set(
    socket.rotation[0] * degrees,
    socket.rotation[1] * degrees,
    socket.rotation[2] * degrees,
  )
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
  stowed: boolean
}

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
  const shown = new Map<
    SlotKind,
    { id: string; node: Object3D; standIn: boolean; other?: Object3D; untuck?: () => void; sheathed?: Sheathed }
  >()
  const scale = new Vector3()

  function clear(slot: SlotKind) {
    const entry = shown.get(slot)
    entry?.node.removeFromParent()
    entry?.other?.removeFromParent()
    entry?.sheathed?.sheath.removeFromParent()
    entry?.untuck?.()
    shown.delete(slot)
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
        const socket = carry ? haftGrip :
          (slot === 'mainHand' ? grips[rigId]?.[family] : undefined) ??
          sockets[rigId]![slot]!
        const bone = bones.get(findBone(socket, names) ?? '')
        if (!bone) continue
        const whole = made ?? blockout(item)
        if (!whole) continue
        const [left, right] = socket.pair ? sides(whole) : []
        const node = left ?? whole
        // Cancel the bone's scale so the item is in metres.
        bone.getWorldScale(scale)
        const dress = (part: Object3D, on: Object3D, at: Socket) => {
          part.name = 'gear:' + item.id
          part.traverse((n) => {
            n.castShadow = true
          })
          mount(part, on, at)
        }
        dress(node, bone, socket)
        const undo: (() => void)[] = []
        const shell = whole.userData.hairShell as HairShell | undefined
        if (shell) undo.push(tuckHair(model, bone.name, shell, scale.x || 1, node))
        const tube = whole.userData.tube as Tube | undefined
        if (tube) undo.push(tuckCloth(model, bone.name, tube, node))
        const far = right && bones.get(findBone({ ...socket, bone: socket.pair! }, names) ?? '')
        if (far) {
          dress(right, far, mirrored(socket, socket.pair!))
          if (tube) undo.push(tuckCloth(model, far.name, tube.map(([y, x, z, w, d]) => [y, -x, z, w, d]), right))
        }
        const untuck = () => undo.forEach((back) => back())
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
          mount(sheath, belt, holster)
          if (carry && !node.userData.sheath && sheath instanceof Group)
            suspend(sheath, family, holster)
          sheathed = {
            sheath,
            seat: (sheath.userData.seat as Object3D | undefined) ?? sheath,
            hand: bone,
            socket,
            stowed: true,
          }
        }
        const entry = { id: item.id, node, standIn: !!item.model && fitted && !made, other: far && right, untuck, sheathed }
        place(entry)
        shown.set(slot, entry)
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
      const s = shown.get(slot)?.sheathed
      if (!s) return false
      s.seat.updateWorldMatrix(true, false)
      const size = s.hand.getWorldScale(scale).x || 1
      turn.setFromEuler(
        euler.set(
          s.socket.rotation[0] * degrees,
          s.socket.rotation[1] * degrees,
          s.socket.rotation[2] * degrees,
        ),
      )
      held
        .compose(
          position.set(...s.socket.position).divideScalar(size),
          turn,
          unit.setScalar(1 / size),
        )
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
