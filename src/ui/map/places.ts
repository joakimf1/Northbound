// The places on the sheet: which of them there is room for at this scale,
// and where their names go. They are set in the window's own pixels each time
// the map is drawn, so names keep clear of whatever lies over the sheet.
// Nothing is ever written over anything else: a name that finds no free spot
// waits until you come closer.
import type { Roof, Sign, Stream } from './country.ts'
import { overlaps, widthOf, write, type Box, type Setting } from './lettering.ts'
import type { View } from './sheet.ts'
import { ink, sign as drawSign } from './symbols.ts'

type Side = 'right' | 'left' | 'above' | 'below'
/** The side each name was last put on, so it does not hop about in a drag. */
export type Sides = Map<string, Side>

export interface Put {
  sign: Sign
  x: number
  y: number
  /** Its own mark is drawn: a house needs none when its name stands by it. */
  mark: boolean
  name?: { left: number; middle: number; setting: Setting }
}

/** A sheet the size of a phone: fewer names, and a plainer edge. */
export const small = (w: number, h: number) => w * h < 230_000

const halo = 'rgba(243,232,203,.94)'
/** Paper kept free round every name. */
const air = { x: 7, y: 4 }

/** How much closer than its own scale a sign waits, by how much it matters. */
const patience = { phone: [1, 1.7, 2.6], desk: [1, 1.15, 1.5] } as const

const lettering = (s: Sign, tiny: boolean): Setting =>
  s.kind === 'town' ? { face: 'capitals', size: tiny ? 20 : 22, ink: '#2c1d12', halo, haloWidth: 5 }
    : { face: s.stop ? 'italic' : 'roman', size: s.stop ? 14.5 : tiny ? 16 : 16.5, ink: ink.line, halo, haloWidth: 4.5 }

const markSize = (s: Sign) => (s.kind === 'town' ? 11 : s.stop ? 6 : 7.5)

/** Finds a free spot beside (x, y), `r` pixels off, or none. */
export function beside(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, r: number, setting: Setting, taken: readonly Box[], w: number, h: number, edge: number, first?: Side, tall = r) {
  const wide = widthOf(ctx, text, setting), high = setting.size
  const spots: Record<Side, readonly [number, number]> = {
    right: [x + r + 3, y], left: [x - r - 3 - wide, y], above: [x - wide / 2, y - tall - high * 0.62], below: [x - wide / 2, y + tall + high * 0.68],
  }
  for (const side of new Set<Side>([first ?? 'right', 'right', 'left', 'below', 'above'])) {
    const [left, middle] = spots[side], box = { x: left - air.x, y: middle - high / 2 - air.y, w: wide + 2 * air.x, h: high + 2 * air.y }
    if (left < edge || left + wide > w - edge || box.y < edge || box.y + box.h > h - edge || taken.some((t) => overlaps(t, box))) continue
    return { left, middle, side, box: { x: left, y: middle - high / 2, w: wide, h: high } }
  }
  return undefined
}

/** Puts the places on the sheet, the weightiest first, and claims their room. */
export function setPlaces(ctx: CanvasRenderingContext2D, signs: readonly Sign[], { x: vx, z: vz, scale, tiny: phone }: View, w: number, h: number, edge: number, taken: Box[], sides?: Sides): Put[] {
  const tiny = phone ?? small(w, h), wait = tiny ? patience.phone : patience.desk
  const weight = (s: Sign) => (s.kind === 'town' ? 0 : s.rank ?? 2)
  const put: Put[] = []
  let names = Math.round((w * h) / (tiny ? 24_000 : 17_000))
  for (const sign of [...signs].sort((a, b) => weight(a) - weight(b))) {
    const later = wait[Math.max(0, weight(sign) - 1)]!
    if (scale < sign.from * (sign.stop ? 1 : later) || scale >= (sign.to ?? Infinity)) continue
    const x = w / 2 + (sign.x - vx) * scale, y = h / 2 + (sign.z - vz) * scale
    if (x < edge || y < edge || x > w - edge || y > h - edge) continue
    // Close up, a town's own houses stand for it, and a house for itself.
    const house = sign.kind === 'plain', bare = house || (sign.kind === 'town' && scale >= 1.3)
    const r = bare ? (sign.kind === 'town' ? 22 : Math.max(5, (sign.half?.[0] ?? 0) * scale)) : markSize(sign) + 1, tall = house ? Math.max(5, (sign.half?.[1] ?? 0) * scale) : r
    const own = { x: x - r, y: y - tall, w: r * 2, h: tall * 2 }
    // Someone in the way hides a mark, but a town still has its name.
    const hidden = bare || taken.some((t) => overlaps(t, own))
    if (hidden && !bare && sign.kind !== 'town') continue
    const setting = lettering(sign, tiny)
    let spot: ReturnType<typeof beside>
    // A town is named even if someone stands in the way, a little farther off.
    if (names > 0 && scale >= (sign.named ?? sign.from) * (sign.stop ? 1 : later))
      for (const off of sign.kind === 'town' ? [0, 12, 26] : [0])
        spot ??= beside(ctx, sign.name, x, y, r + off, setting, taken, w, h, edge + 4, sides?.get(sign.id) ?? sign.side, tall + off)
    if (spot) {
      names--
      taken.push(spot.box)
      sides?.set(sign.id, spot.side)
    }
    if (!hidden) taken.push(own)
    if (spot || !hidden) put.push({ sign, x, y, mark: !hidden, name: spot && { left: spot.left, middle: spot.middle, setting } })
  }
  return put
}

/** The houses, as names must see them: no name is written over a roof. */
export function roofBoxes(roofs: readonly Roof[], { x: vx, z: vz, scale }: View, w: number, h: number) {
  const boxes: Box[] = []
  if (scale < 1.3) return boxes
  for (const r of roofs) {
    const c = Math.abs(Math.cos(r.yaw)), s = Math.abs(Math.sin(r.yaw)), bw = (r.w * c + r.d * s) * scale, bh = (r.w * s + r.d * c) * scale
    const x = w / 2 + (r.x - vx) * scale - bw / 2, y = h / 2 + (r.z - vz) * scale - bh / 2
    // The eaves may be brushed, not the roof.
    if (x < w && y < h && x + bw > 0 && y + bh > 0) boxes.push({ x: x + air.x - 1, y: y + air.y - 1, w: Math.max(2, bw - 2 * air.x + 2), h: Math.max(2, bh - 2 * air.y + 2) })
  }
  return boxes
}

/** Across the stream it belongs to. */
function across(sign: Sign, streams: readonly Stream[]) {
  let best = 30, turn = 0
  for (const { points } of streams)
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!, d = Math.hypot((ax + bx) / 2 - sign.x, (az + bz) / 2 - sign.z)
      if (d < best) [best, turn] = [d, Math.atan2(bz - az, bx - ax) - Math.PI / 2]
    }
  return turn
}

export function drawPlaces(ctx: CanvasRenderingContext2D, put: readonly Put[], streams: readonly Stream[]) {
  for (const { sign, x, y, mark } of put) {
    if (!mark) continue
    ctx.save()
    if (sign.kind === 'falls') {
      ctx.translate(x, y)
      ctx.rotate(across(sign, streams))
      ctx.translate(-x, -y)
    }
    drawSign(ctx, sign.kind, x, y, markSize(sign))
    ctx.restore()
  }
  for (const { sign, name } of put) if (name) write(ctx, sign.name, name.left, name.middle, name.setting)
}
