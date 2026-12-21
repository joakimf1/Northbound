// The bow and its arrows, kept free of three.js so they can be tested.
// Press 2 to take the bow in hand (or put it away). Hold the right button to
// draw; the draw builds over `draw` seconds. Click (or Z) to loose: the arrow
// leaves faster the further the string was drawn. A new arrow takes `nock`
// seconds. Without arrows the bow can still be drawn, but nothing leaves it.

export const bowTiming = {
  /** Seconds to take the bow from the back to the hand, and back. */
  ready: 0.45,
  /** Seconds to a full draw. */
  draw: 0.85,
  /** Seconds to nock the next arrow after a shot. */
  nock: 0.6,
  /** The least draw that sends an arrow. */
  least: 0.25,
} as const

export type BowState = 'away' | 'readying' | 'ready' | 'stowing'

export interface BowInput {
  /** Holding the draw (right button). */
  aim: boolean
  /** Pressed loose this frame (click or Z). */
  loose: boolean
  /** Arrows in the quiver. */
  arrows: number
}

export type BowEvent =
  | { kind: 'loose'; power: number }
  | { kind: 'empty' }
  | { kind: 'ready' }
  | { kind: 'away' }

export class Bow {
  state: BowState = 'away'
  /** Seconds in the current state. */
  time = 0
  /** 0–1 how far the string is drawn. */
  draw = 0
  /** Seconds until the next arrow is on the string. */
  nocking = 0
  /** Seconds to a full draw; practice shortens it (simulation/skills.ts). */
  drawSeconds: number = bowTiming.draw
  private warned = false

  /** Take the bow in hand, or put it away. */
  toggle() {
    if (this.state === 'away') this.enter('readying')
    else if (this.state === 'ready') this.enter('stowing')
  }

  /** At once, without the motion (load, unequip). */
  reset() {
    this.state = 'away'
    this.time = this.draw = this.nocking = 0
  }

  /** 0–1 how far the bow is in hand (for the pose). */
  get inHand() {
    if (this.state === 'ready') return 1
    if (this.state === 'readying')
      return Math.min(1, this.time / bowTiming.ready)
    if (this.state === 'stowing')
      return Math.max(0, 1 - this.time / bowTiming.ready)
    return 0
  }

  /** Travel from the released string to the quiver and back to the bow. */
  get retrieval() {
    if (this.state === 'readying') return Math.min(1, this.time / bowTiming.ready)
    return 1 - this.nocking / bowTiming.nock
  }

  /** True while the archer is drawing or holding a draw. */
  get aiming() {
    return this.state === 'ready' && this.draw > 0.02
  }

  private enter(state: BowState) {
    this.state = state
    this.time = 0
    if (state !== 'ready') this.draw = 0
  }

  update(dt: number, input: BowInput): BowEvent[] {
    const events: BowEvent[] = []
    const step = Math.max(0, Math.min(dt, 0.1))
    this.time += step
    if (this.state === 'readying' && this.time >= bowTiming.ready) {
      this.enter('ready')
      events.push({ kind: 'ready' })
    }
    if (this.state === 'stowing' && this.time >= bowTiming.ready) {
      this.enter('away')
      events.push({ kind: 'away' })
    }
    if (this.state !== 'ready') return events
    this.nocking = Math.max(0, this.nocking - step)
    const canDraw = input.aim && this.nocking === 0
    // Drawing builds steadily; letting go eases the string back quickly.
    this.draw = canDraw
      ? Math.min(1, this.draw + step / this.drawSeconds)
      : Math.max(0, this.draw - step / 0.18)
    if (input.loose && this.draw >= bowTiming.least && this.nocking === 0) {
      if (input.arrows > 0) {
        events.push({ kind: 'loose', power: this.draw })
        this.warned = false
      } else if (!this.warned) {
        events.push({ kind: 'empty' })
        this.warned = true
      }
      this.draw = 0
      this.nocking = bowTiming.nock
    }
    return events
  }
}

// ---------------------------------------------------------------- flight

export interface Vec {
  x: number
  y: number
  z: number
}

export interface Flight {
  position: Vec
  velocity: Vec
  /** Seconds since loosed. */
  age: number
}

export interface Hit {
  /** 0–1 along the segment tested. */
  fraction: number
  /** What was struck: scenery, the target face, a resident… */
  kind: string
  id?: string
}

const gravity = 9.81
/** Quadratic air drag per metre for a light arrow. */
const drag = 0.0018

/** Speed in m/s for a draw of 0–1: a light hunting bow. */
export function arrowSpeed(power: number) {
  return 22 + 30 * Math.max(0, Math.min(1, power))
}

export function launch(from: Vec, direction: Vec, power: number): Flight {
  const length = Math.hypot(direction.x, direction.y, direction.z) || 1
  const speed = arrowSpeed(power)
  return {
    position: { ...from },
    velocity: {
      x: (direction.x / length) * speed,
      y: (direction.y / length) * speed,
      z: (direction.z / length) * speed,
    },
    age: 0,
  }
}

/**
 * One step of flight. `cast` tests the straight segment the arrow covers and
 * returns the first thing struck; on a hit the arrow stops there.
 */
export function fly(
  flight: Flight,
  dt: number,
  cast: (from: Vec, to: Vec) => Hit | undefined,
): Hit | undefined {
  const { position: p, velocity: v } = flight
  const speed = Math.hypot(v.x, v.y, v.z)
  const slow = Math.max(0, 1 - drag * speed * dt)
  v.x *= slow
  v.z *= slow
  v.y = v.y * slow - gravity * dt
  const to = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt }
  flight.age += dt
  const hit = cast(p, to)
  if (hit) {
    p.x += (to.x - p.x) * hit.fraction
    p.y += (to.y - p.y) * hit.fraction
    p.z += (to.z - p.z) * hit.fraction
    return hit
  }
  p.x = to.x
  p.y = to.y
  p.z = to.z
  return undefined
}

// ---------------------------------------------------------------- target

export interface TargetFace {
  /** Centre of the painted face. */
  centre: Vec
  /** Unit normal the face looks along (toward the archer). */
  normal: Vec
  radius: number
}

/** Ring edges as shares of the radius, and their scores (inside out). */
export const rings = [
  { edge: 0.12, score: 10 },
  { edge: 0.3, score: 8 },
  { edge: 0.5, score: 6 },
  { edge: 0.7, score: 4 },
  { edge: 0.9, score: 2 },
  { edge: 1, score: 1 },
] as const

/**
 * Where a segment crosses the face's plane from the front, as a fraction and
 * the distance from the centre, or undefined if it misses the disc.
 */
export function crossFace(face: TargetFace, from: Vec, to: Vec) {
  const n = face.normal
  const a =
    (from.x - face.centre.x) * n.x +
    (from.y - face.centre.y) * n.y +
    (from.z - face.centre.z) * n.z
  const b =
    (to.x - face.centre.x) * n.x +
    (to.y - face.centre.y) * n.y +
    (to.z - face.centre.z) * n.z
  if (a < 0 || b > 0) return undefined
  const fraction = a / (a - b)
  const x = from.x + (to.x - from.x) * fraction - face.centre.x
  const y = from.y + (to.y - from.y) * fraction - face.centre.y
  const z = from.z + (to.z - from.z) * fraction - face.centre.z
  const off = Math.hypot(x, y, z)
  return off <= face.radius ? { fraction, off } : undefined
}

/** Score for a hit `off` metres from the centre of a face of `radius`. */
export function score(off: number, radius: number) {
  const share = off / radius
  return rings.find((r) => share <= r.edge)?.score ?? 0
}
