import * as T from 'three'

interface Field {
  update(x: number, z: number): void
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
  const step = Math.max(1, Math.min(6, to / 12))
  let lastX = Infinity,
    lastZ = Infinity
  return {
    update(x, z) {
      if (Math.hypot(x - lastX, z - lastZ) < step) return
      lastX = x
      lastZ = z
      let count = 0
      for (let i = 0; i < total; i++) {
        const d = Math.hypot(matrices[i * 16 + 12]! - x, matrices[i * 16 + 14]! - z)
        if (d < from || d >= to) continue
        mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16)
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
