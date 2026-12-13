// The weight of a blow, kept free of three.js so it can be tested: a hit
// briefly slows the fighters' animation (hit-stop) and shakes the camera.
// Stronger blows stop a little longer and shake harder; shakes add up but
// fade quickly.

/** Animation speed during hit-stop. */
export const stopScale = 0.08

export class Impact {
  /** Seconds of hit-stop left. */
  stop = 0
  /** 0–1 camera trauma; the shake grows with its square. */
  trauma = 0

  /** A blow landed; `strength` is 0–1. */
  hit(strength: number) {
    const s = Math.min(1, Math.max(0, strength))
    this.stop = Math.max(this.stop, 0.04 + 0.05 * s)
    this.trauma = Math.min(1, this.trauma + 0.25 + 0.35 * s)
  }

  /** Animation time scale for this frame. Call once per frame. */
  update(dt: number) {
    const step = Math.max(0, dt)
    const scale = this.stop > 0 ? stopScale : 1
    this.stop = Math.max(0, this.stop - step)
    this.trauma = Math.max(0, this.trauma - step * 2.2)
    return scale
  }

  /** 0–1 camera shake strength. */
  get shake() {
    return this.trauma * this.trauma
  }
}
