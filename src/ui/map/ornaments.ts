// The pictures on the chart of the known world: hills seen from the side, a
// knarr under sail, the beasts of the deep and the plate with the title.
// Sizes are in units of the chart; the caller has scaled the canvas.
import { ink } from './symbols.ts'

type Ctx = CanvasRenderingContext2D
export const wobble = (a: number, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** One mountain with its feet on (x, y), lit from the left. */
export function mountain(ctx: Ctx, x: number, y: number, wide: number, high: number, seed: number, snow: number) {
  const peak = x + wide * (wobble(seed, 1) - 0.5) * 0.24, top = y - high
  // The two outlines as they are drawn: a broken slope down from the peak.
  const slope = (side: -1 | 1) => {
    const foot = x + side * wide * 0.5, points: [number, number][] = [[peak, top]]
    for (let i = 1; i <= 4; i++) {
      const t = i / 5, bulge = (wobble(seed, i * 3 + side) - 0.42) * wide * 0.09
      points.push([peak + (foot - peak) * t ** 1.18 + side * bulge, top + high * (t + (wobble(seed + 5, i * 7 + side) - 0.5) * 0.08)])
    }
    points.push([foot, y])
    return points
  }
  const left = slope(-1), right = slope(1)
  // The ridge that parts light from shade wanders down the middle.
  const ridge: [number, number][] = [[peak, top]]
  for (let i = 1; i <= 5; i++) ridge.push([peak + (wobble(seed + 9, i) - 0.42) * wide * 0.2 + (i / 5) * wide * 0.05, top + (high * i) / 5])
  const through = (points: [number, number][], first = true) => {
    points.forEach(([px, py], i) => (i || !first ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
  }
  ctx.beginPath()
  through(left)
  ctx.lineTo(right.at(-1)![0], y)
  through([...right].reverse(), false)
  ctx.closePath()
  ctx.fillStyle = '#e8d8b0'
  ctx.fill()
  ctx.beginPath()
  through(ridge)
  ctx.lineTo(right.at(-1)![0], y)
  through([...right].reverse(), false)
  ctx.closePath()
  ctx.fillStyle = '#b09a7b'
  ctx.fill()
  if (snow > 0.05) {
    // Snow on the top, ragged below, blue where the light does not reach.
    const line = (points: [number, number][], t: number): [number, number] => {
      const at = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(at)), f = at - i
      return [points[i]![0] + (points[i + 1]![0] - points[i]![0]) * f, points[i]![1] + (points[i + 1]![1] - points[i]![1]) * f]
    }
    const l = line(left, snow * 0.8), m = line(ridge, snow * 0.95), r = line(right, snow * 0.8)
    ctx.beginPath()
    ctx.moveTo(peak, top)
    ctx.lineTo(...l)
    ctx.lineTo((l[0] * 2 + m[0]) / 3, l[1] - high * 0.07)
    ctx.lineTo((l[0] + m[0] * 2) / 3, m[1] + high * 0.04)
    ctx.lineTo(...m)
    ctx.closePath()
    ctx.fillStyle = '#fbf8ee'
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(peak, top)
    ctx.lineTo(...m)
    ctx.lineTo((r[0] + m[0]) / 2, r[1] - high * 0.09)
    ctx.lineTo(...r)
    ctx.closePath()
    ctx.fillStyle = '#c9d0d0'
    ctx.fill()
  }
  // Strokes down the shaded side.
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const t = 0.24 + i * 0.13, [ax, ay] = [peak + (right.at(-1)![0] - peak) * t * 0.92, top + high * t]
    ctx.moveTo(ax, ay)
    ctx.lineTo(ax - wide * 0.04, ay + high * (0.13 + 0.1 * wobble(seed, i + 20)))
  }
  ctx.strokeStyle = 'rgba(66,46,34,.6)'
  ctx.lineWidth = 0.55
  ctx.stroke()
  ctx.beginPath()
  through(ridge.slice(0, 4))
  ctx.stroke()
  ctx.beginPath()
  through(left)
  ctx.moveTo(peak, top)
  through(right, false)
  ctx.strokeStyle = ink.line
  ctx.lineWidth = 0.95
  ctx.stroke()
}

/** The mountain of Westreach, that smokes. */
export function smoke(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save()
  ctx.lineCap = 'round'
  for (const [colour, wide] of [['rgba(70,52,42,.85)', 1.6], ['#eadcba', 0.4]] as const) {
    ctx.strokeStyle = colour
    ctx.fillStyle = '#ddcfae'
    ctx.lineWidth = wide
    ctx.beginPath()
    for (const [dx, dy, r] of [[0, -2, 2.2], [1.6, -5.2, 2.9], [4.8, -8.4, 3.5], [9.4, -10.6, 3.9], [14.6, -11.6, 3.3], [19, -11.4, 2.2]] as const) {
      ctx.moveTo(x + (dx + r) * size, y + dy * size)
      ctx.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2)
    }
    ctx.stroke()
    ctx.fill()
  }
  ctx.restore()
}

