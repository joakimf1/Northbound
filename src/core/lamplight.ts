import { Frustum, Matrix4, PointLight, Sphere, Vector3, type Camera, type Object3D } from 'three'

// A point light costs work for every pixel of everything drawn, near or far.
// So the lamps in the world are only marks, and a few real lights take the
// places of those that can be seen. Their number never changes: another
// number of lights would mean building every shader anew.

/** Real point lights. No more lamps than this ever matter in one view. */
export const realLamps = 3
export const realLamp = 'lamplight'
/** The layer of the lamps themselves, which no camera looks at. */
const marks = 30
/** Metres over which a lamp gives way to one that is nearer. */
const handover = 3

export interface Candidate {
  /** Metres from the viewer to the edge of its light. */
  off: number
}

/** The nearest lamps and how strongly each should shine, 0–1. */
export function chooseLamps<C extends Candidate>(lamps: readonly C[], count = realLamps) {
  const near = [...lamps].sort((a, b) => a.off - b.off)
  // Whoever is next in line is as good as reached when its turn comes.
  const next = near[count]?.off ?? Infinity
  return near.slice(0, count).map((lamp) => ({ lamp, share: Math.min(1, (next - lamp.off) / handover) }))
}

export type Lamplight = ReturnType<typeof lamplight>
/** Takes over every lamp in the scene; call it once they are all there. */
export function lamplight(scene: Object3D) {
  const real = Array.from({ length: realLamps }, () => new PointLight(0xffffff, 0, 1))
  for (const light of real) {
    light.name = realLamp
    light.layers.enableAll()
  }
  const lamps: PointLight[] = []
  const frustum = new Frustum(), matrix = new Matrix4(), reach = new Sphere(), eye = new Vector3()
  const add = (root: Object3D) => root.traverse((node) => {
    if (!(node instanceof PointLight)) return
    node.layers.set(marks)
    lamps.push(node)
  })
  add(scene)
  scene.add(...real)
  const shown = (node: Object3D) => {
    for (let o: Object3D | null = node; o; o = o.parent) if (!o.visible) return false
    return true
  }
  return {
    /** Lamps that come later, before their root joins the scene. */
    add,
    drop(root: Object3D) {
      const gone = new Set<Object3D>()
      root.traverse((node) => gone.add(node))
      for (let i = lamps.length - 1; i >= 0; i--) if (gone.has(lamps[i]!)) lamps.splice(i, 1)
    },
    /** Call each frame, once the camera and the lamps have moved. */
    update(camera: Camera) {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      eye.setFromMatrixPosition(camera.matrixWorld)
      const seen = lamps.flatMap((lamp) => {
        if (lamp.intensity <= 0 || !shown(lamp)) return []
        lamp.updateWorldMatrix(true, false)
        reach.center.setFromMatrixPosition(lamp.matrixWorld)
        reach.radius = lamp.distance
        return frustum.intersectsSphere(reach) ? [{ lamp, off: reach.center.distanceTo(eye) - lamp.distance }] : []
      })
      const chosen = chooseLamps(seen)
      real.forEach((light, i) => {
        const pick = chosen[i]
        light.intensity = pick ? pick.lamp.lamp.intensity * pick.share : 0
        if (!pick) return
        const from = pick.lamp.lamp
        light.position.setFromMatrixPosition(from.matrixWorld)
        light.color.copy(from.color)
        light.distance = from.distance
        light.decay = from.decay
      })
    },
  }
}
