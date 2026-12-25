import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { battles, closing, opening, twoBars } from '../src/music/battle.ts'
import { alarm, calm, Conductor, silence, type Order, type Scene } from '../src/music/conductor.ts'
import { beginning, needed } from '../src/music/library.ts'
import { read } from '../src/music/notation.ts'
import { chordOf, perform, type Sound } from '../src/music/perform.ts'
import { recordingOf, recordings } from '../src/music/recordings.ts'
import { room } from '../src/music/room.ts'
import { dangerFrom, moodAt } from '../src/music/scene.ts'
import { tunes } from '../src/music/tunes.ts'
import { iron, vik } from '../src/world/hrafnfjord.ts'

const seeded = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32

test('notes are read as ABC writes them', () => {
  assert.deepEqual(read('C c, c').notes.map((n) => n.pitch), [60, 60, 72])
  assert.deepEqual(read("^F _B, d'2 z/ e3/2").notes.map((n) => [n.pitch, n.at, n.long]), [[66, 0, 1], [58, 1, 1], [86, 2, 2], [76, 4.5, 1.5]])
  assert.deepEqual(read('D2 A2 A2 | D6').bars, [6, 12])
  assert.deepEqual(read('(de) (fg) a').notes.map((n) => n.slur), [false, true, false, true, false])
  assert.deepEqual(read('{g}a2 b').notes.map((n) => n.grace), [79, undefined])
  assert.throws(() => read('D2 H2'), /Not a note: "H2"/)
})

test('every bar of every tune is full and has its chord', () => {
  assert.equal(new Set(tunes.map((t) => t.id)).size, tunes.length)
  for (const tune of tunes) {
    for (const [id, part] of Object.entries(tune.parts)) {
      const { notes, bars } = read(part.tune), chords = part.chords.split(' ')
      assert.deepEqual(bars, chords.map((_, i) => (i + 1) * tune.bar), `${tune.id} ${id}`)
      // A note may rub against its chord (a half-tone from one of its notes)
      // only in passing, or on the first beat when it leans down into it.
      for (const [i, note] of notes.entries()) {
        const chord = chordOf(chords[Math.floor(note.at / tune.bar)]!).map((p) => p % 12)
        const rubs = chord.some((p) => [1, 11].includes((note.pitch - p + 120) % 12)) && !chord.includes(note.pitch % 12)
        const leans = [1, 2].includes(note.pitch - (notes[i + 1]?.pitch ?? 0))
        assert.ok(!rubs || (note.long <= tune.beat && (note.at % tune.bar !== 0 || leans)), `${tune.id} ${id}: ${note.pitch} at ${note.at} rubs`)
      }
    }
    for (const section of tune.plan) {
      assert.ok(tune.parts[section.part], tune.id)
      for (const line of [section.under, section.drum]) assert.ok(!line || tune.bar % line.length === 0, tune.id)
    }
    // It comes home at the end.
    const last = tune.plan.filter((s) => s.lead).at(-1)!, part = tune.parts[last.part]!
    const home = part.chords.split(' ').at(-1)!
    assert.equal(read(part.tune).notes.at(-1)!.pitch % 12, chordOf(home)[0]! % 12, tune.id)
  }
  for (const battle of battles)
    for (const line of [...battle.bass, ...battle.line, ...battle.horn])
      assert.deepEqual(read(line).bars, [1, 2, 3, 4].map((n) => n * battle.bar), battle.id)
})

test('there is a tune for every place and hour, and more than one', () => {
  for (const mood of ['village', 'evening', 'road', 'night', 'sea'] as const)
    assert.ok(tunes.filter((t) => t.moods.includes(mood)).length >= (mood === 'sea' ? 1 : 2), mood)
})

const playable = (sounds: readonly Sound[], what: string) => {
  let before = -1
  for (const sound of sounds) {
    assert.ok(sound.at >= 0 && sound.at >= before && sound.long > 0, `${what}: ${JSON.stringify(sound)}`)
    assert.ok(sound.force > 0 && sound.force <= 1, `${what}: ${JSON.stringify(sound)}`)
    before = sound.at
    const recording = recordingOf(sound)
    assert.equal(recording.player, sound.player)
    if (sound.player === 'drum') assert.equal(recording.stroke, sound.stroke)
    else {
      // Played more than a tone away from the recording, an instrument changes its voice.
      assert.ok(Math.abs(recording.midi! - sound.pitch) <= 2.3, `${what}: ${sound.player} ${sound.pitch} from ${recording.midi}`)
      if (!['lyre', 'harp'].includes(sound.player))
        assert.ok(sound.long <= recording.seconds * 2 ** ((recording.midi! - sound.pitch) / 12) + 0.3, `${what}: ${sound.player} ${sound.pitch} runs out after ${recording.seconds} of ${sound.long.toFixed(1)} s`)
    }
  }
}

