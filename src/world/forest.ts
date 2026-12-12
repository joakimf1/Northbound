import * as T from 'three'
import { random, type Land } from './cove.ts'

function pine(detailed: boolean) {
  const rng = random(739)
  const trunk = new T.CylinderGeometry(0.002, 0.021, 1, detailed ? 8 : 4)
    .translate(0, 0.48, 0)
    .toNonIndexed()
  const vertices = Array.from(trunk.attributes.position!.array),
    colors: number[] = []
  for (let i = 0; i < vertices.length; i += 3) colors.push(0.108, 0.053, 0.027)
  const tiers = detailed ? 15 : 5
  const needles = new T.Color()
  for (let j = 0; j < tiers; j++) {
    const t = j / tiers,
      y = 0.24 + t * 0.72
    const length = (0.17 - 0.137 * t) * (0.74 + 0.44 * rng())
    const count = detailed ? 10 : 5
    // Uneven fans of drooping boughs with raised tips and a broken outer edge.
    for (let b = 0; b < count; b++) {
      const angle = 2 * Math.PI * (b / count + j * 0.382)
      const dx = Math.cos(angle),
        dz = Math.sin(angle)
      const l = length * (0.67 + rng() * 0.48)
      const point = (r: number, w: number, lift: number) => [
        l * (dx * r - dz * w),
        y + lift,
        l * (dz * r + dx * w),
      ]
      const tip = point(1, 0, -l * 0.41 + 0.025 * rng())
      const top = point(0, 0, 0.08)
      const a = point(0.66, -0.45, -l * 0.42),
        c = point(0.68, 0.45, -l * 0.44)
      const triangles = detailed
        ? [
            top,
            a,
            tip,
            top,
            tip,
            c,
            top,
            c,
            point(0.98, 0.39, -l * 0.58),
            top,
            point(0.87, -0.42, -l * 0.52),
            a,
          ]
        : [top, a, tip, top, tip, c]
      needles.set(0x1d3937).lerp(new T.Color(0x5a784c), rng() * 0.54 + t * 0.39)
      for (const v of triangles) {
        vertices.push(...v)
        const shade = v === top ? 0.56 : 1
        colors.push(needles.r * shade, needles.g * shade, needles.b * shade)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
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
  const near = new T.InstancedMesh(pine(true), material, land.trees.length)
  const far = new T.InstancedMesh(pine(false), material, land.trees.length)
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
  const basalt = new T.DodecahedronGeometry(1, 0)
  const position = basalt.attributes.position!
  const tint = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    position.setXYZ(i, x + 0.18 * y, y + 0.14 * Math.sin(x * 6 + z * 3), z)
    tint.push(...new T.Color(y > 0.51 ? 0x657054 : 0x605e62).toArray())
  }
  basalt.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  basalt.computeVertexNormals()
  const rocks = new T.InstancedMesh(
    basalt,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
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
    near.count = far.count = 0
    land.trees.forEach((t, i) => {
      const d = Math.hypot(t.x - x, t.z - z)
      if (d > 114) return
      const mesh = d < 28 ? near : far
      mesh.setMatrixAt(mesh.count++, placements[i]!)
    })
    near.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = true
  }
  return { root, update }
}
