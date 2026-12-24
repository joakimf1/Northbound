// Fetches the players' recordings, once and all in one file, and decodes
// those a piece needs before it is played.
import { recordingOf, recordingsUrl, type Recording } from './recordings.ts'
import type { Sound } from './perform.ts'
import type { Sample } from './stage.ts'

/** Where the note begins in a decoded recording, in seconds. */
export function beginning(data: Float32Array, rate: number) {
  let peak = 0
  for (const v of data) peak = Math.max(peak, Math.abs(v))
  const i = data.findIndex((v) => Math.abs(v) > 0.02 * peak)
  return Math.max(0, i / rate - 0.003)
}

/** The recordings some sounds are played from, every stroke of the drum included. */
export function needed(sounds: readonly Sound[]) {
  const all = new Set<Recording>()
  for (const sound of sounds) for (let turn = 0; turn < (sound.player === 'drum' ? 2 : 1); turn++) all.add(recordingOf(sound, turn))
  return all
}

export function library(audio: BaseAudioContext) {
  let file: Promise<ArrayBuffer> | undefined
  const samples = new Map<Recording, Sample>()
  return {
    sample: (recording: Recording) => samples.get(recording),
    /** Decodes what `wanted` needs. Fails when the file cannot be had. */
    async prepare(wanted: ReadonlySet<Recording>) {
      file ??= fetch(recordingsUrl).then((answer) => {
        if (!answer.ok) throw new Error(`No music: ${answer.status}`)
        return answer.arrayBuffer()
      })
      const all = await file.catch((error) => {
        file = undefined
        throw error
      })
      // All at once: one after another would cost a frame of the game each.
      await Promise.all(
        [...wanted].filter((recording) => !samples.has(recording)).map(async (recording) => {
          const buffer = await audio.decodeAudioData(all.slice(recording.at, recording.at + recording.size))
          samples.set(recording, { buffer, from: beginning(buffer.getChannelData(0), buffer.sampleRate) })
        }),
      )
    },
    /** Lets go of every recording that is not in one of these. */
    keep(...wanted: readonly ReadonlySet<Recording>[]) {
      for (const recording of samples.keys()) if (!wanted.some((set) => set.has(recording))) samples.delete(recording)
    },
  }
}
