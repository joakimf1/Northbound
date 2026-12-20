import { surface, project } from './grain.ts'
import { stone as shale } from './fjord-forms.ts'
import * as T from 'three'
import { cleared } from './sites.ts'
import { creek, hutDistance, n, pathDistance, random } from './cove.ts'
import { spring } from './ecology.ts'

function tinted(
  geometry: T.BufferGeometry,
  sampleColor: (x: number, y: number, z: number, cap: boolean) => T.Color,
) {
  const positions = geometry.attributes.position!
  const normals = geometry.attributes.normal!
  const colors = new Float32Array(positions.count * 3)
  for (let i = 0; i < positions.count; i++) {
    sampleColor(
      positions.getX(i),
      positions.getY(i),
      positions.getZ(i),
      Math.abs(normals.getY(i)) > 0.8,
    ).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  return geometry
}

export function forestFloor() {
  const moss = new T.Color(0x687344)
  const stone = new T.Color(0x655f53),
    bark = new T.Color(0x473423)
  const wood = new T.Color(0xa78658)
  const rock = tinted(project(shale(5,true)), (x, y, z) => {
    const mottling = n(x * 3.4, z * 3.4)
    return stone
      .clone()
      .lerp(moss, T.MathUtils.smoothstep(y + mottling, 0.14, 0.64))
      .multiplyScalar(0.92 + 0.3 * mottling)
  })
  const log = tinted(
    new T.CylinderGeometry(0.78, 1, 1, 13, 5),
    (x, y, z, cap) => {
      const rough = n(4 * x, 4 * z + 3 * y)
      if (cap)
        return wood
          .clone()
          .multiplyScalar(0.77 + 0.23 * Math.cos(46 * Math.hypot(x, z)))
      return bark
        .clone()
        .lerp(moss, T.MathUtils.smoothstep(x + rough, 0.47, 1.05) * 0.71)
        .multiplyScalar(0.85 + 0.41 * rough)
    },
  )
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    ...surface('rock'),
    roughness: 0.94,
  })
  const timber = new T.MeshStandardMaterial({ ...surface('wood'), vertexColors:true })
  const up = new T.Vector3(0, 1, 0)
  return (
    trees: readonly { x: number; z: number }[],
    heightAt: (x: number, z: number) => number,
    seed: number,
  ) => {
    const rng = random(seed)
    const rockMatrices: T.Matrix4[] = [],
      woodMatrices: T.Matrix4[] = []
    const dummy = new T.Object3D()
    const direction = new T.Vector3()
    function safe(x: number, z: number, padding: number) {
      return (
        pathDistance(x, z) > 1.35 + padding &&
        !(z > 0 && z < spring && Math.abs(x - creek(z)) < 1.9 + padding) &&
        hutDistance(x, z) > 0.8 + padding &&
        !cleared(x, z, padding) &&
        heightAt(x, z) > 1.1
      )
    }
    for (const tree of trees) {
      if (rng() > 0.67) continue
      const angle = rng() * Math.PI * 2
      const x = tree.x + Math.cos(angle) * (1.3 + rng() * 1.9)
      const z = tree.z + Math.sin(angle) * (1.3 + rng() * 1.9)
      if (!safe(x, z, 0.7)) continue
      const height = heightAt(x, z)
      for (let i = 0; i < 3; i++) {
        const px = x + (rng() - 0.5) * 1.3,
          pz = z + (rng() - 0.5) * 1.3,
          size = 0.12 + 0.26 * rng()
        dummy.position.set(px, heightAt(px, pz) - size * 0.06, pz)
        dummy.rotation.set(0.23 * rng(), angle + i, 0.31 * rng())
        dummy.scale.set(size * 1.25, size * 0.48, size)
        dummy.updateMatrix()
        rockMatrices.push(dummy.matrix.clone())
      }
      if (rng() > 0.49) continue
      const radius = 0.13 + 0.11 * rng()
      if (rng() < 0.45) {
        const stumpHeight = 0.24 + 0.26 * rng()
        dummy.position.set(x, height + stumpHeight * 0.38, z)
        dummy.rotation.set(0.08, angle, 0.11)
        dummy.scale.set(radius, stumpHeight, radius)
      } else {
        const length = 1.45 + 1.25 * rng()
        const dx = Math.cos(angle) * length * 0.5,
          dz = Math.sin(angle) * length * 0.5
        if (!safe(x + dx, z + dz, 0.4) || !safe(x - dx, z - dz, 0.4)) continue
        const low = heightAt(x - dx, z - dz),
          high = heightAt(x + dx, z + dz)
        if (
          Math.abs(high - low) > length * 0.55 ||
          Math.abs(height - (high + low) / 2) > 0.17
        )
          continue
        direction.set(2 * dx, high - low, 2 * dz)
        dummy.position.set(x, (high + low) / 2 + radius * 0.65, z)
        dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize())
        dummy.scale.set(radius, direction.length(), radius)
      }
      dummy.updateMatrix()
      woodMatrices.push(dummy.matrix.clone())
    }
    const group = new T.Group()
    for (const [geometry, matrices] of [
      [rock, rockMatrices],
      [log, woodMatrices],
    ] as const) {
      if (!matrices.length) continue
      const mesh = new T.InstancedMesh(geometry, geometry===rock ? material : timber, matrices.length)
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
      mesh.receiveShadow = true
      mesh.layers.set(1)
      group.add(mesh)
    }
    return group
  }
}
