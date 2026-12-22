// Puts what joinery.ts builds into the scene: every shake and rivet close by,
// a plain version with the same outline from farther off and in the water's
// reflection.
import * as T from 'three'
import { detail } from '../core/quality.ts'
import { Joinery, type RoofSpot } from './joinery.ts'
import { roofTurf } from './turf.ts'
import { villageMaterials } from './village-materials.ts'

const eye = new T.Vector3()

class Crafted extends T.LOD {
  private centre = new T.Vector3()
  private radius = 0
  private reach: number
  constructor(close: T.Object3D, far: T.Object3D, reach: number) {
    super()
    this.reach = reach
    this.addLevel(close, 0)
    this.addLevel(far, reach)
    const bounds = new T.Box3().setFromObject(far).getBoundingSphere(new T.Sphere())
    this.centre.copy(bounds.center)
    this.radius = Math.min(bounds.radius, 8)
  }
  override update(camera: T.Camera) {
    this.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
    // The mirrored camera looks up from below the water.
    const plain = eye.y + this.position.y < -0.5 || eye.distanceTo(this.centre) - this.radius > this.reach * detail.value
    this.levels[0]!.object.visible = !plain
    this.levels[1]!.object.visible = plain
  }
}

/** Runs the plan twice, in full and plainly. The plan may return places for
 * grass on its roof. `frame` moves the finished work. Work that is `indoors`
 * throws no shadow of the sun and is left out of the fjord's reflection. */
export function crafted(seed: number, plan: (j: Joinery) => readonly RoofSpot[] | void,
  { name = '', frame = undefined as T.Matrix4 | undefined, reach = 30, materials = villageMaterials(), indoors = false } = {}) {
  const [close, far] = [false, true].map((plain) => {
    const j = new Joinery(seed, plain), spots = plan(j), group = new T.Group()
    for (const [finish, geometry] of j.build(frame)) {
      const mesh = new T.Mesh(geometry, materials[finish])
      mesh.name = name
      mesh.castShadow = !indoors
      mesh.receiveShadow = true
      if (indoors) mesh.layers.set(1)
      group.add(mesh)
    }
    if (spots?.length && !plain) {
      const turn = new T.Matrix4()
      if (frame) turn.extractRotation(frame)
      group.add(roofTurf(spots.map(({ at, up, tone }) => ({
        at: frame ? at.clone().applyMatrix4(frame) : at, up: up.clone().applyMatrix4(turn), tone,
      }))))
    }
    return group
  }) as [T.Group, T.Group]
  const lod = new Crafted(close, far, reach)
  lod.name = name
  return lod
}
