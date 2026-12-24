// What is drawn on the sheet by hand: trees, roofs, crags and the small marks
// of the places. Everything is lit from the north-west, like the relief.
import type { SignKind, Roof } from './country.ts'

export const ink = {
  line: '#3b2a1c',
  soft: '#6b4f37',
  water: '#3f6a72',
  sea: '#3c6169',
  contour: '#83603c',
  road: '#8a4f2c',
  paper: '#efe0bb',
  red: '#8f3524',
} as const

type Ctx = CanvasRenderingContext2D
const wobble = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

function sprite(w: number, h: number, dpr: number, draw: (ctx: Ctx) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * dpr)
  canvas.height = Math.ceil(h * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  draw(ctx)
  return canvas
}

/** Spruce and birch in a few shapes each, `high` pixels tall, feet at (w/2, h − pad). */
export interface TreeSet {
  high: number
  w: number
  h: number
  spruce: HTMLCanvasElement[]
  birch: HTMLCanvasElement[]
}
const sets = new Map<string, TreeSet>()
export function treeSet(high: number, dpr: number): TreeSet {
  const key = high.toFixed(1) + '/' + dpr
  let set = sets.get(key)
  if (!set) {
    const w = high * 1.5, h = high * 1.24
    const variants = [0, 1, 2, 3, 4]
    set = {
      high, w, h,
      spruce: variants.map((v) => sprite(w, h, dpr, (ctx) => spruce(ctx, w / 2 - high * 0.1, h - high * 0.12, high * (0.86 + 0.14 * wobble(v + 3)), v))),
      birch: variants.map((v) => sprite(w, h, dpr, (ctx) => birch(ctx, w / 2 - high * 0.1, h - high * 0.12, high * (0.72 + 0.12 * wobble(v + 8)), v))),
    }
    if (sets.size > 24) sets.delete(sets.keys().next().value!)
    sets.set(key, set)
  }
  return set
}

function shadow(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(58,44,30,.26)'
  ctx.beginPath()
  ctx.ellipse(x + r * 0.85, y - r * 0.02, r * 1.15, r * 0.34, 0.12, 0, Math.PI * 2)
  ctx.fill()
}

function spruce(ctx: Ctx, x: number, foot: number, high: number, seed: number) {
  const tiers = high > 13 ? 5 : high > 8 ? 4 : 3, half = high * 0.29
  shadow(ctx, x, foot, half)
  ctx.strokeStyle = ink.line
  ctx.lineWidth = Math.max(0.7, high * 0.07)
  ctx.beginPath()
  ctx.moveTo(x, foot)
  ctx.lineTo(x, foot - high * 0.2)
  ctx.stroke()
  // Boughs from the lowest up, each hanging over the one under it.
  const edge = (side: 1 | -1) => {
    const points: [number, number][] = [[x, foot - high]]
    for (let k = 0; k < tiers; k++) {
      const t = (k + 1) / tiers, y = foot - high + high * 0.87 * t
      const out = half * (0.24 + 0.76 * t) * (0.9 + 0.2 * wobble(seed * 7 + k * 3 + side))
      points.push([x + side * out, y], [x + side * out * 0.5, y - high * 0.035])
    }
    points.pop()
    return points
  }
  const fill = (side: 1 | -1, colour: string) => {
    ctx.fillStyle = colour
    ctx.beginPath()
    for (const [px, py] of edge(side)) ctx.lineTo(px, py)
    ctx.quadraticCurveTo(x + side * half * 0.4, foot - high * 0.09, x, foot - high * 0.1)
    ctx.closePath()
    ctx.fill()
  }
  fill(-1, '#8b9a62')
  fill(1, '#5f7046')
  ctx.strokeStyle = '#38452c'
  ctx.lineWidth = Math.max(0.45, high * 0.036)
  ctx.lineJoin = 'round'
  for (const side of [-1, 1] as const) {
    ctx.beginPath()
    for (const [px, py] of edge(side)) ctx.lineTo(px, py)
    ctx.stroke()
  }
}

