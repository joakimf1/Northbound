// Reads a small part of ABC, the plain-text notation folk tunes are written
// in: notes (C is middle C, c the octave above, C, and c' an octave further),
// sharps and flats (^ and _, for that one note), lengths (d3 lasts three
// eighths, d/ a half, d3/2 one and a half), rests (z), short notes just
// before another ({g}a), slurs (de) and bar lines.

export interface Note {
  /** A MIDI number: 60 is middle C. */
  pitch: number
  /** When it begins and how long it lasts, in eighths from the start of the line. */
  at: number
  long: number
  /** Joined to the note before it, in one breath or one stroke of the bow. */
  slur: boolean
  /** The pitch of a short note just before it. */
  grace?: number
}

export interface Line {
  notes: Note[]
  /** Where every bar ends, in eighths. */
  bars: number[]
}

const steps: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const token = /\s+|\||\(|\)|\{([\^_]?[A-Ga-g][,']*)\}|([\^_]?)([A-Ga-gz])([,']*)(\d*)(\/?)(\d*)/y

const pitchOf = (sign: string, letter: string, octaves: string) => {
  let pitch = 60 + steps[letter.toUpperCase()]! + (letter === letter.toLowerCase() ? 12 : 0)
  for (const mark of octaves) pitch += mark === ',' ? -12 : 12
  return pitch + (sign === '^' ? 1 : sign === '_' ? -1 : 0)
}

/** Reads one line of notes; throws at anything it does not know. */
export function read(text: string): Line {
  const notes: Note[] = [], bars: number[] = []
  let at = 0, slurred = false, first = false, grace: number | undefined
  token.lastIndex = 0
  while (token.lastIndex < text.length) {
    const from = token.lastIndex, found = token.exec(text)
    if (!found) throw new Error(`Not a note: "${text.slice(from, from + 12)}"`)
    const [whole, before, sign, letter, octaves, times, slash, parts] = found
    if (whole === '|') bars.push(at)
    else if (whole === '(') slurred = first = true
    else if (whole === ')') slurred = false
    else if (before) {
      const [, s, l, o] = before.match(/([\^_]?)([A-Ga-g])([,']*)/)!
      grace = pitchOf(s!, l!, o!)
    } else if (letter) {
      const long = (Number(times) || 1) / (slash ? Number(parts) || 2 : 1)
      if (letter !== 'z') {
        notes.push({ pitch: pitchOf(sign!, letter, octaves!), at, long, slur: slurred && !first, ...(grace === undefined ? {} : { grace }) })
        first = false
      }
      grace = undefined
      at += long
    }
  }
  if (bars.at(-1) !== at && at) bars.push(at)
  return { notes, bars }
}
