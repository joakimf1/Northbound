import { CylinderGeometry } from 'three'

// A broad hewn face and two sloping shoulders catch the light separately.
// Keep the ends capped so the projecting corner joints read from both sides.
export function wallLog(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const across = w > d
  const log = new CylinderGeometry(
    1,
    1,
    Math.max(w, d),
    8,
    1,
    false,
    Math.PI / 8,
  )
  const radius = 0.5 / Math.cos(Math.PI / 8)
  if (across) log.scale(h * radius, 1, d * radius).rotateZ(Math.PI / 2)
  else log.scale(w * radius, 1, h * radius).rotateX(Math.PI / 2)
  return log.translate(x, y, z)
}
