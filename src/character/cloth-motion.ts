import { BufferAttribute, MathUtils, MeshStandardMaterial, type SkinnedMesh, type Object3D, type Vector3 } from 'three'
import { beside, gathered, over, passes, type Held } from './cloak-held.ts'
import type { Feeler } from './under-cloak.ts'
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

/** How much room the cloth has over his clothes. */
export const gap = .009
/** How steeply it can go outwards `far` metres down from the cloth it is sewn to: it bends, and does not stand out like a shelf. */
export const slope = (far: number) => Math.min(.9, .3 + 5 * far)
/** What he has on under a cloak, and the way out of the cloth that is sewn to along the top. */
export interface Lining { under: Feeler; seam: readonly Vector3[] }

/** Moves the first `rows` and `cols` of `panel`; what comes after them stays with the cloth it is sewn to. */
export function rigCloth(panel: SkinnedMesh, rows: number, cols: number, lining: Lining) {
  const motion = clothMotion(rows), { under, seam } = lining
  const position = panel.geometry.getAttribute('position'), normal = new BufferAttribute(new Float32Array(position.count * 3), 3)
  const at = position.array as Float32Array, free = at.slice(), stride = cols + 1
  let rest = free, fast: Float32Array | undefined, by: readonly Held[] | undefined, past: readonly Vector3[] | undefined
  function light() {
    const out = normal.array
    for (let row = 0, i = 0; row <= rows; row++) for (let col = 0; col <= cols; col++, i += 3) {
      const a = i - (col && 3), b = i + (col < cols ? 3 : 0), c = i - (row && stride * 3), d = i + (row < rows ? stride * 3 : 0)
      const [ax, ay, az] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!], [dx, dy, dz] = [at[d]! - at[c]!, at[d + 1]! - at[c + 1]!, at[d + 2]! - at[c + 2]!]
      let x = ay * dz - az * dy, y = az * dx - ax * dz, z = ax * dy - ay * dx
      const long = Math.sqrt(x*x + y*y + z*z) || 1
      // As one with the cloth above, which has the light of its own.
      if (row < 5) {
        const its = seam[col]!, share = 1 - MathUtils.smoothstep(row, 0, 5)
        x += (its.x * long - x) * share
        y += (its.y * long - y) * share
        z += (its.z * long - z) * share
      }
      const whole = row < 5 ? Math.sqrt(x*x + y*y + z*z) || 1 : long
      out[i] = x / whole
      out[i + 1] = y / whole
      out[i + 2] = z / whole
    }
    normal.needsUpdate = true
  }
  for (let v = (rows + 1) * stride; v < position.count; v++) normal.setXYZ(v, ...seam[v % stride]!.toArray())
  panel.geometry.setAttribute('normal', normal)
  light()
  // Transport each row from the previous one. Preserve the tailored pleats,
  // asymmetric lengths and material coordinates of the original panel.
  let clock = 0
  panels.set(panel, (dt, pose, wind, seated, wet = 0, sheath, held) => {
    motion.advance(dt, pose, wind, seated, wet)
    if (held !== by || sheath !== past) {
      const shape = sheath && passes(sheath) ? beside(free, rows, cols, sheath) : free, now = held && gathered(new BufferAttribute(shape, 3), held)
      by = held
      past = sheath
      fast = now?.fast
      rest = now?.shape ?? shape
    }
    const line = sheath && !passes(sheath) ? sheath : undefined
    const mat = panel.material
    if (mat instanceof MeshStandardMaterial) {
      const dry: number = mat.userData.dry ??= mat.roughness
      mat.roughness = dry - .3*wet
      mat.color.setScalar(1 - .34*wet)
    }
    under.move(dt)
    // Crosswind travels diagonally across the hem. Keep the centre
    // behind the hip when stepping backwards or turning in place.
    clock += Math.min(dt, .1)
    const flutter = Math.min(.044, .011*wind+.003*Math.abs(pose.side))*(1-.67*wet)
    for (let row = 1; row <= rows; row++) {
      const pitch = motion.pitch[row]!, roll = motion.roll[row]!
      const dx = Math.sin(roll) * Math.cos(pitch)
      const dy = Math.cos(roll) * Math.cos(pitch)
      const dz = Math.sin(pitch), t = row / rows
      for (let col = 0; col <= cols; col++) {
        const v = row * stride + col, i = v * 3, above = i - stride * 3, u = col / cols
        const length = rest[above + 1]! - rest[i + 1]!, from = at[above + 2]!
        const fold = flutter*t*t*(.35 + .65*Math.abs(u*2-1))*Math.sin(5*clock-7*t+9*u)
        let x = at[above]! + rest[i]! - rest[above]! + length * dx
        let y = at[above + 1]! - length * dy, z = from + rest[i + 2]! - rest[above + 2]! - length*dz + fold/rows*4
        const still = fast?.[v] ?? 0
        if (still) {
          x = MathUtils.lerp(x, rest[i]!, still)
          y = MathUtils.lerp(y, rest[i + 1]!, still)
          z = MathUtils.lerp(z, rest[i + 2]!, still)
        }
        // Where it is held, that is over all he has on.
        const clothes = Math.min(z, -under.depth(x, y) - gap), lifted = MathUtils.lerp(line ? over(line, x, y, clothes) : clothes, z, still)
        // What goes back over something does not reach as far down.
        if (lifted < z) {
          z = Math.min(z, Math.max(lifted, from - slope(rest[col * 3 + 1]! - rest[i + 1]!) * length))
          y = at[above + 1]! - Math.sqrt(Math.max(.19 * length*length, length*length - (z - from) ** 2))
        }
        at[i] = x
        at[i + 1] = y
        at[i + 2] = z
      }
    }
    position.needsUpdate = true
    light()
  })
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
