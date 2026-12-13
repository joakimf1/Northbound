import { ferryStops } from './crossing-layout.ts'
import { ferryPose } from './fjord-crossing.ts'

// The settlement map ends before the last stretch of the crossing. Place
// East Landing at the edge, along the route, until the map extends east.
export function addCrossingMapOverlay() {
  const map = document.querySelector<HTMLCanvasElement>('#local-map canvas')
  if (!map) return
  const wrap = document.createElement('div')
  wrap.style.position = 'relative'
  const overlay = document.createElement('canvas')
  overlay.width = map.width
  overlay.height = map.height
  overlay.setAttribute('aria-label', 'Ferry route from Ravnhavn to East Landing')
  Object.assign(overlay.style, { position: 'absolute', inset: '0', pointerEvents: 'none' })
  map.replaceWith(wrap)
  wrap.append(map, overlay)
  const ink = overlay.getContext('2d')!
  const xAt = (x: number) => 315 - x * 10
  const yAt = (z: number) => 450 - z * 6
  ink.strokeStyle = '#264f55'
  ink.lineWidth = 2.5
  ink.setLineDash([5, 5])
  ink.beginPath()
  for (let i = 0; i <= 24; i++) {
    const { x, z } = ferryPose(i / 24)
    if (i === 0) ink.moveTo(xAt(x), yAt(z))
    else ink.lineTo(xAt(x), yAt(z))
  }
  ink.stroke()
  ink.setLineDash([])
  ink.font = 'bold 16px Georgia'
  for (const [i, port] of ferryStops.entries()) {
    const x = i === 0 ? xAt(port.landing.x) : xAt(port.landing.x) + 18
    const y = i === 0 ? yAt(port.landing.z) + 8 : overlay.height - 15
    ink.fillStyle = '#244e57'
    ink.fillRect(x - 3, y - 3, 7, 7)
    ink.strokeStyle = '#e4d2a0'
    ink.lineWidth = 3
    const label = i === 0 ? 'Ferry' : 'East Landing ↓'
    ink.strokeText(label, x + 8, y + 4)
    ink.fillText(label, x + 8, y + 4)
  }
}
