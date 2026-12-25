import type { Defence } from '../combat/ambush.ts'
import { guardCovers } from '../combat/contact.ts'
import { den, distance, type Place } from './layout.ts'

// The troll stands on the dry ledge. It commits to a direction before each
// blow. These times drive the rig as well as the single contact per swing.
export const blows = [
  { name: 'sweep', wind: 0.86, reach: 1.94, arc: 1.02, recover: 1.12 },
  { name: 'hammer', wind: 1.23, reach: 2.12, arc: 0.52, recover: 1.48 },
  { name: 'backhand', wind: 0.68, reach: 1.97, arc: 0.91, recover: 1.04 },
] as const
export type Move = (typeof blows)[number]
export type Reaction = 'swing' | 'parry' | 'block' | 'hurt' | 'defeat' | 'miss'
export class StoneDuel {
  readonly max = 9
  hp = this.max
  hits = 0
  fighting = false
  yaw = 0
  turn = 0
  elapsed = 0
  delay = 0
  recoil = 0
  move?: Move
  get warning() {
    return !!this.move && this.elapsed < this.move.wind
  }
  get open() {
    return (this.delay > 0 && this.turn > 0) || (!!this.move && !this.warning)
  }
  start() {
    this.fighting = true
    this.delay = 0.35
  }
  strike(mighty: boolean) {
    if (!this.fighting || !this.hp) return false
    this.hp = Math.max(0, this.hp - (mighty ? 2 : 1) - (this.open ? 1 : 0))
    this.recoil = this.warning ? 0.14 : 0.36
    return true
  }
  step(
    at: Place,
    dt: number,
    guard: Defence,
    guardYaw: number | undefined,
    evading: boolean,
  ): Reaction | undefined {
    if (!this.fighting || this.hp <= 0 || dt <= 0) return
    this.recoil = Math.max(0, this.recoil - dt)
    const d = distance(at, den)
    if (d > 6) {
      this.fighting = false
      return
    }
    const bearing = Math.atan2(at.x - den.x, at.z - den.z)
    const move = this.move
    if (!move) {
      this.delay = Math.max(0, this.delay - dt)
      this.yaw = bearing
      if (this.delay === 0 && d < 2.17) {
        this.move = blows[this.turn++ % blows.length]!
        this.elapsed = 0
        return 'swing'
      }
      return
    }
    const was = this.warning
    this.elapsed += dt
    if (was && !this.warning) {
      if (evading || d > move.reach || Math.cos(bearing - this.yaw) < Math.cos(move.arc)) return 'miss'
      if (guardYaw === undefined) return 'block'
      if (guard === 'parry' && guardCovers(guardYaw, bearing, true)) {
        this.move = undefined
        this.recoil = 0.76
        this.delay = 1.63
        return 'parry'
      }
      if (guard !== 'none' && guardCovers(guardYaw, bearing, false)) return 'block'
      return ++this.hits >= 3 ? 'defeat' : 'hurt'
    }
    if (this.elapsed >= move.wind + move.recover) this.move = undefined
  }
}
