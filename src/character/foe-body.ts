// An opponent's body in a fight: his guard and his attacks, told like the
// player's (stroke-poses.ts) and laid over his own clips.
import { Quaternion, Vector3, type Object3D } from 'three'
import { foeAttacks, strokeAt, type FoeAttack } from '../combat/foe-attacks.ts'
import { fightBody, itemHold, type Hold, type Shown } from './fight-body.ts'
import { itemBoard, seatShield, type Board } from './shield-grip.ts'

/** Brand's axe is part of his hand: along the haft, and its edge. */
const haft = new Vector3(0.483, 0.334, -0.18).normalize()
const edge = new Vector3(-0.268, 0.728, 0.631)
edge.addScaledVector(haft, -edge.dot(haft)).normalize()
export const frostfangHold: Hold = {
  haft, edge, mount: new Quaternion(), fixed: true, palm: new Vector3(0.075, 0.085, -0.02), thumb: new Vector3(1, 0, 0),
}
/** His shield is strapped to the arm. */
export const frostfangBoard: Board = {
  faces: new Vector3(0.518, 0.129, -0.846).normalize(), at: new Vector3(-0.04, -0.062, -0.032), thumb: new Vector3(-0.5, 0, -0.87).normalize(),
}

/** Seconds for one stroke to take over from another, and to let go of it. */
const blend = 0.16, letGo = 0.2

/** What the body is doing. */
export interface Fighting {
  /** Standing or shuffling in guard. */
  guard: boolean
  attack?: FoeAttack
  /** Seconds into the attack. */
  time?: number
  /** Counts the attacks. */
  count?: number
  /** Struck, thrown or yielding: the clips have the body at once. */
  taken?: boolean
}

/** `weapon` and `shield` are models in the hands; Brand and the draug have their own. */
export function foeBody(root: Object3D, model: Object3D, weapon?: Object3D, shield?: Object3D) {
  const body = weapon ? fightBody(root, model, itemHold, false, itemBoard) : fightBody(root, model, frostfangHold, true, frostfangBoard)
  const carries = shield || !weapon ? { cover: 0 } : { freeHand: true }
  const seat = weapon?.quaternion.clone()
  let up = 0, breath = Math.random() * 3
  return {
    /** Before anything else moves the figure. */
    restore() {
      body.restore()
      if (seat) weapon!.quaternion.copy(seat)
    },
    /** After the clips have posed him and he stands where he should. */
    update(dt: number, { guard, attack, time = 0, count = 0, taken }: Fighting, floor: (x: number, z: number) => number) {
      const strokes = attack && foeAttacks[attack].strokes
      const want = !taken && (guard || strokes) ? 1 : 0
      up = Math.min(1, Math.max(0, up + (want ? dt / blend : -dt / (taken ? 0.1 : letGo))))
      breath += dt
      const layers: Shown['layers'][number][] = [{ id: 'stand', time: breath, weight: up * up * (3 - 2 * up) }]
      let step: Shown['step']
      strokes?.forEach(({ pose, at }, i) => {
        const since = time - at[0]![0]
        if (since < 0 || taken) return
        const u = Math.min(1, since / blend), moment = strokeAt(time, at)
        layers.push({ id: pose, time: moment, weight: u * u * (3 - 2 * u) * layers[0]!.weight })
        step = { id: pose, time: moment, count: count * 4 + i }
      })
      const share = body.update(dt, { layers, step, ...carries }, floor)
      if (seat && share) {
        weapon!.quaternion.slerp(body.lies, share)
        weapon!.updateMatrixWorld(true)
      }
      if (shield) seatShield(shield, share ? body.boardFaces : itemBoard.faces, share)
      return share
    },
  }
}
