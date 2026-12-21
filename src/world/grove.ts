import * as T from 'three'
import { cutoff, treeLevels } from './tree-lod.ts'

// Every standing tree of one species near the traveller, whether it grows in
// the cove or in a streamed tile: one batch per detail level, refilled as the
// traveller moves. Past the far level the tree is a card (tree-cards.ts).

export interface Tree {
  x: number
  y: number
  z: number
  size: number
}
export interface Species {
  /** Crown and stem one unit high, detailed and simple. */
  crown: readonly [T.BufferGeometry, T.BufferGeometry]
  stem: readonly [T.BufferGeometry, T.BufferGeometry]
  leaves: T.MeshLambertMaterial
  bark: T.Material
  leafDepth: T.Material
  barkDepth: T.Material
}

/** Cross-fades the detail levels: see tree-lod.ts for the codes. */
export function fadeLevels(material: T.Material) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.vertexShader =
      'attribute float lodCoverage;\nvarying float vLodCoverage;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLodCoverage = lodCoverage;',
      )
    shader.fragmentShader =
      'varying float vLodCoverage;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
        float lodDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (vLodCoverage < 2. ? lodDither >= vLodCoverage : lodDither < vLodCoverage - 2.) discard;`,
      )
  }
}

/** Where a tree stands, sunk a little so its roots meet the slope. */
export function placement({ x, y, z, size }: Tree) {
  return new T.Matrix4().compose(
    new T.Vector3(x, y - 0.22, z),
    new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), x * 27 + z),
    new T.Vector3(size, size, size),
  )
}

const capacity = { near: 520, far: 1100 }

export function grove({ crown, stem, leaves, bark, leafDepth, barkDepth }: Species) {
  const root = new T.Group()
  function batch(source: T.BufferGeometry, material: T.Material, level: 0 | 1) {
    const count = level ? capacity.far : capacity.near
    // Attributes are shared; only the coverage is this batch's own.
    const geometry = new T.BufferGeometry()
    geometry.setIndex(source.index)
    for (const [name, attribute] of Object.entries(source.attributes))
      geometry.setAttribute(name, attribute)
    const coverage = new T.InstancedBufferAttribute(new Float32Array(count).fill(1), 1)
    coverage.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('lodCoverage', coverage)
    const mesh = new T.InstancedMesh(geometry, material, count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow = mesh.receiveShadow = !level
    mesh.customDepthMaterial = material === leaves ? leafDepth : barkDepth
    mesh.frustumCulled = false
    mesh.count = 0
    root.add(mesh)
    return {
      mesh,
      put(matrix: T.Matrix4, code: number) {
        if (mesh.count >= count) return
        coverage.setX(mesh.count, code)
        mesh.setMatrixAt(mesh.count++, matrix)
      },
      done() {
        mesh.visible = mesh.count > 0
        for (const attribute of [mesh.instanceMatrix, coverage]) {
          attribute.clearUpdateRanges()
          attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
          attribute.needsUpdate = true
        }
      },
    }
  }
  const crowns = [batch(crown[0], leaves, 0), batch(crown[1], leaves, 1)] as const,
    stems = [batch(stem[0], bark, 0), batch(stem[1], bark, 1)] as const
  const stands = new Map<string, { trees: readonly Tree[]; matrices: T.Matrix4[] }>()
  let stale = true,
    lastX = Infinity,
    lastZ = Infinity,
    lastRange = 0
  return {
    root,
    add(id: string, trees: readonly Tree[], matrices = trees.map(placement)) {
      if (trees.length) stands.set(id, { trees, matrices })
      stale = true
    },
    remove(id: string) {
      stale = stands.delete(id) || stale
    },
    /** Re-placed every half metre so the cross-fades move smoothly. */
    update(x: number, z: number, range: number) {
      if (!stale && range === lastRange && Math.hypot(x - lastX, z - lastZ) < 0.5) return
      stale = false
      lastX = x
      lastZ = z
      lastRange = range
      for (const { mesh } of [...crowns, ...stems]) mesh.count = 0
      for (const { trees, matrices } of stands.values())
        trees.forEach((tree, i) => {
          const d = Math.hypot(tree.x - x, tree.z - z)
          if (d > cutoff) return
          const { near, far } = treeLevels(d, range)
          if (near !== undefined) crowns[0].put(matrices[i]!, near)
          if (far !== undefined) crowns[1].put(matrices[i]!, far)
          stems[near !== undefined ? 0 : 1].put(matrices[i]!, 1)
        })
      for (const b of [...crowns, ...stems]) b.done()
    },
  }
}
