import * as T from 'three'
import { random } from './cove.ts'

// Tileable, octave-mixed flecks for earth, stone and rough-cut planks.
export function patina(geometry: T.BufferGeometry, wood = false) {
  const rng = random(411)
  const size = 256,
    pixels = new Uint8Array(size * size * 4)
  const values = new Float32Array(size * size)
  for (const scale of [1, 2, 4, 8, 16, 32]) {
    const w = size / scale
    const grid = Float32Array.from({ length: w * w }, () => rng() - 0.5)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        values[i] =
          values[i]! +
          grid[Math.floor(x / scale) + w * Math.floor(y / scale)]! *
            (scale === 1 ? 77 : 41)
      }
  }
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(40, Math.min(255, 186 + values[i]!))
    pixels.set([v, v, v, 255], 4 * i)
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const p = geometry.attributes.position!,
    uv = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    uv.push(
      (x + z * 0.45) * 0.37,
      wood ? y * 2.5 + 0.045 * Math.sin(4 * x + z) : z * 0.46 + y * 0.17,
    )
  }
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return map
}
