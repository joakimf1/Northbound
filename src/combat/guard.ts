// The player's guard, kept free of three.js so it can be tested. Holding the
// block raises the weapon arm; a blow that arrives while it is up is blocked.
// A block raised just before the blow parries it and throws the attacker off
// balance. Holding the guard up is not free: each plain block wears it down,
// and when it is spent the next blow gets through and the guard drops for a
// moment. Nobody dies in a bout; the cost is a touch.

import type { Defence } from './sparring.ts'
export type { Defence }

export const guardTiming = {
  /** Seconds to raise the guard fully, and to lower it again. */
  raise: 0.2,
  lower: 0.28,
  /** The guard counts as up from this raised amount. */
  up: 0.7,
  /** A blow within this long of the guard coming up is a parry. */
  parry: 0.3,
  /** What a plain block costs, out of 1. */
  cost: 0.34,
  /** Wear recovered per second while the guard is down, and while up. */
  recoverDown: 0.3,
  recoverUp: 0.04,
  /** Seconds the guard stays down after it breaks, and what it keeps. */
  broken: 1.2,
  keeps: 0.4,
} as const

export class Guard {
  /** 0–1 how far the guard is raised. */
  raised = 0
  /** 0–1 what is left of the guard. */
  meter = 1
  /** Seconds the guard has been up (0 while it is not). */
  upFor = 0
  /** Seconds left before a broken guard can be raised again. */
  brokenFor = 0
  private readonly t: typeof guardTiming

  constructor(timing: typeof guardTiming = guardTiming) {
    this.t = timing
  }

  /** True while a blow would meet the guard. */
  get active() {
    return this.brokenFor <= 0 && this.raised >= this.t.up
  }

  /** Stops at once (sheathed, unequipped, reset). */
  reset() {
    this.raised = 0
    this.upFor = 0
    this.brokenFor = 0
    this.meter = 1
  }

  /** `wants` is the block held; `can` is false while a stroke plays, etc. */
  update(dt: number, wants: boolean, can = true) {
    const step = Math.max(0, dt)
    if (this.brokenFor > 0) this.brokenFor = Math.max(0, this.brokenFor - step)
    const goal = wants && can && this.brokenFor <= 0 ? 1 : 0
    const rate = goal > this.raised ? this.t.raise : this.t.lower
    this.raised += Math.max(
      -step / rate,
      Math.min(step / rate, goal - this.raised),
    )
    if (this.raised >= this.t.up && goal === 1) this.upFor += step
    else this.upFor = 0
    const recover = this.active ? this.t.recoverUp : this.t.recoverDown
    this.meter = Math.min(1, this.meter + recover * step)
  }

  /** A blow arrives from the front. Returns how the guard met it. */
  receive(): Defence {
    if (!this.active) return 'open'
    if (this.upFor <= this.t.parry) {
      this.meter = Math.min(1, this.meter + 0.1)
      return 'parried'
    }
    this.meter -= this.t.cost
    if (this.meter > 0.001) return 'blocked'
    this.meter = this.t.keeps
    this.brokenFor = this.t.broken
    this.raised = 0
    this.upFor = 0
    return 'broken'
  }
}
