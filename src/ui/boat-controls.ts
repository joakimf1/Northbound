import { deck } from '../world/course.ts'
import type { Pose } from '../character/motor.ts'
import type { BoatPose } from '../seafaring/sailing-trip.ts'
import { prompt } from './hud.ts'

interface BoatControl {
  landing: Pick<Pose, 'x' | 'z'> & { y?: number }
  readonly aboard: boolean
  sample(alpha: number): BoatPose
  canApproach?(pose: Pose): boolean
  interact(pose: Pose): string | undefined
  prompt(pose: Pose): string
  /** What came of the work, '' when there is nothing to tell, or undefined when there was none. */
  work?(pose: Pose): string | undefined
  toggleSail?(): void
}

/** Seconds the keys of a boat under way stay up; one that asks for an answer stays. */
const known = 7

export function boatControls(
  boats: readonly BoatControl[],
  ashore: () => Pose,
  enabled: () => boolean,
  changeSeat: (boat: BoatControl, previous: BoatPose) => void,
  say: (message: string) => void,
) {
  const hint = prompt('boat-hint')

  const available = (pose: Pose) =>
    boats.find((boat) => boat.aboard) ??
    boats.find(({ landing, canApproach }) =>
      canApproach ? canApproach(pose) : pose.grounded &&
      Math.abs(pose.y - deck) < 0.08 &&
      Math.sign(landing.x) * pose.x > 0.18 &&
      Math.hypot(pose.x - landing.x, pose.z - landing.z) < 1.18,
    )

  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        !enabled()
      )
        return
      const pose = ashore()
      const boat = available(pose)
      if (!boat) return
      if (boat.aboard && event.code === 'KeyG') {
        event.stopImmediatePropagation()
        return
      }
      if (boat.aboard && event.code === 'KeyJ' && boat.toggleSail) {
        event.preventDefault()
        event.stopImmediatePropagation()
        boat.toggleSail()
        return
      }
      if (event.code === 'KeyK' && boat.work) {
        const message = boat.work(pose)
        if (message !== undefined) {
          event.preventDefault()
          event.stopImmediatePropagation()
          if (message) say(message)
        }
        return
      }
      if (event.code !== 'KeyF') return
      event.preventDefault()
      event.stopImmediatePropagation()
      const wasAboard = boat.aboard
      const previous = boat.sample(1)
      const message = boat.interact(pose)
      if (message) say(message)
      if (wasAboard !== boat.aboard) changeSeat(boat, previous)
    },
    { capture: true },
  )

  let told = '',
    since = 0
  return {
    update(pose: Pose) {
      const boat = enabled() ? available(pose) : undefined
      const text = boat?.prompt(pose) ?? ''
      if (text !== told) since = performance.now()
      told = text
      const old = boat?.aboard && !text.includes('[F]') && performance.now() - since > known * 1000
      hint.show(old ? '' : text)
      return !!boat
    },
  }
}
