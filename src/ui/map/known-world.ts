// The chart of the known world, drawn by hand rather than from the ground:
// hills in ranks, woods and rivers as signs, rhumb lines over the sea and the
// beasts sailors swear to. The map panel shows it, and the crossing to
// Westreach (ui/voyage.ts) sails over it.
import type { CountryId, Point } from './country.ts'
import { distanceFrom, plan, soften, trace, type Area, type Grid } from './field.ts'
import { compass } from './frame.ts'
import { coasts, day, extent, fossavik, labels, northward, palms, ranges, ravnhavn, rivers, southward, strange, towns, westward, woods, type Coast } from './lands.ts'
import { Room, turnedBoxes, widthOf, write, type Setting } from './lettering.ts'
import { knarr, mountain, palm, plate, serpent, smoke, whale, wobble } from './ornaments.ts'
import type { Source } from './painter.ts'
import { paper } from './relief.ts'
import type { Finish, Sheet, View } from './sheet.ts'
import { ink, sign, treeSet } from './symbols.ts'

/** Breaks the straight shore between two corners up, always the same way. */
function shore(a: Point, b: Point, broken: number, out: Point[]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz)
  if (long < 2.4) return void out.push(b)
  const off = (wobble(a[0] * 0.37 + b[0], a[1] * 0.53 + b[1]) - 0.5) * (0.2 + 0.3 * broken), along = 0.5 + (wobble(b[1], a[0]) - 0.5) * 0.24
  const mid: Point = [a[0] + dx * along - dz * off, a[1] + dz * along + dx * off]
  shore(a, mid, broken, out)
  shore(mid, b, broken, out)
}
function inside(points: readonly Point[], x: number, z: number) {
  let hit = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i]!, [bx, bz] = points[j]!
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit
  }
  return hit
}

let drawn: { coast: Coast; points: Point[] }[] | undefined
/** Every coast with its bays, and the skerries off the fjords. Made once. */
function shores() {
  if (drawn) return drawn
  drawn = coasts.map((coast) => {
    const points: Point[] = []
    coast.points.forEach((p, i) => shore(p, coast.points[(i + 1) % coast.points.length]!, coast.broken, points))
    return { coast, points }
  })
  const main = drawn[0]!, skerries: typeof drawn = []
  main.points.forEach(([x, z], i) => {
    if (x > 796 || z > 560 || x < 758 || wobble(i, 3) > 0.22) return
    const r = 0.8 + 1.8 * wobble(i, 5), cx = x - 4 - 9 * wobble(i, 7), cz = z + 5 * (wobble(i, 9) - 0.5)
    if (inside(main.points, cx, cz)) return
    skerries.push({ coast: { ...main.coast, id: 'skerry-' + i }, points: Array.from({ length: 7 }, (_, k): Point => {
      const a = (k / 7) * Math.PI * 2, d = r * (0.6 + 0.7 * wobble(i, k + 11))
      return [cx + Math.cos(a) * d * 0.8, cz + Math.sin(a) * d]
    }) })
  })
  return (drawn = [...drawn, ...skerries])
}

const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i]! - v) * t)
const open = [181, 200, 188], near = [96, 139, 143], land = [231, 216, 172]
/** The wash along the shores of each realm; the lands run into each other. */
const washes: readonly (readonly [x: number, z: number, tint: readonly number[]])[] = [
  [870, 330, [150, 172, 112]], [930, 120, [168, 182, 142]], [1330, 330, [204, 178, 104]], [1180, 560, [204, 178, 104]],
  [920, 750, [206, 152, 118]], [1300, 760, [198, 166, 100]], [480, 295, [122, 160, 146]], [1070, 990, [212, 154, 86]], [40, 430, [196, 186, 146]],
]