test('every tune can be played by the players, and never twice in the same way', () => {
  for (const tune of tunes) {
    const { sounds, long } = perform(tune, seeded(1))
    playable(sounds, tune.id)
    assert.ok(long > 50 && long < 110, `${tune.id} lasts ${long.toFixed(0)} s`)
    assert.ok(sounds.at(-1)!.at < long)
    assert.deepEqual(perform(tune, seeded(1)).sounds, sounds)
    assert.notDeepEqual(perform(tune, seeded(2)).sounds, sounds)
  }
})

test('a fight goes on for as long as it lasts, and grows with the danger', () => {
  for (const battle of battles) {
    playable(opening(battle).sort((a, b) => a.at - b.at), battle.id)
    playable(closing(battle, seeded(1)).sounds.sort((a, b) => a.at - b.at), battle.id)
    const weight = [1, 2, 3].map((danger) => {
      let sum = 0
      for (let half = 0; half < 24; half++) {
        const { sounds, long } = twoBars(battle, half, danger as 1 | 2 | 3, seeded(half + 1))
        playable(sounds, `${battle.id} ${danger}`)
        assert.ok(Math.abs(long - (2 * battle.bar * 60) / battle.pace / battle.beat) < 1e-9)
        assert.ok(sounds.every((s) => s.at < long))
        // The great drum opens every bar.
        const bar = long / 2
        for (const b of [0, 1]) assert.ok(sounds.some((s) => s.stroke === 'great' && Math.abs(s.at - b * bar) < 0.02), battle.id)
        for (const s of sounds) sum += s.force
      }
      return sum
    })
    assert.ok(weight[0]! < weight[1]! && weight[1]! < weight[2]!, `${battle.id} ${weight}`)
  }
})

test('the file of recordings holds what the list says', () => {
  const file = readFileSync(new URL('../public/assets/music/players.bin', import.meta.url))
  let at = 0
  for (const recording of recordings) {
    assert.equal(recording.at, at)
    // An MP3 frame begins with eleven set bits.
    assert.ok(file[at] === 0xff && (file[at + 1]! & 0xe0) === 0xe0, `at ${at}`)
    at += recording.size
  }
  assert.equal(at, file.length)
  assert.ok(file.length < 2.5e6)
  // Nothing is carried that is never played.
  const used = new Set([...tunes.flatMap((t) => [...needed(perform(t, seeded(1)).sounds)]), ...battles.flatMap((b) => [
    ...needed(opening(b)), ...needed(closing(b, seeded(1)).sounds),
    ...[1, 2, 3].flatMap((d) => Array.from({ length: 12 }, (_, half) => [...needed(twoBars(b, half, d as 1 | 2 | 3, seeded(half)).sounds)]).flat()),
  ])])
  assert.deepEqual(recordings.filter((r) => !used.has(r)), [])
})

/** Lets the conductor work for so many seconds; what it orders and when. */
function rehearse(conductor: Conductor, seconds: number, scene: (t: number) => Scene) {
  const orders: (Order & { t: number })[] = []
  for (let i = 0; i < seconds * 20; i++) {
    const order = conductor.step(0.05, scene(i / 20))
    if (!order) continue
    orders.push({ ...order, t: i / 20 })
    if (order.do === 'play') conductor.lasts(60)
  }
  return orders
}

test('calm tunes come one at a time, with silence between them', () => {
  const at = { mood: 'village', danger: 0 } as const
  for (let seed = 1; seed < 12; seed++) {
    const orders = rehearse(new Conductor(seeded(seed)), 1500, () => at)
    assert.ok(orders.length > 7 && orders.every((o) => o.do === 'play' && o.tune.moods.includes('village')))
    assert.ok(orders[0]!.t >= silence.first[0] - 0.1 && orders[0]!.t <= silence.first[1] + 0.1)
    for (let i = 1; i < orders.length; i++) {
      const [a, b] = [orders[i - 1]!, orders[i]!], pause = b.t - a.t - 60
      assert.ok(pause >= silence.village[0] - 0.2 && pause <= silence.village[1] + 0.2, `${pause}`)
      assert.ok(a.do === 'play' && b.do === 'play' && a.tune.id !== b.tune.id)
    }
  }
})

