// The renderer never owns simulation positions. Replace this adapter when
// the character lab requires solid contacts, stairs and slope sweeps.
export interface PhysicsWorld {
  step(seconds: number): void
  sampleHeight(id: string, alpha: number): number
}

export const markerId = 'hrafnfjord:channel-marker'

export class FloatTest implements PhysicsWorld {
  private previous = 0
  private current = 0
  private time = 0

  step(seconds: number) {
    this.previous = this.current
    this.time += seconds
    this.current = 0.09 * Math.sin(this.time * 1.6)
  }

  sampleHeight(id: string, alpha: number) {
    if (id !== markerId) throw new Error('Unknown float: ' + id)
    return this.previous + (this.current - this.previous) * alpha
  }
}
