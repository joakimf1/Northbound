// One resident's simulated body: where they stand, sit or walk, which way they
// face and which clip they should be playing. Pure: no three.js, no physics.
// The renderer reads `sample()`; the motor reads the position for the
// resident's collider.
import {
  fitRoutine,
  offsetFor,
  routineLength,
  stepAt,
  yawToward,
  type Resident,
  type Route,
  type RoutineStep,
} from '../world/roster.ts'

export interface Point {
  x: number
  z: number
}

const acceleration = 2.2
const turnRate = 2.6
/** Within this many radians of the wanted heading the resident just walks. */
const aligned = 0.35
const arrived = 1e-4
/** A walker waits while someone is this close ahead, on its line… */
const yieldAhead = 1.4
/** …within this distance of its line (two bodies and a margin)… */
const passing = 0.65
/** …or this close in any direction. */
const personal = 0.6
/** How far a walker steps off its route to let someone pass, and how fast. */
const stepAside = 0.8
const sidestep = 0.9
/** Proposed: each routine step lasts 75–135% of its listed seconds. */
const variation = [0.75, 1.35] as const

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export interface AgentState {
  x: number
  y: number
  z: number
  yaw: number
  speed: number
}

export interface AgentSample extends AgentState {
  id: string
  /** Clip to show when not walking. */
  clip: string
  /** Seconds the clip has been playing (wrap it by the clip length). */
  clipTime: number
  /** 0–1 position in the walk loop, driven by travelled distance. */
  walked: number
  walking: boolean
  seated: boolean
  /** Indoors: not drawn, not talked to, no collider. */
  hidden: boolean
}

/** Someone a walker should not walk into. */
export interface Obstacle extends Point {
  id: string
  /** Walkers only give way to standing obstacles or lower ids (no stalemates). */
  walking: boolean
}

export class Agent {
  readonly id: string
  readonly stature: number
  /** Stop index of the resident's evening seat in the longhouse, if any. */
  readonly evening: number | undefined
  /** Stop index of their place at the archery range, if any. */
  readonly range: number | undefined
  /** Stop index of their bed indoors, if they sleep at home. */
  readonly bed: number | undefined
  /** Day stop kept through the night (a guard on watch). */
  readonly watch: number | undefined
  /** How many leading stops make up the day (a post or a loop). */
  readonly day: number
  private readonly routes: readonly Route[]
  private stops: Resident['stops']
  private placed = false
  private routine: RoutineStep[] = []
  private stopIndex = 0
  private scheduledStop: number | undefined
  private walk = false
  private pass = 0
  /** Seconds into the current stop's routine (paused while talking). */
  private routineTime: number
  private distance = 0
  /** Where on the route the resident is, and how far they stepped aside. */
  private path: Point
  private aside = 0
  private sideX = 1
  private sideZ = 0
  /** Speed along the route (the sample's speed includes side steps). */
  private pace = 0
  private clip: string
  private clipStart = 0
  private clock = 0
  private listener: Point | undefined
  private speaking = false
  private readonly cycle: number
  private readonly stroll: number
  private readonly idle: string
  current: AgentState
  previous: AgentState

  private readonly height: (x: number, z: number) => number
  private readonly durations: ReadonlyMap<string, number>

  constructor(
    resident: Resident,
    height: (x: number, z: number) => number,
    durations: ReadonlyMap<string, number> = new Map(),
  ) {
    this.height = height
    this.durations = durations
    this.id = resident.id
    this.stature = resident.stature
    this.evening = resident.evening
    this.range = resident.range
    this.bed = resident.bed
    this.watch = resident.watch
    this.stops = resident.stops
    this.day = resident.day ?? resident.stops.length
    this.routes = resident.routes ?? []
    this.cycle = resident.walkCycle
    // Stroll at the walk clip's own pace, a touch slower.
    this.stroll = (0.95 * this.cycle) / (durations.get('Walking') ?? 1.03)
    this.idle = durations.has('Idle')
      ? 'Idle'
      : ([...durations.keys()].find((n) => /^Idle/.test(n)) ?? 'Idle')
    this.plan()
    // Stagger residents so they do not move in lockstep.
    this.routineTime = offsetFor(resident.id) * routineLength(this.routine)
    const first = this.stops[0]!
    this.current = {
      x: first.x,
      z: first.z,
      y: this.groundAt(first.x, first.z),
      yaw: yawToward(first, first.facing),
      speed: 0,
    }
    this.previous = { ...this.current }
    this.path = { x: first.x, z: first.z }
    this.clip = this.wantedClip()
    this.clipStart = this.clock - this.stepElapsed()
  }

