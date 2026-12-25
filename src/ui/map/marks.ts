// What moves on the map, drawn over the finished sheet: yourself, the markers
// you set, the people you know, the next step of the first day, and the
// carts and the watch on the roads.
import { distanceLabel, type Spot } from '../navigation.ts'
import type { Roof, Sign, Stream } from './country.ts'
import { border } from './frame.ts'
import { overlaps, write, type Box, type Setting } from './lettering.ts'
import { beside, drawPlaces, roofBoxes, setPlaces, small, type Put, type Sides } from './places.ts'
import type { Sheet, View } from './sheet.ts'
import { ink } from './symbols.ts'

/** A resident the player has met or heard of, where they are now. */
export interface MapPerson {
  id: string
  name: string
  x: number
  z: number
  /** Spoken to; otherwise only heard of (src/npc/whereabouts.ts). */
  met: boolean
  indoors?: boolean
}
/** Someone on the roads: a freight cart or the watch. */
export interface RoadMark extends Spot {
  kind: 'wagon' | 'watch'
}

export interface Live {
  you?: { x: number; z: number; yaw: number }
  markers: readonly Spot[]
  people: readonly MapPerson[]
  /** All of them are shown; otherwise only the one you follow. */
  crowd: boolean
  following?: string
  goal?: { x: number; z: number; label: string }
  traffic: readonly RoadMark[]
  /** Where something is waiting to be done, besides the next step. */
  errands: readonly Spot[]
  /** Places of your own, named with the others. */
  own: readonly Sign[]
}

/** The gold of the player's own markers; nothing else on the sheet has it. */
export const gold = '#e8b84c'
const red = '#b5452b'
const paper = 'rgba(244,233,204,.94)'
const caption: Setting = { face: 'roman', size: 15.5, ink: '#4a2418', halo: paper, haloWidth: 4 }

type Ctx = CanvasRenderingContext2D
const disc = (ctx: Ctx, x: number, y: number, r: number, fill: string, edge = '#fff5d9', width = 2) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.strokeStyle = edge
  ctx.lineWidth = width
  ctx.fill()
  ctx.stroke()
}

/** Where you stand and which way you face. */
export function you(ctx: Ctx, x: number, y: number, yaw: number, size = 11) {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.arc(0, 0, size * 1.45, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(28,74,92,.2)'
  ctx.fill()
  ctx.rotate(-yaw)
  ctx.beginPath()
  ctx.moveTo(0, -size * 1.18)
  ctx.lineTo(size * 0.74, size * 0.82)
  ctx.lineTo(0, size * 0.38)
  ctx.lineTo(-size * 0.74, size * 0.82)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff8e2'
  ctx.lineWidth = 3.6
  ctx.stroke()
  ctx.fillStyle = '#17506a'
  ctx.fill()
  ctx.strokeStyle = '#0c2c3b'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

/** One of the player's own markers: a gold diamond with its number. */
export function marker(ctx: Ctx, x: number, y: number, number: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - 13)
  ctx.lineTo(x + 10, y)
  ctx.lineTo(x, y + 13)
  ctx.lineTo(x - 10, y)
  ctx.closePath()
  ctx.fillStyle = gold
  ctx.strokeStyle = '#33251d'
  ctx.lineWidth = 2
  ctx.fill()
  ctx.stroke()
  ctx.font = 'bold 13px Georgia'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#33251d'
  ctx.fillText(String(number), x, y + 1)
  ctx.textAlign = 'left'
}

/** A seal with a wheel or a shield pressed in it. */
export function roadMark(ctx: Ctx, kind: RoadMark['kind'], x: number, y: number, r = 9) {
  disc(ctx, x, y, r, kind === 'wagon' ? '#2f6a52' : '#33558c', '#fbeecb', 1.6)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r / 9, r / 9)
  ctx.strokeStyle = ctx.fillStyle = '#fdf3d6'
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (kind === 'wagon') {
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI
      ctx.moveTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6)
      ctx.lineTo(-Math.cos(a) * 4.6, -Math.sin(a) * 4.6)
    }
    ctx.stroke()
  } else {
    ctx.moveTo(-4, -4.4)
    ctx.lineTo(4, -4.4)
    ctx.quadraticCurveTo(4.4, 2.6, 0, 5.2)
    ctx.quadraticCurveTo(-4.4, 2.6, -4, -4.4)
    ctx.fill()
  }
  ctx.restore()
}

