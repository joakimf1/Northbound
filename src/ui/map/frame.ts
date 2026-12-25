// The border of the sheet, with the distances marked off along it, and the
// compass rose. Drawn over the map in the window's own pixels.
import type { View } from './sheet.ts'
import { small } from './places.ts'
import { ink, rose } from './symbols.ts'
import { widthOf, write } from './lettering.ts'

/** Pixels the border takes on every side: a bare rule on a phone. */
export const border = (w: number, h: number) => (small(w, h) ? 5 : 13)

const niceSteps = [1, 2, 5]
/** The round length whose bar comes nearest to `pixels`, never longer. */
export function roundLength(metres: number) {
  const power = 10 ** Math.floor(Math.log10(metres))
  return (niceSteps.findLast((n) => n * power <= metres) ?? 1) * power
}
export const lengthLabel = (metres: number) => (metres >= 1000 ? `${metres / 1000} km` : `${metres} m`)

export function frame(ctx: CanvasRenderingContext2D, view: View, w: number, h: number) {
  const { x, z, scale } = view, b = border(w, h)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.rect(b, b, w - 2 * b, h - 2 * b)
  ctx.fillStyle = '#eddcb4'
  ctx.fill('evenodd')
  if (small(w, h)) {
    ctx.strokeStyle = ink.line
    ctx.lineWidth = 1.2
    ctx.strokeRect(b - 0.5, b - 0.5, w - 2 * b + 1, h - 2 * b + 1)
    ctx.restore()
    return
  }
  // Dark and light by turns, one length each, fixed to the ground.
  const long = roundLength(130 / scale), lane = 4.5, inset = b - lane - 2
  ctx.fillStyle = ink.line
  const marks = (from: number, to: number, draw: (a: number, b: number) => void) => {
    for (let i = Math.floor(from / long); i * long < to; i++) if (i & 1) draw(Math.max(i * long, from), Math.min((i + 1) * long, to))
  }
  const x0 = x - (w / 2 - b) / scale, x1 = x + (w / 2 - b) / scale, z0 = z - (h / 2 - b) / scale, z1 = z + (h / 2 - b) / scale
  marks(x0, x1, (p, q) => {
    for (const y of [inset, h - b + 2]) ctx.fillRect(b + (p - x0) * scale, y, (q - p) * scale, lane)
  })
  marks(z0, z1, (p, q) => {
    for (const side of [inset, w - b + 2]) ctx.fillRect(side, b + (p - z0) * scale, lane, (q - p) * scale)
  })
  ctx.strokeStyle = ink.line
  for (const [at, width] of [[b - 0.5, 1.2], [inset - 0.5, 0.9], [inset - 3.5, 1.8]] as const) {
    ctx.lineWidth = width
    ctx.strokeRect(at, at, w - 2 * at, h - 2 * at)
  }
  ctx.restore()
}

/** The length of the bar scale: what it says, and its pixels. */
export function barScale(scale: number, room: number, label = lengthLabel) {
  const metres = roundLength(room / scale)
  return { text: label(metres), wide: metres * scale }
}

/** North, plainly, where the rose would take too much of the sheet. */
export function north(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.arc(0, 0, 15, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(246,235,207,.92)'
  ctx.strokeStyle = 'rgba(76,52,33,.6)'
  ctx.lineWidth = 1
  ctx.fill()
  ctx.stroke()
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(0, -12)
    ctx.lineTo(s * 4.2, 0)
    ctx.lineTo(0, -2)
    ctx.fillStyle = s < 0 ? '#c4553a' : ink.red
    ctx.fill()
  }
  ctx.restore()
  const setting = { face: 'figures', size: 11, ink: ink.line } as const
  write(ctx, 'N', x - widthOf(ctx, 'N', setting) / 2, y + 6.5, setting)
}

export function compass(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save()
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 1.75)
  glow.addColorStop(0, 'rgba(243,231,200,.72)')
  glow.addColorStop(0.62, 'rgba(243,231,200,.5)')
  glow.addColorStop(1, 'rgba(243,231,200,0)')
  ctx.fillStyle = glow
  ctx.fillRect(x - r * 1.8, y - r * 1.8, r * 3.6, r * 3.6)
  ctx.restore()
  rose(ctx, x, y, r, (text, lx, ly, size, colour) => {
    const setting = { face: 'roman', size, ink: colour, halo: 'rgba(243,231,200,.85)', haloWidth: 3 } as const
    write(ctx, text, lx - widthOf(ctx, text, setting) / 2, ly, setting)
  })
}