function birch(ctx: Ctx, x: number, foot: number, high: number, seed: number) {
  const r = high * 0.33, top = foot - high + r
  shadow(ctx, x, foot, r * 0.95)
  ctx.lineWidth = Math.max(0.8, high * 0.085)
  ctx.strokeStyle = '#4a3a2b'
  ctx.beginPath()
  ctx.moveTo(x, foot)
  ctx.lineTo(x + high * 0.02, top)
  ctx.stroke()
  if (high > 11) {
    ctx.lineWidth = high * 0.045
    ctx.strokeStyle = '#e6dcc4'
    ctx.stroke()
  }
  const crown = () => {
    ctx.beginPath()
    const lobes = 9
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2, d = r * (0.9 + 0.2 * wobble(seed * 5 + (i % lobes)))
      const px = x + Math.cos(a) * d * 0.96, py = top + Math.sin(a) * d * 1.08
      if (!i) ctx.moveTo(px, py)
      else {
        const m = a - Math.PI / lobes, out = r * 1.24
        ctx.quadraticCurveTo(x + Math.cos(m) * out, top + Math.sin(m) * out * 1.08, px, py)
      }
    }
    ctx.closePath()
  }
  crown()
  ctx.fillStyle = '#7f8c4f'
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = '#b3b974'
  ctx.beginPath()
  ctx.ellipse(x - r * 0.42, top - r * 0.42, r * 0.98, r * 1.02, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  crown()
  ctx.strokeStyle = '#4b5630'
  ctx.lineWidth = Math.max(0.45, high * 0.036)
  ctx.stroke()
}

const finishes: Record<Roof['finish'], readonly [lit: string, dark: string]> = {
  turf: ['#97a066', '#6c7648'],
  shingle: ['#b98a63', '#875b3f'],
  board: ['#bd9468', '#8d6343'],
  log: ['#a97b55', '#7b5238'],
  open: ['#dcc08c', '#b28f5d'],
}

/** A house from above: two slopes of roof, the ridge and what it throws. */
export function roof(ctx: Ctx, x: number, y: number, w: number, d: number, yaw: number, finish: Roof['finish']) {
  // The game turns a house by `yaw` seen from above with −z up.
  const along = w >= d, long = Math.max(w, d) / 2 + 0.6, half = Math.min(w, d) / 2 + 0.6
  const tall = Math.min(5, half * 0.5)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-yaw)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  ctx.fillStyle = 'rgba(56,40,26,.33)'
  // The shadow falls south-east on the sheet whichever way the house stands.
  ctx.translate(tall * (c - s) * 0.7, tall * (s + c) * 0.7)
  if (along) ctx.fillRect(-long, -half, long * 2, half * 2)
  else ctx.fillRect(-half, -long, half * 2, long * 2)
  ctx.translate(-tall * (c - s) * 0.7, -tall * (s + c) * 0.7)
  if (!along) ctx.rotate(Math.PI / 2)
  // Which of the two slopes looks north-west.
  const turn = along ? yaw : yaw - Math.PI / 2
  const first = Math.cos(turn) + Math.sin(turn) > 0
  const [lit, dark] = finishes[finish]
  ctx.fillStyle = first ? lit : dark
  ctx.fillRect(-long, -half, long * 2, half)
  ctx.fillStyle = first ? dark : lit
  ctx.fillRect(-long, 0, long * 2, half)
  if (half > 5) {
    // Courses of shakes, or tufts, once the roof is big enough to show them.
    ctx.strokeStyle = 'rgba(59,42,28,.22)'
    ctx.lineWidth = 0.6
    ctx.beginPath()
    const rows = Math.min(6, Math.floor(half / 3.2))
    for (let k = 1; k < rows; k++)
      for (const side of [-1, 1]) {
        const q = (side * half * k) / rows
        ctx.moveTo(-long, q)
        ctx.lineTo(long, q)
      }
    ctx.stroke()
  }
  ctx.strokeStyle = ink.line
  ctx.lineWidth = Math.min(1.5, 0.7 + half * 0.05)
  ctx.lineJoin = 'miter'
  ctx.strokeRect(-long, -half, long * 2, half * 2)
  ctx.beginPath()
  ctx.moveTo(-long, 0)
  ctx.lineTo(long, 0)
  ctx.stroke()
  ctx.restore()
}

