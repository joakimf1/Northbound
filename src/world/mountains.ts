import { cover } from './seasons.ts'
import * as T from 'three'
import { n, smooth, random } from './cove.ts'

// Eroded massifs in metres. Each patch has its own footprint and relief,
// including its far slopes, so silhouettes separate when traversing the shore.
export function mountainHeight(
  x: number,
  z: number,
  peak: number,
  seed: number,
) {
  const fold = n(x * 3 + seed, z * 3)
  const u = x + 0.14 * fold,
    v = z + 0.16 * n(x * 2, z * 2 + seed)
  // Tilt the spine independently for each massif. A shorter neighbouring
  // summit shares the saddle, while drainage cuts across both flanks.
  const axis = seed * .71
  const along = u*Math.cos(axis) + v*Math.sin(axis)
  const across = v*Math.cos(axis) - u*Math.sin(axis)
  const spur = .33 + .12*Math.sin(seed)
  const main = Math.hypot(along*.88, across*1.12)
  const shoulder = Math.hypot((along-spur)*1.12, (across+.12)*1.24) + .17
  const r = Math.min(main, shoulder)
  const cut = 1 - smooth(Math.abs(n(along*6+seed,across*2.3))/.23)
  const gullies = cut*smooth(r/.29)*.102
  let ridge = 0
  for (let k = 4; k <= 128; k *= 2)
    ridge += ((0.48 - Math.abs(n(u * k + seed, v * k))) * 1.22) / k
  return (
    peak *
      ((1 - r + ridge + 0.08 * fold - gullies) * smooth((1 - Math.hypot(x, z)) / 0.32)) -
    3
  )
}
export function mountains() {
  const root = new T.Group()
  const rng = random(712)
  const grove = random(864)
  const pines = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 5).translate(0, 0.5, 0),
    new T.MeshBasicMaterial({ fog: false }),
    6000,
  )
  pines.count = 0
  const pine = new T.Object3D()
  const masses = [
    [-95, -156, 102, 76, 34],
    [115, -179, 108, 85, 45],
    [-214, -284, 212, 170, 108],
    [217, -313, 195, 215, 122],
    [-94, -482, 220, 175, 168],
    [62, -561, 248, 180, 115],
    [295, -616, 290, 235, 224],
    [-400, 45, 195, 312, 142],
    [390, 3, 202, 267, 160],
    [-82, 388, 345, 205, 127],
    [262, 402, 233, 181, 152],
  ] as const
  for (const [cx, cz, rx, rz, peak] of masses) {
    const seed = rng() * 110
    const steps = peak > 75 ? 112 : 80
    const geo = new T.PlaneGeometry(2, 2, steps, steps)
    const p = geo.attributes.position!
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = -p.getY(i)
      p.setXYZ(i, cx + u * rx, mountainHeight(u, v, peak, seed), cz + v * rz)
    }
    geo.computeVertexNormals()
    const accumulation = []
    const normal = geo.attributes.normal!,
      colors = []
    const tint = new T.Color(),
      haze = new T.Color(0xb9cbd6),
      snow = new T.Color(0xfff4e2)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i)
      const slope = normal.getY(i),
        detail = n(x * 0.113, z * 0.112)
      const sun = Math.max(
        0,
        0.72 * normal.getX(i) + 0.51 * slope - 0.47 * normal.getZ(i),
      )
      tint.set(y < 24 && slope > 0.55 ? 0x153839 : 0x35405a)
      const strata = n(x*.041+z*.023, y*.43+detail)
      tint.multiplyScalar(1 + strata*.36*(1-smooth((slope-.42)/.47)))
      accumulation.push(smooth((y+detail*14-4)/38)*smooth((slope-.33)/.48))
      const cap =
        smooth((y - 74 + detail * 26 + normal.getX(i) * 9) / 31) *
        smooth((slope - 0.3) / 0.4)
      tint.lerp(snow, cap).multiplyScalar(0.48 + sun * 0.98 + detail * 0.19)
      const distance = Math.hypot(x, z)
      tint.lerp(
        haze,
        0.035 +
          0.34 * smooth((distance - 95) / 600) +
          0.34 * Math.exp(-Math.max(0, y) / 12),
      )
      colors.push(...tint.toArray())
    }
    if (peak < 50) {
      for (let j = 0; j < p.count; j++) {
        const y = p.getY(j),
          x = p.getX(j),
          z = p.getZ(j)
        if (
          y < 0.6 ||
          y > 30 ||
          normal.getY(j) < 0.74 ||
          grove() < 0.22 ||
          pines.count >= pines.instanceMatrix.count
        )
          continue
        const size = 2.4 + grove() * 4
        pine.position.set(x, y - 1, z)
        pine.scale.set(size * 0.19, size, size * 0.19)
        pine.updateMatrix()
        pines.setColorAt(
          pines.count,
          new T.Color(0x203b46).lerp(
            haze,
            0.028 + 0.21 * Math.exp(-y / 10) + grove() * 0.018,
          ),
        )
        pines.setMatrixAt(pines.count++, pine.matrix)
      }
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('accumulation', new T.Float32BufferAttribute(accumulation, 1))
    const material = new T.MeshBasicMaterial({ vertexColors: true, fog: false })
    material.onBeforeCompile = shader => {
      shader.uniforms.cover = cover
      shader.vertexShader = 'attribute float accumulation; uniform vec3 cover;\n' +
        shader.vertexShader.replace('#include <color_vertex>', `
          #include <color_vertex>
          vColor.rgb = mix(vColor.rgb,vec3(.54,.64,.72)+vColor.rgb*.28,accumulation*cover.z*.75);
        `)
    }
    root.add(new T.Mesh(geo,material))
  }
  root.add(pines)
  return root
}
