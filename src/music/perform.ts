// Plays a tune from its plan the way people would: some strokes a little
// early or late, the first beat of a bar a little stronger, phrases that
// swell and let go, and a slower last bar. Gives the sounds and when they
// come; stage.ts makes them heard. Pure, and the same for the same `random`.
import { read, type Note } from './notation.ts'
import type { Tune } from './tunes.ts'

export type Player = 'lyre' | 'harp' | 'flute' | 'bow' | 'shiver' | 'horn' | 'drum'
export type Stroke = 'open' | 'shut' | 'small' | 'rim' | 'great'

export interface Sound {
  /** Seconds from the start. */
  at: number
  player: Player
  /** A MIDI number; for the drum the stroke tells more. */
  pitch: number
  stroke?: Stroke
  /** Seconds until the player lets go of it. */
  long: number
  /** 0 (hardly heard) to 1 (as hard as he can). */
  force: number
  /** A string plucked hard, as in a fight: more bite, not more loudness. */
  firm?: boolean
  slur?: boolean
}

const plucked = (player: Player) => player === 'lyre' || player === 'harp'

/** The lowest note of each chord on the harp, and whether its third is a small one. */
const roots: Record<string, readonly [root: number, small: boolean]> = {
  A: [45, true], C: [48, false], D: [50, true], E: [52, true], F: [53, false], G: [43, false],
}
/** The notes of a chord from below: root, fifth, octave, tenth, twelfth. */
export function chordOf(name: string, key = 0) {
  const [root, small] = roots[name]!
  return [0, 7, 12, small ? 15 : 16, 19].map((step) => root + key + step)
}

/** A root for the bow, as low as it goes. */
export const low = (pitch: number) => {
  while (pitch >= 50) pitch -= 12
  return pitch
}

const beaten: Record<string, readonly [Stroke, number]> = { O: ['open', 0.62], o: ['open', 0.42], x: ['rim', 0.24] }

