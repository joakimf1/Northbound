// Decides what is played and when, from where the traveller is and whether
// they are fighting. Pure: music.ts asks it every frame and does what it
// says.
//
// Calm tunes come one at a time with a long silence between them, never the
// same twice in a row, and a tune that has begun is played to its end even
// if the traveller walks on. A fight breaks in at once, goes on until it has
// been quiet for a while, and is followed by silence, not by the tune it
// broke off. (The silences, the pause before a fight counts as over and
// music that goes by the number of foes near are ideas from Veloren; see
// docs/AI_HANDOFF.md.)
import { battles, type Battle, type Danger } from './battle.ts'
import { tunes, type Mood, type Tune } from './tunes.ts'

export interface Scene {
  mood: Mood
  /** 0 when no one fights the traveller. */
  danger: 0 | Danger
}

export type Order =
  /** Play this tune, once. */
  | { do: 'play'; tune: Tune }
  /** A fight begins: stop what is played and strike up. */
  | { do: 'fight'; battle: Battle }
  /** It is over: end at the next bar. */
  | { do: 'end' }

/** Seconds of silence: before the first tune, after one in a village and out in the land, at the most when coming home, and after a fight. PROPOSED. */
export const silence = { first: [7, 14], village: [55, 110], land: [80, 170], home: [8, 18], fight: [45, 80] } as const
/** Seconds a fight must have lasted to be heard, and must have been still to be over. */
export const alarm = 0.35, calm = 4.5

const settled = (mood: Mood) => mood === 'village' || mood === 'evening'

export class Conductor {
  /** Seconds left of the tune that is being played, and of the silence after it. */
  private playing = 0
  private rest: number
  private lastTune = ''
  private lastBattle = ''
  private mood?: Mood
  /** Seconds there has been danger, and none. */
  private unrest = 0
  private still = 0
  fighting = false
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
    this.rest = this.between(silence.first)
  }

  private between([least, most]: readonly [number, number]) {
    return least + (most - least) * this.random()
  }

  private pick<T extends { id: string }>(all: readonly T[], last: string) {
    const others = all.length > 1 ? all.filter((one) => one.id !== last) : all
    return others[Math.min(others.length - 1, Math.floor(this.random() * others.length))]!
  }

  /** Tells how many seconds the tune takes that was asked for. */
  lasts(seconds: number) {
    this.playing = seconds
  }

  step(dt: number, { mood, danger }: Scene): Order | undefined {
    if (this.mood && settled(mood) && !settled(this.mood)) this.rest = Math.min(this.rest, this.between(silence.home))
    this.mood = mood
    this.unrest = danger ? this.unrest + dt : 0
    this.still = danger ? 0 : this.still + dt
    if (this.fighting) {
      if (this.still < calm) return
      this.fighting = false
      this.rest = this.between(silence.fight)
      return { do: 'end' }
    }
    if (this.unrest >= alarm) {
      this.fighting = true
      this.playing = 0
      const battle = this.pick(battles, this.lastBattle)
      this.lastBattle = battle.id
      return { do: 'fight', battle }
    }
    if ((this.playing -= dt) > 0) return
    this.playing = 0
    if ((this.rest -= dt) > 0) return
    const tune = this.pick(tunes.filter((t) => t.moods.includes(mood)), this.lastTune)
    this.lastTune = tune.id
    // lasts() tells better.
    this.playing = 90
    this.rest = this.between(settled(mood) ? silence.village : silence.land)
    return { do: 'play', tune }
  }
}
