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
export function stride(speed: number) {
  const run = clamp((speed - 1.55) / 1.8),
    sprint = clamp((speed - 3.35) / 2.25)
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
      : -length * contact * 0.5 * Math.cos(swing * Math.PI)
  const lift =
    (0.115 + 0.18 * run + 0.115 * sprint) * Math.sin(Math.PI * swing) ** 2
  return { forward, lift }
}

export class Animator {
  phase = 0
  private time = 0
  private air = 0
  private compression = 0
  private wasAirborne = false
  private pace = 0

  update(rig: Rig, p: Pose, dt: number, preview: Preview) {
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
    this.phase = (this.phase + (speed * dt) / length) % 1
    const moving = clamp(this.pace / 0.65)
    const wave = Math.cos(
      tau * (this.phase + 0.25 - 0.5 * stride(this.pace).contact),
    )
    const breath = Math.sin(this.time * 2.4)
    const drop =
      0.007 +
      0.002 * breath +
      moving * (0.062 + 0.024 * run + 0.023 * Math.cos(tau * 2 * this.phase)) +
      this.compression
    rig.hips.position.y = 0.99 - drop
    rig.hips.position.x =
      0.024 * Math.sin(tau * this.phase) * moving * (1 - run)
    rig.chest.rotation.set(
      -0.02 - 0.009 * breath - moving * (0.04 + 0.12 * run + 0.08 * sprint),
      -0.12 * wave * moving,
      0,
    )
    rig.head.rotation.set(
      -rig.chest.rotation.x * 0.75,
      -rig.chest.rotation.y * 0.7,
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
      const down = 0.9 - drop - lift
      const bend = Math.acos(clamp(Math.hypot(down, forward) / 0.9))
      const hip = Math.atan2(forward, down) + bend
      limb.thigh.rotation.x = hip
      limb.shin.rotation.x = -2 * bend
      limb.foot.rotation.x = 2 * bend - hip - 1.3 * lift
      limb.arm.rotation.z = side * (0.09 + 0.23 * this.air)
      limb.arm.rotation.x =
        0.27 * side * wave * moving * (1 + run + 0.4 * sprint) -
        0.08 -
        0.29 * run +
        0.21 * this.air
      limb.fore.rotation.x = 0.18 + 0.68 * run + 0.21 * sprint + 0.23 * this.air
    }
  }
}
