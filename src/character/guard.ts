// The player's guard, kept free of three.js so it can be tested. Holding the
// right mouse button (or B) with a drawn blade raises the free forearm
// across the head; letting go lowers it. The guard only covers once it is
// mostly up, and a guard raised just before a blow lands is a parry: the
// attacker is thrown off balance. A stroke in progress cannot be guarded.
import type { Sheath } from './draw.ts'
import type { Strike } from './strike.ts'

/**
 * Block (retargeted onto the traveller, docs/ASSET_INTAKE.md): the forearm
 * rises between 0.2 and 0.75 s, stays up until about 1.5 s and comes down.
 * The guard plays the rise and holds near the top.
 */
export const blockClip = { from: 0.2, hold: 1.1, rate: 1.6 }

/** Seconds to raise and lower the guard (weight in and out). */
const raise = 0.16,
  lower = 0.22
/** Share of the pose above which the guard covers. */
const covering = 0.6
/** A guard raised this recently when a blow lands is a parry. */
export const parryWindow = 0.32

export class Guard {
  /** 0–1 share of the upper body the guard supplies. */
  weight = 0
  /** Clip time of the block clip, in clip seconds. */
  time = blockClip.from
  /** Seconds since the guard was raised; Infinity while lowered. */
  age = Infinity
  /** True while the guard is wanted and allowed. */
  held = false

  /** The guard covers against a blow from the front. */
  get up() {
    return this.held && this.weight >= covering
  }

  angle = 0
  bonus = 0
  counter = 0
  /** A confirmed parry opens a brief riposte, even after releasing guard. */
  parried() { this.counter = .72 }
  /** Kicked open: it cannot be raised again for a moment. */
  private open = 0
  broken() {
    this.reset()
    this.open = 0.6
  }
  /** A blow landing now would be parried. */
  get parrying() {
    return this.up && this.age <= parryWindow + this.bonus
  }

  reset() {
    this.angle = 0
    this.counter = 0
    this.weight = 0
    this.time = blockClip.from
    this.age = Infinity
    this.held = false
  }

  update(dt: number, want: boolean, sheath: Sheath, strike?: Strike, side = 0) {
    const step = Math.max(0, dt)
    this.counter = strike?.playing ? 0 : Math.max(0,this.counter-step)
    this.open = Math.max(0, this.open - step)
    const ready = sheath.state === 'drawn' && !strike?.playing && !this.open
    const held = want && ready
    if (held && !this.held) {
      this.age = 0
      this.time = blockClip.from
    } else if (held) this.age += step
    else this.age = Infinity
    this.held = held
    const targetAngle = held ? Math.max(-1,Math.min(1,side))*.67 : 0
    this.angle += (targetAngle-this.angle)*(1-Math.exp(-16*step))
    if (held)
      this.time = Math.min(blockClip.hold, this.time + step * blockClip.rate)
    const target = held ? 1 : 0
    const rate = target > this.weight ? raise : lower
    this.weight += Math.max(-step / rate, Math.min(step / rate, target - this.weight))
  }
}
