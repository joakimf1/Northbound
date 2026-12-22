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
/** Seconds for a blow to have the body, and to raise the shield. */
const jolt = 0.09, raise = 0.14
/** The body, the head, or a parry that beats his weapon aside. */
export type Blow = 'doubled' | 'rocked' | 'reeled'
const smooth = (u: number) => u * u * (3 - 2 * u)
const ease = (t: number, from: number, to: number) => smooth(Math.min(1, Math.max(0, (t - from) / (to - from))))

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
  /** The blow he is taking, told anew by its number. */
  blow?: { id: Blow; count: number }
  /** Thrown or yielding: the clips have the body at once. */
  taken?: boolean
}

/** `weapon` and `shield` are models in the hands; Brand and the draug have their own. */
export function foeBody(root: Object3D, model: Object3D, weapon?: Object3D, shield?: Object3D) {
  const body = weapon ? fightBody(root, model, itemHold, false, itemBoard) : fightBody(root, model, frostfangHold, true, frostfangBoard)
  const carries = shield || !weapon ? { cover: 0 } : { freeHand: true }
  const seat = weapon?.quaternion.clone()
  const shielded = 'cover' in carries
  let up = 0, breath = Math.random() * 3, covers = 0
  type Layer = Shown['layers'][number]
  /** The attack under way, kept beneath a blow that stops it. */
  let stopped: Layer[] = []
  let blows: { id: Blow; count: number; time: number; weight: number }[] = []
  return {
    /** Before anything else moves the figure. */
    restore() {
      body.restore()
      if (seat) weapon!.quaternion.copy(seat)
    },
    /** After the clips have posed him and he stands where he should. */
    update(dt: number, { guard, attack, time = 0, count = 0, blocks, blow, taken }: Fighting, floor: (x: number, z: number) => number) {
      const strokes = attack && foeAttacks[attack].strokes
      const want = !taken && (guard || strokes || blocks || blow) ? 1 : 0
      up = Math.min(1, Math.max(0, up + (want ? dt / blend : -dt / (taken ? 0.1 : letGo))))
      breath += dt
      const all = smooth(up)
      const layers: Layer[] = [{ id: 'stand', time: breath, weight: all }]
      let step: Shown['step']
      strokes?.forEach(({ pose, at }, i) => {
        const since = time - at[0]![0]
        if (since < 0 || taken) return
        const u = Math.min(1, since / blend), moment = strokeAt(time, at)
        layers.push({ id: pose, time: moment, weight: smooth(u) * all })
        step = { id: pose, time: moment, count: count * 4 + i }
      })
      if (blow && blow.count !== blows.at(-1)?.count) blows.push({ ...blow, time: 0, weight: 0 })
      for (const it of blows) {
        it.time += dt
        it.weight = blow ? Math.min(1, it.weight + dt / jolt) : it.weight - dt / blend
      }
      // The latest one covers those before it.
      const latest = blows.findLastIndex((it) => it.weight >= 1)
      blows = blows.filter((it, i) => it.weight > 0 && i >= latest)
      if (strokes) stopped = layers.slice(1)
      else if (blows.some((it) => it.weight < 1) && blow) layers.push(...stopped)
      else stopped = []
      covers = Math.min(1, Math.max(0, covers + (blocks ? dt / raise : -dt / blend)))
      if (covers) layers.push({ id: shielded ? 'wall' : 'parry', time: breath, weight: smooth(covers) * all })
      let open = 0, dazed = 0
      for (const { id, time: t, weight } of blows) {
        const w = smooth(Math.max(0, weight))
        layers.push({ id, time: t, weight: w * all })
        open += ((id === 'reeled' ? 1 - ease(t, 0.6, 1.3) : 0) - open) * w
        dazed += ((id === 'rocked' ? 1 - ease(t, 0.2, 0.7) : id === 'reeled' ? 0.35 * (1 - ease(t, 0.3, 0.8)) : 0) - dazed) * w
      }
      const share = body.update(dt, { layers, step, ...carries, ...(shielded && { cover: smooth(covers) * (1 - open) - open }), dazed }, floor)
      if (seat && share) {
        weapon!.quaternion.slerp(body.lies, share)
        weapon!.updateMatrixWorld(true)
      }
      if (shield) seatShield(shield, share ? body.boardFaces : itemBoard.faces, share)
      return share
    },
  }
}