/** A little house seen from the side, for settlements far off. */
function cot(ctx: Ctx, x: number, y: number, w: number, red: string) {
  const h = w * 0.46, rise = w * 0.42
  ctx.fillStyle = 'rgba(56,40,26,.28)'
  ctx.fillRect(x - w * 0.3, y - 1, w * 1.02, 2.2)
  ctx.fillStyle = '#efdcb0'
  ctx.fillRect(x - w / 2, y - h, w, h)
  ctx.fillStyle = red
  ctx.beginPath()
  ctx.moveTo(x - w * 0.62, y - h + 0.6)
  ctx.lineTo(x - w * 0.3, y - h - rise)
  ctx.lineTo(x + w * 0.3, y - h - rise)
  ctx.lineTo(x + w * 0.62, y - h + 0.6)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = ink.line
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.strokeRect(x - w / 2, y - h, w, h)
  ctx.fillStyle = ink.line
  ctx.fillRect(x - w * 0.09, y - h * 0.72, w * 0.18, h * 0.72)
}

/** The mark of a place, about `r` pixels to each side. */
export function sign(ctx: Ctx, kind: SignKind, x: number, y: number, r = 7) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = ink.line
  ctx.fillStyle = ink.line
  ctx.lineWidth = Math.max(1, r * 0.17)
  const path = (points: readonly (readonly [number, number])[], close = false) => {
    ctx.beginPath()
    for (const [px, py] of points) ctx.lineTo(px * r, py * r)
    if (close) ctx.closePath()
  }
  const under = (wide = 0.9) => {
    ctx.fillStyle = 'rgba(56,40,26,.26)'
    ctx.beginPath()
    ctx.ellipse(r * 0.25, r * 0.82, r * wide, r * 0.24, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const paint = (fill: string) => {
    ctx.fillStyle = fill
    ctx.fill()
    ctx.stroke()
  }
  switch (kind) {
    case 'town':
      cot(ctx, r * 0.95, -r * 0.42, r * 0.95, '#7d6a3f')
      cot(ctx, -r * 0.82, -r * 0.12, r * 1.02, '#94402b')
      cot(ctx, r * 0.28, r * 0.72, r * 1.24, '#a44a30')
      break
    case 'sign':
      under(0.6)
      path([[0, 0.85], [0, -1]])
      ctx.stroke()
      path([[-0.75, -0.72], [0.55, -0.72], [0.95, -0.44], [0.55, -0.16], [-0.75, -0.16]], true)
      paint('#c79a63')
      break
    case 'kiln':
      under()
      ctx.beginPath()
      ctx.moveTo(-r * 0.95, r * 0.82)
      ctx.quadraticCurveTo(-r * 0.8, -r * 0.42, 0, -r * 0.42)
      ctx.quadraticCurveTo(r * 0.8, -r * 0.42, r * 0.95, r * 0.82)
      ctx.closePath()
      paint('#8c7a63')
      ctx.beginPath()
      ctx.arc(0, r * 0.82, r * 0.3, Math.PI, 0)
      ctx.fillStyle = '#c4532a'
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(0, -r * 0.5)
      ctx.bezierCurveTo(r * 0.5, -r * 0.8, -r * 0.35, -r * 1.05, r * 0.3, -r * 1.45)
      ctx.globalAlpha = 0.6
      ctx.stroke()
      break
    case 'stone':
      under(0.7)
      path([[-0.42, 0.82], [-0.5, -0.35], [-0.12, -1.08], [0.32, -0.7], [0.44, 0.82]], true)
      paint('#a79c88')
      path([[0.1, -0.86], [0.14, 0.7]])
      ctx.globalAlpha = 0.5
      ctx.stroke()
      break
    case 'rack':
      under()
      path([[-0.95, 0.8], [-0.55, -0.7], [-0.15, 0.8]])
      ctx.stroke()
      path([[0.25, 0.8], [0.65, -0.7], [1.05, 0.8]])
      ctx.stroke()
      path([[-0.95, -0.62], [1.05, -0.62]])
      ctx.stroke()
      for (const px of [-0.3, 0.02, 0.34]) {
        path([[px, -0.58], [px, -0.02]])
        ctx.stroke()
      }
      break
    case 'camp':
      under()
      path([[-1, 0.8], [0, -0.85], [1, 0.8]], true)
      paint('#cbb07e')
      path([[0, -0.85], [-0.24, 0.8], [0.3, 0.8]], true)
      ctx.fillStyle = '#5a4430'
      ctx.fill()
      break
    case 'cache':
      under()
      path([[-0.9, 0.8], [-0.9, -0.1], [0.9, -0.1], [0.9, 0.8]], true)
      paint('#a87848')
      ctx.beginPath()
      ctx.moveTo(-r * 0.9, -r * 0.1)
      ctx.quadraticCurveTo(0, -r * 0.98, r * 0.9, -r * 0.1)
      ctx.closePath()
      paint('#c0925c')
      ctx.fillStyle = ink.line
      ctx.fillRect(-r * 0.13, -r * 0.2, r * 0.26, r * 0.36)
      break
    case 'logs':
      under()
      for (const [px, py] of [[-0.52, 0.42], [0.52, 0.42], [0, -0.42]] as const) {
        ctx.beginPath()
        ctx.arc(px * r, py * r, r * 0.48, 0, Math.PI * 2)
        paint('#caa06a')
        ctx.beginPath()
        ctx.arc(px * r, py * r, r * 0.2, 0, Math.PI * 2)
        ctx.globalAlpha = 0.55
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      break
    case 'cart':
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2)
      paint('#dcc391')
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 4 + 0.2
        path([[Math.cos(a) * 0.86, Math.sin(a) * 0.86], [-Math.cos(a) * 0.86, -Math.sin(a) * 0.86]])
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2)
      ctx.fillStyle = ink.line
      ctx.fill()
      break
    case 'mine':
      path([[-1, 0.8], [-0.7, -0.4], [0, -0.9], [0.7, -0.4], [1, 0.8]], true)
      paint('#948874')
      path([[-0.42, 0.8], [-0.36, -0.12], [0.36, -0.12], [0.42, 0.8]], true)
      ctx.fillStyle = '#2f231a'
      ctx.fill()
      break
    case 'mound':
      ctx.beginPath()
      ctx.ellipse(0, r * 0.3, r * 1.15, r * 0.72, 0, 0, Math.PI * 2)
      paint('#a9ab72')
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2
        path([[Math.cos(a) * 0.6, 0.18 + Math.sin(a) * 0.36], [Math.cos(a) * 1.02, 0.3 + Math.sin(a) * 0.62]])
        ctx.globalAlpha = 0.6
        ctx.stroke()
      }
      break
    case 'boat':
      ctx.beginPath()
      ctx.moveTo(-r * 1.05, -r * 0.24)
      ctx.quadraticCurveTo(0, r * 0.95, r * 1.05, -r * 0.24)
      ctx.quadraticCurveTo(0, r * 0.3, -r * 1.05, -r * 0.24)
      ctx.closePath()
      paint('#a5683f')
      break
    case 'fish':
      ctx.beginPath()
      ctx.moveTo(-r * 1.05, 0)
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.85, r * 0.55, 0)
      ctx.quadraticCurveTo(-r * 0.2, r * 0.85, -r * 1.05, 0)
      ctx.moveTo(r * 0.5, 0)
      ctx.lineTo(r * 1.1, -r * 0.48)
      ctx.lineTo(r * 1.1, r * 0.48)
      ctx.closePath()
      ctx.strokeStyle = ink.sea
      paint('#d5dcc6')
      break
    case 'target':
      for (const [q, fill] of [[0.95, '#e6d3a2'], [0.6, '#b4573a'], [0.24, '#e6d3a2']] as const) {
        ctx.beginPath()
        ctx.arc(0, 0, r * q, 0, Math.PI * 2)
        paint(fill)
      }
      break
    case 'spring':
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2)
      ctx.strokeStyle = ink.water
      paint('#bcd2cb')
      break
    case 'falls':
      ctx.strokeStyle = '#f3efdd'
      ctx.lineWidth = r * 0.62
      path([[-0.95, 0], [0.95, 0]])
      ctx.stroke()
      ctx.strokeStyle = ink.water
      ctx.lineWidth = Math.max(1, r * 0.17)
      for (const px of [-0.8, -0.4, 0, 0.4, 0.8]) {
        path([[px, -0.5], [px, 0.5]])
        ctx.stroke()
      }
      break
    case 'cave':
      ctx.beginPath()
      ctx.arc(0, r * 0.7, r * 0.86, Math.PI, 0)
      ctx.closePath()
      paint('#4a3a2c')
      break
    case 'beacon':
      under(0.7)
      path([[-0.6, 0.8], [-0.24, -0.3], [0.24, -0.3], [0.6, 0.8]], true)
      paint('#a79c88')
      ctx.beginPath()
      ctx.moveTo(-r * 0.3, -r * 0.34)
      ctx.quadraticCurveTo(-r * 0.4, -r * 0.8, 0, -r * 1.35)
      ctx.quadraticCurveTo(r * 0.42, -r * 0.8, r * 0.3, -r * 0.34)
      ctx.closePath()
      ctx.strokeStyle = '#8f3524'
      paint('#d9803a')
      break
    case 'ruin':
      under()
      path([[-0.9, 0.8], [-0.9, -0.55], [-0.5, -0.2], [-0.42, 0.8]], true)
      paint('#a79c88')
      path([[0.4, 0.8], [0.46, -0.72], [0.9, -0.4], [0.9, 0.8]], true)
      paint('#a79c88')
      break
    case 'steam':
      ctx.beginPath()
      ctx.ellipse(0, r * 0.62, r * 0.9, r * 0.36, 0, 0, Math.PI * 2)
      ctx.strokeStyle = ink.water
      paint('#a9d0cc')
      for (const px of [-0.45, 0, 0.45]) {
        ctx.beginPath()
        ctx.moveTo(px * r, r * 0.3)
        ctx.bezierCurveTo((px + 0.36) * r, 0, (px - 0.36) * r, -r * 0.5, (px + 0.1) * r, -r * 0.95)
        ctx.stroke()
      }
      break
    case 'birds':
      for (const [px, py, q] of [[-0.45, -0.1, 0.6], [0.5, 0.3, 0.5], [0.3, -0.62, 0.42]] as const) {
        ctx.beginPath()
        ctx.moveTo((px - q) * r, (py - q * 0.3) * r)
        ctx.quadraticCurveTo((px - q * 0.4) * r, (py - q * 0.75) * r, px * r, py * r)
        ctx.quadraticCurveTo((px + q * 0.4) * r, (py - q * 0.75) * r, (px + q) * r, (py - q * 0.3) * r)
        ctx.stroke()
      }
      break
    case 'plain':
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2)
      ctx.fillStyle = ink.red
      ctx.fill()
      ctx.strokeStyle = '#f7ebcd'
      ctx.lineWidth = 1.1
      ctx.stroke()
  }
  ctx.restore()
}

