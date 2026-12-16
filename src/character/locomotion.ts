// Locomotion blending for a clip-based character, kept free of three.js so it
// can be tested: from the motor's pose it decides how much of each clip to
// show and where in its cycle. Cycles follow travelled distance (or turned
// angle), so feet keep pace with the capsule at any speed or frame rate.
import type { Pose } from './motor.ts'

/**
 * Metres travelled per loop of each clip at its natural ground speed,
 * measured with tools/analyze-gait.mjs on the Meshy traveller. The strafe
 * clips hold two full steps cycles per loop.
 */
export const cycles = { walk: 1.23, run: 2.64, back: 0.9, strafe: 2.93 }
/** Where in each loop the left foot strikes (the right one half a cycle on). */
const strikes = { forward: 0.3, back: 0.12, strafe: 0.22 }

export const clips = [
  'idle',
  'walk',
  'run',
  'back',
  'left',
  'right',
  'start',
  'air',
  'fall',
  'land',
] as const
export type Clip = (typeof clips)[number]

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))

export class Locomotion {
  readonly weights = Object.fromEntries(clips.map((c) => [c, 0])) as Record<
    Clip,
    number
  >
  /** 0–1 positions in the loops of the distance-driven clips. */
  forward = 0
  back = 0
  strafe = 0
  /** Seconds since leaving the ground, and since touching down. */
  airTime = 0
  landTime = Infinity
  /** Head yaw relative to the body, in radians. */
  gaze = 0
  breath = 0
  glance = 0
  settleRoll = 0
  private elapsed = 0
  private resting = 0
  private exertion = 0
  private inhale = 0
  /** Forward lean and sideways bank in radians (positive: forward, right). */
  pitch = 0
  roll = 0
  /** 0–1 strength of foot placement. */
  plant = 1
  private jumped = false
  private wasGrounded = true
  private lastVy = 0
  private landing = 0
  private landStrength = 0
  private lastForward = 0
  private accel = 0
  private lastSide = 0
  private lateral = 0

  constructor() {
    this.weights.idle = 1
  }

  /**
   * Standing still on the ground, as at the start: for a respawn or a
   * teleport, so the next frame shows no air pose, landing or lean.
   */
  reset() {
    for (const c of clips) this.weights[c] = c === 'idle' ? 1 : 0
    this.forward = this.back = this.strafe = 0
    this.airTime = 0
    this.landTime = Infinity
    this.pitch = this.roll = 0
    this.plant = 1
    this.jumped = false
    this.wasGrounded = true
    this.lastVy = this.landing = this.landStrength = 0
    this.lastForward = this.accel = this.lastSide = this.lateral = 0
  }

  /** 0–1 through the dominant gait; feet strike near 0 and 0.5. */
  get phase() {
    const w = this.weights
    const forward = w.walk + w.run,
      back = w.back,
      side = w.left + w.right
    if (back > forward && back > side)
      return (this.back - strikes.back + 1) % 1
    if (side > forward)
      return (((this.strafe * 2) % 1) - strikes.strafe + 1) % 1
    return (this.forward - strikes.forward + 1) % 1
  }

