// Keeps static shadows still while the sun's shadow box follows the player.
// Moving the box by a fraction of a shadow-map texel re-samples every edge,
// so shadows of houses and trees crawl and shimmer at walking pace. Moving it
// only in whole texels, measured across the light's view, keeps each world
// point on the same texel. Depth along the light is left alone.

export interface Vec3 {
  x: number
  y: number
  z: number
}

/**
 * The light-view axes three.js uses for a camera at `target + direction`
 * looking at `target` with +Y up (Matrix4.lookAt): x = up × z, y = z × x.
 */
export function lightAxes(direction: Vec3) {
  const len = Math.hypot(direction.x, direction.y, direction.z) || 1
  const z = { x: direction.x / len, y: direction.y / len, z: direction.z / len }
  // up × z; fall back to +Z up when the sun is straight overhead.
  let x = { x: z.z, y: 0, z: -z.x }
  let xl = Math.hypot(x.x, x.z)
  if (xl < 1e-6) {
    x = { x: 1, y: 0, z: 0 }
    xl = 1
  }
  x = { x: x.x / xl, y: 0, z: x.z / xl }
  const y = {
    x: z.y * x.z - z.z * x.y,
    y: z.z * x.x - z.x * x.z,
    z: z.x * x.y - z.y * x.x,
  }
  return { x, y, z }
}

/**
 * `target` moved by less than a texel so its position across the light's
 * view is a whole number of texels. `span` is the shadow box width in metres
 * and `resolution` the shadow map size in texels.
 */
export function snapToTexels(
  target: Vec3,
  direction: Vec3,
  span: number,
  resolution: number,
  out: Vec3 = { x: 0, y: 0, z: 0 },
) {
  const texel = span / Math.max(1, resolution)
  const { x, y } = lightAxes(direction)
  const u = target.x * x.x + target.y * x.y + target.z * x.z
  const v = target.x * y.x + target.y * y.y + target.z * y.z
  const du = Math.round(u / texel) * texel - u
  const dv = Math.round(v / texel) * texel - v
  out.x = target.x + du * x.x + dv * y.x
  out.y = target.y + du * x.y + dv * y.y
  out.z = target.z + du * x.z + dv * y.z
  return out
}