/** The compass rose, north up, `r` pixels to the long points. */
export function rose(ctx: Ctx, x: number, y: number, r: number, letter: (text: string, x: number, y: number, size: number, ink: string) => void) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineWidth = Math.max(0.8, r * 0.028)
  ctx.strokeStyle = ink.line
  for (const q of [0.74, 0.68]) {
    ctx.beginPath()
    ctx.arc(0, 0, r * q, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68)
    ctx.lineTo(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74)
    ctx.stroke()
  }
  // Sixteen points in three lengths, the shortest first; each half in shade.
  for (const [count, first, tip, waist] of [[8, 0.5, 0.5, 0.09], [4, 0.5, 0.66, 0.15], [4, 0, 1, 0.19]] as const)
    for (let i = 0; i < count; i++) {
      ctx.save()
      ctx.rotate(((i + first) / count) * Math.PI * 2)
      const side = waist * r
      for (const s of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(s * side, -side)
        ctx.lineTo(0, -tip * r)
        ctx.closePath()
        ctx.fillStyle = s < 0 ? '#f6e8c4' : tip === 1 && i === 0 ? ink.red : ink.line
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }
  ctx.restore()
  for (const [text, dx, dy] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]] as const)
    letter(text, x + dx * r * 1.24, y + dy * r * 1.26, r * (text === 'N' ? 0.52 : 0.4), text === 'N' ? ink.red : ink.line)
}
