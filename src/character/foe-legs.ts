// The legs of someone who keeps his face, and his weapon, toward the one he
// fights while he moves about: ahead, backward or sideways in the strides of
// a clip that keep pace with the ground, the hips turned a little the way he
// goes. The upper body is told by foe-body.ts. The sideways and backward
// strides are the traveller's own, since everyone on that skeleton can walk
// them; `carried` fits them to another body's height.
import { AnimationMixer, MathUtils, Quaternion, Vector3, VectorKeyframeTrack, type AnimationClip, type Object3D } from 'three'
import { stance } from './fight-body.ts'
import { cycles } from './locomotion.ts'
import { setWorldRotation } from './foot-ik.ts'

export type Gait = 'ahead' | 'run' | 'back' | 'left' | 'right'
/** Their clips. `Stride` is a figure's own walk, where `Walking` has his weapon in it (brigands.ts). */
export const gaitClips: Readonly<Record<Gait, string>> = {
  ahead: 'Stride', run: 'Running', back: 'Walk_Backward_inplace', left: 'Strafe_Left', right: 'Strafe_Right',
}
/** Which way each goes, in radians to the right. */
const ways: Readonly<Record<Gait, number>> = { ahead: 0, run: 0, back: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }
/**
 * Metres a second below which the feet are only set where they are needed,
 * going ahead and to a side (nobody crosses his legs in a fight who does not
 * have to), the same in the middle of a blow, and above which he runs.
 */
const stands = 0.45, shuffles = 1, strikes = 1.7, runs = 2.35
/** Radians the hips turn at most the way he goes. */
const veers = 0.6
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * The strides for going `ahead` and `right` metres a second, and how far the
 * hips turn to the left for them. `was` is kept until another fits better.
 * A blow is struck from planted feet, unless he runs in with it or away.
 */
export function gaitFor(ahead: number, right: number, was?: Gait, striking = false): { gait: Gait; veer: number } | undefined {
  const speed = Math.hypot(ahead, right), way = Math.atan2(right, ahead)
  const least = striking ? strikes : MathUtils.lerp(stands, shuffles, Math.sin(way) ** 2)
  if (speed < (was ? least * 0.7 : least)) return
  let gait: Gait = 'ahead', best = Infinity
  for (const each of ['ahead', 'back', 'left', 'right'] as const) {
    const kept = each === was || (each === 'ahead' && was === 'run') ? 0.16 : 0
    const off = Math.abs(wrap(way - ways[each])) - kept
    if (off < best) [gait, best] = [each, off]
  }
  if (gait === 'ahead' && speed > (was === 'run' ? runs - 0.25 : runs)) gait = 'run'
  return { gait, veer: MathUtils.clamp(-wrap(way - ways[gait]), -veers, veers) }
}

/** The traveller's strides for another figure on his skeleton: the same turns, the hips at its own height. */
export function carried(clips: readonly AnimationClip[], theirs: Object3D, own: Object3D) {
  const hips = (root: Object3D) => root.getObjectByName('mixamorigHips')!.position
  const from = hips(theirs).clone(), to = hips(own).clone(), size = to.y / from.y
  return { size, clips: (['back', 'left', 'right'] as const).flatMap((gait) => {
    const clip = clips.find((c) => c.name === gaitClips[gait])?.clone()
    if (!clip) return []
    clip.tracks = clip.tracks.map((track) => {
      if (track.name !== 'mixamorigHips.position') return track
      const values = Float32Array.from(track.values, (v, i) => {
        const k = 'xyz'[i % 3] as 'x' | 'y' | 'z'
        return to[k] + (v - from[k]) * size
      })
      return new VectorKeyframeTrack(track.name, Array.from(track.times), Array.from(values))
    })
    return [clip]
  }) }
}

/**
 * Metres a second each clip carries a figure at its own pace. `size` is how
 * high its hips are beside the traveller's; `walks` and `runs` are one loop's
 * metres in its own clips.
 */
export function paces(clips: readonly AnimationClip[], size: number, walks: number, runs: number): Partial<Record<Gait, number>> {
  const metres: Record<Gait, number> = { ahead: walks, run: runs, back: cycles.back * size, left: cycles.strafe * size, right: cycles.strafe * size }
  return Object.fromEntries((Object.keys(metres) as Gait[]).flatMap((gait) => {
    const clip = clips.find((c) => c.name === gaitClips[gait])
    return clip ? [[gait, metres[gait] / clip.duration]] : []
  }))
}

