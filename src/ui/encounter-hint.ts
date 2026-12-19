// The line under the view while an outlaw blocks the path: what each answer
// costs. Quiet, like the boat hint, and gone when the moment passes.
import './encounter-hint.css'

export function encounterHint() {
  const hint = document.createElement('div')
  hint.id = 'encounter-hint'
  hint.hidden = true
  hint.setAttribute('role', 'status')
  document.body.append(hint)
  let shown = ''
  return {
    /** Shows `text`, or hides the hint with undefined. */
    show(text: string | undefined) {
      if ((text ?? '') === shown) return
      shown = text ?? ''
      hint.hidden = !text
      hint.replaceChildren()
      // "F Pay 20 silver · X Draw and fight · Run": keys set apart.
      for (const [i, part] of shown.split(' · ').entries()) {
        if (i) hint.append(Object.assign(document.createElement('span'), { className: 'sep', textContent: '·' }))
        const [key, ...rest] = part.split(' ')
        if (/^[A-Z]$/.test(key ?? '')) {
          hint.append(Object.assign(document.createElement('kbd'), { textContent: key }), ' ' + rest.join(' '))
        } else hint.append(part)
      }
    },
  }
}
