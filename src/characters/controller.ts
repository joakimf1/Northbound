// Fixed-step character simulation. Owns collision through a CharacterBody and
// never reads mesh or animation state, so avatars can be swapped freely.
import {
  createLocomotionState,
  defaultLocomotion,
  gaitOf,
  planStep,
  settleStep,
  type LocomotionConfig,
  type MoveIntent,
  type Translation,
} from './locomotion.ts'
import type { CharacterBody } from '../physics/rapier.ts'

export interface CharacterPose {
  x: number
  y: number
  z: number
  facing: number
}

export class CharacterController {
  readonly id: string
  readonly state = createLocomotionState()
  private readonly body: CharacterBody
  private readonly config: LocomotionConfig
  private readonly spawn: Translation
  private readonly killHeight: number
  private previous: CharacterPose
  private current: CharacterPose

  constructor(
    id: string,
    body: CharacterBody,
    options: {
      spawn: Translation
      killHeight: number
      config?: LocomotionConfig
    },
  ) {
    this.id = id
    this.body = body
    this.spawn = { ...options.spawn }
    this.killHeight = options.killHeight
    this.config = options.config ?? defaultLocomotion
    this.current = this.snapshot()
    this.previous = { ...this.current }
  }

  step(intent: MoveIntent, dt: number) {
    this.previous = this.current
    const planned = planStep(this.state, intent, dt, this.config)
    const { moved, grounded } = this.body.move(planned)
    settleStep(this.state, planned, moved, grounded, dt)
    if (this.body.position.y < this.killHeight) this.respawn()
    this.current = this.snapshot()
  }

  respawn() {
    this.body.teleport(this.spawn)
    Object.assign(this.state, createLocomotionState())
    this.current = this.snapshot()
    this.previous = { ...this.current }
  }

  /** Pose between the last two steps; `alpha` comes from FixedClock. */
  pose(alpha: number, out: CharacterPose = { x: 0, y: 0, z: 0, facing: 0 }) {
    const a = this.previous
    const b = this.current
    out.x = a.x + (b.x - a.x) * alpha
    out.y = a.y + (b.y - a.y) * alpha
    out.z = a.z + (b.z - a.z) * alpha
    const turn = Math.atan2(
      Math.sin(b.facing - a.facing),
      Math.cos(b.facing - a.facing),
    )
    out.facing = a.facing + turn * alpha
    return out
  }

  get gait() {
    return gaitOf(this.state, this.config)
  }

  /** Horizontal speed in meters per second, for animation and debugging. */
  get speed() {
    return this.state.groundSpeed
  }

  get position(): Readonly<Translation> {
    return this.body.position
  }

  private snapshot(): CharacterPose {
    const { x, y, z } = this.body.position
    return { x, y, z, facing: this.state.facing }
  }
}
