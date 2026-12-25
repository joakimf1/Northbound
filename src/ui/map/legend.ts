// The key to the map: every sign on the sheet drawn once, small, with what it
// stands for. The drawing is the sheet's own, so the two cannot differ.
import type { SignKind } from './country.ts'
import { widthOf, write } from './lettering.ts'
import { marker, personDot, roadMark, target, you } from './marks.ts'
import { ink, sign, treeSet } from './symbols.ts'

const W = 46
const H = 26
type Draw = (ctx: CanvasRenderingContext2D, dpr: number) => void

const wave = (ctx: CanvasRenderingContext2D, y: number, colour: string, width: number, dash: number[] = []) => {
  ctx.beginPath()
  ctx.moveTo(3, y + 3)
  ctx.bezierCurveTo(14, y - 5, 28, y + 8, 43, y - 2)
  ctx.setLineDash(dash)
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.stroke()
  ctx.setLineDash([])
}
const wood = (kind: 'spruce' | 'birch'): Draw => (ctx, dpr) => {
  const set = treeSet(15, dpr)
  for (const [i, x, y] of [[0, 13, 20], [1, 32, 20], [2, 23, 23]] as const)
    ctx.drawImage(set[kind][i]!, x - set.w / 2 + set.high * 0.1, y - set.h + set.high * 0.12, set.w, set.h)
}
const symbol = (kind: SignKind, r = 7): Draw => (ctx) => sign(ctx, kind, W / 2, H / 2 + 1, r)

export const key: readonly (readonly [label: string, draw: Draw])[] = [
  ['You, facing this way', (ctx) => you(ctx, W / 2, H / 2 + 1, -0.6, 9)],
  ['Your marker', (ctx) => {
    ctx.translate(W / 2, H / 2)
    ctx.scale(0.85, 0.85)
    marker(ctx, 0, 0, 1)
  }],
  ['Someone you know, or have heard of', (ctx) => {
    personDot(ctx, 15, H / 2, true)
    personDot(ctx, 31, H / 2, false)
  }],
  ['Your next step', (ctx) => target(ctx, W / 2, H / 2, 9.5)],
  ['Top, with its height in metres', (ctx) => {
    ctx.beginPath()
    ctx.moveTo(11, 8)
    ctx.lineTo(15.5, 16.5)
    ctx.lineTo(6.5, 16.5)
    ctx.closePath()
    ctx.fillStyle = ink.line
    ctx.fill()
    write(ctx, '198', 20, 13.5, { face: 'figures', size: 12, ink: ink.soft })
  }],
  ['Contour lines; every fifth has its height', (ctx) => {
    wave(ctx, 4, 'rgba(120,84,50,.6)', 0.9)
    wave(ctx, 20, 'rgba(120,84,50,.6)', 0.9)
    wave(ctx, 12, '#70502f', 1.4)
    ctx.clearRect(16, 6, 15, 13)
    write(ctx, '50', 17.5, 13, { face: 'figures', size: 10.5, ink: '#7a5230' })
  }],
  ['Crags and steep ground', (ctx) => {
    ctx.strokeStyle = 'rgba(66,46,34,.75)'
    ctx.lineWidth = 1.1
    ctx.beginPath()
    for (let i = 0; i < 9; i++) {
      const x = 5 + i * 4.4, y = 6 + 3 * Math.sin(i * 0.9)
      ctx.moveTo(x, y)
      ctx.lineTo(x + 1.4, y + 6 + (i % 3))
      if (i % 2) {
        ctx.moveTo(x + 1.8, y + 9)
        ctx.lineTo(x + 3, y + 14)
      }
    }
    ctx.stroke()
  }],
  ['Spruce wood', wood('spruce')],
  ['Birch wood', wood('birch')],
  ['Marsh', (ctx) => {
    ctx.strokeStyle = 'rgba(58,104,108,.9)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const [x, y] of [[13, 11], [31, 19]] as const) {
      ctx.moveTo(x - 7, y)
      ctx.lineTo(x + 7, y)
      ctx.moveTo(x - 4, y + 2.6)
      ctx.lineTo(x + 8, y + 2.6)
      for (const lean of [-1.8, 0, 1.8]) {
        ctx.moveTo(x + lean, y - 0.6)
        ctx.lineTo(x + lean * 2, y - 5)
      }
    }
    ctx.stroke()
  }],
  ['Stream and waterfall', (ctx) => {
    wave(ctx, 13, ink.water, 5)
    wave(ctx, 13, '#a5c6c1', 3.2)
    ctx.translate(W / 2, H / 2 + 1)
    ctx.rotate(Math.PI / 2 + 0.35)
    sign(ctx, 'falls', 0, 0, 6)
  }],
  ['Road', (ctx) => {
    wave(ctx, 13, ink.road, 5.4)
    wave(ctx, 13, '#f0d9a4', 3.4)
  }],
  ['Path', (ctx) => wave(ctx, 13, ink.road, 1.5, [5, 4])],
  ['Passage by boat', (ctx) => {
    ctx.lineCap = 'round'
    wave(ctx, 13, '#33565e', 2.3, [0.1, 6.4])
  }],
  ['Depth in fathoms', (ctx) => {
    const setting = { face: 'figures', size: 12, ink: '#34606a' } as const
    write(ctx, '4½', (W - widthOf(ctx, '4½', setting)) / 2, H / 2, setting)
  }],
  ['Shelter by the road', symbol('camp')],
  ['Kiln, or a mine', (ctx) => {
    sign(ctx, 'kiln', 14, H / 2 + 1, 6.5)
    sign(ctx, 'mine', 33, H / 2 + 1, 6.5)
  }],
  ['Standing stone', symbol('stone')],
  ['Freight cart', (ctx) => roadMark(ctx, 'wagon', W / 2, H / 2, 9)],
  ['Road watch', (ctx) => roadMark(ctx, 'watch', W / 2, H / 2, 9)],
]

/** The folded list; drawn the first time it is opened. */
export function legend() {
  const root = document.createElement('details')
  root.className = 'map-key'
  const summary = document.createElement('summary')
  summary.textContent = 'Key to the map'
  const list = document.createElement('ul'), help = document.createElement('p')
  help.textContent = 'Drag to move, scroll or pinch to zoom: more names show the closer you come. Tap to set a marker, tap it again to take it away.'
  root.append(summary, help, list)
  root.addEventListener('toggle', () => {
    if (!root.open || list.childElementCount) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    for (const [label, draw] of key) {
      const row = document.createElement('li'), canvas = document.createElement('canvas')
      canvas.width = W * dpr
      canvas.height = H * dpr
      const ctx = canvas.getContext('2d')!
      ctx.scale(dpr, dpr)
      ctx.lineJoin = 'round'
      draw(ctx, dpr)
      row.append(canvas, label)
      list.append(row)
    }
  })
  return root
}
