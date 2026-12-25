// The music of a fight: drums, a low bow that keeps on, a hard-plucked line
// and horns, in darker modes than the tunes. It is made two bars at a time
// for as long as the fight lasts, and grows with the danger: 1 is a bout for
// sport, 2 a foe, 3 several of them or your last breath. Pure, like
// perform.ts.
import { read } from './notation.ts'
import { chordOf, low, type Sound, type Stroke } from './perform.ts'

export type Danger = 1 | 2 | 3

export interface Battle {
  id: string
  name: string
  /** Eighths in a bar and in a beat, and beats a minute. */
  bar: number
  beat: number
  pace: number
  /** Its home, for the first call and the last chord. */
  home: string
  /** Lines of four bars: the low bow, the line above it and the horns. */
  bass: readonly string[]
  line: readonly string[]
  horn: readonly string[]
  /** For each sixteenth of a bar a stroke: G and g the great drum, O and o the frame drum, S and s with a hand on the skin, m the small drum, x its rim. Three bars, one for each danger, and the bar that ends a phrase. */
  drums: Record<Danger, string>
  turn: string
}

export const battles: readonly Battle[] = [
  {
    id: 'shield-wall',
    name: 'Shield wall',
    bar: 8,
    beat: 2,
    pace: 116,
    home: 'D',
    bass: [
      'D,,2 D,, D,, F,,2 D,,2 | C,,2 C,, C,, _E,,2 C,,2 | D,,2 D,, D,, F,,2 D,,2 | C,,2 C,, _E,, D,,4',
      'F,,2 F,, F,, F,,2 D,,2 | _E,,2 _E,, _E,, C,,2 C,,2 | D,,2 D,, D,, F,,2 D,,2 | C,,2 C,, _E,, D,,4',
    ],
    line: [
      'D2 D _E F2 _E D | C2 C D _E2 C2 | D2 D _E F2 G2 | _E2 C2 D4',
      'A2 A _B A2 G F | G2 F _E C4 | D2 D _E F2 _E D | C2 _E C D4',
    ],
    horn: ['D,6 A,2 | G,8 | A,6 F,2 | G,4 D,4', 'F,6 A,2 | G,8 | F,6 A,2 | G,4 D,4'],
    drums: { 1: 'G.....g.o.....s.', 2: 'G...s.o.O...s.s.', 3: 'G.s.s.G.O.s.m.ss' },
    turn: 'G.s.s.G.O.m.OOmm',
  },
  {
    id: 'wolves-at-the-ford',
    name: 'Wolves at the ford',
    bar: 6,
    beat: 3,
    pace: 104,
    home: 'A',
    bass: [
      'A,,2 A,, A,,2 A,, | G,,2 G,, G,,2 G,, | F,,2 F,, F,,2 F,, | G,,2 G,, A,,3',
      'A,,2 A,, A,,2 A,, | _B,,2 _B,, _B,,2 _B,, | F,,2 F,, G,,2 G,, | A,,2 A,, A,,3',
    ],
    line: [
      'A,2 A, C2 A, | G,2 G, _B,2 G, | A,2 C F2 C | _B,2 G, A,3',
      'E2 E F2 E | D2 _B, D3 | C2 D _B,2 G, | A,2 G, A,3',
    ],
    horn: ['A,6 | G,6 | F,6 | G,3 A,3', 'A,6 | _B,6 | F,3 G,3 | A,6'],
    drums: { 1: 'G.....o...s.', 2: 'G...s.O...s.', 3: 'G.s.s.O.s.mm' },
    turn: 'G.s.O.O.mmmm',
  },
]

const strokes: Record<string, readonly [Stroke, number]> = {
  G: ['great', 0.95], g: ['great', 0.6], O: ['open', 0.85], o: ['open', 0.55], S: ['shut', 0.7], s: ['shut', 0.42], m: ['small', 0.55], x: ['rim', 0.4],
}