/**
 * Seconds into each of the strides where the feet are nearest to where a
 * guard has them, so that he sets off from there without hopping. `model`
 * looks along +z, as the shipped figures do.
 */
export function setsOff(model: Object3D, clips: readonly AnimationClip[]): Partial<Record<Gait, number>> {
  const hips = model.getObjectByName('mixamorigHips')!, feet = ['Left', 'Right'].map((side) => model.getObjectByName(`mixamorig${side}Foot`)!)
  const [[x1, z1], [x2, z2]] = [stance.lead, stance.rear]
  const wanted = [new Vector3(x1, 0, z1), new Vector3(-x2, 0, z2)], at = new Vector3(), from = new Vector3(), own = new Quaternion()
  const mixer = new AnimationMixer(model), steps = 24
  const found = Object.fromEntries((Object.keys(gaitClips) as Gait[]).flatMap((gait) => {
    const clip = clips.find((c) => c.name === gaitClips[gait])
    if (!clip) return []
    const action = mixer.clipAction(clip).play()
    let best = 0, least = Infinity
    for (let i = 0; i < steps; i++) {
      mixer.setTime((clip.duration * i) / steps)
      model.updateMatrixWorld(true)
      hips.getWorldPosition(from)
      model.getWorldQuaternion(own).invert()
      const off = feet.reduce((sum, foot, n) => sum + foot.getWorldPosition(at).sub(from).applyQuaternion(own).setY(0).distanceToSquared(wanted[n]!), 0)
      if (off < least) [best, least] = [action.time, off]
    }
    action.stop()
    return [[gait, best]]
  }))
  mixer.uncacheRoot(model)
  return found
}

/** Follows `root` as it is moved, and tells which clip carries the body there. */
export function foeLegs(root: Object3D, model: Object3D, natural: Readonly<Partial<Record<Gait, number>>>, starts: Readonly<Partial<Record<Gait, number>>> = {}) {
  const hips = model.getObjectByName('mixamorigHips')
  const was = new Vector3(), own = new Quaternion(), turned = new Quaternion(), up = new Vector3(0, 1, 0)
  let ahead = 0, right = 0, gait: Gait | undefined, begun = false, veer = 0, strides = 0, applied = false
  return {
    /** 0–1: the legs are the clip's. */
    get strides() {
      return strides
    },
    /** Which clip, where he sets off in it and how fast it runs, or undefined to stand. Struck, he is stopped in his stride. */
    follow(dt: number, striking = false, struck = false): { clip: string; from: number; rate: number } | undefined {
      if (dt <= 0) return
      const jumped = !begun || was.distanceTo(root.position) > 1
      const x = jumped ? 0 : (root.position.x - was.x) / dt, z = jumped ? 0 : (root.position.z - was.z) / dt
      begun = true
      was.copy(root.position)
      const sin = Math.sin(root.rotation.y), cos = Math.cos(root.rotation.y), k = Math.min(1, dt * 11)
      ahead += (-sin * x - cos * z - ahead) * k
      right += (cos * x - sin * z - right) * k
      const told = struck ? undefined : gaitFor(ahead, right, gait, striking)
      gait = told && natural[told.gait] ? told.gait : undefined
      veer += ((gait ? told!.veer : 0) - veer) * Math.min(1, dt * 9)
      strides = MathUtils.clamp(strides + (gait ? dt : -dt) / 0.2, 0, 1)
      if (!gait) return
      return { clip: gaitClips[gait], from: starts[gait] ?? 0, rate: MathUtils.clamp(Math.hypot(ahead, right) / natural[gait]!, 0.55, 2.4) }
    },
    /** Turns the hips after the clips have posed him; `restore` takes it off again. */
    turn() {
      if (!hips || Math.abs(veer) < 0.001 || !strides) return
      own.copy(hips.quaternion)
      applied = true
      setWorldRotation(hips, turned.setFromAxisAngle(up, veer * strides).multiply(hips.getWorldQuaternion(new Quaternion())))
      hips.updateMatrixWorld(true)
    },
    restore() {
      if (applied) hips!.quaternion.copy(own)
      applied = false
    },
    reset() {
      begun = false
      ahead = right = veer = strides = 0
      gait = undefined
    },
  }
}
