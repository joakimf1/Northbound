// Third-person camera that orbits a pivot above the character. Presentation
// only: it reads interpolated poses and never feeds back into simulation,
// except that its heading defines what "forward" means for player input.
import { PerspectiveCamera, Vector3 } from 'three'

export interface Point {
  x: number
  y: number
  z: number
}

/** Free distance from `from` toward `to` for a sphere of `radius`. */
export type ClearanceProbe = (from: Point, to: Point, radius: number) => number

export interface FollowSettings {
  pivotHeight: number
  shoulder: number
  minDistance: number
  maxDistance: number
  minPitch: number
  maxPitch: number
  sensitivity: number
  collisionRadius: number
}

export const defaultFollow: FollowSettings = {
  pivotHeight: 1.55,
  shoulder: 0.35,
  minDistance: 1.6,
  maxDistance: 9,
  minPitch: -0.5,
  maxPitch: 1.25,
  sensitivity: 0.0028,
  collisionRadius: 0.22,
}

export class FollowCamera {
  readonly camera = new PerspectiveCamera(58, 1, 0.08, 3200)
  /** Radians around +Y. 0 looks toward negative Z. */
  heading = 0
  /** Positive looks down at the character from above. */
  pitch = 0.3
  distance = 5
  private current = 5
  private readonly pivot = new Vector3()
  private readonly aim = new Vector3()
  private readonly back = new Vector3()
  private readonly end = new Vector3()
  private readonly settings: FollowSettings
  private placed = false

  constructor(settings = defaultFollow) {
    this.settings = settings
  }

  look(dx: number, dy: number, zoomSteps: number) {
    const s = this.settings
    this.heading -= dx * s.sensitivity
    this.heading = Math.atan2(Math.sin(this.heading), Math.cos(this.heading))
    this.pitch = Math.min(
      s.maxPitch,
      Math.max(s.minPitch, this.pitch + dy * s.sensitivity),
    )
    this.distance = Math.min(
      s.maxDistance,
      Math.max(s.minDistance, this.distance * Math.pow(1.12, zoomSteps)),
    )
  }

  update(feet: Point, dt: number, probe?: ClearanceProbe) {
    const s = this.settings
    const targetY = feet.y + s.pivotHeight
    if (!this.placed) {
      this.pivot.set(feet.x, targetY, feet.z)
      this.placed = true
    }
    // Track horizontally at once; ease vertical motion so stairs read smoothly.
    this.pivot.x = feet.x
    this.pivot.z = feet.z
    this.pivot.y += (targetY - this.pivot.y) * (1 - Math.exp(-14 * dt))
    const sin = Math.sin(this.heading)
    const cos = Math.cos(this.heading)
    // Over-the-shoulder offset to the camera's right.
    const aim = this.aim
      .set(cos * s.shoulder, 0, -sin * s.shoulder)
      .add(this.pivot)
    const back = this.back.set(
      sin * Math.cos(this.pitch),
      Math.sin(this.pitch),
      cos * Math.cos(this.pitch),
    )
    let wanted = this.distance
    if (probe) {
      const shoulderClear = probe(this.pivot, aim, s.collisionRadius)
      if (shoulderClear < s.shoulder) {
        aim.lerpVectors(this.pivot, aim, shoulderClear / s.shoulder)
      }
      const end = this.end.copy(aim).addScaledVector(back, this.distance)
      wanted = Math.min(wanted, probe(aim, end, s.collisionRadius))
    }
    // Pull in immediately to avoid clipping; ease back out.
    this.current =
      wanted < this.current
        ? wanted
        : this.current + (wanted - this.current) * (1 - Math.exp(-4 * dt))
    this.camera.position.copy(aim).addScaledVector(back, this.current)
    this.camera.lookAt(aim)
  }
}