export function personDot(ctx: Ctx, x: number, y: number, met: boolean, r = 5.5) {
  disc(ctx, x, y, r, met ? '#7c3f2a' : '#efe2bb', met ? '#fff5d9' : '#7c3f2a', 1.8)
}

function ring(ctx: Ctx, x: number, y: number, r: number, colour: string, width: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.strokeStyle = '#fff5d9'
  ctx.lineWidth = width + 2.4
  ctx.stroke()
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.stroke()
}

/** Where the next step is: a red ring with a dot in it. */
export function target(ctx: Ctx, x: number, y: number, r = 10) {
  ring(ctx, x, y, r, red, 2.4)
  disc(ctx, x, y, r * 0.36, red, '#fff5d9', 1)
}

/** Draws the places and what lives on the map. Marks come before names and
 * the player's own business before everything else; whatever finds no free
 * room among them is left out, and `covered` lies under the rose and the
 * buttons. Returns what was drawn, for taps. */
export function drawMarks(ctx: Ctx, view: View, w: number, h: number, sheet: Sheet | undefined, chart: { signs: readonly Sign[]; streams: readonly Stream[]; roofs: readonly Roof[] }, covered: readonly Box[], sides: Sides, live: Live): { people: { id: string; x: number; y: number }[]; places: Put[] } {
  const { scale } = view, X = (x: number) => w / 2 + (x - view.x) * scale, Y = (z: number) => h / 2 + (z - view.z) * scale
  const edge = border(w, h), taken: Box[] = [...covered], from = live.you
  /** A spot, or if it lies outside, the nearest place at the edge. */
  const held = (x: number, y: number, pad: number) => {
    let ex = Math.min(w - pad, Math.max(pad, x)), ey = Math.min(h - pad, Math.max(pad, y))
    const off = ex !== x || ey !== y
    // Slides along the edge out from under what covers it.
    const lid = off && covered.find((b) => overlaps(b, { x: ex - 9, y: ey - 9, w: 18, h: 18 }))
    if (lid) {
      if (ex === pad || ex === w - pad) ey = lid.y > h / 2 ? lid.y - 12 : lid.y + lid.h + 12
      else ex = lid.x > w / 2 ? lid.x - 12 : lid.x + lid.w + 12
    }
    return { x: ex, y: ey, off, angle: Math.atan2(y - ey, x - ex) }
  }
  const claim = (x: number, y: number, r: number) => {
    const box = { x: x - r, y: y - r, w: r * 2, h: r * 2 }
    taken.push(box)
    return box
  }
  /** What is written last, over every mark. */
  const writing: (() => void)[] = []
  /** Beside the mark that claimed `own`, or not at all. */
  const label = (text: string, own: Box, setting: Setting) => {
    // Distances are set in figures that tell a 1 from an I.
    if (/\d/.test(text)) setting = { ...setting, face: 'figures', size: setting.size - 1.5 }
    const r = own.w / 2, spot = beside(ctx, text, own.x + r, own.y + r, r, setting, taken.filter((t) => t !== own), w, h, edge + 4)
    if (!spot) return
    taken.push(spot.box)
    writing.push(() => write(ctx, text, spot.left, spot.middle, setting))
  }
  const pointer = (x: number, y: number, angle: number, colour: string, reach = 0) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(11 + reach, 0)
    ctx.lineTo(1 + reach, -6)
    ctx.lineTo(3 + reach, 0)
    ctx.lineTo(1 + reach, 6)
    ctx.closePath()
    ctx.fillStyle = colour
    ctx.strokeStyle = '#fff5d9'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  const away = (at: Spot) => distanceLabel(from ? Math.hypot(at.x - from.x, at.z - from.z) : 0)

  // First every mark takes its room.
  const me = from && held(X(from.x), Y(from.z), edge + 13)
  const mine = me && claim(me.x, me.y, me.off ? 10 : 13)
  let goal = live.goal && held(X(live.goal.x), Y(live.goal.z), edge + 17)
  // From afar it would only ring yourself.
  if (goal && me && scale < 1.3 && Math.hypot(goal.x - me.x, goal.y - me.y) < 24) goal = undefined
  const aim = goal && claim(goal.x, goal.y, 12)
  const flags = live.markers.map((m) => ({ m, ...held(X(m.x), Y(m.z), edge + 15) })).map((f) => ({ ...f, own: claim(f.x, f.y, 12) }))
  const errands = scale < 1.2 ? [] : live.errands.map(({ x, z }) => ({ x: X(x), y: Y(z) })).filter(({ x, y }) => x > edge && y > edge && x < w - edge && y < h - edge)
  for (const { x, y } of errands) claim(x, y, 7)
  const traffic = live.traffic.map((m) => ({ m, x: X(m.x), y: Y(m.z) })).filter(({ x, y }) => x > edge && y > edge && x < w - edge && y < h - edge)
  for (const { x, y } of traffic) claim(x, y, 9)
  const followed = live.people.find((p) => p.id === live.following), lead = followed && held(X(followed.x), Y(followed.z), edge + 12)
  const led = lead && claim(lead.x, lead.y, 9)

  // Then the names of what you are about, and of the places round it.
  // Whom you seek is named close by; from afar the town they are in is.
  if (goal && aim && live.goal && (goal.off || scale >= 1.3)) label(live.goal.label + (goal.off ? ' · ' + away(live.goal) : ''), aim, { ...caption, ink: '#8d2f1b' })
  if (led && lead && followed && (lead.off || scale >= 1.3)) label(followed.name + (followed.indoors ? ' (indoors)' : '') + (lead.off ? ' · ' + away(followed) : ''), led, caption)
  for (const { m, own, off } of flags) if (off) label(away(m), own, caption)
  taken.push(...roofBoxes(chart.roofs, view, w, h))
  if (mine && me?.off) label('You', mine, { ...caption, ink: '#123f52' })
  const places = setPlaces(ctx, [...live.own, ...chart.signs], view, w, h, edge, taken, sides)

  // Everybody else you know, when you ask to see them, where no name stands.
  const people = !live.crowd || scale < 2.4 ? [] : live.people.map((p) => ({ p, x: X(p.x), y: Y(p.z) })).filter(({ p, x, y }) =>
    p !== followed && x > edge + 6 && y > edge + 6 && x < w - edge - 6 && y < h - edge - 6 &&
    !(live.goal && Math.hypot(live.goal.x - p.x, live.goal.z - p.z) < 1) &&
    !taken.some((t) => overlaps(t, { x: x - 4, y: y - 4, w: 8, h: 8 })))
  const dots = people.map(({ p, x, y }) => ({ p, own: claim(x, y, 5) }))
  if (scale > 7 && !small(w, h)) for (const { p, own } of dots) label(p.name, own, { ...caption, size: 14, ink: '#6d3a27' })

  // Last the names that lie in the sheet itself, moved along with it.
  if (sheet) {
    const size = scale / sheet.scale, dx = X(sheet.x0), dy = Y(sheet.z0)
    ctx.save()
    ctx.translate(dx, dy)
    ctx.scale(size, size)
    for (const name of sheet.names) {
      const boxes = name.boxes.map((b) => ({ x: dx + b.x * size, y: dy + b.y * size, w: b.w * size, h: b.h * size }))
      if (boxes.some((b) => b.x < edge || b.y < edge || b.x + b.w > w - edge || b.y + b.h > h - edge || taken.some((t) => overlaps(t, b)))) continue
      name.write(ctx)
    }
    ctx.restore()
  }
  drawPlaces(ctx, places, chart.streams)
  for (const { p, x, y } of people) personDot(ctx, x, y, p.met, 4)
  for (const { m, x, y } of traffic) roadMark(ctx, m.kind, x, y)
  for (const { x, y } of errands) ring(ctx, x, y, 5, red, 2)
  if (lead && followed) {
    ring(ctx, lead.x, lead.y, 9, '#d9a23a', 2.4)
    personDot(ctx, lead.x, lead.y, followed.met, 4.5)
    if (lead.off) pointer(lead.x, lead.y, lead.angle, '#b7801f', 5)
  }
  if (goal) {
    target(ctx, goal.x, goal.y)
    if (goal.off) pointer(goal.x, goal.y, goal.angle, red, 7)
  }
  flags.forEach(({ x, y }, i) => marker(ctx, x, y, i + 1))
  if (me?.off) pointer(me.x, me.y, me.angle, '#17506a')
  else if (me && from) you(ctx, me.x, me.y, from.yaw)
  for (const put of writing) put()
  return { people: [...people, ...(lead && followed ? [{ p: followed, ...lead }] : [])].map(({ p, x, y }) => ({ id: p.id, x, y })), places }
}
