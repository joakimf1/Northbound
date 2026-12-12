import { vegetationWind } from './vegetation-wind.ts'
import * as T from 'three'
import { random, type Land, creek, hutDistance, pathDistance } from './cove.ts'

export function fern() {
  const p: number[] = [],
    colors: number[] = []
  const rng = random(213)
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4,
      l = 0.34 + rng() * 0.44,
      dx = Math.cos(a),
      dz = Math.sin(a)
    function leaf(t: number, w: number, h: number) {
      p.push(
        l * (dx * t - dz * w),
        l * (h + 1.16 * t - 0.83 * t * t),
        l * (dz * t + dx * w),
      )
      const c = new T.Color(0x244728).lerp(
        new T.Color(0x97ac47),
        t * 0.57 + rng() * 0.22,
      )
      colors.push(...c.toArray())
    }
    for (let i = 0; i < 9; i++) {
      const t = i / 9
      leaf(t, -0.012, 0)
      leaf(t, 0.012, 0)
      leaf(t + 0.16, 0, 0)
      for (const s of [-1, 1]) {
        leaf(t, 0, 0)
        leaf(t + 0.11, 0, 0.02)
        leaf(t + 0.16, s * (0.04 + 0.14 * Math.sin(t * 3)), 0.045)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function understory(land: Land) {
  const group = new T.Group(),
    rng = random(702)
  const dummy = new T.Object3D()
  const leaves = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  })
  vegetationWind(leaves, 0.25)
  const ferns = new T.InstancedMesh(fern(), leaves, 1200)
  const stones = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.86, flatShading: true }),
    4000,
  )
  ferns.count = stones.count = 0
  function place(mesh: T.InstancedMesh, x: number, z: number, scale: number) {
    dummy.position.set(x, land.height(x, z) - 0.012, z)
    dummy.rotation.y = rng() * 6.28
    dummy.scale.set(
      scale,
      mesh === stones ? scale * 0.39 : scale,
      scale * (0.55 + rng() * 0.63),
    )
    dummy.updateMatrix()
    mesh.setMatrixAt(mesh.count++, dummy.matrix)
  }
  for (let i = 0; i < 3800; i++) {
    const z = rng() * 64 + 1,
      x = creek(z) + (rng() - 0.5) * 9
    const X = i % 2 === 0 ? x : trailEdge(z, rng)
    if (
      hutDistance(X, z) < 0.25 ||
      Math.abs(X - creek(z)) < 1.14 ||
      pathDistance(X, z) < 1.1
    )
      continue
    if (ferns.count < 1200 && i % 10 === 0)
      place(ferns, X, z, 0.5 + rng() * 0.92)
  }
  for (let i = 0; i < 5300; i++) {
    const z = rng() * 55 + 1,
      x = rng() * 26 - 13
    const bank = Math.abs(x - creek(z))
    if (hutDistance(x, z) < 0.18 || (Math.abs(x) < 1.45 && z < 5)) continue
    if (pathDistance(x, z) > 1.75 && bank > 2.6 && z > 4) continue
    const scale = bank < 2.6 ? 0.08 + rng() * 0.31 : 0.025 + 0.155 * rng() ** 3
    stones.setColorAt(
      stones.count,
      new T.Color(0x877567).multiplyScalar(0.54 + rng() * 0.78),
    )
    place(stones, x, z, scale)
  }
  ferns.receiveShadow = stones.receiveShadow = true
  group.add(ferns, stones)
  return group
}
function trailEdge(z: number, rng: () => number) {
  return (rng() > 0.5 ? 1 : -1) * (1.42 + 4 * rng()) + Math.sin(z * 0.24)
}
