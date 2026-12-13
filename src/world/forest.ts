import { vegetationWind, vegetationDepth } from './vegetation-wind.ts'
import { exposed } from './weather.ts'
import { canopy, shoots } from './boughs.ts'
import { surface } from './grain.ts'
import * as T from 'three'
import { random, type Land } from './cove.ts'

function trunk() {
  const g = new T.CylinderGeometry(0.003, 0.021, 1, 9, 2).translate(0, 0.48, 0)
  const p = g.attributes.position!,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const tint = new T.Color(0x593522).multiplyScalar(
      1 + 0.26 * Math.cos(i * 2.5),
    )
    colors.push(...tint.toArray())
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}
export function forest(land: Land) {
  const root = new T.Group()
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  const foliage = material.clone()
  foliage.map = shoots()
  foliage.alphaTest = 0.34
  foliage.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    )
  }
  vegetationWind(material, 0.034)
  vegetationWind(foliage, 0.034)
  const barkDepth = vegetationDepth(0.034)
  const leafDepth = vegetationDepth(0.034, foliage.map)
  const bark = trunk(),
    fine = canopy(),
    coarse = canopy(8, 5),
    distant = canopy(5, 4)
  const rng = random(1234)
  const dummy = new T.Object3D()
  const placements = land.trees.map((t) => {
    dummy.position.set(t.x, t.y - 0.22, t.z)
    dummy.rotation.set(
      0.065 * (rng() - 0.5),
      rng() * 6.28,
      0.095 * (rng() - 0.5),
    )
    dummy.scale.set(t.size * (0.83 + 0.4 * rng()), t.size, t.size)
    dummy.updateMatrix()
    return dummy.matrix.clone()
  })
  const basalt = new T.IcosahedronGeometry(1, 2)
  const position = basalt.attributes.position!
  const tint = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    position.setXYZ(
      i,
      x + 0.18 * y + 0.07 * Math.sin(9 * z + y * 6),
      y + 0.13 * Math.sin(x * 6 + z * 3),
      z + 0.055 * Math.cos(14 * y - 5 * x),
    )
    tint.push(...new T.Color(y > 0.51 ? 0x657054 : 0x605e62).toArray())
  }
  basalt.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  basalt.computeVertexNormals()
  const rocks = new T.InstancedMesh(
    basalt,
    new T.MeshStandardMaterial({ vertexColors: true, ...surface('rock') }),
    land.rocks.length,
  )
  exposed(rocks.material)
  land.rocks.forEach(({ x, y, z, size }, i) => {
    dummy.position.set(x, y, z)
    dummy.scale.set(size, 0.79 * size, 0.9 * size)
    dummy.rotation.set(rng() * 0.5, rng() * 6, 0.24)
    dummy.updateMatrix()
    rocks.setMatrixAt(i, dummy.matrix)
  })
  rocks.castShadow = rocks.receiveShadow = true
  root.add(rocks)
  // One batch per detail level for the whole cove. A tree is a few hundred
  // triangles, so drawing the ones outside the view costs far less than the
  // 12 cells × 4 levels of draw calls it replaces in each of the main, water
  // reflection and shadow passes.
  const all = land.trees.map((_, i) => i)
  const patches = [all].map((ids) => {
    function batch(geo: T.BufferGeometry, mat: T.Material, shadow: boolean) {
      const mesh = new T.InstancedMesh(geo, mat, ids.length)
      mesh.castShadow = mesh.receiveShadow = shadow
      mesh.customDepthMaterial = mat === material ? barkDepth : leafDepth
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      root.add(mesh)
      return mesh
    }
    return {
      ids,
      trunks: batch(bark, material, true),
      near: batch(fine, foliage, true),
      far: batch(coarse, foliage, false),
      horizon: batch(distant, foliage, false),
    }
  })
  const lastDetail = new Uint8Array(land.trees.length)
  let lastRange = 0,
    lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number, range: number) {
    if (lastRange === range && Math.hypot(x - lastX, z - lastZ) < 3) return
    const profileChanged = range !== lastRange
    lastRange = range
    lastX = x
    lastZ = z
    for (const { ids, trunks, near, far, horizon } of patches) {
      trunks.count = near.count = far.count = horizon.count = 0
      for (const i of ids) {
        const t = land.trees[i]!,
          d = Math.hypot(t.x - x, t.z - z)
        if (d > 114) continue
        trunks.setMatrixAt(trunks.count++, placements[i]!)
        let detail = d < range ? 1 : d < 76 ? 2 : 3
        if (
          !profileChanged &&
          lastDetail[i] &&
          Math.abs(d - range) < 3 &&
          lastDetail[i]! < 3
        )
          detail = lastDetail[i]!
        if (!profileChanged && lastDetail[i]! >= 2 && Math.abs(d - 76) < 3)
          detail = lastDetail[i]!
        lastDetail[i] = detail
        const mesh = detail === 1 ? near : detail === 2 ? far : horizon
        mesh.setMatrixAt(mesh.count++, placements[i]!)
      }
      for (const mesh of [trunks, near, far, horizon]) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
        // Wind displaces the tallest crowns beyond their static bounds.
        mesh.boundingSphere!.radius += 1.3
      }
    }
  }
  return { root, update }
}
