import { vegetationWind, vegetationDepth } from './vegetation-wind.ts'
import { exposed } from './weather.ts'
import { canopy, shoots } from './boughs.ts'
import { surface } from './grain.ts'
import * as T from 'three'
import { random, type Land } from './cove.ts'
import { cutoff, treeLevels } from './tree-lod.ts'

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
    // Detail levels cross-fade with complementary dither (tree-lod.ts):
    // a coverage below 2 keeps dither < c, from 2 up keeps dither >= c − 2.
    s.vertexShader =
      'attribute float lodCoverage;\nvarying float vLodCoverage;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLodCoverage = lodCoverage;',
      )
    s.fragmentShader =
      'varying float vLodCoverage;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal*=faceDirection;',
        )
        .replace(
          '#include <alphatest_fragment>',
          `#include <alphatest_fragment>
          float lodDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (vLodCoverage < 2. ? lodDither >= vLodCoverage : lodDither < vLodCoverage - 2.) discard;`,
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
      if (mat === foliage) {
        const coverage = new T.InstancedBufferAttribute(
          new Float32Array(ids.length).fill(1),
          1,
        )
        coverage.setUsage(T.DynamicDrawUsage)
        geo.setAttribute('lodCoverage', coverage)
      }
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
  let lastRange = 0,
    lastX = Infinity,
    lastZ = Infinity
  // Re-placed every half metre so the cross-fades move smoothly.
  function update(x: number, z: number, range: number) {
    if (lastRange === range && Math.hypot(x - lastX, z - lastZ) < 0.5) return
    lastRange = range
    lastX = x
    lastZ = z
    for (const { ids, trunks, near, far, horizon } of patches) {
      trunks.count = near.count = far.count = horizon.count = 0
      const place = (mesh: T.InstancedMesh, i: number, code: number) => {
        const slot = mesh.count++
        mesh.setMatrixAt(slot, placements[i]!)
        mesh.geometry.getAttribute('lodCoverage')!.setX(slot, code)
      }
      for (const i of ids) {
        const t = land.trees[i]!,
          d = Math.hypot(t.x - x, t.z - z)
        if (d > cutoff) continue
        trunks.setMatrixAt(trunks.count++, placements[i]!)
        const levels = treeLevels(d, range)
        if (levels.near !== undefined) place(near, i, levels.near)
        if (levels.far !== undefined) place(far, i, levels.far)
        if (levels.horizon !== undefined) place(horizon, i, levels.horizon)
      }
      for (const mesh of [near, far, horizon])
        mesh.geometry.getAttribute('lodCoverage')!.needsUpdate = true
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
