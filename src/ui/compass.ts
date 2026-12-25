// A hairline compass at the top of the view: the quarters, a mark in the
// middle for where you look and a diamond for each thing you are heading for
// (your own map markers, the delivery, your smallholding). The one nearest
// the middle gets its name and distance in the line underneath.
import { hud, line } from './hud.ts'
import {
  bearingTo,
  cardinal,
  distanceLabel,
  stripPosition,
  wrap,
  type Spot,
} from './navigation.ts'

export interface Target extends Spot {
  kind: 'marker' | 'quest' | 'home'
  /** Empty when the goal line already says what it is (objective.ts). */
  label: string
}

const colours = { marker: '#f0c667', quest: '#ef8a6a', home: '#a5d18d' }
const halfView = (70 * Math.PI) / 180
const width = 266
const height = 20
const middle = 11

export function createCompass() {
  const root = document.createElement('div')
  root.id = 'compass'
  root.hidden = true
  root.setAttribute('aria-hidden', 'true')
  const canvas = document.createElement('canvas')
  const ratio = Math.min(3, Math.max(2, window.devicePixelRatio || 1))
  canvas.width = width * ratio
  canvas.height = height * ratio
  root.append(canvas)
  hud('top').append(root)
  const name = line('heading', 'top')
  const ctx = canvas.getContext('2d')!
  ctx.scale(ratio, ratio)
  let last = ''

  function draw(heading: number, from: Spot, targets: readonly Target[]) {
    ctx.clearRect(0, 0, width, height)
    const at = (position: number) => width / 2 + position * (width / 2 - 8)
    // Fades out toward both ends instead of ending in a frame.
    const fade = (position: number) => Math.min(1, (1 - Math.abs(position)) * 2.6)
    ctx.shadowColor = 'rgba(10, 18, 22, 0.9)'
    ctx.shadowBlur = 3 * ratio
    ctx.shadowOffsetY = ratio * 0.5
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineCap = 'round'
    const first = Math.floor(((heading - halfView) * 180) / Math.PI / 15) * 15
    for (let degrees = first; degrees <= first + 165; degrees += 15) {
      const position = stripPosition((degrees * Math.PI) / 180, heading, halfView)
      if (position === undefined) continue
      const x = at(position)
      const point = cardinal((degrees * Math.PI) / 180)
      const quarter = (((degrees % 90) + 90) % 90) === 0
      ctx.globalAlpha = fade(position) * (quarter ? 0.95 : 0.5)
      ctx.fillStyle = ctx.strokeStyle = '#fbf3e2'
      if (quarter) {
        ctx.font = '600 11.5px system-ui, sans-serif'
        ctx.fillText(point, x, middle)
      } else {
        const long = (((degrees % 45) + 45) % 45) === 0
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, middle - (long ? 3 : 1.6))
        ctx.lineTo(x, middle + (long ? 3 : 1.6))
        ctx.stroke()
      }
    }
    // Targets, and the name of the one nearest the middle.
    let named: { target: Target; position: number } | undefined
    for (const target of targets) {
      const position = stripPosition(bearingTo(from, target), heading, halfView)
      if (position === undefined) continue
      const x = at(position)
      ctx.globalAlpha = Math.max(0.35, fade(position))
      ctx.fillStyle = colours[target.kind]
      ctx.beginPath()
      ctx.moveTo(x, middle - 5)
      ctx.lineTo(x + 4.2, middle)
      ctx.lineTo(x, middle + 5)
      ctx.lineTo(x - 4.2, middle)
      ctx.closePath()
      ctx.fill()
      if (!named || Math.abs(position) < Math.abs(named.position)) named = { target, position }
    }
    // Where you are looking.
    ctx.globalAlpha = 0.9
    ctx.fillStyle = '#fbf3e2'
    ctx.beginPath()
    ctx.moveTo(width / 2 - 2.8, 0.5)
    ctx.lineTo(width / 2 + 2.8, 0.5)
    ctx.lineTo(width / 2, 4)
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
    const { target, position } = named ?? {}
    name.show(
      target?.label && Math.abs(position!) < 0.35
        ? `${target.label} · ${distanceLabel(Math.hypot(target.x - from.x, target.z - from.z))}`
        : '',
    )
  }

  return {
    /** Redraws when something visible changed. `heading` is a compass heading. */
    update(heading: number, from: Spot, targets: readonly Target[], visible = true) {
      root.hidden = !visible
      if (!visible) {
        last = ''
        return name.show()
      }
      const key = [
        Math.round(wrap(heading) * 300),
        Math.round(from.x * 2),
        Math.round(from.z * 2),
        ...targets.map((t) => `${t.kind}${t.label}${t.x},${t.z}`),
      ].join('|')
      if (key === last) return
      last = key
      draw(heading, from, targets)
    },
  }
}
