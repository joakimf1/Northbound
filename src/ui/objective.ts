// The objective line under the compass while the first day's guide runs
// (src/npc/first-day.ts): the step number and what to do now. Quiet, never
// a button; hidden with the interface, in panels and when turned off.
import './objective.css'

export function objectiveLine() {
  const line = document.createElement('div')
  line.id = 'objective'
  line.hidden = true
  line.setAttribute('role', 'status')
  line.setAttribute('aria-live', 'polite')
  const step = document.createElement('b')
  const text = document.createElement('span')
  line.append(step, text)
  document.body.append(line)
  let shown = ''
  return {
    /** Shows step `number` of `total` with `say`, or hides the line with undefined. */
    show(number?: number, total?: number, say?: string) {
      const key = say ? `${number}/${total} ${say}` : ''
      if (key === shown) return
      shown = key
      line.hidden = !say
      step.textContent = say ? `${number} of ${total}` : ''
      text.textContent = say ?? ''
    },
  }
}
