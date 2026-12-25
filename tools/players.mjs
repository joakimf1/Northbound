// Makes the players of the game's music (src/music/) out of recordings of
// real instruments: cuts each note, brings all notes of an instrument to the
// same loudness, measures its pitch and packs everything into one file.
//
//   node tools/players.mjs <VCSL folder> <VSCO-2-CE folder>
//
// Both libraries are CC0 (docs/ASSET_INTAKE.md tells the versions and where
// they come from). Needs ffmpeg with libmp3lame on the path. Writes
// public/assets/music/players.bin and src/music/players.json.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [vcsl, vsco] = process.argv.slice(2)
if (!vcsl || !vsco) throw new Error('Usage: node tools/players.mjs <VCSL folder> <VSCO-2-CE folder>')
const rate = 44100

const harp = join(vcsl, 'Chordophones/Composite Chordophones/Folk Harp')
const stick = join(vcsl, 'Chordophones/Composite Chordophones/Strumstick/Finger')
const recorder = join(vcsl, 'Aerophones/Edge-blown Aerophones/Baroque Alto Recorder')
const frame = join(vcsl, 'Membranophones/Struck Membranophones/Frame Drum')
const great = join(vcsl, 'Membranophones/Struck Membranophones/Bass Drum 2')
const bass = join(vsco, 'Strings/Solo Contrabass/SusNV')
const cello = join(vsco, 'Strings/Cello Section/trem')
const horn = join(vsco, 'Brass/F Horn/sus')

// `seconds` is how much of a note is kept.
const strings = ['2_Main_A2', '2_Main_B2', '2_Main_D3', '3_Main_E3', '3_Main_F#3', '3_Main_G3', '3_Main_A3']
const notes = [
  // The harder pluck of the two in the library: the soft one is so quiet that its noise shows.
  ...['D1', 'E1', 'F#1', 'G#1', 'C2', 'D2', 'E2', 'F#2', 'A#2', 'C3', 'D3', 'E3', 'F#3', 'G#3', 'C4', 'D4', 'E4'].map((n) => ({
    player: 'harp', file: join(harp, `EWHarp_Normal_${n}_v3_RR1.wav`), seconds: 3.6, kind: 'pluck',
  })),
  // A small, thin-bodied instrument with long strings, picked with the fingers: the lyre. `firm` is a hard pluck.
  ...[...strings, '3_Main_B3', '3_Main_D4', '3_Main_E4', '3_Main_G4', '3_Main_A4'].map((n) => ({
    player: 'lyre', file: join(stick, `Strumstick_Finger_Str${n}_vl2_rr${n === '3_Main_G4' ? 2 : 1}.wav`), seconds: 3.2, kind: 'pluck',
  })),
  ...['1_Main_G2', ...strings].map((n) => ({ player: 'lyre', firm: true, file: join(stick, `Strumstick_Finger_Str${n}_vl3_rr1.wav`), seconds: 2.2, kind: 'pluck' })),
  ...['G#3', 'C4', 'D4', 'E4', 'F#4', 'G#4', 'A#4', 'C5'].map((n) => ({
    player: 'flute', file: join(recorder, `SusVib/AltRecorder_SusVib_${n}_rr1_Main.wav`), seconds: 4.2, kind: 'held',
  })),
  ...['D1', 'E1', 'G#1', 'A1', 'C#2', 'E2', 'G#2', 'B2'].map((n) => ({
    player: 'bow', file: join(bass, `BKCtbss_SusNV_${n}_v3_rr1.wav`), seconds: 6.4, kind: 'held',
  })),
  ...['F2', 'A2', 'C3'].map((n) => ({ player: 'shiver', file: join(cello, `trem_${n}_v2_1.wav`), seconds: 5, kind: 'held' })),
  ...['G1', 'D2', 'F2', 'A2'].map((n) => ({ player: 'horn', file: join(horn, `MOHorn_sus_${n}_v3_1.wav`), seconds: 4.2, kind: 'held' })),
  ...[
    ['open', 'HDrumL_Hit_v3_rr1_Sum'], ['open', 'HDrumL_Hit_v3_rr2_Sum'],
    ['shut', 'HDrumL_HitMuted_v3_rr1_Sum'], ['shut', 'HDrumL_HitMuted_v3_rr2_Sum'],
    ['small', 'HDrumS_Hit_v3_rr1_Sum'], ['small', 'HDrumS_Hit_v3_rr2_Sum'],
    ['rim', 'HDrumS_HitMuted_v3_rr1_Sum'], ['rim', 'HDrumS_HitMuted_v3_rr2_Sum'],
  ].map(([stroke, name]) => ({ player: 'drum', stroke, file: join(frame, name + '.wav'), seconds: 1.3, kind: 'struck' })),
  ...['bassdrum_hit_ff', 'bassdrum_hit_f'].map((name) => ({
    player: 'drum', stroke: 'great', file: join(great, name + '.wav'), seconds: 2.6, kind: 'struck',
  })),
]

