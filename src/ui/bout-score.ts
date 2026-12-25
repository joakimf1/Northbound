// The score of a sparring bout, under the compass while it lasts: a pip per
// touch, yours on the left, three to win.
import { line } from './hud.ts'

export function boutScore(opponent: string, touches: number) {
  const box = line('bout', 'top')
  box.node.setAttribute('aria-live', 'polite')
  const pips = (n: number) =>
    Array.from({ length: touches }, (_, i) => (i < n ? '●' : '○')).join('')
  return {
    /** Shows the score, or hides it with undefined; `against` names another foe. */
    show(score: { player: number; partner: number } | undefined, against = opponent) {
      box.show(score && `${pips(score.player)} · ${pips(score.partner)} ${against}`)
    },
  }
}
