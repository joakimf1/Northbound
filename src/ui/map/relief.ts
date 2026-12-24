// The colours under the ink: one pixel for every sample of the ground, tinted
// by what covers it and washed with light from the north-west.
import { cover, type Country } from './country.ts'
import { soften, type Grid } from './field.ts'

type Tint = readonly [r: number, g: number, b: number]
const tints: Record<number, Tint> = {
  [cover.open]: [216, 206, 152],
  [cover.spruce]: [170, 178, 122],
  [cover.birch]: [190, 194, 132],
  [cover.marsh]: [189, 197, 158],
  [cover.rock]: [201, 189, 168],
  [cover.sand]: [226, 211, 168],
  [cover.lava]: [157, 143, 127],
  [cover.ice]: [231, 235, 230],
}
const heath: Tint = [208, 191, 148]
const fell: Tint = [205, 193, 173]
const snow: Tint = [240, 237, 226]
const shade: Tint = [84, 66, 68]
const light: Tint = [255, 246, 214]
const open: Tint = [184, 202, 189]
const shore: Tint = [104, 146, 149]
const lake: Tint = [158, 190, 186]

const ramp = (v: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** Whether a lake stands here. */
export const inLake = ({ lakes }: Country, x: number, z: number, y: number) =>
  lakes.some((l) => y < l.level && Math.hypot(x - l.x, z - l.z) < l.reach)

/** `scale` is pixels a metre: close by the ground is drawn stronger than it
 * lies, far off the steep fells are held back. */
export function* relief(country: Country, grid: Grid, scale: number, offshore?: Grid): Generator<void, ImageData> {
  const { cell, i0, j0, cols, rows, y } = grid
  const image = new ImageData(cols, rows), out = image.data
  const strength = Math.min(1.15, Math.max(0.5, 0.62 * scale ** 0.42 + 0.1))
  // Close by, levelled yards and cuttings would throw hard-edged shadows
  // among the houses: the form of the ground is taken over a few metres, and
  // the shade is held back.
  const close = ramp(scale, 1.2, 4), form = close ? soften(grid, Math.max(1, Math.round((2.6 * close) / cell))).y : y
  const deepest = 0.74 - 0.36 * close
  // Hollows a little darker and ridges lighter than the slope alone tells.
  const around = soften(grid, 3).y
  const flat = 1 / Math.hypot(1, 1.25, 1)
  // What covers the ground, first by itself, so that its edges can run into
  // each other like water colour.
  const wash = { r: new Float32Array(y.length), g: new Float32Array(y.length), b: new Float32Array(y.length) }
  const wet = new Uint8Array(y.length)
  for (let j = 0; j < rows; j++) {
    for (let i = 0, k = j * cols; i < cols; i++, k++) {
      const h = y[k]!, x = (i0 + i) * cell, z = (j0 + j) * cell
      let [r, g, b] = tints[cover.sand]!
      if (h < 0) wet[k] = 1
      else if (inLake(country, x, z, h)) wet[k] = 2
      else {
        const kind = country.cover(x, z, h)
        ;[r, g, b] = tints[kind]!
        if (kind === cover.open) {
          const up = ramp(h, country.treeline * 0.3, country.treeline * 0.86)
          r += (heath[0] - r) * up
          g += (heath[1] - g) * up
          b += (heath[2] - b) * up
        }
        if (kind !== cover.ice && kind !== cover.lava) {
          const bare = ramp(h, country.treeline * 0.88, country.treeline * 1.2) * 0.85
          r += (fell[0] - r) * bare
          g += (fell[1] - g) * bare
          b += (fell[2] - b) * bare
        }
      }
      wash.r[k] = r
      wash.g[k] = g
      wash.b[k] = b
    }
    if (j % 4 === 3) yield
  }
  const tone = { r: soften({ ...grid, y: wash.r }, 2).y, g: soften({ ...grid, y: wash.g }, 2).y, b: soften({ ...grid, y: wash.b }, 2).y }
  yield
  for (let j = 0; j < rows; j++) {
    for (let i = 0, k = j * cols; i < cols; i++, k++) {
      const h = y[k]!
      const gx = (form[i + 1 < cols ? k + 1 : k]! - form[i ? k - 1 : k]!) / (2 * cell)
      const gz = (form[j + 1 < rows ? k + cols : k]! - form[j ? k - cols : k]!) / (2 * cell)
      let r = tone.r[k]!, g = tone.g[k]!, b = tone.b[k]!
      if (wet[k] === 1) {
        // Dark along the shore and clear farther out, as charts were washed.
        const out = (offshore?.y[k] ?? 1e6) * scale
        const t = Math.exp(-out / 13) * 0.62 + Math.exp(-out / 70) * 0.3
        r = open[0] + (shore[0] - open[0]) * t
        g = open[1] + (shore[1] - open[1]) * t
        b = open[2] + (shore[2] - open[2]) * t
      } else if (wet[k] === 2) [r, g, b] = lake
      else {
        const white = ramp(h, country.snowline * 0.93, country.snowline * 1.07) * (1 - ramp(Math.hypot(gx, gz), 0.7, 1.5) * 0.8)
        r += (snow[0] - r) * white
        g += (snow[1] - g) * white
        b += (snow[2] - b) * white
        const sx = gx * strength, sz = gz * strength
        const lit = ((sx + 1.25 + sz) * flat) / Math.hypot(1, sx, sz) / (1.25 * flat) - 1
        const swell = (1 - close) * Math.max(-0.16, Math.min(0.16, ((h - around[k]!) * strength) / (cell * 2.2)))
        const s = lit * 0.82 + swell
        if (s < 0) {
          const t = Math.min(deepest, -s * 0.86)
          r += (shade[0] - r) * t
          g += (shade[1] - g) * t
          b += (shade[2] - b) * t
        } else {
          const t = Math.min(0.62, s * 0.8)
          r += (light[0] - r) * t
          g += (light[1] - g) * t
          b += (light[2] - b) * t
        }
      }
      const at = k * 4
      out[at] = r
      out[at + 1] = g
      out[at + 2] = b
      out[at + 3] = 255
    }
    if (j % 4 === 3) yield
  }
  return image
}

let grain: HTMLCanvasElement | undefined
/** A piece of the paper itself: fibres, specks and stains, to lay over the
 * colours. Repeats without a seam. */
export function paper() {
  if (grain) return grain
  const size = 512
  grain = document.createElement('canvas')
  grain.width = grain.height = size
  const ctx = grain.getContext('2d')!
  let seed = 20261224
  const rng = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  const image = ctx.createImageData(size, size)
  // Cloudy tone from a few layers of value noise that wrap round the edge.
  const cloud = new Float32Array(size * size)
  for (const [n, weight] of [[4, 0.5], [9, 0.3], [23, 0.2], [71, 0.12]] as const) {
    const lattice = Float32Array.from({ length: n * n }, () => rng() - 0.5)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const u = (i / size) * n, v = (j / size) * n, a = Math.floor(u), b = Math.floor(v)
        const s = ramp(u - a, 0, 1), t = ramp(v - b, 0, 1)
        const at = (p: number, q: number) => lattice[(q % n) * n + (p % n)]!
        cloud[j * size + i]! += weight * ((at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t)
      }
  }
  for (let k = 0; k < size * size; k++) {
    const v = cloud[k]! * 1.25 + (rng() - 0.5) * 0.17
    const dark = v < 0
    image.data.set(dark ? [92, 62, 30, Math.min(70, -v * 118)] : [255, 250, 228, Math.min(70, v * 104)], k * 4)
  }
  ctx.putImageData(image, 0, 0)
  // Fibres of the pulp.
  for (let i = 0; i < 420; i++) {
    const x = rng() * size, y = rng() * size, a = rng() * Math.PI, l = 5 + rng() * 17, bend = (rng() - 0.5) * 6
    ctx.strokeStyle = rng() < 0.6 ? 'rgba(96,66,34,.13)' : 'rgba(255,250,232,.2)'
    ctx.lineWidth = 0.5 + rng() * 0.6
    for (const [ox, oy] of [[0, 0], [-size, 0], [0, -size], [-size, -size]] as const) {
      ctx.beginPath()
      ctx.moveTo(x + ox, y + oy)
      ctx.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 - bend, y + oy + Math.sin(a) * l * 0.5 + bend, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l)
      ctx.stroke()
    }
  }
  return grain
}
