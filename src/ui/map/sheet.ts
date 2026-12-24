// Draws one sheet of the map: a piece of a country at one scale, inked in the
// order a surveyor would: ground, water, contours, crags, ways, houses,
// trees and last the names, which everything else keeps clear of. The work is
// a generator, so the panel can spread it over several frames.
import { cover, within, type Country, type Name, type Point, type Way } from './country.ts'
import { between, contourStep, distanceFrom, heavy, plan, soften, summits, survey, trace, type Area, type Grid, type Line } from './field.ts'
import { Room, turnedBoxes, widthOf, write, type Box, type Setting } from './lettering.ts'
import { setPlaces, small } from './places.ts'
import { inLake, paper, relief } from './relief.ts'
import { ink, roof, treeSet } from './symbols.ts'

/** The middle of the sheet and pixels a metre. */
export interface View {
  x: number
  z: number
  scale: number
  /** For a window the size of a phone, though the sheet reaches beyond it. */
  tiny?: boolean
}

/** Something to write, and what it covers, in pixels of the sheet. */
export interface Written {
  boxes: readonly Box[]
  write(ctx: CanvasRenderingContext2D): void
}

export interface Sheet extends Area {
  canvas: HTMLCanvasElement
  scale: number
  w: number
  h: number
  dpr: number
  ground: Grid
  /** The names of waters, lands and tops, and the depths, the weightiest
   * first: written over the sheet where nothing else has taken the room. */
  names: readonly Written[]
  /** Not the finished sheet, only something to show until it is. */
  coarse: boolean
}
/** The finished sheet; a quick one from few samples, to show at once; or the
 * bare ground without names or marks, to lie under the others. */
export type Finish = 'full' | 'quick' | 'ground'

const wobble = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
/** The power of two metres that comes to at most `pixels`. */
const pitch = (scale: number, pixels: number) => 2 ** Math.floor(Math.log2(pixels / scale))

/** Small squares of the sheet where no tree or crag may be drawn. */
class Clear {
  readonly size = 4
  private cols: number
  private rows: number
  private cells: Uint8Array
  constructor(w: number, h: number) {
    this.cols = Math.ceil(w / this.size)
    this.rows = Math.ceil(h / this.size)
    this.cells = new Uint8Array(this.cols * this.rows)
  }
  box({ x, y, w, h }: Box) {
    for (let j = Math.max(0, Math.floor(y / this.size)); j < Math.min(this.rows, (y + h) / this.size); j++)
      this.cells.fill(1, j * this.cols + clamp(Math.floor(x / this.size), 0, this.cols), j * this.cols + clamp(Math.ceil((x + w) / this.size), 0, this.cols))
  }
  line(points: readonly (readonly [number, number])[], half: number) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!, n = Math.ceil(Math.hypot(bx - ax, by - ay) / this.size)
      if (Math.max(ax, bx) < -half || Math.max(ay, by) < -half || n > 4000) continue
      for (let k = 0; k <= n; k++) this.box({ x: ax + ((bx - ax) * k) / (n || 1) - half, y: ay + ((by - ay) * k) / (n || 1) - half, w: half * 2, h: half * 2 })
    }
  }
  at(x: number, y: number) {
    const i = Math.floor(x / this.size), j = Math.floor(y / this.size)
    return i >= 0 && j >= 0 && i < this.cols && j < this.rows && this.cells[j * this.cols + i] === 1
  }
}

