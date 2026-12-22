import type { Object3D } from 'three'

/** The fjord shows whoever stands this near its shore (metres inland). */
export const mirrorShore = 10

/**
 * Leaves a figure out of the fjord's reflection while it is well ashore,
 * where the bank hides its image anyway. Parts that never were reflected
 * stay that way.
 */
export function reflection(root: Object3D) {
  let ashore = false
  return (z: number) => {
    // Half a metre of slack, so that nobody flickers on the line.
    const now = z > mirrorShore + (ashore ? -0.5 : 0.5)
    if (now === ashore) return
    ashore = now
    root.traverse((part) => {
      if (now && part.layers.mask === 1) {
        part.layers.set(1)
        part.userData.ashore = true
      } else if (!now && part.userData.ashore) {
        part.layers.set(0)
        delete part.userData.ashore
      }
    })
  }
}
