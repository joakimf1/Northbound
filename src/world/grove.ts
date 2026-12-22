import * as T from 'three'
import { band, closeRange, cutoff, treeLevels } from './tree-lod.ts'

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
  /** What throws the crown's shadow, and its material if not the leaves'. */
  shade: T.BufferGeometry
  shadeLook?: T.Material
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

/** What the camera sees, a little wider than it is, so that the trees need
 * packing again only after a real turn. */
export function outlook() {
  const wide = new T.PerspectiveCamera(),
    frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    ahead = new T.Vector3(),
    was = new T.Vector3(),
    sphere = new T.Sphere()
  let mirrored = false,
    fov = 0,
    aspect = 0
  return {
    /** Whether the view has changed enough to matter. */
    turn(camera: T.PerspectiveCamera, mirror: boolean) {
      camera.updateMatrixWorld()
      camera.getWorldDirection(ahead)
      // Four degrees, or a third of a metre.
      const same = ahead.dot(was) > 0.9976 && camera.position.distanceToSquared(wide.position) < 0.1
      if (same && mirror === mirrored && fov === camera.fov && aspect === camera.aspect) return false
      was.copy(ahead)
      mirrored = mirror
      fov = camera.fov
      aspect = camera.aspect
      wide.fov = Math.min(150, fov + 12)
      wide.aspect = aspect * 1.05
      wide.near = 0.05
      wide.far = 400
      wide.updateProjectionMatrix()
      wide.position.copy(camera.position)
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse))
      return true
    },
    /** A tree, or its image in the fjord. */
    sees({ x, y, z, size }: Tree) {
      sphere.center.set(x, y + size * 0.5, z)
      sphere.radius = size * 0.56 + 0.4
      if (frustum.intersectsSphere(sphere)) return true
      sphere.center.y *= -1
      return mirrored && frustum.intersectsSphere(sphere)
    },
    /** A small thing on the ground, which the fjord never shows. */
    holds(x: number, y: number, z: number, radius: number) {
      sphere.center.set(x, y, z)
      sphere.radius = radius + 0.4
      return frustum.intersectsSphere(sphere)
    },
  }
}
export type Outlook = ReturnType<typeof outlook>

/** Where a tree stands, sunk a little so its roots meet the slope. */
export function placement({ x, y, z, size }: Tree) {
  return new T.Matrix4().compose(
    new T.Vector3(x, y - 0.22, z),
    new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), x * 27 + z),
    new T.Vector3(size, size, size),
  )
}

/** Trees farther off than this throw no shadow into the shadow box. */
const shadowReach = 40
const capacity = { near: 520, far: 1100 }

export function grove({ crown, shade: caster, shadeLook, stem, leaves, bark, leafDepth, barkDepth }: Species) {
  const root = new T.Group()
  function batch(source: T.BufferGeometry, material: T.Material, level: 0 | 1, shadow: 'own' | 'none' | 'only') {
    const count = level && shadow !== 'only' ? capacity.far : capacity.near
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
    mesh.castShadow = shadow !== 'none'
    mesh.receiveShadow = !level
    if (shadow === 'only') {
      // Drawn by the shadow pass alone: no other pass gets any triangles.
      mesh.onBeforeRender = () => geometry.setDrawRange(0, 0)
      mesh.onBeforeShadow = () => geometry.setDrawRange(0, Infinity)
    }
    mesh.customDepthMaterial = material === bark ? barkDepth : leafDepth
    mesh.frustumCulled = false
    // After the ground and the houses, before the far hills.
    mesh.renderOrder = 1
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
  const crowns = [batch(crown[0], leaves, 0, 'none'), batch(crown[1], leaves, 1, 'none')] as const,
    stems = [batch(stem[0], bark, 0, 'own'), batch(stem[1], bark, 1, 'none')] as const
  const shade = batch(caster, shadeLook ?? leaves, 1, 'only')
  const all = [...crowns, ...stems, shade]
  const stands = new Map<string, { trees: readonly Tree[]; matrices: T.Matrix4[] }>()
  /** The trees in reach, nearest first: those in front hide the rest. */
  let reach: { tree: Tree; matrix: T.Matrix4; d: number; shaded: boolean }[] = []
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
    /** Packs the trees in view, after a turn or half a metre's walk, so that
     * the cross-fades move smoothly. Shadows come from all of them. */
    update(x: number, z: number, range: number, view: Outlook, turned: boolean) {
      const moved = stale || range !== lastRange || Math.hypot(x - lastX, z - lastZ) >= 0.5
      if (!moved && !turned) return
      if (moved) {
        stale = false
        lastX = x
        lastZ = z
        lastRange = range
        reach = []
        for (const { trees, matrices } of stands.values())
          trees.forEach((tree, i) => {
            const d = Math.hypot(tree.x - x, tree.z - z)
            if (d <= cutoff) reach.push({ tree, matrix: matrices[i]!, d, shaded: d < Math.min(range + band, shadowReach) })
          })
        reach.sort((a, b) => a.d - b.d)
      }
      for (const { mesh } of all) mesh.count = 0
      const close = closeRange(range)
      for (const { tree, matrix, d, shaded } of reach) {
        if (shaded) {
          shade.put(matrix, 1)
          stems[0].put(matrix, 1)
        }
        if (!view.sees(tree)) continue
        const { near, far } = treeLevels(d, close)
        if (near !== undefined) crowns[0].put(matrix, near)
        if (far !== undefined) crowns[1].put(matrix, far)
        if (!shaded) stems[1].put(matrix, 1)
      }
      for (const b of all) b.done()
    },
  }
}
