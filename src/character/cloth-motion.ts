import { MathUtils, MeshStandardMaterial, type SkinnedMesh, type Object3D } from 'three'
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

const panels = new WeakMap<Object3D, ReturnType<typeof clothMotion>['advance']>()

export function rigCloth(panel: SkinnedMesh, rows: number, cols: number) {
  const motion = clothMotion(rows)
  const pos = panel.geometry.getAttribute('position')
  const rest = pos.clone()
  const stride = cols + 1
  // Transport each row from the previous one. Preserve the tailored pleats,
  // asymmetric lengths and material coordinates of the original panel.
  let clock = 0
  panels.set(panel, (dt, pose, wind, seated, wet = 0) => {
    motion.advance(dt, pose, wind, seated, wet)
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
        pos.setXYZ(i,
          pos.getX(above) + rest.getX(i) - rest.getX(above) + length * dx,
          pos.getY(above) - length * dy,
          Math.min(clearance,depth+fold/rows*4))
      }
    }
    pos.needsUpdate = true
    panel.geometry.computeVertexNormals()
  })
  panel.frustumCulled = false
}

export function moveCloth(model: Object3D, dt: number, pose: Motion, wind: number, seated: number, wet = 0) {
  const panel = model.getObjectByName('traveller:cloak')
  if (panel && dt > 0) panels.get(panel)?.(dt, pose, wind, seated, wet)
}
