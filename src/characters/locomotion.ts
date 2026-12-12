// Pure locomotion rules: intent in, desired translation out. No rendering,
// input devices or physics backend here, so the rules run in unit tests and
// can later run for NPCs or remote players.

export type Pace = 'walk' | 'jog' | 'sprint'
export type Gait = 'idle' | Pace | 'airborne'

/** Device-independent movement request for one simulation step. */
export interface MoveIntent {
  /** Strafe, -1 left to 1 right, relative to `heading`. */
  right: number
  /** -1 back to 1 forward, relative to `heading`. */
  forward: number
  /** Radians around +Y. 0 faces negative Z. */
  heading: number
  pace: Pace
  /** True only on the step where a jump was requested. */
  jump: boolean
}

// Proposed tuning values, to be adjusted against animation clips in the lab.
export interface LocomotionConfig {
  speeds: Record<Pace, number>
  /** Exponential approach rate toward target speed, per second. */
  groundResponse: number
  airResponse: number
  gravity: number
  jumpHeight: number
  /** Radians per second the body turns toward its movement. */
  turnRate: number
  /** Seconds after leaving ground that a jump is still accepted. */
  coyoteTime: number
  /** Seconds a jump press waits for ground contact. */
  jumpBuffer: number
  /** Seconds off the ground before the gait reports airborne. */
  airborneDelay: number
}

export const defaultLocomotion: LocomotionConfig = {
  speeds: { walk: 1.5, jog: 3.6, sprint: 6.2 },
  groundResponse: 10,
  airResponse: 1.2,
  gravity: 18,
  jumpHeight: 0.55,
  turnRate: 11,
  coyoteTime: 0.12,
  jumpBuffer: 0.12,
  airborneDelay: 0.12,
}

export interface LocomotionState {
  vx: number
  vy: number
  vz: number
  /** Radians around +Y the body faces. 0 faces negative Z. */
  facing: number
  grounded: boolean
  airTime: number
  jumpTimer: number
  jumping: boolean
  pace: Pace
  /** Measured horizontal speed after collision, meters per second. */
  groundSpeed: number
}

export function createLocomotionState(facing = 0): LocomotionState {
  return {
    vx: 0,
    vy: 0,
    vz: 0,
    facing,
    grounded: false,
    airTime: 0,
    jumpTimer: 0,
    jumping: false,
    pace: 'jog',
    groundSpeed: 0,
  }
}

export interface Translation {
  x: number
  y: number
  z: number
}

const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt))

function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

/** Advances velocity and returns the translation to attempt this step. */
export function planStep(
  state: LocomotionState,
  intent: MoveIntent,
  dt: number,
  config = defaultLocomotion,
): Translation {
  let right = intent.right
  let forward = intent.forward
  const length = Math.hypot(right, forward)
  if (length > 1) {
    right /= length
    forward /= length
  }
  const sin = Math.sin(intent.heading)
  const cos = Math.cos(intent.heading)
  // Forward is (-sin, 0, -cos); right is (cos, 0, -sin).
  const wishX = -sin * forward + cos * right
  const wishZ = -cos * forward - sin * right
  const target = config.speeds[intent.pace]
  const rate = state.grounded ? config.groundResponse : config.airResponse
  state.vx = approach(state.vx, wishX * target, rate, dt)
  state.vz = approach(state.vz, wishZ * target, rate, dt)
  state.pace = intent.pace

  if (intent.jump) state.jumpTimer = config.jumpBuffer
  const canJump = state.grounded || state.airTime < config.coyoteTime
  if (state.jumpTimer > 0 && canJump && !state.jumping) {
    state.vy = Math.sqrt(2 * config.gravity * config.jumpHeight)
    state.jumpTimer = 0
    state.jumping = true
    state.grounded = false
  } else {
    state.jumpTimer = Math.max(0, state.jumpTimer - dt)
  }
  if (state.grounded) state.vy = 0
  // Exact constant-gravity displacement keeps jump height independent of dt.
  const rising = state.vy
  state.vy -= config.gravity * dt
  const dy = ((rising + state.vy) / 2) * dt

  const speed = Math.hypot(state.vx, state.vz)
  if (speed > 0.2 && length > 0) {
    const desired = Math.atan2(-state.vx, -state.vz)
    const delta = wrapAngle(desired - state.facing)
    const turn = config.turnRate * dt
    state.facing = wrapAngle(
      state.facing + Math.max(-turn, Math.min(turn, delta)),
    )
  }
  return { x: state.vx * dt, y: dy, z: state.vz * dt }
}

/** Reconciles velocity with what the collision world actually allowed. */
export function settleStep(
  state: LocomotionState,
  planned: Translation,
  moved: Translation,
  grounded: boolean,
  dt: number,
) {
  // Velocity stays the intended velocity so slopes and step edges do not
  // compound into a stall. Animation reads the measured speed instead.
  const measured = Math.hypot(moved.x, moved.z) / dt
  state.groundSpeed = approach(state.groundSpeed, measured, 20, dt)
  // A ceiling stops upward motion.
  if (state.vy > 0 && moved.y < planned.y - 1e-4) state.vy = 0
  if (grounded && state.vy <= 0) {
    state.vy = 0
    state.airTime = 0
    state.jumping = false
  } else {
    state.airTime += dt
  }
  state.grounded = grounded && state.vy <= 0
}

export function gaitOf(state: LocomotionState, config = defaultLocomotion) {
  if (
    !state.grounded &&
    (state.jumping || state.airTime > config.airborneDelay)
  ) {
    return 'airborne' as Gait
  }
  if (state.groundSpeed < 0.15) return 'idle' as Gait
  return state.pace as Gait
}
