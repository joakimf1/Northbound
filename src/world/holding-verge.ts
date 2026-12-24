import * as T from 'three'
import { stone } from './fjord-forms.ts'
import { ling } from './forest-plants.ts'
import { fern, fernLeaves } from './understory.ts'
import { random, pathDistance, type Land } from './cove.ts'
import { cleared } from './sites.ts'
import { holdingTargets, house } from './homestead-layout.ts'
import { vegetationWind } from './vegetation-wind.ts'
import { exposed } from './weather.ts'

export function holdingVerge(land: Land) {
  const group = new T.Group()
  group.name = 'ravnhavn:holding-verge'
  const rng = random(1362)
  // Irregular pockets on sheltered sides of the lane, with breaks toward the fjord.
  const pockets = [
    [1.25, 56.8],
    [-3.55, 57.9],
    [-0.65, 61.1],
    [-6, 59.6],
    [-10.6, 61.7],
    [-4.35, 62.25],
    [-12.5, 65.2],
    [-13.3, 67.2],
    [-12.2, 70.1],
    [-7.5, 71.3],
    [-1, 70.3],
  ]
  const foliage = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  })
  vegetationWind(foliage, 0.13)
  const ferns = new T.InstancedMesh(fern(), fernLeaves(0.13), 56)
  // The heather once drew six numbers here: everything stays where it stood.
  for (let i = 0; i < 6; i++) rng()
  const heather = new T.InstancedMesh(ling(), foliage, 84)
  const cobble = new T.MeshStandardMaterial({ roughness: 0.93 })
  exposed(cobble, { rock: true })
  const stones = new T.InstancedMesh(stone(3), cobble, 66)
  const roots = new T.InstancedMesh(
    new T.CylinderGeometry(0.025, 0.052, 1, 6),
    new T.MeshStandardMaterial({ color: 0x54422e, roughness: 1 }),
    36,
  )
  for (const mesh of [ferns, heather, stones, roots]) {
    mesh.count = 0
    mesh.receiveShadow = true
    mesh.layers.set(1)
    group.add(mesh)
  }
  const dummy = new T.Object3D()
  for (const [cx, cz] of pockets as [number, number][])
    for (let i = 0; i < 18; i++) {
      const angle = rng() * Math.PI * 2
      const radius = 0.3 + rng() * 1.7
      const x = cx + Math.cos(angle) * radius,
        z = cz + Math.sin(angle) * radius * 0.66
      if (
        pathDistance(x, z) < 1.32 ||
        cleared(x, z, 0.22) ||
        holdingTargets.some((p) => Math.hypot(x - p.x, z - p.z) < 1.45)
      )
        continue
      const mesh =
        i % 8 === 0
          ? roots
          : i % 5 === 0
            ? stones
            : i % 3 === 0
              ? ferns
              : heather
      if (mesh.count === mesh.instanceMatrix.count) continue
      const size = 0.46 + rng() * 0.73
      dummy.position.set(x, land.height(x, z) - 0.018, z)
      dummy.rotation.set(0, rng() * Math.PI * 2, 0, 'YXZ')
      // Bound the swept tips, not only the stem. Keep the seeded positions.
      const clearance = Math.max(
        Math.abs(x - house.x) - house.w / 2,
        Math.abs(z - house.z) - house.d / 2,
      )
      dummy.scale.setScalar(
        mesh === ferns || mesh === heather
          ? Math.min(size, (clearance - 0.12) / (mesh === ferns ? 0.95 : 0.3))
          : size,
      )
      if (mesh === stones) {
        dummy.scale.set(size * 0.29, size * 0.115, size * 0.2)
        stones.setColorAt(stones.count, new T.Color(i % 2 ? 0x777568 : 0x6b7454).multiplyScalar(0.72))
      }
      if (mesh === roots) {
        dummy.rotation.z = 1.55
        dummy.scale.set(size, size * 0.69, size)
        dummy.position.y += 0.043
      }
      dummy.updateMatrix()
      mesh.setMatrixAt(mesh.count++, dummy.matrix)
    }
  return group
}
