// The axe strokes of everyone who fights with one. The chop goes round behind
// the head and down across the front, then back to the guard it began in: it
// is the first stroke of Brand's own longer attack, retimed so that the axe
// falls while a blow can land (src/combat/foe-attacks.ts). Brand's is made
// here from his model's clip; tools/assemble-figure.mjs bakes the brigands'
// from the same times. The other strokes are made here for all of them.
import { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'
import { cuts, foeAttacks, type FoeAttack } from '../combat/foe-attacks.ts'
import times from './axe-chop.json' with { type: 'json' }

/** When the axe comes down, and when it has followed through, in seconds. */
export const chop = { lands: times.lands, spent: times.spent }

type Pairs = readonly (readonly number[])[]

/** The moment of the source clip shown at `t`. */
export function strokeAt(t: number, stroke: Pairs = times.stroke) {
  const i = Math.max(1, stroke.findIndex(([at]) => at! >= t))
  const [t0, s0] = stroke[i - 1] as [number, number]
  const [t1, s1] = stroke[i] as [number, number]
  return s0 + ((s1 - s0) * (t - t0)) / (t1 - t0)
}

/** 0 in the stroke, 1 back in guard. */
export function backInGuard(t: number, back: readonly number[] = times.back) {
  const [from, to] = back as [number, number]
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

// A haft held square across the palm trails behind the hand in a wide cut.
// Whoever has an axe of the game's own bends the wrist to lead with its head.
const across = new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2, 'ZYX'))
const ahead = new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, Math.PI / 2 - 0.8, 'ZYX')).multiply(across.invert())
const straight = new Quaternion()
const upright = new Vector3(0, 1, 0)

/** How a stroke is taken from a clip. */
interface Cut {
  /** Whose first moment is the guard it begins and ends in. */
  rest?: AnimationClip
  /** The share of the clip's own steps that is kept. */
  travel?: number
  /** Turns the whole body by so much, between these times. */
  turn?: { by: number; in: readonly number[]; out: readonly number[] }
  /** Leads with the head of the axe. */
  wrist?: boolean
}

/** A stroke cut from `source`, on the spot. */
function cut(source: AnimationClip, name: string, length: number, stroke: Pairs, back: readonly number[], { rest = source, travel = 1, turn, wrist = false }: Cut = {}) {
  const frames = Math.round(length * 30) + 1
  const at = Float32Array.from({ length: frames }, (_, k) => (k / (frames - 1)) * length)
  const a = new Quaternion(), b = new Quaternion(), bend = new Quaternion()
  const reader = (track: AnimationClip['tracks'][number]) =>
    (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant()
  const tracks = source.tracks.flatMap((track) => {
    const turning = track instanceof QuaternionKeyframeTrack
    const hips = /Hips\.position$/.test(track.name)
    // Only the hips travel; the other joints keep their distances.
    if (!turning && !hips) return []
    const size = track.getValueSize()
    const read = reader(track)
    const guard = Array.from(reader(rest.tracks.find((t) => t.name === track.name) ?? track).evaluate(0))
    const start = Array.from(read.evaluate(strokeAt(0, stroke)))
    const bends = wrist && /RightHand\.quaternion$/.test(track.name)
    const values = new Float32Array(frames * size)
    for (let k = 0; k < frames; k++) {
      const now = Array.from(read.evaluate(strokeAt(at[k]!, stroke)))
      const w = backInGuard(at[k]!, back)
      if (turning) {
        a.fromArray(now)
        if (bends) a.multiply(bend.slerpQuaternions(straight, ahead, backInGuard(at[k]!, [0.2, 0.55])))
        if (turn && /Hips\.quaternion$/.test(track.name))
          a.premultiply(bend.setFromAxisAngle(upright, turn.by * backInGuard(at[k]!, turn.in) * (1 - backInGuard(at[k]!, turn.out))))
        a.slerp(b.fromArray(guard), w).toArray(values, k * 4)
      }
      // The clips begin some way off. This one stays on his spot.
      else for (let j = 0; j < 3; j++) values[k * 3 + j] = j === 1 ? now[j]! + (guard[j]! - now[j]!) * w : (now[j]! - start[j]!) * travel * (1 - w)
    }
    return [turning ? new QuaternionKeyframeTrack(track.name, [...at], [...values]) : new VectorKeyframeTrack(track.name, [...at], [...values])]
  })
  return new AnimationClip(name, length, tracks)
}

/**
 * `clips` with everything their owner can fight with: the chop in place of
 * `Left_Slash`, which swings across the face, and that swing kept as the
 * first half of the `Reap`.
 */
export function withStrokes(clips: AnimationClip[]) {
  const find = (name: string) => clips.find((c) => c.name === name)
  const long = find(times.source)
  // On Brand's own model the wide slash still has its first name.
  const wide = find('Wide_Slash') ?? (long && find('Left_Slash'))
  const from: Partial<Record<FoeAttack, AnimationClip>> = { reap: wide, combo: long, kick: find(cuts.kick.source) }
  const guard = long ?? find('Alert')
  const made = (Object.keys(cuts) as (keyof typeof cuts)[]).flatMap((id) => {
    const source = from[id], { stroke, back, travel, turn } = cuts[id], { clip, length } = foeAttacks[id]
    return source ? [cut(source, clip, length, stroke, back, { rest: guard, travel, turn, wrist: source.name === 'Wide_Slash' })] : []
  })
  const down = long && cut(long, 'Left_Slash', times.length, times.stroke, times.back)
  return [...clips.map((c) => (down && c.name === 'Left_Slash' ? down : c)), ...made]
}
