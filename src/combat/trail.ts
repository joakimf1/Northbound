// The air behind a fast blade: a thin veil from the edge's path over the
// last moments of a cut, so a swing can be read at a glance. It takes its
// light from the scene's fog and tone, and is gone a few frames later.
import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Scene,
} from 'three'

/** Moments remembered, and how long each one shows. */
const count = 18
const life = 0.11

export function bladeTrail(scene: Scene) {
  const moments = Array.from({ length: count }, () => ({ base: new Vector3(), tip: new Vector3(), age: Infinity }))
  const geometry = new BufferGeometry()
  const points = new BufferAttribute(new Float32Array(count * 6), 3).setUsage(DynamicDrawUsage)
  const tint = new BufferAttribute(new Float32Array(count * 8), 4).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position', points)
  geometry.setAttribute('color', tint)
  geometry.setIndex(Array.from({ length: count - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat())
  const veil = new Mesh(geometry, new MeshBasicMaterial({
    color: 0xcfd8dc, vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide,
  }))
  veil.name = 'blade-trail'
  veil.frustumCulled = false
  veil.visible = false
  scene.add(veil)
  let last = 0
  return {
    /** The blade's place this frame; `cutting` while it moves through a cut. */
    update(cutting: boolean, base: Vector3, tip: Vector3, force: number, now = performance.now() / 1000) {
      const dt = Math.min(0.1, Math.max(0, now - last))
      last = now
      for (const m of moments) m.age += dt
      if (cutting) {
        const oldest = moments.pop()!
        // Only the outer part of the edge moves fast enough to show.
        oldest.base.lerpVectors(base, tip, 0.45)
        oldest.tip.copy(tip)
        oldest.age = 0
        moments.unshift(oldest)
      }
      veil.visible = moments[1]!.age < life
      if (!veil.visible) return
      moments.forEach((m, i) => {
        // Spent moments fold onto the last that shows.
        const at = m.age < life ? m : moments.findLast((o) => o.age < life)!
        points.setXYZ(i * 2, at.base.x, at.base.y, at.base.z)
        points.setXYZ(i * 2 + 1, at.tip.x, at.tip.y, at.tip.z)
        const alpha = m.age < life ? (1 - m.age / life) ** 1.5 * (0.16 + 0.2 * force) : 0
        tint.setXYZW(i * 2, 1, 1, 1, 0)
        tint.setXYZW(i * 2 + 1, 1, 1, 1, alpha)
      })
      points.needsUpdate = tint.needsUpdate = true
    },
  }
}
