import type { Command, Pose } from '../character/motor.ts'
import type { Sparring } from './sparring.ts'
import type { Foe } from './foes.ts'
import { smoothStep } from '../character/traversal.ts'

export type Move = 'step' | 'roll' | 'push' | 'throw' | 'strip'
export type Hold = 'push' | 'throw' | 'strip'
const duration = { step: 0.46, roll: 0.86, push: 0.69, throw: 1.31, strip: 1.12, fall: 2.35 }
const names = {
  step: 'Sidestep',
  roll: 'Roll',
  push: 'Shove',
  throw: 'Takedown',
  strip: 'Disarm',
  fall: 'Down',
}
export type Motion = {
  kind: Move | 'fall'
  time: number
  u: number
  x: number
  z: number
  yaw: number
  foe?: Foe
  latched: boolean
  done: boolean
  follow?: 'throw' | 'strip'
}

export function inFront(p: Pose, q: Sparring, range: number) {
  const x = q.x - p.x,
    z = q.z - p.z
  const d = Math.hypot(x, z)
  return d <= range && -x * Math.sin(p.yaw) - z * Math.cos(p.yaw) > 0.36 * d
}

/** Seconds and metres a second at first that a shield drives the traveller back. */
const drive = { lasts: 0.3, speed: 3.6 }

export class Manoeuvres {
  active?: Motion
  private wake?: () => void
  private cooldown = 0
  private driven = { x: 0, z: 0, left: 0 }
  get label() {
    if (this.active) return names[this.active.kind]
  }
  get lowering() {
    const a = this.active
    if (!a) return 0
    return (a.kind === 'roll' ? 1.03 : a.kind === 'step' ? 0.28 : 0) * Math.sin(a.u * Math.PI) ** 2
  }
  clear() {
    this.wake = undefined
    this.active = undefined
    this.cooldown = this.driven.left = 0
  }
  /** Someone at `from` drives him back half a metre. He keeps his feet, and gives up what he was doing. */
  driveBack(from: { x: number; z: number }, p: Pose) {
    this.interrupt()
    if (this.active) return
    const x = p.x - from.x, z = p.z - from.z, d = Math.hypot(x, z) || 1
    this.driven = { x: x / d, z: z / d, left: drive.lasts }
  }
  interrupt() {
    if (this.active?.kind !== 'fall') this.active = undefined
  }
  defeat(p: Pose, wake?: () => void) {
    this.wake = wake
    this.active = {
      kind: 'fall',
      x: 0,
      z: 0,
      yaw: p.yaw,
      time: 0,
      u: 0,
      latched: false,
      done: false,
    }
  }
  begin(kind: Move, p: Pose, c: Command, foe?: Foe) {
    if (
      this.active?.kind === 'push' &&
      this.active.done &&
      (kind === 'throw' || kind === 'strip')
    ) {
      this.active.follow = kind
      return
    }
    if (
      this.active ||
      this.cooldown > 0 ||
      !p.grounded ||
      p.travel?.climb ||
      p.travel?.trip ||
      (p.travel?.water ?? 0) > 0.27
    )
      return
    const evade = kind === 'step' || kind === 'roll'
    let x = 0,
      z = 0,
      yaw = p.yaw
    if (evade) {
      const length = Math.hypot(c.x, c.z)
      x = length > 0.1 ? c.x / length : Math.sin(yaw)
      z = length > 0.1 ? c.z / length : Math.cos(yaw)
      foe = undefined
    } else {
      const q = foe?.bout
      if (
        !q?.fighting ||
        !foe ||
        !inFront(p, q, 2.05) ||
        Math.abs(p.y - (foe.target.y0 - 0.55)) > 0.5
      )
        return 'Face your opponent within two metres.'
      if (q.fallen || q.disarmed || (kind !== 'push' && !q.opening))
        return 'Shove or parry first, then throw or disarm.'
      yaw = Math.atan2(p.x - q.x, p.z - q.z)
    }
    this.active = { kind, time: 0, u: 0, x, z, yaw, foe, latched: false, done: false }
  }
  step(dt: number, p: Pose, c: Command, resolve: (foe: Foe, kind: Hold) => void) {
    c.burst = undefined
    this.cooldown = Math.max(0, this.cooldown - dt)
    const a = this.active
    if (!a) {
      const { driven } = this
      if (driven.left <= 0) return
      const speed = (drive.speed * driven.left) / drive.lasts
      driven.left -= dt
      c.x = c.z = 0
      c.jump = false
      if (p.grounded) c.burst = { x: driven.x * speed, z: driven.z * speed }
      return
    }
    a.time += dt
    a.u = Math.min(1, a.time / duration[a.kind])
    c.jump = false
    c.stance = 'stand'
    c.face = a.yaw
    c.pace = 'walk'
    c.x = c.z = 0
    if (a.kind === 'step' || a.kind === 'roll') {
      if (!p.grounded || p.travel?.climb) return this.interrupt()
      const speed = (a.kind === 'roll' ? 4.75 : 4.35) * Math.sin(Math.PI * a.u)
      c.burst = { x: a.x * speed, z: a.z * speed }
    } else if (a.foe && a.kind !== 'fall' && !a.done) {
      const q = a.foe.bout
      const d = Math.hypot(p.x - q.x, p.z - q.z)
      if (!p.grounded || !q.fighting || d > 2.18 || q.fallen) return this.interrupt()
      a.yaw = c.face = Math.atan2(p.x - q.x, p.z - q.z)
      if (d > 0.82 && !a.latched) {
        const speed = Math.min(3.5, (d - 0.8) * 12)
        c.burst = { x: ((q.x - p.x) * speed) / d, z: ((q.z - p.z) * speed) / d }
      }
      if (a.time >= 0.37 && !a.latched) {
        if (d > 1.14 || !inFront(p, q, 1.14) || !q.catchHold(a.kind)) return this.interrupt()
        a.latched = true
      }
      if (a.latched && a.time >= (a.kind === 'push' ? 0.38 : a.kind === 'strip' ? 0.69 : 0.79)) {
        if (d > 1.2) return this.interrupt()
        a.done = true
        resolve(a.foe, a.kind)
      }
    }
    if (a.u >= 1) {
      this.active = undefined
      if (a.follow) {
        this.begin(a.follow, p, c, a.foe)
        if (this.active) return
      }
      if (this.wake) {
        queueMicrotask(this.wake)
        this.wake = undefined
      }
      this.cooldown = a.kind === 'push' ? 0.04 : 0.21
    }
  }
}
export function blendMotion(a: Motion) {
  return smoothStep(a.u / 0.24) * smoothStep((1 - a.u) / 0.27)
}
