// The map's lettering: measuring names, setting them, and keeping them apart.
// The types themselves are loaded by type/load.ts; until then, and if they
// cannot be, the names are set in the panels' own Georgia.

/** Figures are set in Georgia: the Fell 1 reads as a letter I. */
export type Face = 'roman' | 'italic' | 'capitals' | 'figures'
let ready = false
/** The Fell types can be used from now on. */
export const lettered = () => {
  ready = true
}

export const font = (face: Face, size: number) =>
  ready && face !== 'figures' ? `${size}px "Northbound ${face}", Georgia, serif`
    : `${face === 'italic' ? 'italic ' : ''}${face === 'capitals' ? 'small-caps ' : ''}${size * 0.94}px Georgia, serif`

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The room on the sheet that names have taken. */
export class Room {
  readonly taken: Box[] = []
  readonly w: number
  readonly h: number
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
  }
  free(boxes: readonly Box[], edge = 2) {
    return boxes.every((b) => b.x >= edge && b.y >= edge && b.x + b.w <= this.w - edge && b.y + b.h <= this.h - edge &&
      !this.taken.some((t) => overlaps(t, b)))
  }
  claim(boxes: readonly Box[]) {
    this.taken.push(...boxes)
  }
}

export interface Setting {
  face: Face
  size: number
  ink: string
  /** The paper round the letters; none if left out. */
  halo?: string
  haloWidth?: number
  /** Space added between letters, in ems. */
  spread?: number
}

/** How wide a name is as it will be set. */
export function widthOf(ctx: CanvasRenderingContext2D, text: string, { face, size, spread = 0 }: Setting) {
  ctx.font = font(face, size)
  return ctx.measureText(text).width + spread * size * Math.max(0, text.length - 1)
}

/** Sets a name with its left end on (x, y), half way up the letters. */
export function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, setting: Setting) {
  const { face, size, ink, halo, haloWidth = size * 0.24, spread = 0 } = setting
  ctx.font = font(face, size)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const parts: [string, number][] = []
  if (spread) {
    // Each letter keeps the place it has in the whole word, kerning included.
    for (let i = 0; i < text.length; i++) parts.push([text[i]!, x + ctx.measureText(text.slice(0, i)).width + i * spread * size])
  } else parts.push([text, x])
  if (halo) {
    ctx.strokeStyle = halo
    ctx.lineWidth = haloWidth
    for (const [part, at] of parts) ctx.strokeText(part, at, y)
  }
  ctx.fillStyle = ink
  for (const [part, at] of parts) ctx.fillText(part, at, y)
}

/** The boxes a name covers when it is turned `angle` about its middle. */
export function turnedBoxes(x: number, y: number, w: number, h: number, angle: number): Box[] {
  if (Math.abs(angle) < 0.02) return [{ x: x - w / 2, y: y - h / 2, w, h }]
  const count = Math.max(1, Math.round(w / h)), step = w / count, side = h * 1.02
  return Array.from({ length: count }, (_, i) => {
    const along = (i + 0.5) * step - w / 2
    return { x: x + along * Math.cos(angle) - side / 2, y: y + along * Math.sin(angle) - side / 2, w: side, h: side }
  })
}
