// The goal under the compass while the first day's guide runs
// (src/npc/first-day.ts): what to do now, in a few words, and how far off it
// is. Never a button; hidden with the interface, in panels and when turned off.
import { line } from './hud.ts'
import { distanceLabel } from './navigation.ts'

export function objectiveLine() {
  const goal = line('objective', 'top')
  goal.node.setAttribute('aria-live', 'polite')
  return {
    /** Shows the goal and the way left to it in metres, or hides the line. */
    show(say?: string, metres?: number) {
      goal.show(say && metres !== undefined && metres > 3 ? `${say} · ${distanceLabel(metres)}` : say)
    },
  }
}
