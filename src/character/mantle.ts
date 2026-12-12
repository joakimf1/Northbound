import * as T from 'three'
import type { Rig } from './rig.ts'

// Each row follows the one above it through a damped angular spring.
// Vertical links have fixed lengths, so acceleration lifts the hem.
const rows = 40,
  cols = 48
export function mantle(rig: Rig) {
  const geometry = new T.PlaneGeometry(0.6, 1, cols, rows)
  const points = geometry.attributes.position as T.BufferAttribute
  points.setUsage(T.DynamicDrawUsage)
  const colors = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const x = Math.abs(i - cols / 2)
      const braid =
        j === 38 ||
        x === 22 ||
        (j === 35 && i % 3 === 0) ||
        (x === Math.abs(j - 17) && j >= 9 && j <= 25) ||
        (x === 0 && j >= 9 && j <= 28) ||
        (x === Math.abs(j - 21) && j >= 16 && j <= 26) ||
        (x < 13 && x > 4 && (j === 21 - x || j === 24 - x))
      const shade = braid
        ? 0xffc45e
        : j === 40 || x === 24
          ? 0x391c20
          : 0xa52321
      colors.push(
        ...new T.Color(shade)
          .multiplyScalar(0.82 + 0.16 * Math.cos(i * 1.26))
          .toArray(),
      )
    }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const cape = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.94,
    }),
  )
  cape.frustumCulled = false
  cape.castShadow = cape.receiveShadow = true
  rig.root.add(cape)
  const links = Array.from({ length: rows + 1 }, () => ({
    angle: 0.18,
    twist: 0,
    v: 0,
    w: 0,
  }))
  const pin = new T.Vector3(),
    matrix = new T.Matrix4()
  let lastYaw = 0,
    clock = 0
  return (dt: number, yaw: number, speed: number, vy: number) => {
    if (dt <= 0) return
    const turn = T.MathUtils.clamp((yaw - lastYaw) / dt, -6, 6)
    lastYaw = yaw
    clock += dt
    const top = links[0]!
    top.angle = 0.13 + speed * 0.135 + Math.max(0, -vy) * 0.047
    top.twist = -turn * 0.095
    const steps = Math.ceil(dt * 240),
      h = dt / steps
    for (let step = 0; step < steps; step++)
      for (let j = 1; j <= rows; j++) {
        const a = links[j]!,
          b = links[j - 1]!
        a.v += ((b.angle - a.angle) * 8500 - 147 * a.v) * h
        a.w += ((b.twist - a.twist) * 8500 - 147 * a.w) * h
        a.angle += a.v * h
        a.twist += a.w * h
      }
    rig.chest.updateWorldMatrix(true, false)
    matrix.copy(rig.root.matrixWorld).invert().multiply(rig.chest.matrixWorld)
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1
      pin.set(0.225 * u, 0.313, 0.196 - 0.086 * u * u).applyMatrix4(matrix)
      let { x, y, z } = pin
      for (let j = 0; j <= rows; j++) {
        const t = j / rows,
          a = links[j]!
        if (j) {
          const wind = 0.15 * t * Math.sin(clock * 3 - t * 6 + u * 2)
          const pitch =
            a.angle + wind + 0.06 * Math.sin(4 * clock + u * 6 - t * 3)
          const length = 0.0265 * (1 - 0.085 * u * u)
          z += length * Math.sin(pitch)
          x +=
            length *
            (a.twist + 0.112 * u + 0.052 * t * Math.sin(clock * 2 - t * 4))
          y -= length * Math.cos(pitch) * Math.cos(a.twist)
        }
        const fold =
          (0.013 + 0.024 * t) * Math.sin(u * 16 + t * 1.4 + windPhase(clock, t))
        const guard =
          0.163 -
          0.065 * u * u +
          Math.min(0.14, t * 0.21) +
          Math.min(0.33, speed * 0.065) * Math.min(1, t * 2)
        points.setXYZ(j * (cols + 1) + i, x, y, Math.max(z, guard) + fold)
      }
    }
    points.needsUpdate = true
    geometry.computeVertexNormals()
  }
}
function windPhase(time: number, t: number) {
  return t * Math.sin(time * 2 - t * 4) * 0.47
}