/** A knarr running before the wind; `s` is about a third of her length. */
export function knarr(ctx: Ctx, x: number, y: number, s: number, flip = false) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(flip ? -s : s, s)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const line = 0.05
  // Hull, high at both ends.
  ctx.beginPath()
  ctx.moveTo(-1.62, -0.62)
  ctx.bezierCurveTo(-1.45, 0.16, -0.95, 0.42, 0, 0.42)
  ctx.bezierCurveTo(0.98, 0.42, 1.5, 0.14, 1.72, -0.72)
  ctx.bezierCurveTo(1.46, -0.3, 1.2, -0.12, 0.8, -0.06)
  ctx.lineTo(-0.8, -0.06)
  ctx.bezierCurveTo(-1.16, -0.1, -1.42, -0.26, -1.62, -0.62)
  ctx.closePath()
  ctx.fillStyle = '#7c4a2c'
  ctx.fill()
  ctx.strokeStyle = ink.line
  ctx.lineWidth = line * 1.4
  ctx.stroke()
  ctx.lineWidth = line * 0.7
  ctx.beginPath()
  ctx.moveTo(-1.34, -0.04)
  ctx.bezierCurveTo(-0.8, 0.2, 0.86, 0.2, 1.46, -0.12)
  ctx.moveTo(-1.12, 0.14)
  ctx.bezierCurveTo(-0.6, 0.34, 0.76, 0.34, 1.22, 0.12)
  ctx.stroke()
  // Mast, yard and a full sail with cloths of two colours.
  ctx.lineWidth = line * 1.5
  ctx.beginPath()
  ctx.moveTo(0.06, -0.06)
  ctx.lineTo(0.06, -2.2)
  ctx.stroke()
  const sail = () => {
    ctx.beginPath()
    ctx.moveTo(-0.92, -1.98)
    ctx.quadraticCurveTo(0.1, -2.12, 1.04, -1.98)
    ctx.quadraticCurveTo(1.42, -1.2, 1.12, -0.46)
    ctx.quadraticCurveTo(0.2, -0.22, -0.8, -0.46)
    ctx.quadraticCurveTo(-0.52, -1.2, -0.92, -1.98)
    ctx.closePath()
  }
  sail()
  ctx.fillStyle = '#f3e6c4'
  ctx.fill()
  ctx.save()
  sail()
  ctx.clip()
  ctx.fillStyle = '#a4432f'
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    const left = -0.86 + i * 0.56
    ctx.moveTo(left, -2.2)
    ctx.quadraticCurveTo(left + 0.42, -1.2, left + 0.06, -0.2)
    ctx.lineTo(left + 0.34, -0.2)
    ctx.quadraticCurveTo(left + 0.7, -1.2, left + 0.28, -2.2)
    ctx.fill()
  }
  ctx.restore()
  sail()
  ctx.lineWidth = line
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-0.8, -0.46)
  ctx.lineTo(-1.3, -0.24)
  ctx.moveTo(1.12, -0.46)
  ctx.lineTo(1.4, -0.3)
  ctx.moveTo(0.06, -2.2)
  ctx.lineTo(-1.5, -0.42)
  ctx.lineWidth = line * 0.5
  ctx.stroke()
  // A vane at the top and the water she throws up.
  ctx.fillStyle = '#c79a3e'
  ctx.beginPath()
  ctx.moveTo(0.06, -2.42)
  ctx.lineTo(0.5, -2.32)
  ctx.lineTo(0.06, -2.2)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(40,78,88,.85)'
  ctx.lineWidth = line
  ctx.beginPath()
  for (const [ax, ay, long] of [[-1.7, 0.34, 0.9], [-1.1, 0.56, 1.1], [0.3, 0.6, 1], [1.2, 0.4, 0.8]] as const) {
    ctx.moveTo(ax, ay)
    ctx.quadraticCurveTo(ax + long / 4, ay - 0.13, ax + long / 2, ay)
    ctx.quadraticCurveTo(ax + (long * 3) / 4, ay + 0.13, ax + long, ay)
  }
  ctx.stroke()
  ctx.restore()
}

