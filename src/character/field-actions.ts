import { creek } from '../world/cove.ts'
import { river, spring } from '../world/ecology.ts'
import type { Command, Pose } from './motor.ts'
import type { Rest } from './rest.ts'
import { smoothStep, type Point } from './traversal.ts'

const seconds = {
  sit: Infinity,
  stew: 3,
  meat: 2.2,
  fish: 2.2,
  horn: 2.35,
  skin: 2.25,
  water: 3.05,
  wipe: 1.5,
  cold: 3.5,
  inspect: 2.4,
  dress: 3.65,
  // On the winter ice (src/seafaring/ice-fishing.ts).
  chisel: 7.2,
  angle: Infinity,
}
export type Gesture = keyof typeof seconds
export type Activity = {
  kind: Gesture
  time: number
  weight: number
  target?: Point
  seat?: Rest
  /** A fish on the line: 1 while it pulls. */
  pull?: number
}
export function streamAt(p: Point) {
  if (p.z < 1 || p.z > spring) return
  const x = creek(p.z),
    y = river(p.z)
  if (Math.abs(x - p.x) > 1.82 || y - p.y > 0.48 || p.y - y > 0.48) return
  const side = Math.sign(x - p.x)
  return {
    x: p.x + side * Math.min(0.55, Math.abs(x - p.x)),
    y,
    z: p.z + (Math.abs(x - p.x) < 0.25 ? 0.48 : 0),
  }
}
export class FieldActions {
  active?: Activity
  private finish?: () => void
  private leaving = false
  private waiting = 0
  private approach = 0
  private rain = 0
  private cooldown = 0
  get label() {
    const a = this.active
    if (!a) return
    if (a.kind === 'sit')
      return a.seat?.kind === 'fire' ? 'Warming hands' : 'Rest'
    return {
      meat: 'Eat',
      fish: 'Eat',
      stew: 'Eat',
      water: 'Drink',
      horn: 'Drink',
      skin: 'Drink',
      cold: 'Shiver',
      wipe: 'Wipe face',
      inspect: 'Inspect tracks',
      dress: 'Dress game',
      chisel: 'Cut ice',
      angle: 'Fish through the ice',
    }[a.kind]
  }
  get busy() {
    return !!this.active && !this.ambient
  }
  get ambient() {
    return this.active?.kind === 'cold' || this.active?.kind === 'wipe'
  }
  start(
    kind: Gesture,
    options: { target?: Point; seat?: Rest; finish?: () => void } = {},
  ) {
    if (this.busy) return false
    this.active = {
      kind,
      weight: 0,
      time: 0,
      target: options.target,
      seat: options.seat,
    }
    this.finish = options.finish
    this.leaving = false
    this.approach = 0
    this.waiting = 0
    return true
  }
  stop() {
    this.active = undefined
    this.finish = undefined
    this.leaving = false
    this.waiting = 0
  }
  reset() {
    this.stop()
    this.rain = this.cooldown = 0
  }
  rise() {
    this.leaving = true
    this.finish = undefined
  }
  weather(dt: number, idle: boolean, cold: boolean, rain: number) {
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.rain =
      rain > 0.18
        ? Math.min(4, this.rain + dt)
        : Math.max(0, this.rain - dt * 0.12)
    this.waiting = idle ? this.waiting + dt : 0
    if (this.active || this.cooldown || this.waiting < 2.7) return
    if (this.rain > 1.2 && rain < 0.08) {
      this.start('wipe')
      this.rain = 0
      this.cooldown = 12
    } else if (cold) {
      this.start('cold')
      this.cooldown = 17
    }
  }
  step(dt: number, p: Pose, c: Command) {
    const a = this.active
    if (!a) return
    const moving = Math.hypot(c.x, c.z) > 0.05 || c.jump || c.stance === 'crawl'
    if (!p.grounded || (moving && this.ambient)) return this.stop()
    if (moving) this.rise()
    if (!this.ambient) {
      c.stance = 'stand'
      c.x = c.z = 0
      c.jump = false
      c.pace = 'jog'
      c.face = a.seat?.yaw
      if (a.target) {
        const x = a.target.x - p.x,
          z = a.target.z - p.z
        const d = Math.hypot(x, z)
        if (d > 0.04) c.face = Math.atan2(-x, -z)
        // Approach along the normal collision-tested path. Never harvest
        // across a wall, after a teleport or while a menu is open.
        if (a.kind === 'dress' && !this.leaving && a.time === 0 && d > 0.86) {
          this.approach += dt
          if (this.approach > 2.4 || d > 2.65) return this.stop()
          c.x = (x / d) * 0.33
          c.z = (z / d) * 0.33
          return
        }
      }
    }
    if (this.leaving) {
      a.weight = Math.max(0, a.weight - dt / 0.45)
      if (!a.weight) this.stop()
      return
    }
    a.time += dt
    const length = seconds[a.kind]
    a.weight = smoothStep(a.time / 0.54) * smoothStep((length - a.time) / 0.5)
    if (a.time >= length) {
      const finish = this.finish
      this.stop()
      finish?.()
    }
  }
}