test('coming home from the road the village is soon heard', () => {
  for (let seed = 1; seed < 12; seed++) {
    // The first tune on the road ends at 74 s at the latest.
    const orders = rehearse(new Conductor(seeded(seed)), 130, (t) => ({ mood: t < 80 ? 'road' : 'evening', danger: 0 }))
    const home = orders.find((o) => o.t > 80)!
    assert.ok(home.t <= 80 + silence.home[1] + 0.2 && home.do === 'play' && home.tune.moods.includes('evening'), `${home.t}`)
  }
})

test('a fight breaks in at once, lasts through short lulls and is followed by silence', () => {
  for (let seed = 1; seed < 12; seed++) {
    const orders = rehearse(new Conductor(seeded(seed)), 200, (t) => ({
      // A flicker at 20 s, then a fight from 30 to 60 with a pause in it.
      mood: 'road', danger: (t > 20 && t < 20.2) || (t >= 30 && t < 44) || (t >= 47 && t < 60) ? 2 : 0,
    }))
    const fights = orders.filter((o) => o.do === 'fight'), ends = orders.filter((o) => o.do === 'end')
    assert.equal(fights.length, 1)
    assert.ok(Math.abs(fights[0]!.t - 30 - alarm) < 0.11)
    assert.equal(ends.length, 1)
    assert.ok(Math.abs(ends[0]!.t - 60 - calm) < 0.11)
    assert.ok(!orders.some((o) => o.do === 'play' && o.t > 30 && o.t < ends[0]!.t + silence.fight[0] - 0.2))
    assert.ok(orders.some((o) => o.do === 'play' && o.t > ends[0]!.t))
  }
})

test('the music knows where the traveller is and who is against them', () => {
  assert.equal(moodAt({ x: 0, z: 10 }, 12, false), 'village')
  assert.equal(moodAt({ x: 0, z: 10 }, 19, false), 'evening')
  assert.equal(moodAt({ x: 0, z: 10 }, 2, false), 'evening')
  assert.equal(moodAt(vik, 12, false), 'village')
  assert.equal(moodAt(vik, 12, false, false), 'road')
  assert.equal(moodAt({ x: 80, z: 400 }, 19, false, true), 'evening')
  assert.equal(moodAt(iron, 12, false), 'village')
  assert.equal(moodAt({ x: 80, z: 400 }, 12, false), 'road')
  assert.equal(moodAt({ x: 80, z: 400 }, 23, false), 'night')
  assert.equal(moodAt({ x: 0, z: -40 }, 12, true), 'sea')
  const foe = (id: string, x: number, state = {}) => ({ id, capsule: { x, z: 0 }, health: () => ({ hp: 2, player: 3, engaged: true, ...state }) })
  const here = { x: 0, z: 0 }
  assert.equal(dangerFrom([{ id: 'dummy', capsule: here }, foe('wolf', 5, { engaged: false }), foe('raider', 60), foe('outlaw', 3, { hp: 0 })], here), 0)
  assert.equal(dangerFrom([foe('partner', 2)], here), 1)
  assert.equal(dangerFrom([foe('partner', 2, { player: 1 })], here), 1)
  assert.equal(dangerFrom([foe('outlaw', 2)], here), 2)
  assert.equal(dangerFrom([foe('outlaw', 2, { player: 1 })], here), 3)
  assert.equal(dangerFrom([foe('raider', 2), foe('raider/flank', 6)], here), 3)
})

test('the room answers softly and dies away', () => {
  const [left, right] = room(24000, seeded(9))
  const power = (x: Float32Array, a: number, b: number) => x.subarray(a * 24000, b * 24000).reduce((s, v) => s + v * v, 0) / (b - a)
  for (const ear of [left, right]) {
    assert.ok(Math.abs(ear.reduce((s, v) => s + v * v, 0) - 1) < 1e-3)
    assert.ok(power(ear, 0.05, 0.25) > 20 * power(ear, 0.9, 1.1) && power(ear, 0.9, 1.1) > 20 * power(ear, 1.9, 2.1))
  }
  // Not the same in both ears, or it would sit in the middle of the head.
  const both = left.reduce((s, v, i) => s + v * right[i]!, 0)
  assert.ok(Math.abs(both) < 0.35, `${both}`)
})

test('a recording begins where its note does', () => {
  const data = new Float32Array(4800)
  for (let i = 1200; i < 4800; i++) data[i] = Math.sin(i / 9) * Math.exp(-(i - 1200) / 2000)
  assert.ok(Math.abs(beginning(data, 48000) - (0.025 - 0.003)) < 0.0005)
})
