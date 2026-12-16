import type { Rig } from './rig.ts'
import type { Pose } from './motor.ts'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const tau = 2 * Math.PI
export const previews = [
  'Live',
  'Idle',
  'Walk',
  'Jog',
  'Sprint',
  'Jump',
] as const
export type Preview = (typeof previews)[number]

// Stance travels backward exactly one meter per meter of root movement.
// The recovery arc shortens contact time as the runner accelerates.
function blend(t: number) {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}
export function stride(speed: number) {
  const run = blend((speed - 1.55) / 1.8),
    sprint = blend((speed - 3.35) / 2.25)
  const length = 1.42 + 0.96 * run + 0.72 * sprint
  const contact = 0.5 - 0.16 * run - 0.105 * sprint
  return { length, contact, run, sprint }
}
export function footPath(phase: number, speed: number) {
  const { length, contact, run, sprint } = stride(speed)
  const swing = clamp((phase - contact) / (1 - contact))
  const forward =
    phase < contact
      ? length * (contact / 2 - phase)
      : -length * contact * 0.5 * Math.cos(swing * Math.PI) -
        (0.025 + 0.105 * run + 0.044 * sprint) * Math.sin(2 * Math.PI * swing)
  const lift =
    (0.094 + 0.17 * run + 0.105 * sprint) * Math.sin(Math.PI * swing) ** 2
  return { forward, lift }
}

export class Animator {
  phase = 0
  private time = 0
  private air = 0
  private compression = 0
  private wasAirborne = false
  private pace = 0

  private yaw = 0
  private turn = 0
  private previous?: Pose
  private offsets = [0, 0]
  get velocity() {
    return this.pace
  }
  /** Stands at once after a respawn or teleport: no air pose or landing. */
  reset() {
    this.air = this.compression = this.pace = 0
    this.wasAirborne = false
    this.previous = undefined
  }
  update(
    rig: Rig,
    p: Pose,
    dt: number,
    preview: Preview,
    floor?: (x: number, y: number, z: number) => number,
  ) {
    const inspect = preview !== 'Live'
    const speed = inspect
      ? { Idle: 0, Walk: 1.55, Jog: 3.35, Sprint: 5.6, Jump: 0 }[preview]
      : p.speed
    const jumping = inspect ? preview === 'Jump' : !p.grounded
    const smooth = 1 - Math.exp(-dt * 17)
    this.time += dt
    this.pace += (speed - this.pace) * smooth
    this.air += (Number(jumping) - this.air) * smooth
    if (this.wasAirborne && !jumping) this.compression = 0.105
    this.wasAirborne = jumping
    this.compression *= Math.exp(-dt * 12)
    const { length, run, sprint } = stride(this.pace)
    const travelled = this.previous
      ? Math.hypot(this.previous.x - p.x, this.previous.z - p.z)
      : 0
    const distance = inspect ? speed * dt : travelled < 0.85 ? travelled : 0
    this.previous = p
    this.phase = (this.phase + distance / length) % 1
    const turnRate = inspect ? 0 : (p.yaw - this.yaw) / Math.max(dt, 0.001)
    this.yaw = p.yaw
    this.turn +=
      (Math.max(-1, Math.min(1, turnRate * 0.19)) - this.turn) *
      (1 - Math.exp(-dt * 9))
    const moving = blend(this.pace / 0.85)
    const wave = Math.cos(
      tau * (this.phase + 0.25 - 0.5 * stride(this.pace).contact),
    )
    const idle = (1 - moving) * (1 - this.air)
    const shift =
      idle * Math.sin(this.time * 0.94 + 0.26 * Math.sin(this.time * 0.51))
    const breath = Math.sin(
      this.time * 1.94 + 0.32 * Math.sin(this.time * 0.73),
    )
    const drop =
      0.007 +
      (0.002 + 0.004 * idle) * breath +
      moving * (0.052 + 0.028 * run + 0.026 * Math.cos(tau * 2 * this.phase)) +
      this.compression
    rig.hips.position.y = 0.99 - drop
    rig.hips.position.x =
      0.023 * shift - 0.024 * Math.sin(tau * this.phase) * moving * (1 - run)
    rig.chest.rotation.set(
      -0.02 -
        (0.009 + 0.017 * idle) * breath -
        moving * (0.04 + 0.12 * run + 0.08 * sprint),
      0.115 * wave * moving + this.turn * 0.21,
      this.turn * 0.13 * moving + 0.031 * shift,
    )
    rig.head.rotation.set(
      -rig.chest.rotation.x * 0.75,
      -rig.chest.rotation.y * 0.7 +
        this.turn * 0.35 +
        idle * 0.059 * Math.sin(this.time * 0.78),
      0,
    )
    for (const side of [-1, 1]) {
      const limb = side === -1 ? rig.left : rig.right
      const path = footPath(
        (this.phase + (side === 1 ? 0.5 : 0)) % 1,
        this.pace,
      )
      const forward =
        path.forward * moving * (1 - this.air) - side * 0.21 * this.air
      const lift =
        path.lift * moving * (1 - this.air) +
        this.air * (side === 1 ? 0.12 : 0.245)
      const index = side === -1 ? 0 : 1
      const sin = Math.sin(p.yaw),
        cos = Math.cos(p.yaw)
      const x = p.x + side * 0.1 * cos - forward * sin,
        z = p.z - side * 0.1 * sin - forward * cos
      const ground =
        !inspect && p.grounded && floor ? floor(x, p.y, z) - p.y + 0.015 : 0
      const offset =
        this.offsets[index]! +
        (Math.max(-0.16, Math.min(0.22, ground)) - this.offsets[index]!) *
          smooth
      this.offsets[index] = offset
      const down = 0.9 - drop - lift - offset
      const bend = Math.acos(clamp(Math.hypot(down, forward) / 0.9))
      const hip = Math.atan2(forward, down) + bend
      limb.thigh.rotation.z = -0.026 * shift
      limb.foot.rotation.z = 0.026 * shift
      limb.thigh.rotation.x = hip
      limb.shin.rotation.x = -2 * bend
      limb.foot.rotation.x = 2 * bend - hip - 1.3 * lift
      limb.arm.rotation.z =
        side * (0.1 + 0.23 * this.air + 0.04 * run + 0.018 * breath)
      limb.arm.rotation.y = -side * (0.09 + 0.24 * run)
      limb.hand.rotation.x = -0.12 - 0.14 * run + 0.06 * wave * side
      limb.hand.rotation.z = 0.08 * side
      limb.arm.rotation.x =
        0.41 * side * wave * moving * (1 + run + 0.32 * sprint) -
        0.08 -
        0.19 * run +
        0.21 * this.air
      limb.fore.rotation.x =
        0.24 +
        0.85 * run +
        0.19 * sprint +
        0.23 * this.air +
        side * wave * moving * 0.19
    }
  }
}
