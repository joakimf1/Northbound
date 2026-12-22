import { surface } from './grain.ts'
import { exposed } from './weather.ts'
import { stone as shale } from './fjord-forms.ts'
import * as T from 'three'
import { n } from './cove.ts'
import { litter } from './litter.ts'
import { woodSorrel } from './ground-leaves.ts'
import { fern, fernLeaves } from './understory.ts'
import { vegetationWind } from './vegetation-wind.ts'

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
  const rock = tinted(shale(5, true), (x, y, z) => {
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
    roughness: 0.94,
  })
  exposed(material, { rock: true })
  const timber = new T.MeshStandardMaterial({
    ...surface('wood'),
    vertexColors: true,
  })
  const leaves = fernLeaves(0.18)
  // The sorrel is modelled leaf by leaf and needs no picture.
  const folded = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  vegetationWind(folded, 0.18)
  const spray = fern(), groundLeaves = woodSorrel()
  const up = new T.Vector3(0, 1, 0)
  return (
    trees: readonly { x: number; z: number }[],
    heightAt: (x: number, z: number) => number,
    seed: number,
  ) => {
    const { stones, logs, stumps, shrubs } = litter(trees, heightAt, seed)
    const rockMatrices: T.Matrix4[] = [],
      woodMatrices: T.Matrix4[] = [],
      sprays: T.Matrix4[] = [],
      rosettes: T.Matrix4[] = []
    const dummy = new T.Object3D()
    const direction = new T.Vector3()
    for (const { x, y, z, size, tilt, yaw, roll } of stones) {
      dummy.position.set(x, y, z)
      dummy.rotation.set(tilt, yaw, roll)
      dummy.scale.set(size * 1.25, size * 0.48, size)
      dummy.updateMatrix()
      rockMatrices.push(dummy.matrix.clone())
    }
    for (const { x, y, z, radius, length, angle } of stumps) {
      dummy.position.set(x, y, z)
      dummy.rotation.set(0.08, angle, 0.11)
      dummy.scale.set(radius, length, radius)
      dummy.updateMatrix()
      woodMatrices.push(dummy.matrix.clone())
    }
    for (const { x, y, z, radius, dx, dy, dz } of logs) {
      dummy.position.set(x, y, z)
      direction.set(dx, dy, dz)
      dummy.scale.set(radius, direction.length(), radius)
      dummy.quaternion.setFromUnitVectors(up, direction.normalize())
      dummy.updateMatrix()
      woodMatrices.push(dummy.matrix.clone())
    }
    for (const { x, y, z, angle } of shrubs)
      for (let i = 0; i < 3; i++) {
        dummy.position.set(x, y - 0.04, z)
        dummy.rotation.set(0.05, angle + i * 2.1, 0.06)
        dummy.scale.set(1.42 - 0.24 * i, 1.5 + i * 0.68, 1.32 - 0.15 * i)
        dummy.updateMatrix()
        sprays.push(dummy.matrix.clone())
      }
    // Adjacent stones share the same patch of ground cover.
    for (const { x, y, z, size, yaw, sheltersLeaves } of stones) {
      if (!sheltersLeaves) continue
      for (const side of [-1,1]) {
        const a = yaw + side * .78
        const u = x + Math.cos(a)*size*1.24, v = z + Math.sin(a)*size
        const h = heightAt(u,v)
        if (Math.abs(h-y) > size*.48 || h < .54) continue
        const scale = (.89 + .33*Math.sin(a*9)) * (1 - .48*T.MathUtils.smoothstep(h,22,97))
        dummy.position.set(u,h-.016,v)
        dummy.rotation.set(0,a,0)
        dummy.scale.set(scale,scale*(1+.22*side),scale)
        dummy.updateMatrix()
        rosettes.push(dummy.matrix.clone())
      }
    }
    const group = new T.Group()
    for (const [geometry, matrices] of [
      [rock, rockMatrices],
      [log, woodMatrices],
      [spray, sprays],
      [groundLeaves, rosettes],
    ] as const) {
      if (!matrices.length) continue
      const mesh = new T.InstancedMesh(
        geometry,
        geometry === rock ? material : geometry === log ? timber : geometry === spray ? leaves : folded,
        matrices.length,
      )
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
      mesh.receiveShadow = true
      mesh.layers.set(1)
      group.add(mesh)
    }
    return group
  }
}
