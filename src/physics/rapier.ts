// Rapier adapter for the character lab. Rapier is loaded on demand so pages
// that do not need collision keep it out of their startup bundle.
import type RAPIER from '@dimforge/rapier3d-compat'
import type { LabBlock } from '../world/lab-layout.ts'
import type { Translation } from '../characters/locomotion.ts'

type Rapier = typeof RAPIER

export interface CapsuleSpec {
  /** Radius of the capsule, meters. */
  radius: number
  /** Total standing height including both caps, meters. */
  height: number
}

/** Collision body the character controller drives. Feet are at `position`. */
export interface CharacterBody {
  readonly position: Translation
  move(desired: Translation): { moved: Translation; grounded: boolean }
  teleport(feet: Translation): void
}

export interface StepRules {
  maxClimbDegrees: number
  maxStepHeight: number
  minStepWidth: number
  snapDistance: number
}

// Proposed traversal limits for a human-sized character.
export const defaultStepRules: StepRules = {
  maxClimbDegrees: 45,
  maxStepHeight: 0.34,
  minStepWidth: 0.12,
  snapDistance: 0.35,
}

let loading: Promise<Rapier> | undefined

export function loadRapier() {
  loading ??= import('@dimforge/rapier3d-compat').then(async (module) => {
    const rapier = module.default
    await rapier.init()
    return rapier
  })
  return loading
}

export class PhysicsScene {
  readonly world: RAPIER.World
  private readonly rapier: Rapier
  private character?: RAPIER.Collider

  constructor(rapier: Rapier, blocks: readonly LabBlock[]) {
    this.rapier = rapier
    // Characters integrate their own gravity; the world holds static geometry.
    this.world = new rapier.World({ x: 0, y: 0, z: 0 })
    for (const block of blocks) {
      const desc =
        block.shape === 'box'
          ? rapier.ColliderDesc.cuboid(
              block.size[0] / 2,
              block.size[1] / 2,
              block.size[2] / 2,
            ).setTranslation(...block.center)
          : rapier.ColliderDesc.convexHull(new Float32Array(block.points))
      if (!desc) throw new Error('Invalid collision hull: ' + block.id)
      this.world.createCollider(desc)
    }
    this.world.step()
  }

  createCharacter(
    capsule: CapsuleSpec,
    feet: Translation,
    rules = defaultStepRules,
  ): CharacterBody {
    const { rapier, world } = this
    const halfSegment = capsule.height / 2 - capsule.radius
    if (!(halfSegment > 0)) throw new Error('Capsule too short for radius')
    // The controller keeps a small skin gap; report feet at the contact plane.
    const skin = 0.01
    const lift = capsule.height / 2 + skin
    const body = world.createRigidBody(
      rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
        feet.x,
        feet.y + lift,
        feet.z,
      ),
    )
    const collider = world.createCollider(
      rapier.ColliderDesc.capsule(halfSegment, capsule.radius),
      body,
    )
    this.character = collider
    const controller = world.createCharacterController(skin)
    controller.setUp({ x: 0, y: 1, z: 0 })
    const climb = (rules.maxClimbDegrees * Math.PI) / 180
    controller.setMaxSlopeClimbAngle(climb)
    controller.setMinSlopeSlideAngle(climb)
    controller.enableAutostep(rules.maxStepHeight, rules.minStepWidth, false)
    controller.enableSnapToGround(rules.snapDistance)
    controller.setApplyImpulsesToDynamicBodies(false)
    controller.setSlideEnabled(true)
    const position = { x: feet.x, y: feet.y, z: feet.z }
    const place = (x: number, y: number, z: number) => {
      body.setNextKinematicTranslation({ x, y: y + lift, z })
      // Stepping commits the kinematic pose before the next query.
      world.step()
      position.x = x
      position.y = y
      position.z = z
    }
    return {
      position,
      move(desired) {
        controller.computeColliderMovement(collider, desired)
        const m = controller.computedMovement()
        const moved = { x: m.x, y: m.y, z: m.z }
        place(position.x + m.x, position.y + m.y, position.z + m.z)
        return { moved, grounded: controller.computedGrounded() }
      },
      teleport(next) {
        body.setTranslation({ x: next.x, y: next.y + lift, z: next.z }, true)
        place(next.x, next.y, next.z)
      },
    }
  }

  /**
   * Distance along the segment from `from` toward `to` that a sphere of
   * `radius` can travel before touching static geometry.
   */
  clearance(from: Translation, to: Translation, radius: number) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const dz = to.z - from.z
    const length = Math.hypot(dx, dy, dz)
    if (length < 1e-6) return 0
    const hit = this.world.castShape(
      from,
      { x: 0, y: 0, z: 0, w: 1 },
      { x: dx / length, y: dy / length, z: dz / length },
      new this.rapier.Ball(radius),
      0,
      length,
      true,
      undefined,
      undefined,
      this.character,
    )
    return hit ? hit.time_of_impact : length
  }
}
