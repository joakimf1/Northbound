import { deck } from '../world/course.ts'
import type { Pose } from '../character/motor.ts'
import type { BoatPose } from '../seafaring/sailing-trip.ts'

interface BoatControl {
  landing: Pick<Pose, 'x' | 'z'>
  readonly aboard: boolean
  sample(alpha: number): BoatPose
  interact(): string | undefined
  prompt(): string
  toggleSail?(): string
}

export function boatControls(
  boats: readonly BoatControl[],
  ashore: () => Pose,
  enabled: () => boolean,
  changeSeat: (boat: BoatControl, previous: BoatPose) => void,
  say: (message: string) => void,
) {
  const hint = document.createElement('div')
  hint.id = 'boat-hint'
  hint.hidden = true
  document.body.append(hint)

  const available = (pose: Pose) =>
    boats.find((boat) => boat.aboard) ??
    boats.find(({ landing }) =>
      pose.grounded &&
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
      const boat = available(ashore())
      if (!boat) return
      if (boat.aboard && event.code === 'KeyG') {
        event.stopImmediatePropagation()
        return
      }
      if (boat.aboard && event.code === 'KeyJ' && boat.toggleSail) {
        event.preventDefault()
        event.stopImmediatePropagation()
        say(boat.toggleSail())
        return
      }
      if (event.code !== 'KeyF') return
      event.preventDefault()
      event.stopImmediatePropagation()
      const wasAboard = boat.aboard
      const previous = boat.sample(1)
      const message = boat.interact()
      if (message) say(message)
      if (wasAboard !== boat.aboard) changeSeat(boat, previous)
    },
    { capture: true },
  )

  return {
    update(pose: Pose) {
      const boat = enabled() ? available(pose) : undefined
      const prompt = boat?.prompt() ?? ''
      if (hint.textContent !== prompt) hint.textContent = prompt
      hint.hidden = !boat
      return !!boat
    },
  }
}
