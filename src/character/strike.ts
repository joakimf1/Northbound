// One attack with a drawn weapon, kept free of three.js so it can be tested.
// From presses of the attack button and the frame time it decides when the
// stroke plays, where in its clip, how strongly it shows, when the blade can
// hit, when the player is committed to it and how far the body is turned
// to aim the clip's lunge straight ahead. A press while sheathed draws
// first; a press during a stroke is remembered and plays next.
import { advanceStroke, type Style } from './weapon-motion.ts'
import type { Sheath } from './draw.ts'

export interface Stroke {
  /** Part of the clip that is played, in clip seconds. */
  from: number
  to: number
  /** Playback rate: clip seconds per real second. */
  rate: number
  /** Clip seconds in which the blade can hit. */
  hit: readonly [number, number]
  /** Footwork stays in the attack stance until this clip time. */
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
  finishing = false
  // A heavy attack is still a real sweep. Never award a hit from proximity.
  focus(distance: number, low: boolean, remaining?: number) {
    this.targetDistance = distance
    this.low = low && this.kind !== 'throw' && this.kind !== 'kick'
    this.finishing = this.kind === 'heavy' && remaining === 1 && distance <= 2.25
  }
  get force() {
    if (this.finishing) return 1
    const base = this.style === 'dane' ? .8 : this.style === 'axe' ? .69 :
      this.style === 'longSpear' ? .67 : this.style ? .58 : this.kind === 'kick' ? .68 : .46
    return Math.min(.98, base + (this.kind === 'heavy' ? .19 : this.chain * .045))
  }
  // Settle over the back foot, drive through and recover. Clip time also
  // controls the wrists, so contact and a caught blade arrest the transfer.
  get drive() {
    if (!this.playing || this.kind === 'throw' || this.kind === 'kick') return 0
    const t = this.sample
    const wind = smooth(.15, .46, t) * (1 - smooth(.46, .72, t))
    const push = smooth(.46, .91, t) * (1 - smooth(1.12, 1.8, t))
    return (push - .53 * wind) * (this.finishing ? 1.35 : this.force) * (1 - this.release)
  }
  targetDistance=Infinity
  low = false
  // Draw a long point back through the palm when the opponent gets inside
  // the normal thrust. The actual collision edge follows the weapon.
  get shortGrip(){
    if(!this.playing || this.kind==='throw' || this.kind==='kick')return 0
    const t=this.sample
    return (1-smooth(1.42,2.36,this.targetDistance))*smooth(.15,.56,t)*(1-smooth(1.18,1.8,t))*(1-this.release)
  }
  get dip() {
    if(!this.low || !this.playing)return 0
    return smooth(.18,.69,this.sample)*(1-smooth(1.13,1.68,this.sample))*(1-this.release)
  }
  kind: Attack = 'light'
  private next: Attack = 'light'
  private nextStyle?: Style
  style?: Style
  /** 0 opens the chain. 1 and 2 are the two buffered light cuts. */
  chain = 0
  private lead = 0
  private contactAge = Infinity
  private caughtAt?: number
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
  /** Use the overhand/second attack path. The seax alternates its two clips. */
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
  press(sheath: Sheath, kind: Attack = 'light', pace = 1, style?: Style) {
    if (sheath.state === 'sheathing') return false
    if (this.playing && this.time > this.stroke.buffer) return false
    if (sheath.state === 'sheathed') sheath.toggle()
    if (this.playing && (this.kind === 'throw' || kind === 'throw')) return false
    this.nextStyle = kind === 'light' || kind === 'heavy' || kind === 'counter' ? style : undefined
    this.next = kind
    this.nextPace = pace
    this.queued = true
    return true
  }

  /** Stops at once (sheathed, unequipped, reset). */
  reset() {
    this.playing = false
    this.finishing = false
    this.targetDistance=Infinity
    this.low=false
    this.kind = this.next = 'light'
    this.followUp = false
    this.style = this.nextStyle = undefined
    this.chain = this.lead = 0
    this.clearContact()
    this.queued = false
    this.time = 0
    this.weight = 0
  }

