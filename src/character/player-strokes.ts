// The traveller's strokes (strike.ts) shown by a fighter's body
// (fight-body.ts), with the weapon turned in the fist to match. It comes last,
// over the clips and the carried pose (prop-pose.ts), and is taken off again
// before the next frame.
import { Quaternion, Vector3, type Object3D } from 'three'
import { javelin, twoHands } from '../items/armoury.ts'
import { fightBody, type Shown } from './fight-body.ts'
import type { Floor } from './foot-ik.ts'
import { reseat } from './grasp.ts'
import { inHand } from './prop-pose.ts'
import { reactions, type Blow } from './reactions.ts'
import { seatShield } from './shield-grip.ts'
import type { Strike } from './strike.ts'
import { driven, inGrip, type Grip } from './stroke-poses.ts'

const daneAxe = 'northbound:dane-axe'
/** Metres a weapon is drawn back through the hands at close quarters. */
const drawnBack: Readonly<Record<string, number>> = { 'northbound:spear': 0.68, 'northbound:hunting-spear': 0.61, [javelin]: 0.41, [daneAxe]: 0.3 }

/** How the fighter stands between the strokes. */
export interface Stance {
  /** 0–1: standing still with the weapon out. */
  still: number
  /** The guard, as in guard.ts. */
  guard?: { weight: number; angle: number }
  /** 0–1: the clip of a blow has the body. */
  struck?: number
  /** The blow taken with a weapon out, told anew by its number. */
  blow?: { id: Blow; count: number }
}

/** The layers of a stroke: what is left of the last one, and the new. */
export function strokeLayers(strike: Strike, grip: Grip = 'one'): Shown['layers'] {
  const { form, past } = strike
  const now = strike.bodyWeight
  const last = past?.form.pose
  return [
    ...(last ? [{ id: inGrip(last, grip), time: past!.time, weight: form.pose ? past!.weight : past!.weight * (1 - now) }] : []),
    ...(form.pose && now > 0 ? [{ id: inGrip(form.pose, grip), time: strike.sample, weight: now }] : []),
  ]
}

export function playerStrokes(root: Object3D, model: Object3D) {
  const body = fightBody(root, model)
  const hands = ['Right', 'Left'].map((side) => model.getObjectByName(`mixamorig${side}Hand`)!)
  const seat = new Quaternion(), at = new Vector3()
  let seax: Object3D | undefined
  let breath = 0
  const hurt = reactions()
  return {
    body,
    restore() {
      body.restore()
      // The seax stays in the grip it was drawn with; carried items are laid
      // in the hand anew every frame.
      seax?.quaternion.copy(seat), seax?.position.copy(at)
      seax = undefined
    },
    update(dt: number, strike: Strike, floor: Floor, { still, guard, struck = 0, blow }: Stance = { still: 0 }) {
      const held = inHand(hands[0]!)
      const id = held?.name.slice(5)
      const shield = hands[1]!.children.find((node) => node.visible && node.name === 'gear:northbound:round-shield')
      const both = twoHands(id)
      const grip = !both ? 'one' : id === 'northbound:hunting-spear' ? 'shaft' : 'haft'
      body.takes(held, shield)
      const { form } = strike
      // A recorded stroke has the body to itself.
      const rest = still * (1 - strike.recorded)
      const shoves = strike.id === 'bash' && strike.playing ? strike.bodyWeight : 0
      const covers = Math.max(shoves, rest * (guard?.weight ?? 0))
      breath += dt
      // A blow that got past the shield knocks it down a little.
      const blows = hurt.update(dt, blow, grip)
      // On the move only the upper body takes it, and the legs go on.
      const swings = strike.bodyWeight
      const strides = hurt.share && (1 - still) * (1 - swings) * hurt.share / (1 - (1 - rest) * (1 - swings) * (1 - hurt.share))
      const share = body.update(dt, {
        layers: [
          { id: ({ one: 'stand', haft: 'standHaft', shaft: 'standPike' } as const)[grip], time: breath, weight: rest },
          ...(guard ? [{ id: both ? 'bar' : shield ? 'wall' : 'parry', time: breath, weight: rest * guard.weight } as const] : []),
          ...strokeLayers(strike, grip),
          ...blows,
        ],
        dazed: hurt.dazed, strides,
        step: form.pose && strike.playing ? { id: inGrip(form.pose, grip), time: strike.time, count: strike.count, travel: strike.travel } : undefined,
        both, freeHand: !both, cover: shield && !both ? covers * (1 - 0.65 * hurt.share) : undefined, drive: shoves && shoves * driven(strike.time), dip: strike.dip, give: strike.recoil, yields: struck,
        aside: guard && rest * guard.weight * guard.angle,
      }, (x, z) => floor(x, root.position.y, z))
      if (shield && share && !both) seatShield(shield, body.boardFaces, share)
      if (!held || !id) return
      const back = drawnBack[id]
      if (back && id !== daneAxe) {
        // A spear swung like a staff also strikes with its shaft.
        held.userData.point ??= held.userData.blade
        const swung = strike.playing && !!strike.form.pose && !/thrust|pike|cast/i.test(strike.id)
        held.userData.blade = swung ? [0.35, held.userData.point[1]] : held.userData.point
      }
      if (!share) return
      if (id === 'northbound:seax') {
        seat.copy(held.quaternion), at.copy(held.position)
        seax = held
      }
      held.quaternion.slerp(body.lies, share)
      reseat(held)
      if (back) held.translateY((-back * strike.shortGrip) / held.parent!.getWorldScale(held.scale.clone()).x)
      held.updateMatrixWorld(true)
    },
  }
}
