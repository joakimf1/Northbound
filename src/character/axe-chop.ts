// The axe stroke of everyone who fights with one: round behind the head and
// down across the front, then back to the guard it began in. It is the first
// stroke of Brand's own longer attack, retimed so that the axe falls while a
// blow can land (`raiderTiming` in src/combat/sparring.ts). Brand's is made
// here from his model's clip; tools/assemble-figure.mjs bakes the brigands'
// from the same times.
import { AnimationClip, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import times from './axe-chop.json' with { type: 'json' }

/** When the axe comes down, and when it has followed through, in seconds. */
export const chop = { lands: times.lands, spent: times.spent }

/** The moment of the source clip shown at `t`. */
export function strokeAt(t: number) {
  const i = Math.max(1, times.stroke.findIndex(([at]) => at! >= t))
  const [t0, s0] = times.stroke[i - 1] as [number, number]
  const [t1, s1] = times.stroke[i] as [number, number]
  return s0 + ((s1 - s0) * (t - t0)) / (t1 - t0)
}

/** 0 in the stroke, 1 back in guard. */
export function backInGuard(t: number) {
  const [from, to] = times.back as [number, number]
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

/** `clips` with the chop in place of `Left_Slash`, which swings across the face. */
export function withChop(clips: AnimationClip[]) {
  const source = clips.find((c) => c.name === times.source)
  if (!source) return clips
  const frames = Math.round(times.length * 30) + 1
  const at = Float32Array.from({ length: frames }, (_, k) => (k / (frames - 1)) * times.length)
  const a = new Quaternion(), b = new Quaternion()
  const tracks = source.tracks.flatMap((track) => {
    const turning = track instanceof QuaternionKeyframeTrack
    const hips = /Hips\.position$/.test(track.name)
    // Only the hips travel; the other joints keep their distances.
    if (!turning && !hips) return []
    const size = track.getValueSize()
    const read = (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant()
    const guard = Array.from(read.evaluate(0))
    const values = new Float32Array(frames * size)
    for (let k = 0; k < frames; k++) {
      const now = Array.from(read.evaluate(strokeAt(at[k]!)))
      const w = backInGuard(at[k]!)
      if (turning) a.fromArray(now).slerp(b.fromArray(guard), w).toArray(values, k * 4)
      // The longer attack starts some way behind. This one stays on his spot.
      else for (let j = 0; j < 3; j++) values[k * 3 + j] = now[j]! + (guard[j]! - now[j]!) * w - (j === 1 ? 0 : guard[j]!)
    }
    return [turning ? new QuaternionKeyframeTrack(track.name, [...at], [...values]) : new VectorKeyframeTrack(track.name, [...at], [...values])]
  })
  const made = new AnimationClip('Left_Slash', times.length, tracks)
  return clips.map((c) => (c.name === 'Left_Slash' ? made : c))
}