/** The louder of the two channels: added together some of the notes cancel out. */
function read(file) {
  if (!existsSync(file)) throw new Error('Missing ' + file)
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '2', '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
  const both = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  const sides = [0, 1].map((side) => Float32Array.from({ length: both.length >> 1 }, (_, i) => both[2 * i + side]))
  const power = sides.map((s) => s.reduce((sum, v) => sum + v * v, 0))
  return power[0] >= power[1] ? sides[0] : sides[1]
}

const peakOf = (x, from = 0, to = x.length) => {
  let peak = 0
  for (let i = from; i < Math.min(to, x.length); i++) peak = Math.max(peak, Math.abs(x[i]))
  return peak
}

/** Where the note begins. */
function onset(x, kind) {
  const least = peakOf(x, 0, rate * 3) * (kind === 'held' ? 0.03 : 0.05)
  let i = 0
  while (Math.abs(x[i]) < least) i++
  return Math.max(0, i - Math.round(rate * (kind === 'held' ? 0.01 : 0.002)))
}

/** How loud it is to the ear between two times: rms after the A curve (IEC 61672), as three filters. */
function loudness(x, from, to) {
  const y = Float64Array.from(x.subarray(Math.floor(from * rate), Math.floor(to * rate)))
  const pass = (hz, twice) => {
    // One-pole high-pass sections of the A curve.
    const k = Math.exp((-2 * Math.PI * hz) / rate)
    for (let n = 0; n < (twice ? 2 : 1); n++) {
      let last = 0, out = 0
      for (let i = 0; i < y.length; i++) {
        const v = y[i]
        out = k * (out + v - last)
        last = v
        y[i] = out
      }
    }
  }
  pass(20.6, true)
  pass(107.7, false)
  pass(737.9, false)
  let sum = 0
  for (const v of y) sum += v * v
  return Math.sqrt(sum / y.length)
}

