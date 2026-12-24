// The game's own tunes, written out in ABC (notation.ts) in the modes of old
// Nordic music: simple, sung lines over open fifths and a drone. Each tune
// has one or more parts and a plan: who plays which part, one after another.
// src/music/perform.ts turns a plan into sounds.

/** When a tune fits: by day or in the evening among people, on the road by day or by night, at sea. */
export type Mood = 'village' | 'evening' | 'road' | 'night' | 'sea'

export interface Part {
  /** Its melody, one bar after another. */
  tune: string
  /** A chord for each bar, by the letter of its lowest note. */
  chords: string
}

export interface Section {
  /** The part whose chords are played, and its melody by those in `lead`. */
  part: string
  /** Only so many bars of it. */
  bars?: number
  /** Who plays the melody, and how many octaves up or down. */
  lead?: readonly (readonly ['lyre' | 'harp' | 'flute' | 'bow', number])[]
  /** What the harp plays under it: for each eighth of a bar a note of the chord from below (0 is its root), or nothing (.). */
  under?: string
  /** Long, low notes of the bow. */
  drone?: boolean
  /** For each eighth of a bar a stroke on the frame drum: O open, o softer, x with the fingers on the rim. */
  drum?: string
}

export interface Tune {
  id: string
  name: string
  moods: readonly Mood[]
  /** Eighths in a bar and in a beat, and beats a minute. */
  bar: number
  beat: number
  pace: number
  /** Played so many semitones higher than it is written. */
  key?: number
  parts: Record<string, Part>
  plan: readonly Section[]
}