/** Two bars of a fight: how long they last, and what sounds in them. */
export function twoBars(battle: Battle, half: number, danger: Danger, random: () => number): { sounds: Sound[]; long: number } {
  const { bar, beat, pace } = battle, eighth = 60 / pace / beat, sounds: Sound[] = []
  const loose = (most: number) => (random() + random() - 1) * most
  const phrase = half >> 1, second = half % 2, from = second * 2 * bar, to = from + 2 * bar
  const part = (lines: readonly string[]) => read(lines[phrase % lines.length]!).notes.filter((n) => n.at >= from && n.at < to)
  const at = (eighths: number) => (eighths - from) * eighth
  for (const note of part(battle.bass)) {
    const strong = note.at % bar === 0
    sounds.push({
      at: at(note.at) + Math.max(0, loose(0.008)), player: 'bow', pitch: note.pitch,
      long: note.long * eighth * (note.long > 2 ? 0.92 : 0.72), force: (strong ? 0.72 : 0.56) + loose(0.05),
    })
  }
  // The line rests in every third phrase, and in a bout for sport in every second one.
  if (danger === 1 ? phrase % 2 === 1 : phrase % 3 !== 2)
    for (const note of part(battle.line)) {
      const force = (note.at % bar === 0 ? 0.82 : note.at % beat === 0 ? 0.7 : 0.6) + loose(0.06), long = note.long * eighth
      sounds.push({ at: at(note.at) + Math.max(0, loose(0.01)), player: 'lyre', pitch: note.pitch, long: long + 0.12, force, firm: true })
      if (danger > 1) sounds.push({ at: at(note.at) + Math.max(0, loose(0.012)), player: 'bow', pitch: note.pitch - 12, long: long * 0.86, force: force * 0.72 })
    }
  if (danger === 3 || (danger === 2 && phrase % 2 === 0 && phrase))
    for (const note of part(battle.horn))
      sounds.push({ at: at(note.at), player: 'horn', pitch: note.pitch, long: note.long * eighth * 0.94, force: (danger === 3 ? 0.72 : 0.55) + loose(0.04) })
  if (danger === 3) {
    const [root, fifth] = chordOf(battle.home)
    sounds.push({ at: 0, player: 'shiver', pitch: root! + 12, long: 2 * bar * eighth, force: 0.42 })
    sounds.push({ at: 0, player: 'shiver', pitch: fifth! + (second ? 1 : 0), long: 2 * bar * eighth, force: 0.42 })
  }
  for (let b = 0; b < 2; b++) {
    const line = danger > 1 && second && b === 1 ? battle.turn : battle.drums[danger]
    for (let i = 0; i < line.length; i++) {
      const stroke = strokes[line[i]!]
      if (stroke) sounds.push({ at: Math.max(0, (b * bar + i / 2) * eighth + loose(0.007)), player: 'drum', stroke: stroke[0], pitch: 0, long: stroke[0] === 'great' ? 0.3 : 1.3, force: Math.min(1, stroke[1] * (1 + loose(0.12))) })
    }
  }
  return { sounds: sounds.sort((a, b) => a.at - b.at), long: 2 * bar * eighth }
}

/** The blow and the call a fight opens with, over its first bars. */
export function opening(battle: Battle): Sound[] {
  const [root, fifth] = chordOf(battle.home)
  return [
    { at: 0, player: 'drum', stroke: 'great', pitch: 0, long: 2.6, force: 1 },
    { at: 0.02, player: 'drum', stroke: 'open', pitch: 0, long: 1.3, force: 0.9 },
    { at: 0, player: 'horn', pitch: root! < 45 ? root! + 12 : root!, long: 1.5, force: 0.75 },
    { at: 0.06, player: 'horn', pitch: fifth!, long: 1.4, force: 0.7 },
  ]
}

/** The last blow and chord of a fight, and a few quiet notes of the harp after it. */
export function closing(battle: Battle, random: () => number): { sounds: Sound[]; long: number } {
  const chord = chordOf(battle.home), root = low(chord[0]!), sounds: Sound[] = [
    { at: 0, player: 'drum', stroke: 'great', pitch: 0, long: 2.6, force: 0.9 },
    { at: 0.015, player: 'drum', stroke: 'open', pitch: 0, long: 1.3, force: 0.7 },
    { at: 0, player: 'bow', pitch: root, long: 3.4, force: 0.6 },
    { at: 0.03, player: 'bow', pitch: root + 7, long: 3.2, force: 0.45 },
    { at: 0.02, player: 'horn', pitch: chord[1]!, long: 2.4, force: 0.45 },
  ]
  // Root, fifth, octave and the second above it: open, and at rest.
  for (const [i, pitch] of [chord[0]!, chord[1]!, chord[2]!, chord[2]! + 2, chord[1]! + 12].entries())
    sounds.push({ at: 2.1 + i * 0.52 + (random() - 0.5) * 0.03, player: 'harp', pitch, long: 3.5, force: 0.46 - 0.04 * i })
  return { sounds, long: 7.5 }
}
