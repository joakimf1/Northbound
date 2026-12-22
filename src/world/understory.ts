import { stone } from './fjord-forms.ts'
import { exposed } from './weather.ts'
import { vegetationWind } from './vegetation-wind.ts'
import * as T from 'three'
import { leafShadow } from '../core/shadow-filter.ts'
import { random, type Land, creek, hutDistance, pathDistance } from './cove.ts'

/** One frond: a stem with toothed leaflets, tip at the top of the canvas. */
function frondPicture() {
  // Tests build the plants without a page to paint on.
  if (typeof document === 'undefined') return new T.Texture()
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 512
  const ctx = canvas.getContext('2d')!,
    rng = random(88)
  const tones = ['#9db873', '#b6cc86', '#cfdd9e', '#86a262']
  for (let i = 0; i < 27; i++) {
    const t = i / 27,
      y = 498 - t * 484
    // Widest a third of the way up; the lowest leaflets are short again.
    const reach = 90 * Math.min(1, 0.42 + t * 2.1) * (1 - t) ** 0.72 + 4
    for (const side of [-1, 1]) {
      const rise = 0.24 + 0.34 * t,
        steps = Math.max(3, Math.round(reach / 7))
      ctx.fillStyle = tones[Math.floor(rng() * 4)]!
      for (let k = 0; k < steps; k++) {
        const f = k / steps,
          x = 96 + side * reach * f,
          v = y - reach * f * rise
        const tooth = (11.5 - 4 * t) * (1 - f) ** 0.6 + 2
        for (const half of [-1, 1]) {
          ctx.beginPath()
          ctx.moveTo(x - side * 2, v)
          ctx.quadraticCurveTo(x + side * 1.5, v + half * tooth, x + side * 7.5, v + half * tooth * 0.86 - rise * 4)
          ctx.lineTo(x + side * 7.5, v - rise * 5)
          ctx.fill()
        }
      }
    }
  }
  ctx.strokeStyle = '#8c8a55'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(96, 512)
  ctx.lineTo(96, 10)
  ctx.stroke()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

let picture: T.Texture | undefined
/** Lit and windblown fern leaves; `flexibility` as in vegetation-wind.ts. */
export function fernLeaves(flexibility: number) {
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    map: (picture ??= frondPicture()),
    alphaTest: 0.4,
  })
  leafShadow(material)
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;',
    )
  }
  vegetationWind(material, flexibility)
  return material
}

/** A crown of arching fronds, about half a metre across. */
export function fern() {
  const p: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    index: number[] = []
  const rng = random(213)
  const base = new T.Color(0x35572e),
    tip = new T.Color(0x92a94e)
  for (let j = 0; j < 10; j++) {
    const a = j * 2.4 + rng() * 0.4,
      l = 0.4 + rng() * 0.36,
      lift = 0.95 + rng() * 0.5
    const dx = Math.cos(a),
      dz = Math.sin(a),
      half = l * 0.2
    const first = p.length / 3
    for (let i = 0; i <= 4; i++) {
      const t = i / 4
      const reach = l * (0.1 + 0.95 * t) * (1 - 0.12 * t),
        y = l * (lift * t - 0.78 * lift * t * t)
      const c = base.clone().lerp(tip, 0.12 + 0.7 * t + 0.18 * rng())
      for (const u of [-1, 0, 1]) {
        // The leaflets fall away from the stem on either side.
        p.push(dx * reach - dz * u * half, y - Math.abs(u) * half * 0.36, dz * reach + dx * u * half)
        uv.push((u + 1) / 2, t)
        normals.push(dx * 0.3 * t - dz * u * 0.3, 1, dz * 0.3 * t + dx * u * 0.3)
        colors.push(...c.toArray())
      }
      if (!i) continue
      const k = first + i * 3
      for (const s of [0, 1]) index.push(k - 3 + s, k - 2 + s, k + s, k + s, k - 2 + s, k + 1 + s)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(index)
  return g
}

export function understory(land: Land) {
  const group = new T.Group(),
    rng = random(702)
  const dummy = new T.Object3D()
  const ferns = new T.InstancedMesh(fern(), fernLeaves(0.25), 1200)
  const cobble = new T.MeshStandardMaterial({ roughness: 0.86 })
  exposed(cobble, { rock: true, damp: 0.1, wetRoughness: 0.3, poolLight: 0.06 })
  const stones = new T.InstancedMesh(stone(3, false, 1), cobble, 4000)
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
  // The same stones rounder close to the viewer (nearby.ts): their outline
  // stays within about a pixel of a smooth one.
  const rounder = (round: number, from: number, to: number) => {
    const mesh = new T.InstancedMesh(stone(3, false, round), cobble, stones.count)
    mesh.instanceMatrix.array.set(stones.instanceMatrix.array.subarray(0, stones.count * 16))
    mesh.instanceColor = new T.InstancedBufferAttribute(stones.instanceColor!.array.slice(0, stones.count * 3), 3)
    mesh.userData.from = from
    mesh.userData.to = to
    return mesh
  }
  stones.userData.from = 12
  const close = [rounder(4, 0, 4.5), rounder(2, 4.5, 12)]
  for (const mesh of [ferns, stones, ...close]) mesh.receiveShadow = true
  group.add(ferns, stones, ...close)
  return group
}
function trailEdge(z: number, rng: () => number) {
  return (rng() > 0.5 ? 1 : -1) * (1.42 + 4 * rng()) + Math.sin(z * 0.24)
}