/** The serpent that lies about the world: loops of it, and the head. */
export function serpent(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const loop = (cx: number, r: number, thick: number) => {
    ctx.beginPath()
    ctx.arc(cx, 0.1, r, Math.PI, 0)
    ctx.arc(cx, 0.1, r - thick, 0, Math.PI, true)
    ctx.closePath()
    ctx.fillStyle = '#6f8f6a'
    ctx.fill()
    ctx.strokeStyle = ink.line
    ctx.lineWidth = 0.07
    ctx.stroke()
    // Belly plates and a crest.
    ctx.lineWidth = 0.035
    ctx.beginPath()
    for (let i = 1; i < 11; i++) {
      const a = Math.PI + (i / 11) * Math.PI
      ctx.moveTo(cx + Math.cos(a) * (r - thick), 0.1 + Math.sin(a) * (r - thick))
      ctx.lineTo(cx + Math.cos(a) * (r - thick * 0.5), 0.1 + Math.sin(a) * (r - thick * 0.5))
      ctx.moveTo(cx + Math.cos(a - 0.08) * r, 0.1 + Math.sin(a - 0.08) * r)
      ctx.lineTo(cx + Math.cos(a) * (r + 0.13), 0.1 + Math.sin(a) * (r + 0.13))
      ctx.lineTo(cx + Math.cos(a + 0.08) * r, 0.1 + Math.sin(a + 0.08) * r)
    }
    ctx.stroke()
  }
  loop(2.15, 0.52, 0.27)
  loop(0.75, 0.82, 0.42)
  loop(-0.95, 1, 0.5)
  // Neck and head, looking back at the ship.
  ctx.beginPath()
  ctx.moveTo(-3.05, 0.1)
  ctx.bezierCurveTo(-3.1, -0.9, -2.8, -1.6, -3.1, -1.95)
  ctx.bezierCurveTo(-3.5, -1.72, -3.95, -1.72, -4.18, -1.82)
  ctx.bezierCurveTo(-4.3, -2.02, -3.9, -2.18, -3.6, -2.3)
  ctx.bezierCurveTo(-3.2, -2.6, -2.62, -2.5, -2.46, -2)
  ctx.bezierCurveTo(-2.2, -1.3, -2.5, -0.7, -2.42, 0.1)
  ctx.closePath()
  ctx.fillStyle = '#6f8f6a'
  ctx.fill()
  ctx.lineWidth = 0.07
  ctx.strokeStyle = ink.line
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-4.1, -1.86)
  ctx.quadraticCurveTo(-3.6, -1.94, -3.2, -1.98)
  ctx.moveTo(-4.16, -1.72)
  ctx.quadraticCurveTo(-4.5, -1.62, -4.62, -1.4)
  ctx.moveTo(-4.4, -1.6)
  ctx.lineTo(-4.78, -1.66)
  for (let i = 0; i < 6; i++) {
    ctx.moveTo(-2.46 + i * 0.012 - (i > 3 ? (i - 3) * 0.03 : 0), -1.96 + i * 0.32)
    ctx.lineTo(-2.2, -1.9 + i * 0.32)
  }
  ctx.lineWidth = 0.05
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(-3.36, -2.18, 0.075, 0, Math.PI * 2)
  ctx.fillStyle = ink.line
  ctx.fill()
  ctx.strokeStyle = 'rgba(40,78,88,.9)'
  ctx.lineWidth = 0.055
  ctx.beginPath()
  for (const [ax, long] of [[-3.5, 1.5], [-2.2, 1.2], [-0.2, 0.9], [1.35, 0.9], [2.5, 0.8], [-1.6, 1.4]] as const) {
    ctx.moveTo(ax, 0.24)
    ctx.quadraticCurveTo(ax + long / 4, 0.1, ax + long / 2, 0.24)
    ctx.quadraticCurveTo(ax + (long * 3) / 4, 0.38, ax + long, 0.24)
  }
  ctx.stroke()
  ctx.restore()
}