  private clearContact() {
    this.contactAge = Infinity
    this.caughtAt = undefined
  }

  // A yielding target gives a small kick. A guard catches the blade and
  // closes its damage window, while the recovery clock keeps running.
  contact(blocked = false) {
    if (!this.cutting || (!blocked && !this.style)) return
    if (blocked) this.caughtAt = this.time
    if (blocked || this.contactAge === Infinity) this.contactAge = 0
  }

  get caught() {
    return this.caughtAt !== undefined
  }
  get recoil() {
    const age = this.contactAge
    return (
      smooth(0, 0.053, age) *
      (1 - smooth(0.053, this.caught ? 0.35 : 0.21, age)) *
      (this.caught ? 1 : 0.32)
    )
  }
  get sample() {
    return this.caughtAt === undefined
      ? this.time
      : this.caughtAt - 0.11 * smooth(0, 0.13, this.contactAge)
  }
  get release() {
    return this.caught ? smooth(0.06, 0.36, this.contactAge) : 0
  }
  get bodyWeight() {
    if (!this.style) return this.weight * (1 - this.release)
    return (
      this.weight *
      smooth(this.stroke.from, 0.4, this.time) *
      (1 - smooth(this.stroke.commit, this.stroke.to, this.time)) *
      (1 - this.release)
    )
  }
  private get preparing() {
    return (
      this.queued &&
      !!this.style &&
      this.style === this.nextStyle &&
      this.kind === 'light' &&
      this.next === 'light' &&
      this.chain < 2
    )
  }
  // A late queue only buys as much anticipation as the remaining time allows.
  get link() {
    return (
      smooth(0, 1, this.lead) *
      (this.time > this.stroke.commit
        ? 1
        : 1 - smooth(this.stroke.from, this.stroke.hit[0], this.time))
    )
  }
  get linkingThird() {
    return this.time > this.stroke.commit ? this.chain === 1 : this.chain === 2
  }

  /** True while the blade can hit. */
  get cutting() {
    if (this.caught) return false
    const [a, b] = this.stroke.hit
    if (this.kind === 'kick') return this.playing && this.time >= 0.57 && this.time <= 0.97
    return this.kind !== 'throw' && this.playing && this.time >= a && this.time <= b
  }

  /** True while the player is committed to the attack line. */
  get committed() {
    return this.playing && this.time < this.stroke.commit
  }

  /** Radians to turn the body so the lunge goes where the player faces. */
  get turn() {
    if (!this.playing || this.kind === 'kick') return 0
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
      this.contactAge += step
      const thrust = this.finishing ? (this.time < s.hit[0] ? .88 : this.time < s.hit[1] ? 1.24 : .9) : 1
      const delta = step * s.rate * this.pace * thrust
      this.time = this.style
        ? advanceStroke(this.style, this.time, delta, s.hit, this.kind === 'heavy')
        : this.time + delta
      if (this.preparing && this.time > s.commit) this.lead = Math.min(1, this.lead + step / 0.24)
      else if (this.time >= s.hit[0]) this.lead = Math.max(0, this.lead - step / 0.16)
      if (this.time >= s.to) {
        this.time = s.to
        this.playing = false
      }
    }
    if (!this.playing && this.queued && sheath.state === 'drawn') {
      const linked = chaining && this.preparing
      this.chain = linked ? this.chain + 1 : 0
      if (!linked) this.lead = 0
      this.style = this.nextStyle
      this.clearContact()
      this.finishing = false
      this.queued = false
      this.playing = true
      this.time = s.from
      this.kind = this.next
      this.pace =
        this.nextPace *
        { light: 1, heavy: 0.73, bash: 1.46, throw: 1.2, counter: 1.55, kick: 1.43 }[this.kind]
      this.followUp =
        this.kind === 'heavy' ||
        (this.style ? this.chain === 1 : this.kind === 'light' && chaining && !this.followUp)
      this.count++
    }
    const target = this.playing ? 1 : 0
    const rate = target > this.weight ? fade.in : fade.out
    this.weight += Math.max(-step / rate, Math.min(step / rate, target - this.weight))
  }
}