export const tunes: readonly Tune[] = [
  {
    id: 'smoke-over-the-roofs',
    name: 'Smoke over the roofs',
    moods: ['village'],
    bar: 6,
    beat: 2,
    pace: 88,
    key: -2,
    parts: {
      A: {
        tune: 'D2 A2 A2 | G3 F E2 | F2 G2 A2 | D6 | D2 A2 A2 | c3 B A2 | (G2 F2) G2 | A6',
        chords: 'D C F D D F C A',
      },
      B: {
        tune: 'D2 A2 A2 | G3 F E2 | F2 G2 A2 | D6 | A2 {d}c2 A2 | G3 F E2 | F E D2 C2 | D6',
        chords: 'D C F D D C F D',
      },
      C: {
        tune: 'd4 c2 | A3 G A2 | (c2 B2) A2 | G6 | F2 A2 c2 | B3 A G2 | (F2 E2) C2 | D6',
        chords: 'D F A G F G C D',
      },
    },
    plan: [
      { part: 'A', bars: 2, under: '0.12.1' },
      { part: 'A', lead: [['lyre', 0]], under: '0.1...' },
      { part: 'B', lead: [['flute', 1]], under: '0.12.1', drone: true },
      { part: 'C', lead: [['flute', 1]], under: '012321', drone: true, drum: 'o..x..' },
      { part: 'B', lead: [['lyre', 0], ['flute', 1]], under: '0.12.1', drone: true, drum: 'o..x..' },
      { part: 'B', bars: 1, under: '0.1.2.' },
    ],
  },
  {
    id: 'the-net-menders',
    name: 'The net-menders',
    moods: ['village'],
    bar: 6,
    beat: 3,
    pace: 56,
    key: -5,
    parts: {
      A: {
        tune: 'G2 A B2 d | c2 A F2 A | G2 A B2 G | A6 | G2 A B2 d | c2 A F2 A | G2 F D2 F | G6',
        chords: 'G F G D G F D G',
      },
      B: {
        tune: 'd2 e d2 B | c2 B A2 F | G2 A B2 c | d6 | {f}e2 f e2 d | c2 A F2 A | G2 F D2 F | G6',
        chords: 'G F G G C F D G',
      },
    },
    plan: [
      { part: 'A', bars: 2, under: '0.12.1' },
      { part: 'A', lead: [['lyre', 0]], under: '0..1..' },
      { part: 'A', lead: [['flute', 1]], under: '0.12.1', drone: true },
      { part: 'B', lead: [['flute', 1]], under: '0.12.1', drone: true, drum: 'o.x..x' },
      { part: 'A', lead: [['lyre', 0], ['flute', 1]], under: '0..1..', drone: true, drum: 'o.x..x' },
      { part: 'B', bars: 1, under: '0.1.2.' },
    ],
  },
  {
    id: 'hearthlight',
    name: 'Hearthlight',
    moods: ['evening'],
    bar: 8,
    beat: 2,
    pace: 66,
    key: -5,
    parts: {
      A: {
        tune: 'D,4 A,4 | (C3 B,) A,4 | G,4 (F,2 E,2) | D,8 | D,4 A,4 | (D3 C) A,4 | C2 B,2 G,2 E,2 | A,8',
        chords: 'D F C D D D C A',
      },
      B: {
        tune: 'F4 E2 D2 | C4 A,4 | B,4 (C2 D2) | A,8 | D,4 A,4 | (C3 B,) A,4 | G,2 F,2 (E,2 C,2) | D,8',
        chords: 'D F G A D F C D',
      },
    },
    plan: [
      { part: 'A', bars: 1, under: '0.1.2.1.' },
      { part: 'A', lead: [['bow', 0]], under: '0.1.2.1.' },
      { part: 'B', lead: [['bow', 0]], under: '0.123.21', drone: true },
      { part: 'B', bars: 4, lead: [['lyre', 1]], under: '0...1...', drone: true },
      { part: 'B', bars: 1, under: '0.1.2...' },
    ],
  },
  {
    id: 'embers',
    name: 'Embers',
    moods: ['evening', 'night'],
    bar: 6,
    beat: 2,
    pace: 63,
    parts: {
      A: {
        tune: 'A,2 E2 A2 | c4 B2 | G,2 D2 G2 | B4 A2 | F,2 C2 F2 | A4 G2 | E,2 B,2 E2 | E6',
        chords: 'A A G G F F E E',
      },
      B: {
        tune: 'A,2 E2 A2 | e4 d2 | G,2 D2 B2 | d4 c2 | F,2 C2 A2 | c4 B2 | E,2 B,2 G2 | A6',
        chords: 'A A G G F F E A',
      },
    },
    plan: [
      { part: 'A', lead: [['harp', 0]] },
      { part: 'B', lead: [['harp', 0]], drone: true },
      { part: 'A', lead: [['harp', 0]], drone: true },
      { part: 'B', lead: [['harp', 0]], drone: true },
    ],
  },
  {
    id: 'the-long-road',
    name: 'The long road',
    moods: ['road'],
    bar: 8,
    beat: 2,
    pace: 76,
    key: -3,
    parts: {
      A: {
        tune: "d4 a4 | g3 f (e2 c2) | d4 f2 g2 | a8 | d4 a4 | c'3 b (a2 g2) | e2 f2 (e2 c2) | d8",
        chords: 'D C D D D F C D',
      },
      B: {
        tune: "a4 c'4 | {e'}d'3 c' a4 | g2 a2 (c'2 a2) | g8 | f4 a4 | g3 f (e2 c2) | d2 e2 f2 e2 | d8",
        chords: 'F D C C F C D D',
      },
    },
    plan: [
      { part: 'A', bars: 2, under: '01213121', drone: true },
      { part: 'A', lead: [['flute', 0]], under: '01213121', drone: true },
      { part: 'A', lead: [['lyre', -1]], under: '0...1...', drone: true, drum: 'o...x.x.' },
      { part: 'B', lead: [['flute', 0]], under: '01213121', drone: true, drum: 'o...x.x.' },
      { part: 'B', bars: 1, under: '0.1.2...', drone: true },
    ],
  },
  {
    id: 'over-the-heath',
    name: 'Over the heath',
    moods: ['road'],
    bar: 6,
    beat: 3,
    pace: 63,
    parts: {
      A: {
        tune: 'A2 e e2 d | c2 d e3 | d2 B G2 B | A6 | A2 e e2 g | {b}a2 g e3 | d2 e c2 B | A6',
        chords: 'A C G A A A G A',
      },
      B: {
        tune: 'c2 d e2 c | d2 c B2 G | c2 d e2 g | e6 | {b}a2 g e2 d | c2 d e2 c | (B2 G) A2 B | A6',
        chords: 'C G C A A C G A',
      },
    },
    plan: [
      { part: 'A', bars: 2, under: '0.12.1', drum: 'O.xo.x' },
      { part: 'A', lead: [['lyre', 0]], under: '0..1..', drum: 'O.xo.x' },
      { part: 'B', lead: [['flute', 0]], under: '0.12.1', drone: true, drum: 'O.xo.x' },
      { part: 'A', lead: [['lyre', 0]], under: '0..1..', drone: true, drum: 'O.xo.x' },
      { part: 'B', lead: [['lyre', 0], ['flute', 0]], under: '0.12.1', drone: true, drum: 'O.xo.x' },
      { part: 'B', bars: 1, under: '0.1.2.' },
    ],
  },
  {
    id: 'the-high-pass',
    name: 'The high pass',
    moods: ['road', 'night'],
    bar: 8,
    beat: 2,
    pace: 58,
    key: -3,
    parts: {
      A: {
        tune: '(d6 f2) | g8 | a4 (g2 f2) | d8 | c4 d2 f2 | g4 (f2 d2) | c2 A2 c2 d2 | d8',
        chords: 'D G F D F G A D',
      },
      B: {
        tune: "(a6 c'2) | d'8 | c'4 (a2 g2) | a8 | f4 g2 a2 | g4 (f2 d2) | c2 A2 c2 d2 | d8",
        chords: 'A D F D F G A D',
      },
    },
    plan: [
      { part: 'A', lead: [['flute', 0]], drone: true },
      { part: 'B', lead: [['flute', 0]], under: '0...1.2.', drone: true },
      { part: 'B', bars: 1, under: '0.1.2...', drone: true },
    ],
  },
  {
    id: 'grey-water',
    name: 'Grey water',
    moods: ['sea', 'night'],
    bar: 6,
    beat: 3,
    pace: 46,
    key: -2,
    parts: {
      A: {
        tune: 'D3 A3 | (G2 F E2 C) | D3 F2 G | A6 | D3 A3 | (c2 B A2 G) | E2 F (E2 C) | D6',
        chords: 'D C D D D F C D',
      },
      B: {
        tune: 'd3 c2 A | B2 c A3 | G2 A c2 A | G6 | F2 G A2 c | (B2 A) G2 E | F2 E D2 C | D6',
        chords: 'D G C C F G D D',
      },
    },
    plan: [
      { part: 'A', bars: 2, under: '012321', drone: true },
      { part: 'A', lead: [['bow', -1]], under: '012321' },
      { part: 'B', lead: [['flute', 1]], under: '012321', drone: true },
      { part: 'A', lead: [['lyre', 0], ['bow', -1]], under: '0..1..' },
      { part: 'A', bars: 1, under: '0.1.2.' },
    ],
  },
]
