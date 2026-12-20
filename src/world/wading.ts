import * as T from 'three'
import type { Pose } from '../character/motor.ts'
import { immersion } from '../character/traversal.ts'

// A handful of fading wakes and ballistic droplets, reused at boot strikes.
export function wading() {
  const root = new T.Group()
  const ring = new T.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2)
  const wakes = Array.from({ length: 4 }, () => {
    const mesh = new T.Mesh(
      ring,
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        color: 0xd6f3ed,
        side: T.DoubleSide,
      }),
    )
    mesh.layers.set(1)
    mesh.visible = false
    root.add(mesh)
    return { mesh, age: 1, force: 0 }
  })
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshBasicMaterial({
      color: 0xb3dde0,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    }),
    48,
  )
  drops.layers.set(1)
  drops.frustumCulled = false
  const dummy = new T.Object3D()
  root.add(drops)
  let slot = 0
  return {
    root,
    step(p: Pose, phase: number, impact: number) {
      const w = wakes[slot++ % wakes.length]!
      const offset = phase < 0.5 ? -0.13 : 0.13
      const x = p.x + Math.cos(p.yaw) * offset - 0.18 * Math.sin(p.yaw)
      const z = p.z - Math.sin(p.yaw) * offset - 0.18 * Math.cos(p.yaw)
      w.mesh.position.set(x, p.y + immersion({ x, y: p.y, z }) + 0.024, z)
      w.age = 0
      w.force = Math.min(1, 0.18 + p.speed * 0.18 + impact * 0.08)
    },
    update(dt: number) {
      drops.count = 0
      for (const w of wakes) {
        const t = (w.age += dt)
        w.mesh.visible = t < 0.83
        if (!w.mesh.visible) continue
        const r = 0.09 + t * (0.44 + w.force * 0.56)
        w.mesh.scale.set(r, 1, r * 0.85)
        w.mesh.material.opacity = 0.47 * (1 - t / 0.83) ** 2
        for (let i = 0; i < 12; i++) {
          const h = t * ((1.55 + 0.68 * Math.cos(i * 7)) * w.force - 4.9 * t)
          if (h <= 0) continue
          const angle = i * 2.4
          dummy.position.copy(w.mesh.position)
          dummy.position.x += Math.cos(angle) * (0.05 + t)
          dummy.position.z += Math.sin(angle) * (0.05 + t)
          dummy.position.y += h
          dummy.scale.set(0.011, 0.026, 0.011).multiplyScalar(0.5 + w.force)
          dummy.updateMatrix()
          drops.setMatrixAt(drops.count++, dummy.matrix)
        }
      }
      if (drops.count) drops.instanceMatrix.needsUpdate = true
    },
  }
}
