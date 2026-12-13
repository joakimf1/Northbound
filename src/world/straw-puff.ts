// Straw flying off the training dummy when the blade goes in: a small pool
// of points thrown out along the stroke, falling and settling. One draw call.
import {
  BufferAttribute,
  BufferGeometry,
  Points,
  PointsMaterial,
  type Object3D,
} from 'three'

const count = 96
const life = 1.1
const hidden = -1e4

export function strawPuff(parent: Object3D) {
  const positions = new Float32Array(count * 3).fill(hidden)
  const velocity = new Float32Array(count * 3)
  const age = new Float32Array(count).fill(life)
  const geometry = new BufferGeometry()
  const attribute = new BufferAttribute(positions, 3)
  geometry.setAttribute('position', attribute)
  const points = new Points(
    geometry,
    new PointsMaterial({ color: 0xc9a85c, size: 0.035, sizeAttenuation: true }),
  )
  points.frustumCulled = false
  points.name = 'straw-puff'
  parent.add(points)
  let next = 0
  let alive = 0

  return {
    points,
    /** Throws `amount` (0–1) of straw from a point, along (dx, dz). */
    burst(x: number, y: number, z: number, dx: number, dz: number, amount = 1) {
      const n = Math.round(10 + 22 * Math.min(1, Math.max(0, amount)))
      const length = Math.hypot(dx, dz) || 1
      const ux = dx / length,
        uz = dz / length
      for (let i = 0; i < n; i++) {
        const k = next
        next = (next + 1) % count
        positions[k * 3] = x
        positions[k * 3 + 1] = y
        positions[k * 3 + 2] = z
        // Mostly onward with the blade, spread sideways and up.
        const along = 0.6 + Math.random() * 1.4
        const spread = (Math.random() - 0.5) * 1.8
        velocity[k * 3] = ux * along - uz * spread
        velocity[k * 3 + 1] = 0.4 + Math.random() * 1.6
        velocity[k * 3 + 2] = uz * along + ux * spread
        age[k] = Math.random() * 0.25
      }
      alive = count
      attribute.needsUpdate = true
    },
    update(dt: number, ground: (x: number, z: number) => number) {
      if (!alive) return
      const step = Math.min(dt, 0.1)
      let living = 0
      for (let k = 0; k < count; k++) {
        if (age[k]! >= life) continue
        age[k]! += step
        if (age[k]! >= life) {
          positions[k * 3 + 1] = hidden
          continue
        }
        living++
        const drag = Math.exp(-2.5 * step)
        velocity[k * 3]! *= drag
        velocity[k * 3 + 2]! *= drag
        velocity[k * 3 + 1]! -= 5 * step
        positions[k * 3]! += velocity[k * 3]! * step
        positions[k * 3 + 1]! += velocity[k * 3 + 1]! * step
        positions[k * 3 + 2]! += velocity[k * 3 + 2]! * step
        const floor = ground(positions[k * 3]!, positions[k * 3 + 2]!)
        if (positions[k * 3 + 1]! < floor + 0.01) {
          positions[k * 3 + 1] = floor + 0.01
          velocity[k * 3] = velocity[k * 3 + 1] = velocity[k * 3 + 2] = 0
        }
      }
      alive = living
      attribute.needsUpdate = true
    },
  }
}
