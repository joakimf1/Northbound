// A compass strip at the top of the view: the heading, the points of the
// compass, and a diamond for each thing you are heading for (your own map
// markers, the delivery, your smallholding). The nearest one in view gets its
// name and distance underneath.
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
  label: string
}

const colours = { marker: '#e8b84c', quest: '#d2674a', home: '#86b56f' }
const halfView = (70 * Math.PI) / 180
const width = 360
const strip = 28
const height = 46

export function createCompass() {
  const root = document.createElement('div')
  root.id = 'compass'
  root.hidden = true
  root.setAttribute('aria-hidden', 'true')
  const canvas = document.createElement('canvas')
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = width * ratio
  canvas.height = height * ratio
  root.append(canvas)
  document.body.append(root)
  const ctx = canvas.getContext('2d')!
  ctx.scale(ratio, ratio)
  let last = ''

  function draw(heading: number, from: Spot, targets: readonly Target[]) {
    ctx.clearRect(0, 0, width, height)
    // The strip.
    ctx.fillStyle = 'rgba(8, 21, 28, 0.62)'
    ctx.strokeStyle = 'rgba(172, 142, 94, 0.55)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(0.5, 0.5, width - 1, strip, 6)
    ctx.fill()
    ctx.stroke()
    const at = (position: number) => width / 2 + position * (width / 2 - 8)
    // Ticks every 5°, the points of the compass every 45°.
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const first = Math.floor(((heading - halfView) * 180) / Math.PI / 5) * 5
    for (let degrees = first; degrees <= first + 150; degrees += 5) {
      const position = stripPosition((degrees * Math.PI) / 180, heading, halfView)
      if (position === undefined) continue
      const x = at(position)
      const major = ((degrees % 360) + 360) % 360
      const point = major % 45 === 0
      ctx.strokeStyle = point ? '#fff5df' : 'rgba(255, 245, 223, 0.45)'
      ctx.beginPath()
      ctx.moveTo(x, strip - (point ? 9 : major % 15 === 0 ? 7 : 4))
      ctx.lineTo(x, strip - 1)
      ctx.stroke()
      if (point) {
        const name = cardinal((degrees * Math.PI) / 180)
        ctx.font = name.length === 1 ? 'bold 15px Georgia' : '11px Georgia'
        ctx.fillStyle = name === 'N' ? '#e8b84c' : '#fff5df'
        ctx.fillText(name, x, 12)
      }
    }
    // Where you are looking.
    ctx.fillStyle = '#e8b84c'
    ctx.beginPath()
    ctx.moveTo(width / 2 - 5, 0)
    ctx.lineTo(width / 2 + 5, 0)
    ctx.lineTo(width / 2, 7)
    ctx.closePath()
    ctx.fill()
    // Targets, and the name of the one nearest the middle.
    let named: { target: Target; distance: number; position: number } | undefined
    for (const target of targets) {
      const position = stripPosition(bearingTo(from, target), heading, halfView)
      if (position === undefined) continue
      const x = at(position)
      ctx.fillStyle = colours[target.kind]
      ctx.strokeStyle = 'rgba(8, 21, 28, 0.9)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, strip - 20)
      ctx.lineTo(x + 6, strip - 13)
      ctx.lineTo(x, strip - 6)
      ctx.lineTo(x - 6, strip - 13)
      ctx.closePath()
      ctx.stroke()
      ctx.fill()
      if (!named || Math.abs(position) < Math.abs(named.position))
        named = {
          target,
          distance: Math.hypot(target.x - from.x, target.z - from.z),
          position,
        }
    }
    if (named && Math.abs(named.position) < 0.35) {
      ctx.font = '13px Georgia'
      const text = `${named.target.label} · ${distanceLabel(named.distance)}`
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(8, 21, 28, 0.85)'
      ctx.strokeText(text, width / 2, strip + 10)
      ctx.fillStyle = colours[named.target.kind]
      ctx.fillText(text, width / 2, strip + 10)
    }
  }

  return {
    /** Redraws when something visible changed. `heading` is a compass heading. */
    update(heading: number, from: Spot, targets: readonly Target[], visible = true) {
      root.hidden = !visible
      if (!visible) return
      const key = [
        Math.round(wrap(heading) * 300),
        Math.round(from.x * 2),
        Math.round(from.z * 2),
        ...targets.map((t) => `${t.kind}${t.x},${t.z}`),
      ].join('|')
      if (key === last) return
      last = key
      draw(heading, from, targets)
    },
  }
}