  /** Fits this visit's routine, varied a little from the last one. */
  private plan() {
    const pass = this.pass++
    const [lo, hi] = variation
    this.routine = fitRoutine(
      this.stops[this.stopIndex]!.routine,
      this.durations,
      (i) => lo + (hi - lo) * offsetFor(`${this.id}#${pass}#${i}`),
    )
  }

  /**
   * Where the resident should be: a stop to walk to (along the day loop and
   * the routes), or undefined to walk the day loop freely. The first call,
   * a load or a clock seek puts them there at once.
   */
  schedule(stop: number | undefined, seek = false) {
    if (!this.placed || seek) {
      this.placed = true
      stop ??= 0
      this.stopIndex = stop
      this.walk = false
      this.aside = this.pace = this.routineTime = 0
      this.listener = undefined
      this.speaking = false
      const at = this.stops[stop]!
      this.path = { x: at.x, z: at.z }
      this.current = {
        ...this.path,
        y: this.groundAt(at.x, at.z),
        yaw: yawToward(at, at.facing),
        speed: 0,
      }
      this.previous = this.current
      this.plan()
      this.clip = this.wantedClip()
      this.clipStart = this.clock
    }
    this.scheduledStop = stop
  }

  get walking() {
    return this.walk
  }

  get seated() {
    return !this.walk && this.stops[this.stopIndex]!.seat !== undefined
  }

  /** Inside a house: not drawn, not talked to, no collider. */
  get hidden() {
    return !this.walk && this.stops[this.stopIndex]!.indoors === true
  }

  /** The stop after `i` on the way to the scheduled stop. */
  private next(i: number) {
    const on = this.routes.find((r) => i >= r.start && i <= r.end)
    // Along a route to its end, then back to the day stop it left from.
    if (on) return i === on.end ? on.from : i + 1
    const target = this.scheduledStop
    if (target !== undefined && target >= this.day) {
      const to = this.routes.find((r) => target >= r.start && target <= r.end)
      if (to && i === to.from) return to.start
    }
    return this.day > 1 ? (i + 1) % this.day : i
  }

  /** The resident turns to `listener` and stands still until released. */
  talkTo(listener: Point | undefined, speaking = false) {
    this.listener = listener && { ...listener }
    this.speaking = speaking
  }

  get talking() {
    return this.listener !== undefined
  }

  private groundAt(x: number, z: number) {
    const stop = this.stops[this.stopIndex]!
    if (stop.y !== undefined && !this.walk) return stop.y
    return this.height(x, z)
  }

  private stepElapsed() {
    const step = stepAt(this.routine, this.routineTime)
    return (this.routineTime % routineLength(this.routine)) - step.start
  }

  private wantedClip() {
    const stop = this.stops[this.stopIndex]!
    if (this.seated) {
      // Seated residents stay seated; they talk from the bench.
      return this.listener && this.speaking
        ? 'Sitting_Talk'
        : stepAt(this.routine, this.routineTime).clip
    }
    if (this.listener) return this.speaking ? 'Talk' : this.idle
    if (this.walk) return this.idle
    // Turn back to the post before resuming the routine.
    const facing = yawToward(this.current, stop.facing)
    if (Math.abs(wrap(facing - this.current.yaw)) > aligned) return this.idle
    return stepAt(this.routine, this.routineTime).clip
  }

