import * as T from 'three'
import { grove, doors, type Ground } from './layout.ts'

// The lights stay behind when she slips away. Once she is calm they drift
// west, along the line from the grove to the foot of Fox Howe.
export function wisps(root: T.Group, ground: Ground) {
  const points = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(44 * 3), 3)
  points.setAttribute('position', pos)
  const size = 64,
    pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size) - 31.5, Math.floor(i / size) - 31.5) / 32
    const glow = Math.min(1, Math.exp(-r * r * 95) + 0.46 * Math.exp(-r * r * 5))
    pixels.set([255, 255, 255, Math.round(255 * glow)], 4 * i)
  }
  const glow = new T.DataTexture(pixels, size, size)
  glow.magFilter = T.LinearFilter
  glow.needsUpdate = true
  const dust = new T.Points(
    points,
    new T.PointsMaterial({
      size: 0.32,
      map: glow,
      color: 0xb9edc0,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  dust.frustumCulled = false
  dust.visible = false
  root.add(dust)
  return (visible: boolean, hidden: number, time: number) => {
    dust.visible = visible
    if (!visible) return
    const mist = Math.min(1, hidden / 0.8)
    dust.material.opacity = 0.55 + 0.33 * mist + 0.11 * Math.sin(3 * time)
    for (let i = 0; i < pos.count; i++) {
      const phase = (i * 0.618 + time * 0.16) % 1,
        a = i * 23 + time * 1.2,
        r = 0.33 + phase * (1.3 + mist)
      const drift = i % 3 === 0 ? (1 - mist) * phase * 0.36 : 0
      const x = grove.x + r * Math.sin(a) + drift * (doors[0]!.mouth.x - grove.x)
      const z = grove.z + r * Math.cos(a) + drift * (doors[0]!.mouth.z - grove.z)
      pos.setXYZ(i, x, ground(x, z) + 0.22 + phase * 1.25 + 0.14 * Math.sin(a * 2), z)
    }
    pos.needsUpdate = true
  }
}
