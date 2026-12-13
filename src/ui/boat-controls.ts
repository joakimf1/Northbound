import { deck } from '../world/course.ts'
import type { Pose } from '../character/motor.ts'
import { landing, type fishingTrip } from '../seafaring/fishing.ts'

export function boatControls(
  trip: ReturnType<typeof fishingTrip>,
  ashore: () => Pose,
  enabled: () => boolean,
  changeSeat: (
    aboard: boolean,
    previous: ReturnType<typeof trip.sample>,
  ) => void,
  say: (message: string) => void,
) {
  const hint = document.createElement('div')
  hint.id = 'boat-hint'
  hint.hidden = true
  document.body.append(hint)

  const besideSkiff = (pose: Pose) =>
    pose.grounded &&
    Math.abs(pose.y - deck) < 0.08 &&
    pose.x < -0.18 &&
    Math.hypot(pose.x - landing.x, pose.z - landing.z) < 1.18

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
      if (trip.aboard && event.code === 'KeyG') {
        event.stopImmediatePropagation()
        return
      }
      if (event.code !== 'KeyF' || (!trip.aboard && !besideSkiff(ashore())))
        return
      event.preventDefault()
      event.stopImmediatePropagation()
      const wasAboard = trip.aboard
      const previous = trip.sample(1)
      const message = trip.interact()
      if (message) say(message)
      if (wasAboard !== trip.aboard) changeSeat(trip.aboard, previous)
    },
    { capture: true },
  )

  return {
    update(pose: Pose) {
      const active = enabled() && (trip.aboard || besideSkiff(pose))
      const prompt = active ? trip.prompt() : ''
      if (hint.textContent !== prompt) hint.textContent = prompt
      hint.hidden = !active
      return active
    },
  }
}
