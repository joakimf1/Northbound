// Cap catch-up work after stalls. Interpolate between the two most recent states.
export const STEP = 1 / 60

export class FixedClock {
  private remainder = 0

  advance(elapsed: number, tick: (dt: number) => void) {
    this.remainder += Math.min(Math.max(elapsed, 0), 6 * STEP)
    while (this.remainder >= STEP) {
      tick(STEP)
      this.remainder -= STEP
    }
    return this.remainder / STEP
  }
}
