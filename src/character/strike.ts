// One attack with a drawn weapon, kept free of three.js so it can be tested.
// From presses of the attack button and the frame time it decides when the
// stroke plays, where in its clip, how strongly it shows, when the blade can
// hit, when the player is committed to it and how far the body is turned
// to aim the clip's lunge straight ahead. A press while sheathed draws
// first; a press during a stroke is remembered and plays next.
import type { Sheath } from './draw.ts'

export interface Stroke {
  /** Part of the clip that is played, in clip seconds. */
  from: number
  to: number
  /** Playback rate: clip seconds per real second. */
  rate: number
  /** Clip seconds in which the blade can hit. */
  hit: readonly [number, number]
  /** Movement is locked from the start until this clip time. */
  commit: number
  /** A press after this clip time is not remembered (too late to chain). */
  buffer: number
  /**
   * The clip lunges off to one side; the body is turned by `turn` radians
   * (positive to the right) while the lunge plays, eased in over `turnIn`
   * and out over `turnOut` (clip seconds), when the feet are moving anyway.
   */
  turn: number
  turnIn: readonly [number, number]
  turnOut: readonly [number, number]
}

/**
 * Seax_Stab (retargeted from the owner's Meshy `stab3`): a wind-up, a lunge
 * whose point travels about a metre forward between 0.55 and 0.9 s, a hold
 * and a recovery. Measured from the point's path (docs/ASSET_INTAKE.md):
 * the lunge heads 47° left of the starting facing.
 */
export const seaxStab: Readonly<Stroke> = {
  from: 0.15,
  to: 2.45,
  rate: 1.7,
  hit: [0.56, 1.2],
  commit: 1.7,
  buffer: 2.3,
  turn: 0.82,
  turnIn: [0.3, 0.62],
  turnOut: [1.5, 2.3],
}

/** Seconds to fade the stroke in and out. */
const fade = { in: 0.1, out: 0.22 }

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type Attack = 'light' | 'heavy' | 'bash' | 'throw' | 'counter' | 'kick'

export class Strike {
  kind: Attack = 'light'
  private next: Attack = 'light'
  private pace = 1
  private nextPace = 1
  /** True while a stroke plays. */
  playing = false
  /** Current time in the stroke clip, in clip seconds. */
  time = 0
  /** 0–1 share of the pose the stroke supplies. */
  weight = 0
  /** Counts strokes, so a target is hit at most once per stroke. */
  count = 0
  /** Alternate only on buffered attacks. A fresh press always opens normally. */
  followUp = false
  /** A press waiting to play. */
  queued = false
  readonly stroke: Readonly<Stroke>
  constructor(stroke = seaxStab) {
    this.stroke = stroke
  }

  /**
   * The attack button. Draws a sheathed weapon first (and strikes once it
   * is out). Returns false when the press is ignored.
   */
  press(sheath: Sheath, kind: Attack='light', pace=1) {
    if (sheath.state === 'sheathing') return false
    if (this.playing && this.time > this.stroke.buffer) return false
    if (sheath.state === 'sheathed') sheath.toggle()
    if (this.playing && (this.kind==='throw' || kind==='throw')) return false
    this.next = kind
    this.nextPace = pace
    this.queued = true
    return true
  }

  /** Stops at once (sheathed, unequipped, reset). */
  reset() {
    this.playing = false
    this.kind = this.next = 'light'
    this.followUp = false
    this.queued = false
    this.time = 0
    this.weight = 0
  }

  /** True while the blade can hit. */
  get cutting() {
    const [a, b] = this.stroke.hit
    if (this.kind==='kick') return this.playing && this.time>=.57 && this.time<=.97
    return this.kind!=='throw' && this.playing && this.time >= a && this.time <= b
  }

  /** True while the player is committed: no walking, no drawing. */
  get committed() {
    return this.playing && this.time < this.stroke.commit
  }

  /** Radians to turn the body so the lunge goes where the player faces. */
  get turn() {
    if (!this.playing || this.kind==='kick') return 0
    const s = this.stroke
    return (
      s.turn *
      smooth(s.turnIn[0], s.turnIn[1], this.time) *
      (1 - smooth(s.turnOut[0], s.turnOut[1], this.time))
    )
  }

  update(dt: number, sheath: Sheath) {
    const step = Math.max(0, dt)
    const s = this.stroke
    if (sheath.state !== 'drawn' && sheath.state !== 'drawing') this.reset()
    const chaining = this.playing
    if (this.playing) {
      this.time += step * s.rate * this.pace
      if (this.time >= s.to) {
        this.time = s.to
        this.playing = false
      }
    }
    if (!this.playing && this.queued && sheath.state === 'drawn') {
      this.queued = false
      this.playing = true
      this.time = s.from
      this.kind=this.next
      this.pace=this.nextPace * ({light:1,heavy:.73,bash:1.46,throw:1.2,counter:1.55,kick:1.43})[this.kind]
      this.followUp = this.kind==='heavy' || (this.kind==='light' && chaining && !this.followUp)
      this.count++
    }
    const target = this.playing ? 1 : 0
    const rate = target > this.weight ? fade.in : fade.out
    this.weight += Math.max(-step / rate, Math.min(step / rate, target - this.weight))
  }
}
