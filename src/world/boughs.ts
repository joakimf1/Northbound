import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './cove.ts'

// One spruce bough, trunk end at the top of the canvas: a stem with twigs
// swept toward the tip, each set with needles, and air between them.
export function shoots() {
  const image = document.createElement('canvas')
  image.width = image.height = 512
  const ctx = image.getContext('2d')!,
    rng = random(421)
  ctx.lineCap = 'round'
  const tones = ['#7f957c', '#a3ab86', '#c4d0a8', '#f1efc8']
  function line(x: number, y: number, X: number, Y: number, w: number, tone: string) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.lineWidth = w
    ctx.strokeStyle = tone
    ctx.stroke()
  }
  /** A twig that bends toward `droop`, thick with needles. */
  function twig(x: number, y: number, angle: number, length: number, droop: number) {
    const steps = Math.ceil(length / 3.6)
    let u = x,
      v = y,
      a = angle
    for (let i = 0; i < steps; i++) {
      const t = i / steps
      const U = u + Math.cos(a) * 3.6,
        V = v + Math.sin(a) * 3.6
      line(u, v, U, V, 4.2 * (1 - 0.6 * t), '#837a5d')
      for (const side of [-1, 1]) {
        const reach = (9 + 7 * rng()) * (1 - 0.4 * t)
        const lean = a + side * (0.5 + 0.5 * rng())
        // The year's new growth at the tips is lighter.
        const tone = tones[Math.min(3, Math.floor(rng() * 2.4 + t * 1.7))]!
        line(u, v, u + Math.cos(lean) * reach, v + Math.sin(lean) * reach, 2.3 + rng() * 1.5, tone)
      }
      u = U
      v = V
      a += (droop - a) * 0.018
    }
  }
  line(255, 0, 257, 470, 9, '#75634b')
  for (let i = 0; i < 34; i++) {
    const y = 4 + i * 13.2 + rng() * 5,
      t = y / 470,
      side = i % 2 ? 1 : -1
    // Longest a third of the way out, then tapering to the leading shoot.
    const envelope = Math.min(1, 0.72 + t * 1.6) * (1 - t) ** 0.55
    const length = 262 * envelope * (0.6 + 0.5 * rng()) + 14
    twig(256, y, Math.PI / 2 - side * (1.2 - 0.5 * t + 0.2 * rng()), length, Math.PI / 2 - side * 0.5)
  }
  twig(256, 330, Math.PI / 2, 158, Math.PI / 2)
  const texture = new T.CanvasTexture(image)
  texture.anisotropy = 4
  return texture
}

/** What throws a spruce's shadow: every bough one drooping blade, without the
 * needles' picture. The shadow map is too coarse for them, and a crown of
 * see-through cards costs it several times as much. */
export function canopyShade(tiers = 13, branches = 7) {
  const rng = random(33), pos: number[] = [], uv: number[] = []
  const foot = 0.22
  for (let j = 0; j < tiers; j++) {
    const t = (j + 0.35) / tiers,
      ring = foot + (0.985 - foot) * t ** 0.92,
      width = 0.02 + 0.176 * (1 - t) ** 0.92 * (0.62 + 0.38 * Math.min(1, t * 9))
    for (let k = 0; k < branches; k++) {
      const a = j * 2.4 + ((k + 0.5 * rng()) * 2 * Math.PI) / branches,
        dx = Math.cos(a), dz = Math.sin(a),
        l = width * (0.72 + 0.5 * rng()),
        half = Math.min(0.5, 2.6 / branches) * l,
        sag = l * (0.66 - 0.6 * t)
      const corner = (v: number, u: number, y: number) => {
        pos.push(dx * v * l - dz * u * half, ring - y, dz * v * l + dx * u * half)
        uv.push((1 + u) / 2, 1 - v)
      }
      for (const side of [-1, 1]) {
        corner(0, 0, 0)
        corner(0.42, side, sag * 0.52 + half * 0.7)
        corner(1.04, 0, sag * 0.92)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return g
}

// A spruce crown one unit high. Boughs leave the stem in a spiral of loose
// whorls, sag under their weight and lift again at the tip. `segments` bends
// each bough; one is enough past the near field.
export function canopy(tiers = 24, branches = 7, segments = 2) {
  const rng = random(33)
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    normals: number[] = []
  const foot = 0.22
  for (let j = 0; j < tiers; j++) {
    const t = (j + 0.35) / tiers
    const ring = foot + (0.985 - foot) * t ** 0.92
    // Narrow northern spruce: nearly straight sides and a slim top.
    const width = 0.02 + 0.176 * (1 - t) ** 0.92 * (0.62 + 0.38 * Math.min(1, t * 9))
    for (let k = 0; k < branches; k++) {
      const a = j * 2.4 + ((k + 0.5 * rng()) * 2 * Math.PI) / branches
      const dx = Math.cos(a),
        dz = Math.sin(a),
        l = width * (0.72 + 0.5 * rng()),
        y = ring + ((rng() - 0.5) * 0.7) / tiers
      const half = Math.min(0.78, 4.3 / branches) * l * (0.85 + 0.35 * rng())
      const shade = new T.Color(0x35563a).lerp(new T.Color(0x92ab70), rng() * 0.42 + t * 0.46)
      const roll = (rng() - 0.5) * 0.7
      // Low boughs hang, the top ones reach upward.
      const sag = 0.66 - 0.6 * t
      const vertex = (u: number, v: number) => {
        const w = u * half
        pos.push(
          dx * v * l - dz * w,
          y - l * (sag * v * (1.5 - 0.62 * v)) + roll * w -
            // The side twigs hang from the bough like a curtain.
            Math.abs(u) * half * (0.62 + 0.5 * v),
          dz * v * l + dx * w,
        )
        uv.push((1 + u) * 0.5, 1 - v)
        const light = 0.3 + 0.62 * v + 0.16 * Math.abs(u)
        colors.push(shade.r * light, shade.g * light, shade.b * light)
        const out = 0.35 + 0.5 * v
        normals.push(dx * out - dz * u * 0.3, 0.74, dz * out + dx * u * 0.3)
      }
      for (let s = 0; s < segments; s++) {
        const from = s / segments,
          to = (s + 1) / segments
        for (const side of [-1, 1]) {
          vertex(0, from)
          vertex(side, from)
          vertex(side, to)
          vertex(0, from)
          vertex(side, to)
          vertex(0, to)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, array] of Object.entries({
    position: pos,
    uv,
    color: colors,
    normal: normals,
  }))
    g.setAttribute(
      name,
      new T.Float32BufferAttribute(array, name === 'uv' ? 2 : 3),
    )
  // Neighbouring triangles share their corners.
  return mergeVertices(g)
}