  update(pose: Pose, dt: number) {
    if (dt <= 0) return
    const grounded = pose.grounded || !!pose.travel?.climb
    // Air and landing.
    if (!grounded) {
      if (this.wasGrounded) {
        this.airTime = 0
        this.jumped = pose.vy > 2
      }
      this.airTime += dt
      this.lastVy = pose.vy
    } else if (!this.wasGrounded) {
      const shown = this.jumped || this.airTime > 0.1
      if (shown) {
        const impact = -this.lastVy
        this.landStrength = smooth(2.5, 9, impact)
        this.landing = 0.21 + 0.3 * this.landStrength
        this.landTime = 0
      }
      this.jumped = false
    }
    this.wasGrounded = grounded
    if (grounded) this.landTime += dt
    this.landing = Math.max(0, this.landing - dt)
    const inAir = !grounded && (this.jumped || this.airTime > 0.1) ? 1 : 0
    const rising = this.jumped ? 1 - smooth(0.12, 0.3, this.airTime) : 0
    const falling = smooth(-2.5, -6, pose.vy)

    const speed = grounded ? pose.speed : 0
    const moving = smooth(0.05, 0.45, speed)
    const running = smooth(1.9, 2.8, speed)*(1-Math.min(1,(pose.travel?.water ?? 0)*3))
    // Slow weight transfers between planted feet. A sprint leaves the
    // traveller breathing faster for several seconds after the stop.
    this.elapsed += dt
    this.exertion += (running-this.exertion)*(1-Math.exp(-dt*(running>this.exertion ? 1.2 : .36)))
    this.inhale += dt*(1.65+1.8*this.exertion)
    const rest = grounded && speed<.08 && Math.abs(pose.turn)<.18
    this.resting = rest ? this.resting+dt : 0
    const quiet = smooth(.3,1.6,this.resting)
    this.breath = Math.sin(this.inhale)*(.009+.013*this.exertion)*(1-moving)
    this.settleRoll = .018*quiet*Math.sin(this.elapsed*1.04)
    const scan = this.elapsed%12
    const glance = .19*(smooth(2,2.54,scan)-smooth(3.72,4.58,scan))
      -.14*(smooth(8,8.44,scan)-smooth(9.06,9.87,scan))
    this.glance += (quiet*glance-this.glance)*(1-Math.exp(-dt*8))
    const f = pose.forward,
      s = pose.side
    const total = Math.abs(f) + Math.abs(s)
    const wf = total > 0.01 ? Math.max(0, f) / total : 1
    const wb = total > 0.01 ? Math.max(0, -f) / total : 0
    const wr = total > 0.01 ? Math.max(0, s) / total : 0
    const wl = total > 0.01 ? Math.max(0, -s) / total : 0
    // Turning on the spot: shuffle with the sidestep toward the turn.
    const turning = smooth(0.8, 2.5, Math.abs(pose.turn)) * (1 - moving)

    // Enter each new gait on the same supporting foot as the outgoing one.
    // Strafe clips contain two cycles, so keep the nearest half of the loop.
    const phase = this.phase
    const w = this.weights
    if (wf * moving > .1 && w.walk + w.run < .02)
      this.forward = (phase + strikes.forward) % 1
    if (wb * moving > .1 && w.back < .02)
      this.back = (phase + strikes.back) % 1
    if ((turning + (wl + wr) * moving) > .1 && w.left + w.right < .02)
      this.strafe = ((phase + strikes.strafe) % 1) / 2 + (this.strafe >= .5 ? .5 : 0)

    const cycle = cycles.walk + (cycles.run - cycles.walk) * running - .39*(pose.travel?.crawl ?? 0)
    this.forward = (this.forward + (speed * dt) / cycle) % 1
    this.back = (this.back + (speed * dt) / cycles.back) % 1
    const shuffle = Math.abs(pose.turn) * dt * 0.35
    this.strafe = (this.strafe + (speed * dt + shuffle * turning) / cycles.strafe) % 1
    // Let the outgoing gait finish its current step during the idle blend.
    // Strafe has four contacts per loop, forward and back have two.
    if (grounded && speed < .25 && turning < .05) {
      const settle = (phase: number, strike: number, interval: number, travel: number) => {
        const toStrike = (strike - phase + 1) % interval
        return (phase + Math.min(toStrike, travel)) % 1
      }
      if (w.walk + w.run > .05)
        this.forward = settle(this.forward, strikes.forward, .5, dt * 1.1 / cycles.walk)
      if (w.back > .05)
        this.back = settle(this.back, strikes.back, .5, dt * 1.1 / cycles.back)
      if (w.left + w.right > .05)
        this.strafe = settle(this.strafe, strikes.strafe / 2, .25, dt * 1.1 / cycles.strafe)
    }

    const landed = smooth(0, .095, this.landing)
    const landWeight = landed * (0.35 + 0.65 * this.landStrength) * (1 - 0.5 * running)
    const ground = (1 - inAir) * (1 - landWeight)
    const targets: Record<Clip, number> = {
      idle: ground * (1 - moving) * (1 - turning),
      walk: ground * moving * wf * (1 - running),
      run: ground * moving * wf * running,
      back: ground * moving * wb,
      right: ground * (moving * wr + (pose.turn < 0 ? turning : 0)),
      left: ground * (moving * wl + (pose.turn > 0 ? turning : 0)),
      start: inAir * rising,
      air: inAir * (1 - rising) * (1 - falling),
      fall: inAir * (1 - rising) * falling,
      land: (1 - inAir) * landWeight,
    }
    // Allow more time for the hips to follow the leading foot in a pivot.
    const pivot = grounded ? smooth(.65,3.5,Math.abs(pose.turn)) : 0
    const k = 1 - Math.exp(-(12 - 3*pivot) * dt)
    for (const c of clips) this.weights[c] += (targets[c] - this.weights[c]) * k

    // Lean into acceleration and sprinting, bank into turns.
    const raw = (pose.forward - this.lastForward) / dt
    this.lastForward = pose.forward
    this.accel += (clamp(raw, -20, 20) - this.accel) * (1 - Math.exp(-6 * dt))
    const sprint = smooth(4, 5.6, speed)
    const pitch = grounded
      ? clamp(0.012 * this.accel + 0.1 * sprint + 0.03 * running, -0.1, 0.2)
      : 0
    // Shift weight into a sidestep and counterbalance as the feet brake.
    const sideways = (pose.side - this.lastSide) / dt
    this.lastSide = pose.side
    this.lateral += (clamp(sideways, -16, 16) - this.lateral) * (1 - Math.exp(-9 * dt))
    const roll = grounded
      ? clamp(.009 * this.lateral - pose.turn * speed * 0.02, -0.14, 0.14)
      : 0
    const soft = 1 - Math.exp(-8 * dt)
    // Look into the turn before the slower body bank catches up. Ease
    // back to the clip more slowly when the feet straighten out.
    const look = grounded ? clamp(pose.turn * .085, -.32, .32) : 0
    const response = Math.abs(look) > Math.abs(this.gaze) ? 14 : 7
    this.gaze += (look - this.gaze) * (1 - Math.exp(-response * dt))
    this.pitch += (pitch - this.pitch) * soft
    this.roll += (roll - this.roll) * soft
    this.plant += ((1 - inAir) - this.plant) * (1 - Math.exp(-10 * dt))
  }
}
