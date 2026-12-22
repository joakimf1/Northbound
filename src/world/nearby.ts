import * as T from 'three'
import type { Outlook } from './grove.ts'

interface Field {
  /** With a `view`, draws only what it holds; `turned` when that changed. */
  update(x: number, z: number, view?: Outlook, turned?: boolean): void
}

/**
 * Draws only the instances of a scattered mesh between `from` and `to`
 * metres from the viewer. Pebbles and ferns cover whole valleys but are
 * smaller than a pixel a stone's throw away.
 */
export function nearby(mesh: T.InstancedMesh, to: number, from = 0): Field {
  const total = mesh.count
  const matrices = mesh.instanceMatrix.array.slice(0, total * 16),
    colours = mesh.instanceColor?.array.slice(0, total * 3)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor?.setUsage(T.DynamicDrawUsage)
  // Repacked as the viewer moves, so the first bounds would go stale.
  mesh.frustumCulled = false
  mesh.geometry.computeBoundingSphere()
  const { center, radius } = mesh.geometry.boundingSphere!,
    size = center.length() + radius
  const at = new T.Matrix4(),
    scales = Float32Array.from({ length: total }, (_, i) => at.fromArray(matrices, i * 16).getMaxScaleOnAxis())
  // Measured from the edge a finer field shares with the coarser one beyond it,
  // so that both repack at once and nothing falls between them.
  const step = Math.max(1, Math.min(6, (from || to) / 12))
  let lastX = Infinity,
    lastZ = Infinity,
    reach: number[] = []
  return {
    update(x, z, view, turned = false) {
      const moved = Math.hypot(x - lastX, z - lastZ) >= step
      if (!moved && !turned) return
      if (moved) {
        lastX = x
        lastZ = z
        reach = []
        for (let i = 0; i < total; i++) {
          const d = Math.hypot(matrices[i * 16 + 12]! - x, matrices[i * 16 + 14]! - z)
          if (d >= from && d < to) reach.push(i)
        }
      }
      let count = 0
      for (const i of reach) {
        const o = i * 16
        if (view && !view.holds(matrices[o + 12]!, matrices[o + 13]!, matrices[o + 14]!, size * scales[i]!)) continue
        mesh.instanceMatrix.array.set(matrices.subarray(o, o + 16), count * 16)
        if (colours) mesh.instanceColor!.array.set(colours.subarray(i * 3, i * 3 + 3), count * 3)
        count++
      }
      mesh.count = count
      mesh.visible = count > 0
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
        if (!attribute) continue
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, count * attribute.itemSize)
        attribute.needsUpdate = true
      }
    },
  }
}
