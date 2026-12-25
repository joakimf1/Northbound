import { Float32BufferAttribute, MathUtils, MeshStandardMaterial, type BufferAttribute, type SkinnedMesh, type Object3D, type Vector3 } from 'three'
import type { Pose } from './motor.ts'

type Motion = Pick<Pose, 'forward' | 'side' | 'yaw' | 'turn' | 'vy'>

// Angular springs describe successive sections from the shoulders to the hem.
// Each section trails the one above. Integrate in small steps so a slow frame
// cannot throw the cloth through the character.
export function clothMotion(rows: number) {
  const pitch = new Float32Array(rows + 1)
  const roll = new Float32Array(rows + 1)
  const dp = new Float32Array(rows + 1)
  const dr = new Float32Array(rows + 1)
  let time = 0
  function advance(dt: number, pose: Motion, wind: number, seated: number, wet = 0) {
    let remaining = MathUtils.clamp(dt, 0, .1)
    while (remaining > 0) {
      const step = Math.min(remaining, 1/120)
      remaining -= step
      time += step
      const gust = wind * (1 - .52*wet) * (.7 + .25 * Math.sin(time * 2.1) + .15 * Math.cos(time * 4.3))
      const drag = Math.max(0, pose.forward + gust * Math.cos(pose.yaw - .8))
      // The imported rig faces +Z, so its local X points to the player’s left.
      const across = gust * Math.sin(pose.yaw - .8) + pose.side
      for (let j = 1; j <= rows; j++) {
        const t = j / rows
        const frequency = 18 - 9 * t
        const eddy = Math.sin(time*3.17 - t*4 + pose.yaw)
        const ripple = .68*Math.sin(6*time - 7*t + .58*eddy) + .32*Math.sin(10*time-8*t)
        const lift = Math.min(1.1, .13 * drag + .041 * Math.max(0, -pose.vy))
        const bend = Math.max(lift * (1 + .11 * ripple), seated * MathUtils.smoothstep(t, .38, .81) * 1.48)
        const sway = MathUtils.clamp(.09 * across + .09 * pose.turn + .047 * ripple * wind * t + .026 * eddy * wind, -.52, .52)
        const spring = frequency ** 2
        const damping = (1.45 + .46*wet) * frequency
        const goal = t * (2 - t)
        dp[j]! += step * (spring * (.75 * bend * goal + .25 * pitch[j-1]! - pitch[j]!) - damping * dp[j]!)
        dr[j]! += step * (spring * (.75 * sway * goal + .25 * roll[j-1]! - roll[j]!) - damping * dr[j]!)
        pitch[j]! += dp[j]! * step
        roll[j]! += dr[j]! * step
      }
    }
  }
  return { advance, pitch, roll }
}

type Advance = ReturnType<typeof clothMotion>['advance']
const panels = new WeakMap<Object3D, (...of: [...Parameters<Advance>, under?: readonly Vector3[], held?: readonly Held[]]) => void>()

/** Metres: how thick what is under a cloak is, and how far to the side of it the cloth is lifted. */
const bulk = .026, tent = .15
/**
 * How far back the cloth must be at `x`, `y` to go over `line`, through what
 * hangs at his belt; it comes down gently to the sides. All at rest.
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
    if (lift > 0) z = Math.min(z, free - lift * (1 - MathUtils.smoothstep(beside, bulk * .7, tent)))
  }
  return z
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
    const by = 1 - MathUtils.smoothstep(near, .12, 1)
    fast[i] = by
    // In to him, never out.
    shape.set(sum ? [x + by * dx / sum, y + by * dy / sum, Math.max(z, z + by * (dz / sum - z))] : [x, y, z], i * 3)
  }
  return { shape, fast }
}

export function rigCloth(panel: SkinnedMesh, rows: number, cols: number) {
  const motion = clothMotion(rows)
  const pos = panel.geometry.getAttribute('position')
  const free = pos.clone(), stride = cols + 1
  let rest = free, fast: Float32Array | undefined, by: readonly Held[] | undefined
  // Transport each row from the previous one. Preserve the tailored pleats,
  // asymmetric lengths and material coordinates of the original panel.
  let clock = 0
  panels.set(panel, (dt, pose, wind, seated, wet = 0, under, held) => {
    motion.advance(dt, pose, wind, seated, wet)
    if (held !== by) {
      const now = held && gathered(free, held)
      by = held
      fast = now?.fast
      rest = now ? new Float32BufferAttribute(now.shape, 3) : free
    }
    const mat = panel.material
    if (mat instanceof MeshStandardMaterial) {
      mat.roughness = .94 - .3*wet
      mat.color.setScalar(1 - .34*wet)
    }
    // Crosswind travels diagonally across the hem. Keep the centre
    // behind the hip when stepping backwards or turning in place.
    clock += Math.min(dt, .1)
    const flutter = Math.min(.044, .011*wind+.003*Math.abs(pose.side))*(1-.67*wet)
    for (let row = 1; row <= rows; row++) {
      const pitch = motion.pitch[row]!, roll = motion.roll[row]!
      const dx = Math.sin(roll) * Math.cos(pitch)
      const dy = Math.cos(roll) * Math.cos(pitch)
      const dz = Math.sin(pitch)
      for (let i = row * stride; i < (row + 1) * stride; i++) {
        const above = i - stride
        const length = rest.getY(above) - rest.getY(i)
        const u = i % stride / cols
        const t = row / rows
        const fold = flutter*t*t*(.35 + .65*Math.abs(u*2-1))*Math.sin(5*clock-7*t+9*u)
        const depth = pos.getZ(above)+rest.getZ(i)-rest.getZ(above)-length*dz
        // Up on his shoulders it lies closer than that.
        const clearance = Math.max(-.145-.055*t, rest.getZ(i))
        let x = pos.getX(above) + rest.getX(i) - rest.getX(above) + length * dx
        let y = pos.getY(above) - length * dy, z = Math.min(clearance,depth+fold/rows*4)
        const still = fast?.[i] ?? 0
        if (still) {
          x = MathUtils.lerp(x, rest.getX(i), still)
          y = MathUtils.lerp(y, rest.getY(i), still)
          z = MathUtils.lerp(z, rest.getZ(i), still)
        }
        const lifted = under ? over(under, x, y, z) : z
        // What goes back over something does not reach as far down.
        if (lifted < z) {
          z = lifted
          y = pos.getY(above) - Math.sqrt(Math.max(.16 * length*length, length*length - (z - pos.getZ(above)) ** 2))
        }
        pos.setXYZ(i, x, y, z)
      }
    }
    pos.needsUpdate = true
    panel.geometry.computeVertexNormals()
  })
  panel.frustumCulled = false
}

const lines = new WeakMap<Object3D, readonly Vector3[]>()
/** What hangs at the belt of `model` for his cloak to fall over: a line through it, where that is at rest. */
export function underCloak(model: Object3D, line: readonly Vector3[] | undefined) {
  if (line) lines.set(model, line)
  else lines.delete(model)
}

const holds = new WeakMap<Object3D, readonly Held[]>()
/** What `model` has on his back over his cloak holds that in these places. */
export function overCloak(model: Object3D, held: readonly Held[] | undefined) {
  if (held?.length) holds.set(model, held)
  else holds.delete(model)
}

export function moveCloth(model: Object3D, dt: number, pose: Motion, wind: number, seated: number, wet = 0) {
  const panel = model.getObjectByName('traveller:cloak')
  if (panel && dt > 0) panels.get(panel)?.(dt, pose, wind, seated, wet, lines.get(model), holds.get(model))
}
