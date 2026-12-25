// The shipped opponents with an axe, played without a browser: the production
// clips, strokes and shield.
import { AnimationMixer, Box3, Group, Vector3 } from 'three'
import { brigands, equip, type Brigand } from '../src/character/brigands.ts'
import type { Manner } from '../src/combat/manners.ts'
import { foeBody, frostfangBoard, type Fighting } from '../src/character/foe-body.ts'
import type { FoeAttack } from '../src/combat/foe-attacks.ts'
import { rigAsset } from './fighter.ts'
import { boardOf, type Held } from './natural.ts'

/** The shipped model without its pictures, which Node cannot decode. */
export const load = (file: string) => rigAsset(file.replace('.glb', ''))

/** Someone armed as the game moves him, a frame at a time. */
export async function opponent(id?: Brigand, manner?: Manner) {
  const { scene, animations } = await load(id ? brigands[id].file : 'npc-frostfang-raider.glb')
  const root = new Group()
  scene.rotation.y = Math.PI
  root.add(scene)
  const { weapon, shield, grip } = id ? equip(scene, id, manner) : { weapon: undefined, shield: undefined }
  const hand = scene.getObjectByName('mixamorigRightHand')!, other = scene.getObjectByName('mixamorigLeftHand')!
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(animations.find((c) => c.name === 'Alert')!).play()
  const body = foeBody(root, scene, weapon, shield, grip)
  const dt = 1 / 60
  // How far up the haft or the blade it is worth being hit by, and its point.
  const reach = manner === 'spear' ? 1.54 : manner === 'knife' ? 0.36 : manner === 'shield' ? 0.86 : 0.6
  // Brand's axe is part of his hand; `span` goes from his fist to its head.
  const point = (y: number, span: number) => (weapon
    ? new Vector3(0, y, 0).applyMatrix4(weapon.matrixWorld)
    : new Vector3(0.483, 0.334, -0.18).multiplyScalar(span).applyMatrix4(hand.matrixWorld))
  let end = 0
  if (weapon) {
    const alone = weapon.clone(true)
    alone.position.set(0, 0, 0)
    alone.quaternion.identity()
    alone.scale.setScalar(1)
    alone.updateMatrixWorld(true)
    end = Math.min(0, new Box3().setFromObject(alone).min.y + 0.03)
  }
  return {
    root, scene,
    step(attack?: FoeAttack, time?: number, count = 1, more: Partial<Fighting> = {}) {
      body.restore()
      mixer.update(dt)
      root.updateMatrixWorld(true)
      body.update(dt, { guard: !attack, attack, time, count, ...more }, () => 0)
      root.updateMatrixWorld(true)
      // The board itself when he shoves with it.
      if (attack === 'shove') {
        const { at, faces } = this.held().shield!
        return [at.toArray(), at.clone().addScaledVector(faces, 0.06).toArray()] as const
      }
      // As swept in sparring-partner.ts.
      return [point(attack === 'jab' || attack === 'jabs' || attack === 'drive' ? 1.2 : 0.16, 0.35).toArray(), point(reach, 1.18).toArray()] as const
    },
    held(): Held {
      const haft = [point(end, 0), point(reach, 1.18)] as const
      if (shield) return { haft, shield: boardOf(shield) }
      if (id) return { haft }
      // The shield is part of Brand's left arm.
      const at = frostfangBoard.at.clone().applyQuaternion(other.getWorldQuaternion(hand.quaternion.clone())).add(other.getWorldPosition(new Vector3()))
      return { haft, shield: { at, faces: frostfangBoard.faces.clone().transformDirection(other.matrixWorld), radius: 0.45 } }
    },
  }
}