export function* drawSheet(country: Country, view: View, w: number, h: number, dpr: number, last?: Sheet, finish: Finish = 'full'): Generator<void, Sheet> {
  const { scale } = view, coarse = finish !== 'full', bare = finish === 'ground'
  // A whole country on a phone: light and shade alone tell the heights.
  const tiny = view.tiny ?? small(w, h), plain = tiny && scale < 0.8
  const x0 = view.x - w / 2 / scale, z0 = view.z - h / 2 / scale
  const area: Area = { x0, z0, x1: x0 + w / scale, z1: z0 + h / scale }
  const X = (x: number) => (x - x0) * scale, Y = (z: number) => (z - z0) * scale
  const grid = yield* survey(country.height, plan(area, pitch(scale, coarse ? 13 : 3.4)), last?.ground)

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const room = new Room(w, h), clear = new Clear(w, h)
  const sheet: Sheet = { ...area, canvas, scale, w, h, dpr, ground: grid, names: [], coarse }

  // Ground and water in colour.
  const low = grid.y.reduce((a, b) => Math.min(a, b), Infinity), high = grid.y.reduce((a, b) => Math.max(a, b), -Infinity)
  const offshore = low < 0 ? soften(distanceFrom(grid, 0), 2) : undefined
  const image = yield* relief(country, grid, scale, offshore)
  const colours = document.createElement('canvas')
  colours.width = grid.cols
  colours.height = grid.rows
  colours.getContext('2d')!.putImageData(image, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  const px = grid.cell * scale
  ctx.drawImage(colours, X((grid.i0 - 0.5) * grid.cell), Y((grid.j0 - 0.5) * grid.cell), grid.cols * px, grid.rows * px)
  yield

  const shape = ({ points, closed }: Line, begin = true) => {
    // Drawn through the middles, so the corners of the grid do not show.
    if (begin) ctx.beginPath()
    const count = points.length / 2, at = (i: number) => [X(points[(i % count) * 2]!), Y(points[(i % count) * 2 + 1]!)] as const
    const [sx, sy] = at(0), [ex, ey] = at(1)
    if (closed) ctx.moveTo((sx + ex) / 2, (sy + ey) / 2)
    else ctx.moveTo(sx, sy)
    for (let i = 1; i < (closed ? count + 1 : count - 1); i++) {
      const [ax, ay] = at(i), [bx, by] = at(i + 1)
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2)
    }
    if (!closed) ctx.lineTo(...at(count - 1))
  }
  const lines = (list: readonly Line[], colour: string, width: number) => {
    ctx.beginPath()
    for (const line of list) shape(line, false)
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.stroke()
  }

  // Lines along the shore, as an engraver cuts water, fainter outward.
  if (offshore && !coarse)
    for (const [out, alpha, width] of [[3.4, 0.62, 0.9], [7.6, 0.46, 0.8], [12.8, 0.34, 0.75], [19.2, 0.24, 0.7], [27, 0.16, 0.65]] as const)
      lines(trace(offshore, out / scale), `rgba(56,94,102,${alpha})`, width)
  yield

  // Every name finds its place before anything is drawn under it. The places
  // are written later, over the sheet (places.ts); here they keep their room.
  const writing: Written[] = []
  const pale = 'rgba(243,231,200,.82)'
  const near = scale >= 1.3
  if (!bare) setPlaces(ctx, country.signs, view, w, h, 13, room.taken)
  const place = (text: string, x: number, y: number, r: number, setting: Setting, note?: string) => {
    const own = { x: x - 5, y: y - 5, w: 10, h: 9 }
    const figures = { ...setting, face: 'figures', size: setting.size * 0.8, ink: ink.soft } as const
    const wide = widthOf(ctx, text, setting) + (note ? widthOf(ctx, note, figures) + 5 : 0), tall = setting.size * 1.05
    for (const [left, middle] of [[x + r + 4, y], [x - r - 4 - wide, y], [x - wide / 2, y - r - tall * 0.62], [x - wide / 2, y + r + tall * 0.66]] as const) {
      const box = { x: left - 4, y: middle - tall / 2 - 2, w: wide + 8, h: tall + 4 }
      if (!room.free([box], 6)) continue
      room.claim([box, own])
      writing.push({ boxes: [box, own], write(ctx) {
        write(ctx, text, left, middle, setting)
        if (note) write(ctx, note, left + wide - widthOf(ctx, note, figures), middle, figures)
        peak(ctx, x, y)
      } })
      return true
    }
    return false
  }
  const wide = (name: Name) => {
    if (scale < name.from || scale >= name.to) return
    const x = X(name.x), y = Y(name.z)
    if (name.kind === 'top') return
    const sea = name.kind === 'sea', water = name.kind === 'water'
    const size = sea || name.kind === 'land' ? name.size * clamp((scale / 0.5) ** 0.3, 0.72, 1.25) : name.size
    const setting: Setting = {
      face: sea || water ? 'italic' : 'capitals', size, spread: name.spread ?? 0.04,
      ink: sea ? 'rgba(49,86,94,.86)' : water ? '#2f5a63' : 'rgba(76,52,33,.78)', halo: sea ? undefined : 'rgba(240,228,194,.5)', haloWidth: 3,
    }
    const length = widthOf(ctx, name.text, setting), angle = name.angle ?? 0
    const boxes = turnedBoxes(x, y, length, size * 0.95, angle)
    if (!room.free(boxes, 4)) return
    room.claim(boxes)
    writing.push({ boxes, write(ctx) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      write(ctx, name.text, -length / 2, 0, setting)
      ctx.restore()
    } })
  }
  if (!bare) for (const name of country.names) wide(name)
  // Tops: the named ones, then the rest with their heights alone.
  const peak = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    ctx.beginPath()
    ctx.moveTo(x, y - 4.4)
    ctx.lineTo(x + 4, y + 2.8)
    ctx.lineTo(x - 4, y + 2.8)
    ctx.closePath()
    ctx.fillStyle = ink.line
    ctx.fill()
    ctx.strokeStyle = pale
    ctx.lineWidth = 1
    ctx.stroke()
  }
  const tops: Point[] = []
  for (const name of bare ? [] : country.names) {
    if (name.kind !== 'top' || scale < name.from || scale >= name.to || !within(area, name.x, name.z)) continue
    const x = X(name.x), y = Y(name.z)
    if (!room.free([{ x: x - 5, y: y - 5, w: 10, h: 9 }])) continue
    if (!place(name.text, x, y, 6, { face: 'italic', size: name.size, ink: ink.line, halo: pale, haloWidth: 3.4 }, String(Math.round(country.height(name.x, name.z))))) continue
    tops.push([name.x, name.z])
  }
  if (!coarse)
    for (const top of summits(grid, 120 / scale, Math.max(4, high * 0.32))) {
      if (tops.some(([x, z]) => Math.hypot(x - top.x, z - top.z) < 90 / scale)) continue
      const x = X(top.x), y = Y(top.z)
      if (x < 14 || y < 14 || x > w - 14 || y > h - 14 || !room.free([{ x: x - 5, y: y - 5, w: 10, h: 9 }])) continue
      if (!place(String(Math.round(top.y)), x, y, 5, { face: 'figures', size: 11, ink: ink.soft, halo: pale, haloWidth: 3 })) continue
    }
  for (const box of room.taken) clear.box({ x: box.x - 3, y: box.y - 2, w: box.w + 6, h: box.h + 5 })
  yield

  // Contours, the heavy ones with their height set into the line.
  if (!coarse && !plain) {
    const dry = country.lakes.length ? { ...grid, y: grid.y.map((v, k) => {
      const x = (grid.i0 + (k % grid.cols)) * grid.cell, z = (grid.j0 + Math.floor(k / grid.cols)) * grid.cell
      return inLake(country, x, z, v) ? country.lakes.find((l) => Math.hypot(x - l.x, z - l.z) < l.reach)!.level : v
    }) } : grid
    const step = contourStep(scale, 0.62, near || tiny ? 13 : 8.5)
    for (let level = step; level < high; level += step) {
      const thick = heavy(level, step), found = trace(dry, level)
      if (!thick) lines(found, `rgba(120,84,50,${near ? 0.3 : 0.42})`, 0.75)
      else for (const line of found) contour(line, level)
      if (Math.round(level / step) % 4 === 0) yield
    }
  }
  function contour(line: Line, level: number) {
    const { points } = line, count = points.length / 2
    const setting: Setting = { face: 'figures', size: 10.5, ink: '#7a5230' }, text = String(level), need = widthOf(ctx, text, setting) + 7
    const reach = [0]
    for (let i = 1; i < count; i++)
      reach.push(reach[i - 1]! + Math.hypot(points[i * 2]! - points[i * 2 - 2]!, points[i * 2 + 1]! - points[i * 2 - 1]!) * scale)
    const total = reach.at(-1)!
    // The straightest free stretch long enough for the figure.
    let gap: { from: number; to: number; x: number; y: number; angle: number } | undefined, best = 1.045
    if (total > 150)
      for (let i = 0, j = 0; i < count; i += 3) {
        while (j < count && reach[j]! - reach[i]! < need) j++
        if (j >= count) break
        const ax = X(points[i * 2]!), ay = Y(points[i * 2 + 1]!), bx = X(points[j * 2]!), by = Y(points[j * 2 + 1]!)
        const bend = (reach[j]! - reach[i]!) / Math.max(1, Math.hypot(bx - ax, by - ay)) + 0.03 * wobble(level, i)
        if (bend >= best) continue
        const x = (ax + bx) / 2, y = (ay + by) / 2
        let angle = Math.atan2(by - ay, bx - ax)
        if (Math.abs(angle) > Math.PI / 2) angle += angle > 0 ? -Math.PI : Math.PI
        if (!room.free(turnedBoxes(x, y, need, 11, angle), 8)) continue
        best = bend
        gap = { from: i, to: j, x, y, angle }
      }
    ctx.strokeStyle = `rgba(112,74,42,${near ? 0.55 : 0.75})`
    ctx.lineWidth = 1.1
    if (!gap) {
      shape(line)
      ctx.stroke()
      return
    }
    room.claim(turnedBoxes(gap.x, gap.y, need + 90, 20, gap.angle))
    for (const box of turnedBoxes(gap.x, gap.y, need, 11, gap.angle)) clear.box(box)
    if (gap.from > 1) {
      shape({ points: points.subarray(0, gap.from * 2 + 2), closed: false })
      ctx.stroke()
    }
    if (count - gap.to > 2) {
      shape({ points: points.subarray(gap.to * 2), closed: false })
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(gap.x, gap.y)
    ctx.rotate(gap.angle)
    write(ctx, text, -(need - 7) / 2, 0.5, setting)
    ctx.restore()
  }
  yield

  // Crags: strokes down the steep faces, closer and heavier the steeper.
  // Fewer of them where the whole sheet is small.
  const face = pitch(scale, tiny ? 17 : 10), reachable = Math.max(face, grid.cell)
  const slope = (x: number, z: number) => {
    const d = reachable * 0.75
    return [(between(grid, x + d, z) - between(grid, x - d, z)) / (2 * d), (between(grid, x, z + d) - between(grid, x, z - d)) / (2 * d)] as const
  }
  if (!coarse && !plain) {
    ctx.lineCap = 'butt'
    const buckets = new Map<number, Path2D>()
    for (let j = Math.floor(z0 / face); j <= area.z1 / face; j++)
      for (let i = Math.floor(x0 / face); i <= area.x1 / face; i++) {
        const x = (i + 0.15 + 0.7 * wobble(i, j)) * face, z = (j + 0.15 + 0.7 * wobble(j, i + 9)) * face
        if (between(grid, x, z) < 0.4) continue
        const [gx, gz] = slope(x, z), steep = Math.hypot(gx, gz)
        if (steep < 0.86) continue
        const sx = X(x), sy = Y(z)
        if (clear.at(sx, sy)) continue
        const weight = Math.min(3, Math.floor((steep - 0.86) / 0.24)), length = (3 + 1.7 * weight + 5 * wobble(i * 3, j)) / steep
        let path = buckets.get(weight)
        if (!path) buckets.set(weight, (path = new Path2D()))
        path.moveTo(sx, sy)
        path.quadraticCurveTo(sx - gx * length * 0.5 + (wobble(j, i) - 0.5), sy - gz * length * 0.5, sx - gx * length, sy - gz * length)
      }
    for (const [weight, path] of buckets) {
      ctx.strokeStyle = `rgba(66,46,34,${0.3 + 0.12 * weight})`
      ctx.lineWidth = 0.7 + 0.2 * weight
      ctx.stroke(path)
    }
    ctx.lineCap = 'round'
  }
  yield

  // The shoreline itself, then lakes and streams.
  if (offshore) lines(trace(grid, 0), '#33464a', 1.5)
  for (const lake of country.lakes) {
    if (!within(area, lake.x, lake.z, lake.reach)) continue
    const rim = trace(grid, lake.level).filter(({ points }) => {
      for (let i = 0; i < points.length; i += 2) if (Math.hypot(points[i]! - lake.x, points[i + 1]! - lake.z) > lake.reach) return false
      return true
    })
    lines(rim, ink.water, 1.3)
  }
  for (const { points } of country.streams) {
    const at = points.map(([x, z, wide], i) => ({ x: X(x), y: Y(z), w: Math.max(1.1 + 1.9 * (i / points.length), wide * scale) }))
    // The sea reaches up into the bed at the mouth.
    while (at.length > 2 && between(grid, points[at.length - 2]![0], points[at.length - 2]![1]) < 0) at.pop()
    clear.line(at.map(({ x, y }) => [x, y] as const), at.at(-1)!.w / 2 + 2)
    for (const [extra, colour] of [[1.5, ink.water], [0, '#a5c6c1']] as const) {
      ctx.strokeStyle = colour
      for (let i = 1; i < at.length; i++) {
        const a = at[i - 1]!, b = at[i]!
        if (Math.max(a.x, b.x) < -20 || Math.min(a.x, b.x) > w + 20 || Math.max(a.y, b.y) < -20 || Math.min(a.y, b.y) > h + 20) continue
        ctx.lineWidth = (a.w + b.w) / 2 + extra - (extra ? 0 : Math.min(0.5, a.w * 0.2))
        ctx.lineCap = i === at.length - 1 ? 'butt' : 'round'
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
    ctx.lineCap = 'round'
    // The current, once the bed is wide enough to show it.
    if (at.at(-1)!.w > 9 && !coarse) {
      ctx.strokeStyle = 'rgba(63,106,114,.5)'
      ctx.lineWidth = 0.8
      for (const lane of [-0.24, 0.04, 0.27]) {
        ctx.setLineDash([9, 7 + 9 * Math.abs(lane)])
        ctx.beginPath()
        at.forEach((p, i) => {
          const q = at[Math.min(at.length - 1, i + 1)]!, o = at[Math.max(0, i - 1)]!, l = Math.hypot(q.x - o.x, q.y - o.y) || 1
          ctx.lineTo(p.x + (-(q.y - o.y) / l) * p.w * lane, p.y + ((q.x - o.x) / l) * p.w * lane)
        })
        ctx.stroke()
      }
      ctx.setLineDash([])
    }
  }
  yield

  // Tilled ground, ways and landings.
  for (const f of country.fields) {
    const fw = f.w * scale, fd = f.d * scale
    if (fw < 4 || !within(area, f.x, f.z, 20)) continue
    ctx.save()
    ctx.translate(X(f.x), Y(f.z))
    ctx.rotate(-(f.yaw ?? 0))
    ctx.fillStyle = '#d9bb6f'
    ctx.fillRect(-fw / 2, -fd / 2, fw, fd)
    ctx.beginPath()
    for (let u = -fw / 2 + 2; u < fw / 2; u += Math.max(2.6, 0.55 * scale)) {
      ctx.moveTo(u, -fd / 2)
      ctx.lineTo(u, fd / 2)
    }
    ctx.strokeStyle = 'rgba(128,90,40,.5)'
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.setLineDash([4, 2.4])
    ctx.strokeStyle = ink.soft
    ctx.lineWidth = 1
    ctx.strokeRect(-fw / 2, -fd / 2, fw, fd)
    ctx.restore()
    clear.box({ x: X(f.x) - fw / 2, y: Y(f.z) - fd / 2, w: fw, h: fd })
  }
  const follow = (points: readonly Point[]) => {
    ctx.beginPath()
    points.forEach(([x, z], i) => {
      const next = points[i + 1]
      if (!i) ctx.moveTo(X(x), Y(z))
      else if (next && scale < 1.6) ctx.quadraticCurveTo(X(x), Y(z), X((x + next[0]) / 2), Y((z + next[1]) / 2))
      else ctx.lineTo(X(x), Y(z))
    })
  }
  const breadth = ({ kind }: Way) => (kind === 'road' ? clamp(3.3 * scale, 3, 13) : kind === 'lane' ? clamp(1.8 * scale, 1.9, 9) : 1.4)
  for (const way of country.ways) clear.line(way.points.map(([x, z]) => [X(x), Y(z)] as const), breadth(way) / 2 + 3)
  for (const kind of bare ? [] : (['path', 'lane', 'road'] as const)) {
    const ways = country.ways.filter((way) => way.kind === kind && (kind !== 'path' || scale > 0.42 || way.points.length > 60))
    if (kind === 'path') {
      ctx.setLineDash([5, 4])
      ctx.strokeStyle = ink.road
      ctx.lineWidth = 1.4
      for (const way of ways) {
        follow(way.points)
        ctx.stroke()
      }
      ctx.setLineDash([])
      continue
    }
    // All edges first, so crossings stay open.
    for (const [extra, colour] of [[1.9, ink.road], [0, kind === 'road' ? '#f0d9a4' : '#e9cf98']] as const) {
      ctx.strokeStyle = colour
      for (const way of ways) {
        ctx.lineWidth = breadth(way) + extra
        follow(way.points)
        ctx.stroke()
      }
    }
  }
  for (const { from, to, width } of country.decks) {
    if (!within(area, from[0], from[1], 40)) continue
    const ax = X(from[0]), ay = Y(from[1]), bx = X(to[0]), by = Y(to[1]), long = Math.hypot(bx - ax, by - ay), wide = Math.max(2.4, width * scale)
    if (long < 3) continue
    ctx.save()
    ctx.translate(ax, ay)
    ctx.rotate(Math.atan2(by - ay, bx - ax))
    ctx.fillStyle = '#c69a68'
    ctx.fillRect(0, -wide / 2, long, wide)
    ctx.strokeStyle = ink.line
    ctx.lineWidth = 1
    ctx.strokeRect(0, -wide / 2, long, wide)
    if (wide > 5) {
      ctx.beginPath()
      for (let u = 3; u < long; u += 3.2) {
        ctx.moveTo(u, -wide / 2)
        ctx.lineTo(u, wide / 2)
      }
      ctx.globalAlpha = 0.45
      ctx.lineWidth = 0.7
      ctx.stroke()
    }
    ctx.restore()
    clear.line([[ax, ay], [bx, by]], wide / 2 + 2)
  }
  ctx.fillStyle = '#33565e'
  ctx.beginPath()
  for (const passage of bare ? [] : country.passages) {
    // Dots, left out where a name or a landing is in the way.
    let left = 0
    for (let i = 1; i < passage.length; i++) {
      const ax = X(passage[i - 1]![0]), ay = Y(passage[i - 1]![1]), bx = X(passage[i]![0]), by = Y(passage[i]![1]), long = Math.hypot(bx - ax, by - ay)
      if (Math.max(ax, bx) < 0 || Math.max(ay, by) < 0 || Math.min(ax, bx) > w || Math.min(ay, by) > h) continue
      let along = left
      for (; along < long; along += 6.5) {
        const x = ax + ((bx - ax) * along) / long, y = ay + ((by - ay) * along) / long
        if (x < -2 || y < -2 || x > w + 2 || y > h + 2 || clear.at(x, y)) continue
        ctx.moveTo(x + 1.15, y)
        ctx.arc(x, y, 1.15, 0, Math.PI * 2)
      }
      left = along - long
    }
  }
  ctx.fill()
  for (const passage of bare ? [] : country.passages) clear.line(passage.map(([x, z]) => [X(x), Y(z)] as const), 9)
  yield

  // Houses and trees from the far side to the near, so they overlap rightly.
  const standing: { y: number; draw: () => void }[] = []
  if (near)
    for (const r of country.roofs) {
      if (!within(area, r.x, r.z, 14)) continue
      const x = X(r.x), y = Y(r.z), rw = r.w * scale, rd = r.d * scale, span = Math.hypot(rw, rd) / 2
      clear.box({ x: x - span * 0.86, y: y - span * 0.86, w: span * 1.72, h: span * 1.72 })
      standing.push({ y: y + rd / 2, draw: () => roof(ctx, x, y, rw, rd, r.yaw, r.finish) })
    }
  if (!coarse) {
    const tree = (x: number, z: number, tall: number, broad: boolean, seed: number) => {
      const sx = X(x), sy = Y(z)
      if (clear.at(sx, sy) || clear.at(sx, sy - tall * 0.6)) return
      standing.push({ y: sy, draw: () => {
        const set = treeSet(tall, dpr), image = (broad ? set.birch : set.spruce)[Math.floor(wobble(seed, 5) * 5)]!
        ctx.drawImage(image, sx - set.w / 2 + set.high * 0.1, sy - set.h + set.high * 0.12, set.w, set.h)
      } })
    }
    if (scale >= 2.2) {
      let n = 0
      for (const t of country.trees({ x0: x0 - 4, z0, x1: area.x1 + 4, z1: area.z1 + 9 })) {
        tree(t.x, t.z, Math.round(clamp(t.size * scale * 0.42, 8, 30) / 2) * 2, t.broad, t.x * 3.1 + t.z)
        if (++n % 200 === 0) yield
      }
    } else {
      // Too many to count: marks where the wood stands, on a grid of their own.
      const every = pitch(scale, plain ? 24 : 15), tall = clamp(every * scale * 0.95, 8, 12)
      for (let j = Math.floor(z0 / every); j <= area.z1 / every + 1; j++)
        for (let i = Math.floor(x0 / every); i <= area.x1 / every; i++) {
          const x = (i + 0.5 * (j & 1) + 0.1 + 0.8 * wobble(i, j)) * every, z = (j + 0.1 + 0.8 * wobble(j + 5, i)) * every
          const y = between(grid, x, z)
          if (y < 0.5 || inLake(country, x, z, y)) continue
          const kind = country.cover(x, z, y)
          if (kind !== cover.spruce && kind !== cover.birch) continue
          const [gx, gz] = slope(x, z)
          if (Math.hypot(gx, gz) > 0.95 || y > country.treeline) continue
          tree(x, z, Math.round(tall), kind === cover.birch, i * 7 + j * 13)
        }
    }
    // Wet ground: short level strokes with a tuft over them.
    const every = pitch(scale, 34)
    ctx.strokeStyle = 'rgba(58,104,108,.72)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    for (let j = Math.floor(z0 / every); j <= area.z1 / every; j++)
      for (let i = Math.floor(x0 / every); i <= area.x1 / every; i++) {
        const x = (i + 0.5 * (j & 1) + 0.2 + 0.6 * wobble(i + 2, j)) * every, z = (j + 0.2 + 0.6 * wobble(j, i + 7)) * every, y = between(grid, x, z)
        if (y < 0.4 || inLake(country, x, z, y) || country.cover(x, z, y) !== cover.marsh) continue
        const sx = X(x), sy = Y(z)
        if (clear.at(sx - 6, sy) || clear.at(sx + 6, sy)) continue
        ctx.moveTo(sx - 6, sy)
        ctx.lineTo(sx + 6, sy)
        ctx.moveTo(sx - 3, sy + 2.6)
        ctx.lineTo(sx + 7, sy + 2.6)
        for (const [dx, lean] of [[-2, -1.6], [0, 0], [2, 1.6]] as const) {
          ctx.moveTo(sx + dx, sy - 0.6)
          ctx.lineTo(sx + dx + lean, sy - 4.6)
        }
      }
    ctx.stroke()
  }
  yield
  standing.sort((a, b) => a.y - b.y)
  for (let i = 0; i < standing.length; i++) {
    standing[i]!.draw()
    if (i % 600 === 599) yield
  }

  // Depths in fathoms where there is water to write on.
  if (offshore && !coarse && scale > 0.35) {
    const every = pitch(scale, 150)
    for (let j = Math.floor(z0 / every); j <= area.z1 / every; j++)
      for (let i = Math.floor(x0 / every); i <= area.x1 / every; i++) {
        const x = (i + 0.2 + 0.6 * wobble(i, j + 3)) * every, z = (j + 0.2 + 0.6 * wobble(j + 3, i)) * every, y = between(grid, x, z)
        if (y > -0.9 || between(offshore, x, z) * scale < 20) continue
        const fathoms = Math.max(1, Math.round(-y / 0.94) / 2), text = (Math.floor(fathoms) || '') + (fathoms % 1 ? '½' : ''), sx = X(x), sy = Y(z)
        const box = [{ x: sx - 8, y: sy - 7, w: 16, h: 14 }]
        if (!room.free(box, 8) || clear.at(sx, sy)) continue
        room.claim(box)
        writing.push({ boxes: box, write: (ctx) => write(ctx, text, sx - 5, sy, { face: 'figures', size: 11, ink: 'rgba(52,92,100,.72)' }) })
      }
  }

  sheet.names = writing
  yield

  // The paper shows through it all.
  ctx.globalAlpha = 0.9
  ctx.fillStyle = ctx.createPattern(paper(), 'repeat')!
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 1
  return sheet
}
