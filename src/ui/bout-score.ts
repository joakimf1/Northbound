// The score of a sparring bout, shown at the top right while it lasts:
// a pip per touch for each side, three to win.
export function boutScore(opponent: string, touches: number) {
  const box = document.createElement('div')
  box.id = 'bout'
  box.hidden = true
  box.setAttribute('aria-live', 'polite')
  document.body.append(box)
  let shown = ''
  const pips = (n: number) =>
    Array.from({ length: touches }, (_, i) => (i < n ? '●' : '○')).join('')
  return {
    /** Shows the score, or hides it with undefined; `against` names another foe. */
    show(score: { player: number; partner: number } | undefined, against = opponent) {
      const text = score
        ? `You ${pips(score.player)} · ${pips(score.partner)} ${against}`
        : ''
      if (text === shown) return
      shown = text
      box.hidden = !score
      box.textContent = text
    },
  }
}
