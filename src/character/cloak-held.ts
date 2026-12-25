// What a cloak gives way to: a sheath that lies under it or goes back past the
// side of it, and what is strapped on over it. All at rest, in metres.
import { MathUtils, type BufferAttribute, type Vector3 } from 'three'

const { lerp, smoothstep } = MathUtils

/** How thick what is under a cloak is, and how far to the side of it the cloth is lifted. */
const bulk = .026, tent = .15
/**
 * How far back the cloth must be at `x`, `y` to go over `line`, through what
 * hangs at his belt; it comes down gently to the sides.
 */
export function over(line: readonly Vector3[], x: number, y: number, free: number) {
  let z = free
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, [dx, dy] = [b.x - a.x, b.y - a.y]
    // The nearest place on it as one sees it from behind.
    const t = MathUtils.clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const beside = Math.hypot(x - a.x - t * dx, y - a.y - t * dy)
    if (beside >= tent) continue
    const lift = free - (a.z + t * (b.z - a.z) - bulk)
    if (lift > 0) z = Math.min(z, free - lift * (1 - smoothstep(beside, bulk * .7, tent)))
  }
  return z
}

/** Whether what `line` goes through hangs back past his side, and is not across his back. */
export const passes = ([from, to]: readonly Vector3[]) => !!from && !!to && from.z - to.z > .2
/** From the middle of that to the edge of the cloth, how broad the border is, and how far from the middle of his back the cloth stays as it is. */
const room = .05, border = .045, middle = .03
/** From how far above where they meet the edge is drawn in, and how fast it goes out again below. */
const above = .34, widens = .12
/**
 * The cloth inside what `line` goes through, which passes it on its way back:
 * its edge is drawn in to there and hangs straight down. `shape` has `rows` and
 * `cols` of places, from his right to his left.
 */
export function beside(shape: Float32Array, rows: number, cols: number, line: readonly Vector3[]) {
  const [from, to] = line as [Vector3, Vector3], side = from.x + to.x < 0 ? -1 : 1, stride = cols + 1, edge = side < 0 ? 0 : cols, out = shape.slice()
  const at = (row: number, col: number) => (row * stride + col) * 3
  let meet: { x: number; y: number } | undefined
  for (let row = 0; row <= rows && !meet; row++) {
    const i = at(row, edge), y = shape[i + 1]!, t = (y - from.y) / (to.y - from.y)
    if (t >= 0 && t <= 1 && lerp(from.z, to.z, t) - bulk < shape[i + 2]!) meet = { x: Math.abs(lerp(from.x, to.x, t)), y }
  }
  if (!meet) return out
  for (let row = 1; row <= rows; row++) {
    const wide = Math.abs(shape[at(row, edge)]!), down = meet.y - shape[at(row, edge) + 1]!
    const limit = lerp(wide, Math.min(wide, meet.x - room + widens * Math.max(0, down)), smoothstep(down, -above, -bulk))
    for (let col = 0; col <= cols; col++) {
      const i = at(row, col), far = shape[i]! * side
      if (far <= middle) continue
      // The border keeps its breadth; what is within it goes into folds.
      const plain = wide - border
      out[i] = side * (far > plain ? far - wide + limit : middle + (far - middle) * (limit - border - middle) / (plain - middle))
    }
  }
  return out
}

/** A place on a cloak as it hangs free behind him, and where that is held in to him. */
export interface Held { x: number; y: number; to: Vector3 }
/** Metres from where it is held to where it hangs free: to the sides, above and below. */
const eases = { aside: .12, above: .2, below: .3 }
/** The shape of a cloak that hangs like `free` but is held in places, and how fast it is there: 1 where it is held. */
export function gathered(free: Pick<BufferAttribute, 'count' | 'getX' | 'getY' | 'getZ'>, held: readonly Held[]) {
  const shape = new Float32Array(free.count * 3), fast = new Float32Array(free.count)
  for (let i = 0; i < free.count; i++) {
    const [x, y, z] = [free.getX(i), free.getY(i), free.getZ(i)]
    let sum = 0, near = 1, dx = 0, dy = 0, dz = 0
    for (const h of held) {
      const far = Math.hypot((x - h.x) / eases.aside, (y - h.y) / (y < h.y ? eases.below : eases.above))
      if (far >= 1) continue
      const share = (1 - far) ** 4
      sum += share
      near = Math.min(near, far)
      dx += share * (h.to.x - h.x)
      dy += share * (h.to.y - h.y)
      dz += share * h.to.z
    }
    const by = 1 - smoothstep(near, .12, 1)
    fast[i] = by
    // In to him, never out.
    shape.set(sum ? [x + by * dx / sum, y + by * dy / sum, Math.max(z, z + by * (dz / sum - z))] : [x, y, z], i * 3)
  }
  return { shape, fast }
}