export function perform(tune: Tune, random: () => number): { sounds: Sound[]; long: number } {
  const sounds: Sound[] = []
  const eighth = 60 / tune.pace / tune.beat, key = tune.key ?? 0
  /** A little beside the beat. */
  const loose = (most: number) => (random() + random() - 1) * most
  const lines = new Map(Object.entries(tune.parts).map(([id, part]) => [id, { ...read(part.tune), chords: part.chords.split(' ') }]))
  let start = 0.15
  for (const [n, section] of tune.plan.entries()) {
    const { notes, chords } = lines.get(section.part)!, bars = section.bars ?? chords.length, last = n === tune.plan.length - 1
    // The time every bar begins; a phrase's last bar is held back a little, the very last much more.
    const begins = [start]
    for (let b = 0; b < bars; b++) {
      const held = last && b === bars - 1 ? 1.35 : last && b === bars - 2 ? 1.12 : b === bars - 1 ? 1.05 : b % 4 === 3 ? 1.025 : 1
      begins.push(begins[b]! + tune.bar * eighth * held)
    }
    const when = (eighths: number) => {
      const b = Math.min(bars - 1, Math.floor(eighths / tune.bar))
      return begins[b]! + ((eighths - b * tune.bar) / tune.bar) * (begins[b + 1]! - begins[b]!)
    }
    const end = begins[bars]!
    /** How strong a note is by its place in the bar and in the phrase of four bars. */
    const stress = (eighths: number) => {
      const place = eighths % tune.bar, phrase = (eighths / tune.bar / 4) % 1
      return (place === 0 ? 0.1 : place % tune.beat === 0 ? 0.03 : -0.05) + 0.12 * Math.sin(Math.PI * Math.min(1, phrase * 1.15)) - 0.04
    }
    const sung = notes.filter((note) => note.at < bars * tune.bar - 1e-6)
    for (const [k, [player, octaves]] of (section.lead ?? []).entries()) {
      const second = k > 0
      for (const [i, note] of sung.entries()) {
        const next: Note | undefined = sung[i + 1], until = Math.min(note.at + note.long, bars * tune.bar)
        const from = when(note.at) + loose(plucked(player) ? 0.016 : 0.022) + (second ? 0.012 : 0)
        const pitch = note.pitch + key + 12 * octaves
        const breath = !next || (until % (4 * tune.bar) === 0 && note.long >= 3)
        let to = when(until)
        if (breath) to -= Math.min(0.35, 0.22 * (to - from))
        // Into a slurred note without a gap.
        else if (next?.slur) to += 0.045
        const force = Math.min(1, Math.max(0.2, (player === 'bow' ? 0.36 : player === 'harp' ? 0.74 : 0.6) + stress(note.at) + loose(0.05) - (second ? 0.12 : 0)))
        if (note.grace !== undefined && player !== 'bow') {
          const short = 0.085
          sounds.push({ at: from - short, player, pitch: note.grace + key + 12 * octaves, long: short, force: force * 0.75 })
          if (player === 'flute') sounds.push({ at: from, player, pitch, long: to - from, force, slur: true })
          else sounds.push({ at: from, player, pitch, long: to - from, force })
          continue
        }
        // A string rings on until another is struck and a little into it.
        sounds.push({
          at: from, player, pitch, long: plucked(player) ? Math.max(to - from, 0.5) + 0.45 : to - from, force,
          ...(note.slur && !plucked(player) ? { slur: true } : {}),
        })
      }
    }
    /** The bar the bow turns at next. */
    let bowed = 0
    for (let b = 0; b < bars; b++) {
      const name = chords[b]!, chord = chordOf(name, key), ending = last && b === bars - 1
      if (section.under) {
        const led = section.lead?.some(([player]) => plucked(player))
        for (let e = 0; e < tune.bar; e++) {
          const mark = section.under[e % section.under.length]!
          if (mark === '.') continue
          const at = b * tune.bar + e, pitch = chord[Number(mark)]!
          // The same string cannot be plucked twice at once.
          if (sung.some((note) => section.lead?.some(([player, octaves]) => player === 'harp' && note.at === at && note.pitch + key + 12 * octaves === pitch))) continue
          const from = when(at) + loose(0.018)
          sounds.push({
            at: from, player: 'harp', pitch, long: ending ? 4 : Math.max(0.6, when(b * tune.bar + tune.bar) - from + 0.35),
            force: Math.max(0.14, (led ? 0.33 : 0.4) + 0.8 * stress(at) + loose(0.05)),
          })
        }
      }
      if (section.drone && b >= bowed) {
        // One stroke of the bow as long as the chord lasts, two bars or 5 seconds at the most.
        const more = b % 2 === 0 && b + 1 < bars && chords[b + 1] === name && 2 * tune.bar * eighth < 5 ? 2 : 1
        bowed = b + more
        const from = begins[b]! - 0.08, long = begins[b + more]! - from + 0.25, root = low(chord[0]!)
        sounds.push({ at: from, player: 'bow', pitch: root, long, force: 0.21 + loose(0.02) })
        sounds.push({ at: from + 0.05, player: 'bow', pitch: root + 7, long: long - 0.1, force: 0.14 + loose(0.02) })
      }
      if (section.drum && !ending) {
        for (let e = 0; e < tune.bar; e++) {
          const stroke = beaten[section.drum[e % section.drum.length]!]
          if (stroke) sounds.push({ at: when(b * tune.bar + e) + loose(0.012), player: 'drum', stroke: stroke[0], pitch: 0, long: 1.3, force: stroke[1] * (1 + loose(0.14)) })
        }
      }
    }
    if (last && section.under) {
      // The last chord, broken from below.
      const chord = chordOf(chords[bars - 1]!, key)
      for (const [i, step] of [0, 1, 2, 4].entries())
        sounds.push({ at: end + i * 0.055, player: 'harp', pitch: chord[step]!, long: 4, force: 0.42 - 0.03 * i })
    }
    start = end
  }
  sounds.sort((a, b) => a.at - b.at)
  return { sounds, long: start + 3.5 }
}
