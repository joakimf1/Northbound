// The outlaw on the holding lane and the raiders on the fjord roads: who they
// are, which body they have and what they hold. The bodies are unarmed Meshy
// Community figures on the traveller's skeleton (tools/figures.json), so the
// weapons are the game's own item models. Brand keeps his own model with the
// axe and shield built in (sparring-partner.ts).
import { Group, MathUtils, Matrix4, Quaternion, Vector3, type AnimationClip, type Object3D } from 'three'
import type { Manner } from '../combat/manners.ts'
import { twoHands } from '../items/armoury.ts'
import { itemModel } from '../items/item-models.ts'
import { registry } from '../items/kit.ts'
import { figure } from './figure-models.ts'
import { cast, figures, type Person as Anyone } from './figures.ts'
import { residentGrip } from './resident-grip.ts'
import { findBone, haftGrip, type Socket } from './sockets.ts'
import type { Grip } from './stroke-poses.ts'

export const brigands = {
  outlaw: { ...figures.outlaw, weapon: 'northbound:hand-axe', shield: true },
  'raider-chief': { ...figures['raider-chief'], weapon: 'northbound:broad-axe', shield: false },
  'raider-hooded': { ...figures['raider-hooded'], weapon: 'northbound:bearded-axe', shield: false },
  'raider-masked': { ...figures['raider-masked'], weapon: 'northbound:hand-axe', shield: false },
} as const
export type Brigand = keyof typeof brigands
/** A brigand in one of their outfits (outfits.ts), such as `raider-hooded/exile`. */
export type Person = Extract<Anyone, `${Brigand}/${string}`>

/**
 * What someone carries who fights in another way (src/combat/manners.ts). An
 * axe raider has the axe of his figure. A shield is for whoever has a hand
 * free, so nobody carries one beside a weapon for two hands.
 */
const kits: Readonly<Record<Exclude<Manner, 'axe'>, { weapon: string; shield: boolean }>> = {
  spear: { weapon: 'northbound:hunting-spear', shield: false },
  shield: { weapon: 'northbound:sword', shield: true },
  knife: { weapon: 'northbound:seax', shield: false },
}
export const kitOf = (id: Brigand, manner: Manner = 'axe') => (manner === 'axe' ? brigands[id] : kits[manner])

// The bar in the closed fist, the board clear of the knuckles and sleeve. The
// clips set the wrist for this (tools/assemble-figure.mjs).
const shieldGrip: Socket = { bone: 'LeftHand$', position: [0, -0.018, -0.0585], rotation: [0, 90, 0] }

/** Puts an item model in a socket at its true size, whatever the bone's scale. */
export function hold(root: Object3D, item: string, socket: Socket) {
  const names: string[] = []
  root.traverse((node) => void names.push(node.name))
  const bone = root.getObjectByName(findBone(socket, names) ?? '')
  // Blows are judged by where this is, so it is there even without its file.
  const model = itemModel(registry.get(item)) ?? new Group()
  if (!bone) return
  root.updateWorldMatrix(true, true)
  const size = bone.getWorldScale(model.scale.clone()).x || 1
  model.position.set(...socket.position).divideScalar(size)
  const [x, y, z] = socket.rotation.map(MathUtils.degToRad) as [number, number, number]
  model.rotation.set(x, y, z)
  model.scale.divideScalar(size)
  bone.add(model)
  return model
}

/** A loaded body. The weapon and shield are there when they are models of their own. */
export interface Fighter {
  root: Object3D
  clips: AnimationClip[]
  weapon?: Object3D
  shield?: Object3D
  grip?: Grip
}

/** Their own clips for what the fights call by the names of Brand's, and their walk without a weapon in it (foe-legs.ts). */
const armedClips: Readonly<Record<string, string>> = { Walking: 'Armed_Walk', Stride: 'Walking' }

/** One person, armed, with the fingers closed round what they carry. */
export async function brigand(person: Person, manner?: Manner): Promise<Fighter> {
  const { root, clips } = await figure(person)
  const own = Object.entries(armedClips).flatMap(([name, own]) => {
    const clip = clips.find((c) => c.name === own)?.clone()
    if (clip) clip.name = name
    return clip ? [clip] : []
  })
  return { ...equip(root, cast(person).id as Brigand, manner), root, clips: [...clips.filter((c) => !(c.name in armedClips)), ...own] }
}

export function equip(root: Object3D, id: Brigand, manner?: Manner): Omit<Fighter, 'root' | 'clips'> {
  const { weapon, shield } = kitOf(id, manner)
  const both = twoHands(weapon)
  root.updateWorldMatrix(true, true)
  residentGrip(root, shield || both)
  return {
    weapon: hold(root, weapon, haftGrip),
    shield: shield ? hold(root, 'northbound:round-shield', shieldGrip) : undefined,
    grip: !both ? 'one' : weapon === 'northbound:hunting-spear' ? 'shaft' : 'haft',
  }
}

/** Lets go of `weapon` when he yields: it falls beside him in `root` and lies flat. */
export function letGo(weapon: Object3D, root: Object3D) {
  const from = new Vector3(), rest = new Vector3(0.5, 0.03, -0.3), size = new Vector3()
  const spin = new Quaternion()
  // On its side, the haft pointing away from him.
  const flat = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0.6, 0, -0.8), new Vector3(-0.8, 0, -0.6)))
  let loose: Object3D | undefined
  let time = 0
  return (yielded: boolean, dt: number) => {
    if (!yielded) {
      if (loose) loose.removeFromParent()
      loose = undefined
      weapon.visible = true
      time = 0
      return
    }
    time += dt
    if (time < 0.3) return
    if (!loose) {
      loose = weapon.clone()
      root.updateWorldMatrix(true, true)
      new Matrix4().copy(root.matrixWorld).invert().multiply(weapon.matrixWorld).decompose(from, spin, size)
      loose.scale.copy(size)
      root.add(loose)
      weapon.visible = false
    }
    const fall = Math.min(1, (time - 0.3) / 0.45)
    loose.position.lerpVectors(from, rest, fall).setY(from.y + (rest.y - from.y) * fall * fall)
    loose.quaternion.slerpQuaternions(spin, flat, Math.min(1, fall * 1.15))
  }
}