/** A whale blowing. */
export function whale(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-1.5, 0.1)
  ctx.bezierCurveTo(-1.62, -0.5, -0.9, -0.86, -0.2, -0.78)
  ctx.bezierCurveTo(0.6, -0.7, 1.1, -0.28, 1.5, 0.1)
  ctx.closePath()
  ctx.fillStyle = '#5f7780'
  ctx.fill()
  ctx.strokeStyle = ink.line
  ctx.lineWidth = 0.07
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(1.9, 0.1)
  ctx.quadraticCurveTo(2, -0.4, 1.6, -0.74)
  ctx.quadraticCurveTo(2, -0.76, 2.14, -0.5)
  ctx.quadraticCurveTo(2.36, -0.8, 2.72, -0.72)
  ctx.quadraticCurveTo(2.34, -0.4, 2.22, 0.1)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(-1.1, -0.22, 0.05, 0, Math.PI * 2)
  ctx.moveTo(-1.44, -0.04)
  ctx.quadraticCurveTo(-1, -0.02, -0.76, -0.2)
  for (const lean of [-0.42, -0.14, 0.16, 0.44]) {
    ctx.moveTo(-0.66, -0.86)
    ctx.quadraticCurveTo(-0.66 + lean * 0.4, -1.5, -0.66 + lean, -1.34 + Math.abs(lean) * 0.5)
  }
  ctx.lineWidth = 0.05
  ctx.stroke()
  ctx.strokeStyle = 'rgba(40,78,88,.9)'
  ctx.beginPath()
  for (const ax of [-2, -0.9, 0.3, 1.5]) {
    ctx.moveTo(ax, 0.2)
    ctx.quadraticCurveTo(ax + 0.25, 0.08, ax + 0.5, 0.2)
    ctx.quadraticCurveTo(ax + 0.75, 0.32, ax + 1, 0.2)
  }
  ctx.stroke()
  ctx.restore()
}

/** Palms of the south coast, feet at (x, y). */
export function palm(ctx: Ctx, x: number, y: number, high: number, seed: number) {
  const lean = (wobble(seed) - 0.5) * high * 0.4
  ctx.strokeStyle = '#7a5a34'
  ctx.lineWidth = high * 0.09
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + lean * 0.2, y - high * 0.6, x + lean, y - high)
  ctx.stroke()
  ctx.strokeStyle = '#5f7a3a'
  ctx.lineWidth = high * 0.11
  ctx.beginPath()
  for (const [dx, dy] of [[-0.46, 0.12], [-0.34, -0.2], [0.02, -0.3], [0.36, -0.18], [0.48, 0.14]] as const) {
    ctx.moveTo(x + lean, y - high)
    ctx.quadraticCurveTo(x + lean + dx * high * 0.6, y - high * 1.24 + dy * high * 0.3, x + lean + dx * high, y - high + dy * high)
  }
  ctx.stroke()
}

/** The plate for the title: a strip of hide with rolled ends. */
export function plate(ctx: Ctx, x: number, y: number, wide: number, high: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineJoin = 'round'
  const roll = high * 0.17
  ctx.fillStyle = 'rgba(58,40,24,.22)'
  ctx.fillRect(-wide / 2 + 2.5, -high / 2 + 3, wide + 2, high)
  ctx.beginPath()
  ctx.moveTo(-wide / 2, -high / 2)
  ctx.bezierCurveTo(-wide / 6, -high / 2 - 2.5, wide / 6, -high / 2 + 2, wide / 2, -high / 2)
  ctx.lineTo(wide / 2, high / 2)
  ctx.bezierCurveTo(wide / 6, high / 2 + 2.5, -wide / 6, high / 2 - 2, -wide / 2, high / 2)
  ctx.closePath()
  const hide = ctx.createLinearGradient(0, -high / 2, 0, high / 2)
  hide.addColorStop(0, '#f4e6c2')
  hide.addColorStop(1, '#e2cb98')
  ctx.fillStyle = hide
  ctx.fill()
  ctx.strokeStyle = ink.line
  ctx.lineWidth = 1.1
  ctx.stroke()
  ctx.lineWidth = 0.5
  ctx.strokeRect(-wide / 2 + roll + 3, -high / 2 + 4, wide - 2 * roll - 6, high - 8)
  for (const side of [-1, 1]) {
    const cx = side * (wide / 2)
    const bend = ctx.createLinearGradient(cx - roll, 0, cx + roll, 0)
    bend.addColorStop(0, '#b8945f')
    bend.addColorStop(0.45, '#f0dcae')
    bend.addColorStop(1, '#a47f4e')
    ctx.fillStyle = bend
    ctx.beginPath()
    ctx.roundRect(cx - roll, -high / 2 - 3, roll * 2, high + 6, roll)
    ctx.fill()
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.restore()
}
