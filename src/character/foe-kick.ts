// The kick of an opponent who has one, cut from the clip in his own file and
// kept on the spot: his mind does the walking (src/combat/sparring.ts). Every
// blow of a weapon is told in stroke-poses.ts instead.
import { AnimationClip, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { foeAttacks, kickCut, strokeAt } from '../combat/foe-attacks.ts'

const name = foeAttacks.kick.clip!

/** 0 in the kick, 1 back in guard. */
function backInGuard(t: number) {
  const [from, to] = kickCut.back
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

/** `clips`, and the kick when its owner has the clip it is made of. */
export function withKick(clips: AnimationClip[]) {
  const source = clips.find((c) => c.name === kickCut.source)
  if (!source) return clips
  const rest = clips.find((c) => c.name === 'Alert') ?? source
  const { length } = foeAttacks.kick
  const frames = Math.round(length * 30) + 1
  const at = Array.from({ length: frames }, (_, k) => (k / (frames - 1)) * length)
  const a = new Quaternion(), b = new Quaternion()
  const reader = (track: AnimationClip['tracks'][number]) =>
    (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant()
  const tracks = source.tracks.flatMap((track) => {
    const turning = track instanceof QuaternionKeyframeTrack
    // Only the hips travel; the other joints keep their distances.
    if (!turning && !/Hips\.position$/.test(track.name)) return []
    const read = reader(track)
    const guard = Array.from(reader(rest.tracks.find((t) => t.name === track.name) ?? track).evaluate(0))
    const start = Array.from(read.evaluate(strokeAt(0, kickCut.stroke)))
    const values: number[] = []
    for (const t of at) {
      const now = Array.from(read.evaluate(strokeAt(t, kickCut.stroke)))
      const w = backInGuard(t)
      if (turning) values.push(...a.fromArray(now).slerp(b.fromArray(guard), w).toArray())
      else values.push(...now.map((v, j) => (j === 1 ? v + (guard[j]! - v) * w : (v - start[j]!) * kickCut.travel * (1 - w))))
    }
    return [turning ? new QuaternionKeyframeTrack(track.name, at, values) : new VectorKeyframeTrack(track.name, at, values)]
  })
  return [...clips, new AnimationClip(name, length, tracks)]
}
