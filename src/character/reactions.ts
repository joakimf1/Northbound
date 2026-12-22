// How a fighter takes a blow: which told pose he is in (stroke-poses.ts), one
// blow after another, and what it does to his head and his shield. Free of
// three.js, used for the traveller and for every opponent.
import { inGrip, type Grip, type StrokePose } from './stroke-poses.ts'

/** The body, the head, or a parry that beats his weapon aside. */
export type Blow = 'doubled' | 'rocked' | 'reeled'

/** Seconds for a blow to have the body, and for the next pose to have it back. */
const jolt = 0.13, blend = 0.16
export const smooth = (u: number) => u * u * (3 - 2 * u)
const ease = (t: number, from: number, to: number) => smooth(Math.min(1, Math.max(0, (t - from) / (to - from))))

export function reactions(grip: Grip = 'one') {
  let blows: { id: Blow; count: number; time: number; weight: number }[] = []
  return {
    /** 0–1: the body is in a blow, whatever else it was doing. */
    share: 0,
    /** 0–1: the head is knocked away. */
    dazed: 0,
    /** 0–1: the shield is thrown aside. */
    open: 0,
    /** A blow is still on its way over what he was doing. */
    begins: false,
    /** `blow` is the one he is taking, told anew by its number. */
    update(dt: number, blow?: { id: Blow; count: number }, held: Grip = grip) {
      if (blow && blow.count !== blows.at(-1)?.count) blows.push({ ...blow, time: 0, weight: 0 })
      for (const it of blows) {
        it.time += dt
        it.weight = blow ? Math.min(1, it.weight + dt / jolt) : it.weight - dt / blend
      }
      // The latest one covers those before it.
      const latest = blows.findLastIndex((it) => it.weight >= 1)
      blows = blows.filter((it, i) => it.weight > 0 && i >= latest)
      this.begins = !!blow && blows.some((it) => it.weight < 1)
      this.share = this.dazed = this.open = 0
      return blows.map(({ id, time, weight }): { id: StrokePose; time: number; weight: number } => {
        const w = smooth(weight)
        this.share += (1 - this.share) * w
        this.open += ((id === 'reeled' ? 1 - ease(time, 0.6, 1.3) : 0) - this.open) * w
        this.dazed += ((id === 'rocked' ? 1 - ease(time, 0.2, 0.7) : id === 'reeled' ? 0.35 * (1 - ease(time, 0.3, 0.8)) : 0) - this.dazed) * w
        return { id: inGrip(id, held), time, weight: w }
      })
    },
    reset() {
      blows = []
    },
  }
}
