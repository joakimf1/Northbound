import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fern } from './understory.ts'
import { random, pathDistance, type Land } from './cove.ts'
import { cleared } from './sites.ts'
import { holdingTargets, house } from './homestead-layout.ts'
import { vegetationWind } from './vegetation-wind.ts'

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
  const ferns = new T.InstancedMesh(fern(), foliage, 56)
  const bloomParts: T.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4
    const tip = new T.Vector3(
      Math.cos(a) * 0.19,
      0.18 + rng() * 0.16,
      Math.sin(a) * 0.19,
    )
    const dir = tip.clone().normalize()
    bloomParts.push(
      new T.CylinderGeometry(0.006, 0.01, tip.length(), 5)
        .applyQuaternion(
          new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir),
        )
        .translate(tip.x * 0.5, tip.y * 0.5, tip.z * 0.5),
    )
    for (let j = 0; j < 3; j++) {
      const offset = 0.72 + j * 0.12
      bloomParts.push(
        new T.IcosahedronGeometry(0.028, 0)
          .scale(1, 1.3, 1)
          .translate(tip.x * offset, tip.y * offset, tip.z * offset),
      )
    }
  }
  const colored = bloomParts.map((part, i) => {
    const g = part.index ? part.toNonIndexed() : part
    const shade = new T.Color(
      i % 4 === 0 ? 0x5b6741 : i % 3 === 0 ? 0xb77c85 : 0x84586d,
    )
    const data = new Float32Array(g.attributes.position!.count * 3)
    for (let k = 0; k < data.length; k += 3) shade.toArray(data, k)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    if (g !== part) part.dispose()
    return g
  })
  const heather = new T.InstancedMesh(mergeGeometries(colored)!, foliage, 84)
  for (const part of colored) part.dispose()
  const stone = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.93,
      flatShading: true,
    }),
    66,
  )
  const roots = new T.InstancedMesh(
    new T.CylinderGeometry(0.025, 0.052, 1, 6),
    new T.MeshStandardMaterial({ color: 0x54422e, roughness: 1 }),
    36,
  )
  for (const mesh of [ferns, heather, stone, roots]) {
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
            ? stone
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
      if (mesh === stone) {
        dummy.scale.set(size * 0.29, size * 0.115, size * 0.2)
        stone.setColorAt(stone.count, new T.Color(i % 2 ? 0x777568 : 0x6b7454))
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
