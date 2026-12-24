// An opponent's body in a fight: his guard and his attacks, told like the
// player's (stroke-poses.ts) and laid over his own clips.
import { Quaternion, Vector3, type Object3D } from 'three'
import { foeAttacks, strokeAt, type FoeAttack } from '../combat/foe-attacks.ts'
import { fightBody, itemHold, type Hold, type Shown } from './fight-body.ts'
import { grasp, reseat } from './grasp.ts'
import { reactions, smooth, type Blow } from './reactions.ts'
import { itemBoard, seatShield, type Board } from './shield-grip.ts'
import { driven, inGrip, rests, type Grip, type StrokePose } from './stroke-poses.ts'

/** Brand's axe is part of his hand: along the haft, and its edge. */
const haft = new Vector3(0.483, 0.334, -0.18).normalize()
const edge = new Vector3(-0.268, 0.728, 0.631)
edge.addScaledVector(haft, -edge.dot(haft)).normalize()
export const frostfangHold: Hold = {
  haft, edge, mount: new Quaternion(), fixed: true, palm: new Vector3(0.075, 0.085, -0.02), thumb: new Vector3(1, 0, 0),
}
/** His shield is strapped to the arm. */
export const frostfangBoard = {
  faces: new Vector3(0.518, 0.129, -0.846).normalize(), at: new Vector3(-0.04, -0.062, -0.032), thumb: new Vector3(-0.5, 0, -0.87).normalize(),
} satisfies Board

/** Seconds for one stroke to take over from another, and to let go of it. */
const blend = 0.16, letGo = 0.2
/** Seconds to raise the shield or to bring what he holds across, to draw a spear up, and that a caught blow shows. */
const raise: Readonly<Record<Grip, number>> = { one: 0.14, haft: 0.18, shaft: 0.28 }, port = 0.24, jolts = 0.3

/** What the body is doing. */
export interface Fighting {
  /** Standing or shuffling in guard. */
  guard: boolean
  attack?: FoeAttack
  /** Seconds into the attack. */
  time?: number
  /** Counts the attacks. */
  count?: number
  /** Behind his shield, or his weapon when he has none. */
  blocks?: boolean
  /** Counts the blows caught there, each of which jolts him. */
  jolts?: number
  /** Someone stands inside the point of his spear. */
  crowded?: boolean
  /** The blow he is taking, told anew by its number. */
  blow?: { id: Blow; count: number }
  /** Thrown or yielding: the clips have the body at once. */
  taken?: boolean
  /** 0–1: his legs keep to the clip that carries him along (foe-legs.ts). */
  strides?: number
}

/** How he stands ready, and how he covers himself without a shield, by what he holds. */
const stands: Readonly<Record<Grip, StrokePose>> = { one: 'stand', haft: 'standHaft', shaft: 'standPike' }
/** What a blow he caught does to him, a third of what it would have. */
const hurtBy: Readonly<Record<Grip, StrokePose>> = { one: 'doubled', haft: inGrip('doubled', 'haft'), shaft: inGrip('doubled', 'shaft') }

/** `weapon` and `shield` are models in the hands; Brand and the draug have their own. */
export function foeBody(root: Object3D, model: Object3D, weapon?: Object3D, shield?: Object3D, grip: Grip = 'one') {
  const body = weapon ? fightBody(root, model, itemHold, false, itemBoard) : fightBody(root, model, frostfangHold, true, frostfangBoard)
  const shielded = grip === 'one' && (!!shield || !weapon)
  const carries = shielded ? { cover: 0 } : grip === 'one' ? { freeHand: true } : { both: true }
  const covered = shielded ? 'wall' : grip === 'one' ? 'parry' : 'bar'
  const seat = weapon?.quaternion.clone(), at = weapon?.position.clone(), hands = grasp(model)
  body.takes(weapon, shield)
  let up = 0, breath = Math.random() * 3, covers = 0, ported = 0
  let caught = 0, since = Infinity
  type Layer = Shown['layers'][number]
  /** The attack under way, kept beneath a blow that stops it, and let go of a little at a time when it is over. */
  let stopped: Layer[] = [], over = 0
  const hurt = reactions(grip)
  return {
    /** Before anything else moves the figure. */
    restore() {
      body.restore()
      if (seat) weapon!.quaternion.copy(seat), weapon!.position.copy(at!)
    },
    /** After the clips have posed him and he stands where he should. */
    update(dt: number, { guard, attack, time = 0, count = 0, blocks, jolts: told = caught, crowded, blow, taken, strides = 0 }: Fighting, floor: (x: number, z: number) => number) {
      const strokes = attack && foeAttacks[attack].strokes
      const want = !taken && (guard || strokes || blocks || blow) ? 1 : 0
      up = Math.min(1, Math.max(0, up + (want ? dt / blend : -dt / (taken ? 0.1 : letGo))))
      breath += dt
      const all = smooth(up)
      const layers: Layer[] = [{ id: stands[grip], time: breath, weight: all }]
      ported = Math.min(1, Math.max(0, ported + (crowded && grip === 'shaft' ? dt / port : -dt / port)))
      if (ported) layers.push({ id: 'portPike', time: breath, weight: smooth(ported) * all })
      let step: Shown['step'], pushes = 0, drive = 0
      strokes?.forEach(({ pose, at }, i) => {
        const since = time - at[0]![0]
        if (since < 0 || taken) return
        const id = inGrip(pose, grip), weight = smooth(Math.min(1, since / blend)) * all, moment = strokeAt(time, at)
        layers.push({ id, time: moment, weight })
        step = { id, time: moment, count: count * 4 + i }
        // The shield comes up first and is then driven ahead.
        if (pose === 'shove') {
          pushes = weight * (1 - smooth(Math.min(1, Math.max(0, (moment - 0.62) / 0.3))))
          drive = weight * driven(moment)
        }
      })
      const blows = hurt.update(dt, blow)
      if (strokes) {
        stopped = layers.filter(({ id }) => !rests(id))
        over = 1
      } else if (hurt.begins) layers.push(...stopped)
      else if ((over = Math.max(0, over - dt / letGo)) && !blows.length) {
        layers.push(...stopped.map((it) => ({ ...it, time: (it.time += dt * 0.7), weight: it.weight * smooth(over) })))
      } else stopped = []
      covers = Math.min(1, Math.max(0, covers + (blocks ? dt / raise[grip] : -dt / blend)))
      if (covers) layers.push({ id: covered, time: breath, weight: smooth(covers) * all })
      // He gives a little behind what he caught it on, and comes back.
      since = told === caught ? since + dt : 0
      caught = told
      const u = Math.min(1, since / jolts), jolt = Math.sin(Math.PI * Math.sqrt(u)) * smooth(covers)
      if (jolt > 0.01) layers.push({ id: hurtBy[grip], time: 0.12, weight: 0.34 * jolt * all })
      layers.push(...blows.map((it) => ({ ...it, weight: it.weight * all })))
      const share = body.update(dt, {
        layers, step, strides, ...carries, dazed: hurt.dazed,
        ...(shielded && { cover: Math.max(smooth(covers), pushes) * (1 - hurt.open) - hurt.open, drive: drive - 0.07 * jolt }),
      }, floor)
      if (seat && share) {
        weapon!.quaternion.slerp(body.lies, share)
        reseat(weapon!)
        weapon!.updateMatrixWorld(true)
      }
      if (shield) seatShield(shield, share ? body.boardFaces : itemBoard.faces, share)
      hands.update(dt)
      return share
    },
  }
}
