// The straw training dummy on the course (T): a Blender model
// (tools/dummy_model.py) whose upper part sways on a spring when struck.
import type { Object3D } from 'three'
import { Models } from '../assets/models.ts'
import type { Capsule } from '../combat/sweep.ts'
import { deck } from './course.ts'

/** Where the dummy stands on the course, facing the spawn point. */
export const dummyPlace = { x: -2.4, y: deck, z: 19 }
/** Its body as a hit target: the straw torso and head. */
export const dummyTarget: Capsule = {
  x: dummyPlace.x,
  z: dummyPlace.z,
  y0: deck + 0.78,
  y1: deck + 1.66,
  radius: 0.19,
}

/**
 * A damped spring tilting the dummy about its foot: `x` tips it toward +Z,
 * `z` toward -X (three.js rotation axes), in radians.
 */
export class Sway {
  x = 0
  z = 0
  private vx = 0
  private vz = 0
  /** Stiffness (1/s²) and damping (1/s), tuned for a springy post. */
  private readonly stiffness: number
  private readonly damping: number
  constructor(stiffness = 70, damping = 4.2) {
    this.stiffness = stiffness
    this.damping = damping
  }
  /** A blow pushing along (dx, dz) in the world with `strength` 0–1. */
  push(dx: number, dz: number, strength: number) {
    const length = Math.hypot(dx, dz) || 1
    const kick = 2.6 * Math.min(1, Math.max(0, strength))
    // Pushed toward +Z, the top tips toward +Z: rotation about +X.
    this.vx += (dz / length) * kick
    this.vz -= (dx / length) * kick
  }
  update(dt: number) {
    // Small fixed steps keep the spring stable at any frame time.
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      this.vx += (-this.stiffness * this.x - this.damping * this.vx) * h
      this.vz += (-this.stiffness * this.z - this.damping * this.vz) * h
      this.x += this.vx * h
      this.z += this.vz * h
    }
    // It cannot lean further than the stand allows.
    const limit = 0.35
    this.x = Math.max(-limit, Math.min(limit, this.x))
    this.z = Math.max(-limit, Math.min(limit, this.z))
  }
}

const models = new Models(
  new Map([
    [
      'training-dummy',
      {
        url: '/assets/props/training-dummy.glb',
        metersPerUnit: 1,
        attribution: 'Northbound, made in Blender by tools/dummy_model.py',
      },
    ],
  ]),
)

export async function loadDummy(parent: Object3D) {
  const { root } = await models.instantiate('training-dummy')
  root.position.set(dummyPlace.x, dummyPlace.y, dummyPlace.z)
  // Face the spawn point at (0, 21).
  root.rotation.y = Math.atan2(0 - dummyPlace.x, 21 - dummyPlace.z)
  root.traverse((node) => {
    node.castShadow = true
    node.receiveShadow = true
  })
  parent.add(root)
  const swing = root.getObjectByName('dummy_swing') ?? root
  const sway = new Sway()
  return {
    root,
    sway,
    /** Call each frame. */
    update(dt: number) {
      sway.update(dt)
      // World tilt into the model's frame (it is turned about Y).
      const c = Math.cos(root.rotation.y),
        s = Math.sin(root.rotation.y)
      swing.rotation.set(c * sway.x - s * sway.z, 0, s * sway.x + c * sway.z)
    },
  }
}
