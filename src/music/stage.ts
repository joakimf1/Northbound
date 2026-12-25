// Makes the sounds of perform.ts and battle.ts heard: every player has a
// place from left to right and a share of the room (room.ts), and every
// sound is a recording played a little faster or slower, softer or duller by
// how hard it is struck. Works on any audio context, so that the same code
// can also write the music to a file.
import type { Player, Sound } from './perform.ts'
import { recordingOf, type Recording } from './recordings.ts'
import { room } from './room.ts'

/** A decoded recording, and where in it the note begins: MP3 puts a little silence in front. */
export interface Sample {
  buffer: AudioBuffer
  from: number
}

interface Seat {
  /** −1 left … 1 right. */
  side: number
  loud: number
  /** How much of him comes back from the room. */
  room: number
  /** Seconds to swell in and to die away. */
  rise: number
  fall: number
  /** The highest tones that are heard when he plays as softly and as hard as he can, in hertz. */
  dull: number
  bright: number
}

const seats: Record<Player, Seat> = {
  lyre: { side: -0.2, loud: 1.2, room: 0.36, rise: 0.002, fall: 0.3, dull: 2600, bright: 14000 },
  harp: { side: 0.12, loud: 0.75, room: 0.4, rise: 0.002, fall: 0.35, dull: 2200, bright: 14000 },
  flute: { side: 0.26, loud: 1.25, room: 0.55, rise: 0.045, fall: 0.11, dull: 3500, bright: 9000 },
  bow: { side: 0.06, loud: 1.4, room: 0.32, rise: 0.07, fall: 0.16, dull: 1100, bright: 6500 },
  shiver: { side: -0.35, loud: 0.8, room: 0.5, rise: 0.9, fall: 0.5, dull: 900, bright: 5000 },
  horn: { side: 0.32, loud: 0.95, room: 0.6, rise: 0.06, fall: 0.22, dull: 500, bright: 2600 },
  drum: { side: 0, loud: 1.5, room: 0.24, rise: 0, fall: 0.55, dull: 1600, bright: 11000 },
}

/** Sounds are handed to the browser this many seconds before they are due, so that a slow frame is not heard. */
export const ahead = 1.2

/** One piece of music being played. */
export interface Piece {
  /** The context's time when it began. */
  readonly began: number
  /** Adds sounds, `at` seconds after the piece began. */
  add(sounds: readonly Sound[], at?: number): void
  /** Hands over what is due soon, or before `to`; call it often. */
  step(to?: number): void
  /** Lets it die away over so many seconds, from now or from the context's time `at`, and be gone. */
  hush(seconds: number, at?: number): void
  /** Whether anything of it is still to come or to be heard. */
  readonly over: boolean
}

export function stage(audio: BaseAudioContext, out: AudioNode, sample: (recording: Recording) => Sample | undefined, random: () => number = Math.random) {
  const hall = audio.createConvolver(), answer = room(audio.sampleRate, random)
  const buffer = audio.createBuffer(2, answer[0].length, audio.sampleRate)
  buffer.copyToChannel(answer[0], 0)
  buffer.copyToChannel(answer[1], 1)
  hall.normalize = false
  hall.buffer = buffer
  hall.connect(out)

  return {
    /** A piece that begins at the context's time `began`; `loud` makes all of it louder or softer. */
    piece(began: number, loud = 1): Piece {
      const queue: (Sound & { due: number })[] = [], places = new Map<Player, AudioNode>(), turns = new Map<string, number>()
      const curtain = audio.createGain(), echo = audio.createGain(), ringing = new Set<AudioBufferSourceNode>()
      curtain.gain.value = echo.gain.value = loud
      curtain.connect(out)
      echo.connect(hall)
      let ends = began, gone = false, falling = false
      const place = (player: Player) => {
        let node = places.get(player)
        if (!node) {
          const seat = seats[player], pan = audio.createStereoPanner(), send = audio.createGain()
          pan.pan.value = seat.side
          send.gain.value = seat.room
          pan.connect(curtain)
          pan.connect(send).connect(echo)
          places.set(player, (node = pan))
        }
        return node
      }
      const leave = () => {
        gone = true
        queue.length = 0
        curtain.disconnect()
        echo.disconnect()
        for (const node of places.values()) node.disconnect()
      }
      function play(sound: Sound, due: number) {
        const kind = sound.stroke ?? sound.player, turn = turns.get(kind) ?? 0, recording = recordingOf(sound, turn)
        turns.set(kind, turn + 1)
        const it = sample(recording)
        if (!it) return
        const seat = seats[sound.player], from = Math.max(due, audio.currentTime), late = from - due
        // Something held the game up: a stroke that comes much too late is better left out.
        if (late > 0.2) return
        const source = audio.createBufferSource(), tone = audio.createBiquadFilter(), gain = audio.createGain()
        const { force } = sound, held = !['lyre', 'harp', 'drum'].includes(sound.player)
        source.buffer = it.buffer
        source.playbackRate.value = sound.player === 'drum'
          ? 0.985 + 0.03 * random()
          : 2 ** ((sound.pitch - recording.midi! + (random() - 0.5) * 0.05) / 12)
        tone.type = 'lowpass'
        tone.Q.value = 0.4
        tone.frequency.value = seat.dull * (seat.bright / seat.dull) ** force
        const loud = seat.loud * force ** 1.25
        // Joined to the note before: no new breath and no new stroke, only a glide into it.
        const rise = held ? Math.min(sound.slur ? 0.07 : seat.rise * (sound.long > 2.5 ? 4 : 1), sound.long * 0.4) : 0
        const until = from + sound.long
        gain.gain.setValueAtTime(rise ? 0 : loud, from)
        if (rise) gain.gain.linearRampToValueAtTime(loud, from + rise)
        gain.gain.setValueAtTime(loud, Math.max(from + rise, until))
        gain.gain.setTargetAtTime(0, Math.max(from + rise, until), seat.fall / 3)
        source.connect(tone).connect(gain).connect(place(sound.player))
        source.start(from, it.from + (sound.slur ? 0.14 : 0))
        source.stop(until + seat.fall * 2.2)
        ringing.add(source)
        ends = Math.max(ends, until)
        source.onended = () => {
          ringing.delete(source)
          source.disconnect()
          tone.disconnect()
          gain.disconnect()
        }
      }
      return {
        began,
        add(sounds, at = 0) {
          for (const sound of sounds) queue.push({ ...sound, due: began + at + sound.at })
          queue.sort((a, b) => a.due - b.due)
        },
        step(to = audio.currentTime + ahead) {
          if (gone) return
          while (queue.length && queue[0]!.due < to) {
            const sound = queue.shift()!
            play(sound, sound.due)
          }
          if (!queue.length && !ringing.size && audio.currentTime > ends + 2.5) leave()
        },
        hush(seconds, at = audio.currentTime) {
          if (gone || falling) return
          falling = true
          for (const sound of queue.splice(0)) if (sound.due < at) play(sound, sound.due)
          for (const node of [curtain, echo]) {
            node.gain.setValueAtTime(loud, at)
            node.gain.setTargetAtTime(0, at, seconds / 4)
          }
          for (const source of ringing) source.stop(at + seconds * 1.5)
          ends = at + seconds * 1.5
        },
        get over() {
          return gone
        },
      }
    },
  }
}