  /**
   * Advance by one fixed tick. `others` (the player, other residents) are
   * people a walking resident gives way to: it waits for or steps around
   * anyone standing on its path, and for walkers with a lower id.
   */
  step(dt: number, others: readonly Obstacle[] = []) {
    this.previous = this.current
    this.clock += dt
    let { yaw } = this.current
    let speed = this.pace
    let { x, z } = this.path
    const here = this.stops[this.stopIndex]!
    let wanted = yaw
    let target = 0
    let asideTarget = 0
    let dirX = 0,
      dirZ = 0
    if (this.listener && !this.seated) {
      wanted = yawToward(this.current, this.listener)
    } else if (!this.walk) {
      wanted = yawToward(this.current, here.facing)
      if (!this.listener) this.routineTime += dt
      const onRoute = this.stopIndex >= this.day
      if (
        !this.listener &&
        this.stops.length > 1 &&
        (this.scheduledStop === undefined
          ? onRoute || this.routineTime >= routineLength(this.routine)
          : this.stopIndex !== this.scheduledStop)
      ) {
        const next = this.next(this.stopIndex)
        if (next !== this.stopIndex) {
          this.walk = true
          this.stopIndex = next
        }
      }
    }
    let left = 0
    if (this.walk) {
      const next = this.stops[this.stopIndex]!
      left = Math.hypot(next.x - x, next.z - z)
      if (left < arrived && Math.abs(this.aside) < 0.01) {
        this.walk = false
        this.plan()
        this.routineTime = 0
        x = next.x
        z = next.z
        speed = 0
        this.aside = 0
        left = 0
      } else if (left > 0) {
        dirX = (next.x - x) / left
        dirZ = (next.z - z) / left
        if (!this.listener) {
          wanted = yawToward({ x: 0, z: 0 }, { x: dirX, z: dirZ })
          // Slow down to turn, and to stop on the spot.
          const error = Math.abs(wrap(wanted - yaw))
          target =
            this.stroll *
            Math.max(0, Math.cos(Math.min(Math.PI / 2, error * 1.4))) *
            Math.min(1, left / 0.6 + 0.25)
          const avoid = this.avoid(others, x, z, dirX, dirZ)
          asideTarget = avoid.aside
          if (avoid.blocked) target = 0
        }
      }
    }
    const change = acceleration * dt
    speed += Math.max(-change, Math.min(change, target - speed))
    if (!this.seated) {
      const turn = wrap(wanted - yaw)
      yaw = wrap(yaw + Math.max(-turnRate * dt, Math.min(turnRate * dt, turn)))
    }
    // Move along the route, not the body's heading, so a resident who stops
    // to face someone does not drift off the path.
    if (this.walk && speed > 0 && left > 0) {
      const move = Math.min(left, speed * dt)
      x += dirX * move
      z += dirZ * move
      left -= move
    }
    // Step off the line to let someone pass, and back on before arriving.
    const limit = Math.max(0, left - 0.3) * 0.8
    asideTarget = Math.max(-limit, Math.min(limit, asideTarget))
    const sideStep = sidestep * dt
    const aside =
      this.aside +
      Math.max(-sideStep, Math.min(sideStep, asideTarget - this.aside))
    if (this.walk && left > 0) {
      this.sideX = dirZ
      this.sideZ = -dirX
    }
    this.aside = aside
    this.path = { x, z }
    const px = x + this.sideX * aside,
      pz = z + this.sideZ * aside
    const moved = Math.hypot(px - this.current.x, pz - this.current.z)
    this.distance += moved
    this.pace = speed
    this.current = {
      x: px,
      z: pz,
      y: this.groundAt(px, pz),
      yaw,
      speed: moved / dt,
    }
    const clip = this.wantedClip()
    if (clip !== this.clip) {
      this.clip = clip
      const routineClip = !this.listener && !this.walk && clip !== this.idle
      this.clipStart = routineClip
        ? this.clock - this.stepElapsed()
        : this.clock
    }
  }

  /**
   * Whom to give way to, from the route position (x, z) heading (dx, dz):
   * `blocked` while someone is on the line just ahead, and how far to step
   * aside (signed, along the route's right) to let them pass.
   */
  private avoid(
    others: readonly Obstacle[],
    x: number,
    z: number,
    dx: number,
    dz: number,
  ) {
    const rx = dz,
      rz = -dx
    const cx = x + rx * this.aside,
      cz = z + rz * this.aside
    let blocked = false
    let aside = 0
    for (const o of others) {
      if (o.id === this.id || (o.walking && o.id > this.id)) continue
      // Relative to the route line.
      const fx = (o.x - x) * dx + (o.z - z) * dz
      const lx = (o.x - x) * rx + (o.z - z) * rz
      // Relative to where the body is now.
      const bf = (o.x - cx) * dx + (o.z - cz) * dz
      const bl = (o.x - cx) * rx + (o.z - cz) * rz
      if (Math.hypot(bf, bl) < personal) blocked = true
      if (bf > 0 && bf < yieldAhead && Math.abs(bl) < passing) blocked = true
      if (fx > -0.8 && fx < 2.5 && Math.abs(lx) < passing + 0.15) {
        // Pass on the side away from them (or keep the side already taken).
        const side =
          Math.abs(lx) > 0.05 ? -Math.sign(lx) : Math.sign(this.aside) || 1
        aside = side * stepAside
      }
    }
    return { blocked, aside }
  }

  /** Interpolated state for rendering between two fixed ticks. */
  sample(alpha: number): AgentSample {
    const p = this.previous,
      c = this.current
    const lerp = (a: number, b: number) => a + (b - a) * alpha
    return {
      id: this.id,
      x: lerp(p.x, c.x),
      y: lerp(p.y, c.y),
      z: lerp(p.z, c.z),
      yaw: p.yaw + wrap(c.yaw - p.yaw) * alpha,
      speed: lerp(p.speed, c.speed),
      clip: this.clip,
      clipTime: this.clock - this.clipStart,
      walked: (this.distance / this.cycle) % 1,
      walking: this.walk && c.speed > 0.05,
      seated: this.seated,
      hidden: this.hidden,
    }
  }
}
