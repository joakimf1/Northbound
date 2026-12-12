import { canopy, shoots } from './boughs.ts'
import { surface } from './grain.ts'
import * as T from 'three'
import { random, type Land } from './cove.ts'

function trunk() {
  const g = new T.CylinderGeometry(0.003, 0.021, 1, 9, 5).translate(0, 0.48, 0)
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
export function forest(land: Land, time: T.IUniform<number>) {
  const root = new T.Group()
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  material.onBeforeCompile = (s) => {
    s.uniforms.wind = time
    s.vertexShader =
      'uniform float wind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
   vec3 transformed=position;
   transformed.x+=position.y*position.y*.012*sin(wind*1.75+instanceMatrix[3].x*.33+instanceMatrix[3].z*.18);
  `,
      )
  }
  const trunks = new T.InstancedMesh(trunk(), material, land.trees.length)
  const foliage = material.clone()
  foliage.map = shoots()
  foliage.alphaTest = 0.34
  foliage.onBeforeCompile = (s, r) => {
    material.onBeforeCompile(s, r)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    )
  }
  const near = new T.InstancedMesh(canopy(), foliage, land.trees.length)
  const far = new T.InstancedMesh(canopy(8, 5), foliage, land.trees.length)
  trunks.frustumCulled = false
  trunks.castShadow = trunks.receiveShadow = true
  root.add(trunks)
  near.castShadow = true
  near.receiveShadow = true
  near.frustumCulled = far.frustumCulled = false
  root.add(near, far)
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
  land.rocks.forEach(({ x, y, z, size }, i) => {
    dummy.position.set(x, y, z)
    dummy.scale.set(size, 0.79 * size, 0.9 * size)
    dummy.rotation.set(rng() * 0.5, rng() * 6, 0.24)
    dummy.updateMatrix()
    rocks.setMatrixAt(i, dummy.matrix)
  })
  rocks.castShadow = rocks.receiveShadow = true
  root.add(rocks)
  let lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number) {
    if (Math.hypot(x - lastX, z - lastZ) < 3) return
    lastX = x
    lastZ = z
    trunks.count = near.count = far.count = 0
    land.trees.forEach((t, i) => {
      const d = Math.hypot(t.x - x, t.z - z)
      if (d > 114) return
      trunks.setMatrixAt(trunks.count++, placements[i]!)
      const mesh = d < 42 ? near : far
      mesh.setMatrixAt(mesh.count++, placements[i]!)
    })
    trunks.instanceMatrix.needsUpdate =
      near.instanceMatrix.needsUpdate =
      far.instanceMatrix.needsUpdate =
        true
  }
  return { root, update }
}
