import * as T from 'three'
import { random } from './cove.ts'

// A cluster is viewed from both sides of the branch. Draw the small shoots
// into a cutout texture, preserving real depth for the branch tiers.
export function shoots() {
  const image = document.createElement('canvas')
  image.width = image.height = 512
  const ctx = image.getContext('2d')!,
    rng = random(421)
  ctx.lineCap = 'round'
  function line(
    x: number,
    y: number,
    X: number,
    Y: number,
    w: number,
    tone: string,
  ) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.lineWidth = w
    ctx.strokeStyle = tone
    ctx.stroke()
  }
  function sprig(x: number, y: number, X: number, Y: number, size: number) {
    line(x, y, X, Y, 6, '#838764')
    for (let i = 0; i < 70; i++) {
      const f = i / 70,
        side = i % 2 === 0 ? 1 : -1
      const r = (0.35 + rng() * 0.65) * size * (1 - 0.56 * f)
      const a = Math.atan2(Y - y, X - x) + side * (0.19 + rng() * 0.86)
      const u = x + (X - x) * f,
        v = y + (Y - y) * f
      line(
        u,
        v,
        u + Math.cos(a) * r,
        v + Math.sin(a) * r,
        2 + rng() * 3,
        ['#8fa48c', '#b3b595', '#cfd8b3', '#fff9d1'][Math.floor(rng() * 4)]!,
      )
    }
  }
  line(255, 1, 258, 492, 12, '#75634b')
  for (let i = 0; i < 37; i++) {
    const y = 4 + i * 11.7
    const w = (i % 2 ? 1 : -1) * (115 + rng() * 94) * (1 - y / 500) ** 0.66
    sprig(256, y, 256 + w, y + (68 + rng() * 65) * (1 - y / 600), 42)
  }
  sprig(255, 310, 254, 494, 46)
  const texture = new T.CanvasTexture(image)
  texture.anisotropy = 2
  return texture
}

export function canopy(tiers = 16, branches = 9) {
  const rng = random(33)
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    normals: number[] = []
  for (let j = 0; j < tiers; j++) {
    const t = j / tiers,
      y = 0.23 + t * 0.755,
      width = (0.165 - 0.133 * t) * (0.84 + 0.38 * rng())
    for (let k = 0; k < branches; k++) {
      const a = j * 2.4 + (k * 2 * Math.PI) / branches + 0.19 * rng()
      const dx = Math.cos(a),
        dz = Math.sin(a),
        l = width * (0.77 + 0.4 * rng())
      const shade = new T.Color(0x204234).lerp(
        new T.Color(0x7c9a68),
        rng() * 0.48 + t * 0.5,
      )
      const roll = (rng() - 0.5) * 1.35
      function vertex(u: number, v: number) {
        const w = u * (4.14 / branches) * l
        pos.push(
          dx * v * l - dz * w,
          y + 0.068 * (1 - v) - l * 0.39 * v + roll * w - Math.abs(w) * 0.47,
          dz * v * l + dx * w,
        )
        uv.push((1 + u) * 0.5, 1 - v)
        const light = 0.37 + 0.65 * v
        colors.push(shade.r * light, shade.g * light, shade.b * light)
        normals.push(dx * 0.6, 0.8, dz * 0.6)
      }
      for (const side of [-1, 1]) {
        vertex(0, 0)
        vertex(side, 0)
        vertex(side, 1)
        vertex(0, 0)
        vertex(side, 1)
        vertex(0, 1)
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
  return g
}