const letters = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** The MIDI number a file is named after. The libraries name their octaves one lower than usual: their C4 is C5. */
function named(file) {
  const [, letter, sharp, octave] = file.match(/_([A-G])(#?)(\d)_/)
  return letters[letter] + (sharp ? 1 : 0) + 12 * (Number(octave) + 2)
}

/** The pitch of a stretch of sound close to `near`, both as MIDI numbers, from the autocorrelation. */
function pitch(at, near) {
  const size = at.length >> 1
  const value = (lag) => {
    let a = 0, b = 0, c = 0
    for (let i = 0; i < size; i++) {
      a += at[i] * at[i + lag]
      b += at[i] * at[i]
      c += at[i + lag] * at[i + lag]
    }
    return a / Math.sqrt(b * c + 1e-20)
  }
  let period = rate / (440 * 2 ** ((near - 69) / 12))
  // Measured over more and more periods it gets more exact.
  for (let times = 1; period * times * 1.03 < size - 2; times *= 2) {
    const lag = Math.round(period * times), reach = times === 1 ? Math.ceil(lag * 0.03) : 3
    let top = lag, best = -1
    for (let l = lag - reach; l <= lag + reach; l++) {
      const v = value(l)
      if (v > best) [top, best] = [l, v]
    }
    const [p, q, r] = [value(top - 1), best, value(top + 1)]
    period = (top + (0.5 * (p - r)) / (p - 2 * q + r)) / times
  }
  return 69 + 12 * Math.log2(rate / period / 440)
}

/**
 * The pitch of a plucked string: where its first overtones lie, the strongest
 * counting most. The curve above is led astray when the lowest one is weak.
 */
function plucked(x, near) {
  const at = x.map((v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)))
  const strength = (hz) => {
    // Goertzel: how much of one frequency there is.
    const c = 2 * Math.cos((2 * Math.PI * hz) / rate)
    let a = 0, b = 0
    for (let i = 0; i < at.length; i++) [a, b] = [at[i] + c * a - b, a]
    return Math.sqrt(Math.max(0, a * a + b * b - c * a * b))
  }
  let sum = 0, weight = 0
  for (let n = 1; n <= 5; n++) {
    let best = 0, off = 0
    for (let cents = -45; cents <= 45; cents += 3) {
      const v = strength(n * 440 * 2 ** ((near - 69) / 12 + cents / 1200))
      if (v > best) [best, off] = [v, cents]
    }
    sum += best * off
    weight += best
  }
  return near + sum / weight / 100
}

/** The pitch of a whole note: a held one wavers, so it is the middle of many short stretches. */
function tuning(x, near, held) {
  const cut = (from, to) => x.subarray(Math.floor(from * rate), Math.floor(Math.min(to * rate, x.length)))
  if (!held) return plucked(cut(0.1, 0.8), near)
  const all = []
  for (let t = 0.3; t + 0.2 <= Math.min(3.7, x.length / rate); t += 0.1) all.push(pitch(cut(t, t + 0.2), near))
  return all.sort((a, b) => a - b)[all.length >> 1]
}

const index = []
const parts = []
let offset = 0
for (const note of notes) {
  let x = read(note.file)
  x = x.slice(onset(x, note.kind))
  x = x.slice(0, Math.floor(Math.min(note.seconds, x.length / rate) * rate))
  const midi = note.kind === 'struck' ? 0 : tuning(x, named(note.file), note.kind === 'held')
  const loud = note.kind === 'held' ? loudness(x, 0.3, 2.3) : note.kind === 'pluck' ? loudness(x, 0, 0.45) : loudness(x, 0, 0.25)
  const gain = Math.min(0.1 / loud, 0.89 / peakOf(x))
  const out = Math.floor((note.kind === 'struck' ? 0.35 : 0.5) * rate)
  for (let i = 0; i < x.length; i++) {
    const left = x.length - i
    x[i] *= gain * (left < out ? 0.5 - 0.5 * Math.cos((Math.PI * left) / out) : 1)
  }
  const mp3 = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libmp3lame', '-q:a', { bow: '6', horn: '6', harp: '3', drum: '3' }[note.player] ?? '5', '-f', 'mp3', '-id3v2_version', '0', '-'],
    { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 26 },
  )
  index.push({
    player: note.player,
    ...(note.stroke ? { stroke: note.stroke } : { midi: Math.round(midi * 100) / 100 }),
    ...(note.firm ? { firm: true } : {}),
    at: offset,
    size: mp3.length,
    seconds: Math.round((x.length / rate) * 100) / 100,
  })
  parts.push(mp3)
  offset += mp3.length
  console.log(note.player.padEnd(7), (note.stroke ?? midi.toFixed(2)).padEnd(6), `${(x.length / rate).toFixed(2)} s`, `${(mp3.length / 1024).toFixed(0)} kB`,
    `raised ${(20 * Math.log10(gain)).toFixed(1)} dB`, note.file.split('/').pop())
}
mkdirSync('public/assets/music', { recursive: true })
writeFileSync('public/assets/music/players.bin', Buffer.concat(parts))
writeFileSync('src/music/players.json', '[\n' + index.map((n) => '  ' + JSON.stringify(n)).join(',\n') + '\n]\n')
console.log(`${index.length} notes, ${(offset / 1024).toFixed(0)} kB`)
