import { MathUtils } from 'three'
import type { Pose } from '../character/motor.ts'

export function boardingMotion() {
  type Dock = { x: number; z: number; yaw: number }
  let from: Pose | undefined
  let dock: Dock | undefined
  let duration = 0,
    elapsed = 0,
    boarding = false
  const ease = (x: number, a: number, b: number) =>
    MathUtils.smoothstep(x, a, b)
  const turn = (x: number, y: number, t: number) =>
    x + t * Math.atan2(Math.sin(y - x), Math.cos(y - x))

  return {
    hands(aboard: boolean) {
      if (!from || elapsed >= duration) return aboard ? 1 : 0
      return boarding
        ? ease(elapsed, 0.63, 0.98)
        : 1 - ease(elapsed, 0.04, 0.48)
    },
    get active() {
      return elapsed < duration
    },
    start(land: Pose, boat: Dock, aboard: boolean) {
      from = { ...land }
      dock = aboard ? undefined : boat
      boarding = aboard
      duration = aboard ? 0.98 : 1.37
      elapsed = 0
    },
    reset() {
      from = undefined
      dock = undefined
      duration = elapsed = 0
    },
    advance(dt: number) {
      elapsed = Math.min(duration, elapsed + dt)
    },
    moor(at: Dock) {
      if (!dock || elapsed >= 0.58) return at
      const t = ease(elapsed, 0, 0.58)
      return {
        x: MathUtils.lerp(dock.x, at.x, t),
        z: MathUtils.lerp(dock.z, at.z, t),
        yaw: turn(dock.yaw, at.yaw, t),
      }
    },
    pose(
      ashore: Pose,
      boat: Pick<Pose, 'x' | 'y' | 'z' | 'yaw'>,
      aboard: boolean,
    ) {
      if ((!from || elapsed >= duration) && !aboard)
        return { pose: ashore, seat: 0 }
      const active = !!from && elapsed < duration
      const land = active ? from! : ashore
      const bridge = active
        ? boarding
          ? ease(elapsed, 0.08, 0.77)
          : 1 - ease(elapsed, 0.62, 1.35)
        : 1
      const seat = active
        ? boarding
          ? ease(elapsed, 0.24, 0.93)
          : 1 - ease(elapsed, 0.51, 1.18)
        : 1
      const pose = {
        ...ashore,
        travel:undefined,
        x: MathUtils.lerp(land.x, boat.x, bridge),
        y:
          MathUtils.lerp(land.y, boat.y, bridge) +
          0.12 * Math.sin(Math.PI * bridge),
        z: MathUtils.lerp(land.z, boat.z, bridge),
        yaw: turn(land.yaw, boat.yaw, seat),
        speed: 0,
        grounded: true,
        vy: 0,
        forward: 0,
        side: 0,
        turn: 0,
      }
      return { pose, seat }
    },
  }
}