export function* drawWorld(view: View, w: number, h: number, dpr: number, finish: Finish = 'full'): Generator<void, Sheet> {
  const { scale } = view, coarse = finish !== 'full', bare = finish === 'ground'
  const x0 = view.x - w / 2 / scale, z0 = view.z - h / 2 / scale
  const area: Area = { x0, z0, x1: x0 + w / scale, z1: z0 + h / scale }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const ctx = canvas.getContext('2d')!
  const pixels = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const units = () => ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -x0 * scale * dpr, -z0 * scale * dpr)
  const X = (x: number) => (x - x0) * scale, Y = (z: number) => (z - z0) * scale
  const room = new Room(w, h)
  const seen = (x: number, z: number, pad: number) => x > x0 - pad && x < area.x1 + pad && z > z0 - pad && z < area.z1 + pad
  const all = shores()
  const path = new Path2D(), firm = new Path2D()
  for (const { coast, points } of all)
    for (const p of coast.doubtful ? [path] : [path, firm]) {
      points.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)))
      p.closePath()
    }

  // Land and water on a grid, for the distances to the shore either way.
  const grid = plan(area, (coarse ? 6 : 3) / scale)
  {
    const mask = document.createElement('canvas')
    mask.width = grid.cols
    mask.height = grid.rows
    const m = mask.getContext('2d', { willReadFrequently: true })!
    m.setTransform(1 / grid.cell, 0, 0, 1 / grid.cell, 0.5 - grid.i0, 0.5 - grid.j0)
    m.fill(path)
    const { data } = m.getImageData(0, 0, grid.cols, grid.rows)
    for (let k = 0; k < grid.y.length; k++) grid.y[k] = data[k * 4 + 3]! / 255 - 0.5
  }
  yield
  const offshore = soften(distanceFrom(grid, 0), 1)
  const inland = distanceFrom({ ...grid, y: grid.y.map((v) => -v) }, 0)
  yield
  const image = new ImageData(grid.cols, grid.rows)
  for (let j = 0, k = 0; j < grid.rows; j++) {
    for (let i = 0; i < grid.cols; i++, k++) {
      const x = (grid.i0 + i) * grid.cell, z = (grid.j0 + j) * grid.cell
      let colour: number[]
      if (grid.y[k]! < 0) {
        const out = offshore.y[k]! * scale
        colour = mix(open, near, Math.exp(-out / 11) * 0.6 + Math.exp(-out / 46) * 0.3)
      } else {
        let sum = 0, tint = [0, 0, 0]
        for (const [cx, cz, t] of washes) {
          const weight = 1 / ((x - cx) ** 2 + (z - cz) ** 2 + 400) ** 1.5
          sum += weight
          tint = tint.map((v, n) => v + t[n]! * weight)
        }
        const from = inland.y[k]! * scale
        colour = mix(land, tint.map((v) => v / sum), Math.exp(-from / 15) * 0.8 + Math.exp(-from / 90) * 0.24)
      }
      image.data.set([colour[0]!, colour[1]!, colour[2]!, 255], k * 4)
    }
    if (j % 24 === 23) yield
  }
  const colours = document.createElement('canvas')
  colours.width = grid.cols
  colours.height = grid.rows
  colours.getContext('2d')!.putImageData(image, 0, 0)
  pixels()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(colours, X((grid.i0 - 0.5) * grid.cell), Y((grid.j0 - 0.5) * grid.cell), grid.cols * grid.cell * scale, grid.rows * grid.cell * scale)
  ctx.lineJoin = ctx.lineCap = 'round'
  yield

  // The winds' lines from the rose and its sisters, over the water only.
  const heart: Point = [318, 724]
  ctx.save()
  units()
  const water = new Path2D(path)
  water.rect(x0 - 50, z0 - 50, w / scale + 100, h / scale + 100)
  ctx.clip(water, 'evenodd')
  for (const [cx, cz, count, alpha] of [[...heart, 32, 0.3], [690, 230, 16, 0.2], [230, 200, 16, 0.18], [1150, 900, 16, 0.16]] as const) {
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      ctx.moveTo(cx, cz)
      ctx.lineTo(cx + Math.cos(a) * 1900, cz + Math.sin(a) * 1900)
    }
    ctx.strokeStyle = `rgba(98,72,46,${alpha})`
    ctx.lineWidth = 0.6 / scale
    ctx.stroke()
  }
  ctx.restore()
  if (!coarse)
    for (const [out, alpha] of [[2.6, 0.6], [6, 0.44], [10.4, 0.3], [16, 0.18]] as const) {
      ctx.beginPath()
      for (const { points, closed } of trace(offshore, out / scale)) {
        for (let i = 0; i < points.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](X(points[i]!), Y(points[i + 1]!))
        if (closed) ctx.closePath()
      }
      ctx.strokeStyle = `rgba(52,90,98,${alpha})`
      ctx.lineWidth = 0.8
      ctx.stroke()
    }
  yield
  units()
  ctx.strokeStyle = '#33423f'
  ctx.lineWidth = 1.35 / scale
  ctx.stroke(firm)
  ctx.setLineDash([5 / scale, 4 / scale])
  for (const { coast, points } of all)
    if (coast.doubtful) {
      ctx.beginPath()
      for (const [x, z] of points) ctx.lineTo(x, z)
      ctx.stroke()
    }
  ctx.setLineDash([])

  // Names first find their places, so that nothing is drawn under them.
  const writing: (() => void)[] = []
  const size = (px: number) => px * Math.max(0.58, Math.min(1.9, (scale / 0.74) ** 0.8))
  for (const { text, x, z, size: high, kind, angle = 0, spread = 0.04, from = 0 } of bare ? [] : labels) {
    if (scale < from || (kind === 'small' && scale < 0.5)) continue
    const setting: Setting = kind === 'realm'
      ? { face: 'capitals', size: size(high), spread, ink: 'rgba(66,42,26,.9)', halo: 'rgba(240,228,192,.72)', haloWidth: 4 }
      : { face: 'italic', size: size(high), spread, ink: kind === 'sea' ? 'rgba(44,80,90,.85)' : 'rgba(80,60,44,.85)' }
    const long = widthOf(ctx, text, setting)
    room.claim(turnedBoxes(X(x), Y(z), long, setting.size * 0.9, angle))
    writing.push(() => {
      ctx.save()
      ctx.translate(X(x), Y(z))
      ctx.rotate(angle)
      write(ctx, text, -long / 2, 0, setting)
      ctx.restore()
    })
  }
  for (const t of bare ? [] : towns) {
    const setting: Setting = { face: 'roman', size: size(t.size), ink: '#33201a', halo: 'rgba(244,233,204,.9)', haloWidth: 4 }
    const long = widthOf(ctx, t.name, setting), r = 8 * Math.max(0.8, Math.min(1.5, scale / 0.7)), x = X(t.x), y = Y(t.z)
    const left = t.side === 'right' ? x + r * 1.3 : t.side === 'left' ? x - r * 1.3 - long : x - long / 2
    const middle = t.side === 'above' ? y - r * 1.7 : t.side === 'below' ? y + r * 1.7 : y
    room.claim([{ x: left, y: middle - setting.size / 2, w: long, h: setting.size }, { x: x - r, y: y - r, w: r * 2, h: r * 2 }])
    writing.push(() => {
      sign(ctx, 'town', x, y, r)
      write(ctx, t.name, left, middle, setting)
    })
  }
  const free = (x: number, z: number, wide: number, high: number) => {
    const box = { x: X(x) - (wide * scale) / 2, y: Y(z) - high * scale, w: wide * scale, h: high * scale }
    return !room.taken.some((t) => box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h)
  }
  const isLand = (x: number, z: number) => {
    const i = Math.round(x / grid.cell) - grid.i0, j = Math.round(z / grid.cell) - grid.j0
    return i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && grid.y[j * grid.cols + i]! > 0
  }
  yield

  // Rivers under the hills they rise in.
  units()
  for (const river of rivers)
    for (const [extra, colour] of [[1.1, ink.water], [0, '#9fc0bb']] as const) {
      ctx.strokeStyle = colour
      for (let i = 1; i < river.length; i++) {
        const [ax, az] = river[i - 1]!, [bx, bz] = river[i]!, bend = (wobble(i, ax) - 0.5) * 12
        ctx.lineWidth = 0.7 + (1.7 * i) / river.length + extra
        ctx.beginPath()
        ctx.moveTo(ax, az)
        ctx.bezierCurveTo(ax + (bx - ax) * 0.3 - bend, az + (bz - az) * 0.3 + bend, ax + (bx - ax) * 0.7 + bend * 0.7, az + (bz - az) * 0.7 - bend * 0.7, bx, bz)
        ctx.stroke()
      }
    }
  const standing: { z: number; draw: () => void }[] = []
  if (!coarse) {
    ranges.forEach(({ line, every, high, spread, snow }, n) => {
      let left = 0
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1]!, [bx, bz] = line[i]!, long = Math.hypot(bx - ax, bz - az)
        for (; left < long; left += every * 0.62) {
          const t = left / long, k = n * 41 + i * 13 + left, off = (wobble(k, 1) - 0.5) * 2 * spread
          const x = ax + (bx - ax) * t - ((bz - az) / long) * off, z = az + (bz - az) * t + ((bx - ax) / long) * off
          const tall = high * (1.12 - 0.62 * Math.abs(off) / spread) * (0.8 + 0.4 * wobble(k, 2)), wide = tall * (1.15 + 0.4 * wobble(k, 3))
          if (!seen(x, z, 40) || !isLand(x - wide * 0.4, z) || !isLand(x + wide * 0.4, z) || !isLand(x, z) || !free(x, z, wide * 0.8, tall)) continue
          standing.push({ z, draw: () => mountain(ctx, x, z, wide, tall, k, snow * (0.75 + 0.5 * wobble(k, 4)) * (tall / high > 0.8 ? 1 : 0.5)) })
        }
        left -= long
      }
    })
    // The one that smokes, and the ice beside it.
    standing.push({ z: 302, draw: () => {
      smoke(ctx, 449, 265, 1.15)
      mountain(ctx, 448, 302, 52, 37, 77, 0.55)
    } })
    const tall = 9.5
    woods.forEach(([cx, cz, rx, rz, broad], n) => {
      for (let j = -rz; j <= rz; j += 6.2)
        for (let i = -rx; i <= rx; i += 6.8) {
          const k = n * 71 + i * 3.7 + j * 1.3, x = cx + i + (wobble(k, 1) - 0.5) * 6 + ((j / 6.2) & 1) * 3.4, z = cz + j + (wobble(k, 2) - 0.5) * 5
          if ((i / rx) ** 2 + (j / rz) ** 2 > 0.75 + 0.35 * wobble(k, 3) || wobble(k, 5) < 0.16) continue
          if (!seen(x, z, 12) || !isLand(x, z) || !isLand(x - 4, z) || !isLand(x + 4, z) || !free(x, z + 1, 7, tall)) continue
          standing.push({ z, draw: () => {
            const set = treeSet(Math.round(tall * scale), dpr), sprite = (broad ? set.birch : set.spruce)[Math.floor(wobble(k, 6) * 5)]!
            ctx.drawImage(sprite, x - (set.w / 2 - set.high * 0.1) / scale, z - (set.h - set.high * 0.12) / scale, set.w / scale, set.h / scale)
          } })
        }
    })
    palms.forEach(([cx, cz, rx, rz], n) => {
      for (let i = 0; i < rx / 2.4; i++) {
        const x = cx + (wobble(n, i) - 0.5) * 2 * rx, z = cz + (wobble(i, n + 4) - 0.5) * 2 * rz
        if (seen(x, z, 12) && isLand(x, z) && free(x, z, 9, 11)) standing.push({ z, draw: () => palm(ctx, x, z, 10, i + n * 9) })
      }
    })
    strange.forEach(([x, z], i) => {
      if (seen(x, z, 12) && free(x, z, 8, 6)) standing.push({ z: z + 1, draw: () => {
        ctx.fillStyle = i > 6 ? '#ead9ae' : '#a4523a'
        ctx.strokeStyle = ink.line
        ctx.lineWidth = 0.8
        for (const [dx, dz, s] of [[-3.4, 0.4, 3], [2.6, 0.8, 3.2], [-0.6, -1.4, 4.4]] as const) {
          ctx.beginPath()
          ctx.moveTo(x + dx - s * 0.55, z + dz)
          ctx.lineTo(x + dx - s * 0.55, z + dz - s * 0.6)
          if (i > 6) ctx.arc(x + dx, z + dz - s * 0.6, s * 0.55, Math.PI, 0)
          else ctx.lineTo(x + dx, z + dz - s * 1.3)
          ctx.lineTo(x + dx + s * 0.55, z + dz - s * 0.6)
          ctx.lineTo(x + dx + s * 0.55, z + dz)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
        }
      } })
    })
  }
  standing.sort((a, b) => a.z - b.z)
  for (let i = 0; i < standing.length; i++) {
    standing[i]!.draw()
    if (i % 60 === 59) yield
  }
  yield

  // The sea and its people.
  pixels()
  const road = (points: readonly Point[], colour: string, wide: number) => {
    ctx.beginPath()
    points.forEach(([x, z], i) => {
      const next = points[i + 1]
      if (!i) ctx.moveTo(X(x), Y(z))
      else if (next) ctx.quadraticCurveTo(X(x), Y(z), X((x + next[0]) / 2), Y((z + next[1]) / 2))
      else ctx.lineTo(X(x), Y(z))
    })
    ctx.setLineDash([0.1, 6.5])
    ctx.strokeStyle = colour
    ctx.lineWidth = wide
    ctx.stroke()
    ctx.setLineDash([])
  }
  road(southward, 'rgba(51,86,94,.75)', 2)
  road(northward, 'rgba(51,86,94,.75)', 2)
  road(westward, '#8f3524', 2.6)
  units()
  if (!coarse) {
    ctx.strokeStyle = 'rgba(58,98,106,.4)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    for (let j = Math.floor(z0 / 46); j <= area.z1 / 46; j++)
      for (let i = Math.floor(x0 / 58); i <= area.x1 / 58; i++) {
        const x = (i + 0.2 + 0.6 * wobble(i, j)) * 58, z = (j + 0.2 + 0.6 * wobble(j, i)) * 46
        if (isLand(x, z) || isLand(x - 12, z) || isLand(x + 14, z) || isLand(x, z + 9) || !free(x, z + 3, 22, 8)) continue
        ctx.moveTo(x - 9, z)
        ctx.quadraticCurveTo(x - 4.5, z - 4, x, z)
        ctx.quadraticCurveTo(x + 4.5, z + 4, x + 9, z)
      }
    ctx.stroke()
    serpent(ctx, 236, 392, 11)
    whale(ctx, 690, 178, 11)
    knarr(ctx, 652, 452, 13)
    knarr(ctx, 1048, 560, 5.5, true)
    // Drift ice along the top of the world.
    for (let i = 0; i < 46; i++) {
      const x = 200 + i * 15.5 + 8 * wobble(i, 1), z = 6 + 26 * wobble(i, 2) ** 1.6, r = 3 + 6 * wobble(i, 3)
      if (isLand(x, z) || !free(x, z + 6, 14, 12)) continue
      ctx.beginPath()
      for (let k = 0; k < 6; k++) ctx.lineTo(x + Math.cos((k / 6) * 6.28) * r * (0.8 + 0.4 * wobble(i, k + 5)), z + Math.sin((k / 6) * 6.28) * r * 0.45 * (0.8 + 0.4 * wobble(i, k + 9)))
      ctx.closePath()
      ctx.fillStyle = '#f3f5ee'
      ctx.fill()
      ctx.strokeStyle = 'rgba(60,92,100,.75)'
      ctx.lineWidth = 0.7
      ctx.stroke()
    }
  }
  if (!bare) {
    pixels()
    compass(ctx, X(heart[0]), Y(heart[1]), 48 * scale)
    units()
    plate(ctx, heart[0], 880, 340, 84)
  }
  pixels()
  for (const put of writing) put()
  const line = (text: string, z: number, setting: Setting) => write(ctx, text, X(heart[0]) - widthOf(ctx, text, setting) / 2, Y(z), setting)
  if (!bare) {
    line('The Known World', 869, { face: 'capitals', size: 29 * scale, spread: 0.06, ink: '#3a2417' })
    line('as the shipmasters of Ravnhavn tell it', 896, { face: 'italic', size: 14.5 * scale, ink: ink.soft })
  }
  yield
  ctx.globalAlpha = 0.95
  ctx.fillStyle = ctx.createPattern(paper(), 'repeat')!
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 1
  return { ...area, canvas, scale, w, h, dpr, ground: grid as Grid, names: [], coarse }
}

export const worldSource: Source = {
  id: 'world',
  bounds: extent,
  paint: (view, w, h, dpr, _last, finish) => drawWorld(view, w, h, dpr, finish),
}

/** The country one points at on the chart. */
export function countryAt(x: number, z: number): CountryId | undefined {
  if (Math.hypot(x - 478, z - 290) < 120) return 'westreach'
  if (Math.hypot(x - ravnhavn[0], z - ravnhavn[1]) < 70) return 'hrafnfjord'
  return undefined
}
/** Where a country lies on the chart. */
export const seat: Record<CountryId, Point> = { hrafnfjord: ravnhavn, westreach: fossavik }
/** The bar scale tells days under sail. */
export const daysOfSail = (units: number) => {
  const days = units / day
  return days === 1 ? '1 day’s sail' : `${days} days’ sail`
}
