// Music in the game: opens the browser's sound at the first key or touch,
// fetches the players' recordings, and carries out what the conductor
// decides. The slider in the View panel sets how loud it is; at 0 nothing is
// fetched and nothing plays.
import { battles, closing, opening, twoBars, type Battle, type Danger } from './battle.ts'
import { Conductor, type Scene } from './conductor.ts'
import { library, needed } from './library.ts'
import { perform, type Player, type Sound } from './perform.ts'
import type { Recording } from './recordings.ts'
import { ahead, stage, type Piece } from './stage.ts'
import type { Tune } from './tunes.ts'
import { onSign } from '../ui/first-sign.ts'

/** What someone who cannot hear it reads (Settings → Captions). */
const captions: Partial<Record<Player, string>> = {
  lyre: 'A lyre plays', harp: 'A harp plays', flute: 'A flute plays', bow: 'A bowed lyre plays',
}
const caption = (tune: Tune) => captions[tune.plan.find((section) => section.lead)?.lead?.[0]?.[0] ?? 'harp']!

/** Every recording a fight can need. */
function forBattle() {
  const sounds: Sound[] = []
  for (const battle of battles) {
    sounds.push(...opening(battle), ...closing(battle, () => 0.5).sounds)
    for (const danger of [1, 2, 3] as const)
      for (let half = 0; half < 12; half++) sounds.push(...twoBars(battle, half, danger, () => 0.5).sounds)
  }
  return needed(sounds)
}

/** How loud a fight is beside a tune: its drums must leave room for the blows. */
const calmly = 1.15, fiercely = 0.9

export function music(say: (line: string) => void) {
  const slider = document.querySelector<HTMLInputElement>('#music')!, label = document.querySelector('#loudness')!
  const conductor = new Conductor()
  let audio: AudioContext | undefined
  let volume: GainNode | undefined
  let books: ReturnType<typeof library> | undefined
  let band: ReturnType<typeof stage> | undefined
  /** What a fight needs is made ready at once and kept, for it begins without warning. */
  let armed: Set<Recording> | undefined
  /** The piece that is heard; an earlier one may still be dying away. */
  let piece: Piece | undefined
  const leaving = new Set<Piece>()
  let fight: { battle: Battle; half: number; next: number } | undefined

  const failed = (error: unknown) => console.warn('No music', error)
  // At 60 % it lies a little over the footsteps and the sounds of the village
  // (measured: −31 LUFS against −35).
  const loudness = () => 0.4 * (slider.valueAsNumber / 100) ** 2
  function start() {
    if (!slider.valueAsNumber || !window.AudioContext) return
    if (audio) {
      if (!document.hidden) void audio.resume().catch(() => {})
      return
    }
    try {
      audio = new AudioContext({ latencyHint: 'playback' })
      volume = audio.createGain()
      volume.gain.value = loudness()
      // Keeps the hardest strokes from breaking up. The browser makes up for
      // what it takes away; `level` gives that back.
      const limit = audio.createDynamicsCompressor(), level = audio.createGain()
      limit.threshold.value = -8
      limit.knee.value = 0
      limit.ratio.value = 20
      limit.attack.value = 0.002
      limit.release.value = 0.2
      level.gain.value = 10 ** (-(8 - 8 / 20) * 0.6 / 20)
      volume.connect(limit).connect(level).connect(audio.destination)
      books = library(audio)
      band = stage(audio, volume, books.sample)
      armed = forBattle()
      void books.prepare(armed).catch(failed)
    } catch {
      audio = undefined
    }
  }
  const told = () => {
    label.textContent = slider.valueAsNumber ? slider.value + '%' : 'Off'
  }
  told()
  slider.addEventListener('input', () => {
    told()
    volume?.gain.setTargetAtTime(loudness(), audio!.currentTime, 0.05)
    if (slider.valueAsNumber) start()
    else void audio?.suspend()
  })
  onSign(start)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void audio?.suspend()
    else if (slider.valueAsNumber) void audio?.resume()
  })

  const playing = (name: string) => {
    slider.dataset.playing = name
  }
  playing('')
  function hush(seconds: number, at?: number) {
    if (!piece) return
    piece.hush(seconds, at)
    leaving.add(piece)
    piece = undefined
  }
  async function play(tune: Tune) {
    const { sounds, long } = perform(tune, Math.random), wanted = needed(sounds)
    conductor.lasts(long)
    books!.keep(wanted, armed!)
    await books!.prepare(wanted)
    if (conductor.fighting) return
    piece = band!.piece(audio!.currentTime + 0.2, calmly)
    piece.add(sounds)
    piece.step()
    playing(tune.id)
    say(caption(tune))
  }

  async function strikeUp(battle: Battle) {
    await books!.prepare(armed!)
    if (!conductor.fighting || fight) return
    hush(1.1)
    piece = band!.piece(audio!.currentTime + 0.1, fiercely)
    piece.add(opening(battle))
    fight = { battle, half: 0, next: 0 }
    goOn()
    playing(battle.id)
    say('War drums')
  }

  function end() {
    const { battle } = fight!, bar = (60 / battle.pace / battle.beat) * battle.bar
    // The bar that is being played is played out.
    const at = piece!.began + Math.ceil((audio!.currentTime + 0.15 - piece!.began) / bar) * bar
    hush(0.3, at)
    piece = band!.piece(at, fiercely)
    piece.add(closing(battle, Math.random).sounds)
    piece.step()
    fight = undefined
  }

  let danger: Danger = 2
  /** Hands over what is due soon, and writes the fight on before it runs out. */
  function goOn() {
    while (fight && piece!.began + fight.next < audio!.currentTime + ahead + 0.3) {
      const two = twoBars(fight.battle, fight.half, danger, Math.random)
      piece!.add(two.sounds, fight.next)
      fight.half++
      fight.next += two.long
    }
    piece?.step()
  }

  return (dt: number, scene: Scene) => {
    if (!audio || !band || audio.state !== 'running' || !slider.valueAsNumber) return
    if (scene.danger) danger = scene.danger
    const order = conductor.step(Math.min(dt, 0.5), scene)
    if (order?.do === 'play') void play(order.tune).catch(failed)
    if (order?.do === 'fight') void strikeUp(order.battle).catch(failed)
    if (order?.do === 'end' && fight) end()
    goOn()
    for (const old of leaving) {
      old.step()
      if (old.over) leaving.delete(old)
    }
    if (piece?.over) {
      piece = undefined
      playing('')
    }
  }
}
