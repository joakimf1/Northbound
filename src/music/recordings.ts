// The recordings the players play from: which one is used for a sound, and
// the file they are all in (tools/players.mjs makes it). A note is taken
// from the nearest recorded one and played a little faster or slower.
import index from './players.json' with { type: 'json' }
import type { Player, Sound, Stroke } from './perform.ts'

export interface Recording {
  player: Player
  /** The recorded pitch, as an exact MIDI number; none for the drum. */
  midi?: number
  stroke?: Stroke
  /** Plucked hard, for a fight. */
  firm?: boolean
  /** Where it lies in the file, in bytes. */
  at: number
  size: number
  seconds: number
}

export const recordings = index as readonly Recording[]
export const recordingsUrl = '/assets/music/players.bin'

/** The recording for a sound; `turn` picks between several strokes of the same kind. */
export function recordingOf(sound: Sound, turn = 0): Recording {
  if (sound.player === 'drum') {
    const same = recordings.filter((r) => r.player === 'drum' && r.stroke === sound.stroke)
    return same[turn % same.length]!
  }
  let best: Recording | undefined
  for (const r of recordings)
    if (r.player === sound.player && !!r.firm === !!sound.firm && (!best || Math.abs(r.midi! - sound.pitch) < Math.abs(best.midi! - sound.pitch))) best = r
  return best!
}
