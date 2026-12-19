// A first-time tip (src/npc/tips.ts), low on the left: longer-lived than a
// toast so it can be read, and never a button. Hidden with the interface.
import './tip-box.css'

export function tipBox() {
  const box = document.createElement('aside')
  box.id = 'tip'
  box.hidden = true
  box.setAttribute('role', 'status')
  box.setAttribute('aria-live', 'polite')
  const label = document.createElement('b')
  label.textContent = 'Tip'
  const text = document.createElement('p')
  box.append(label, text)
  document.body.append(box)
  let timer = 0
  return {
    show(say: string, seconds: number) {
      text.textContent = say
      box.hidden = false
      clearTimeout(timer)
      timer = window.setTimeout(() => (box.hidden = true), seconds * 1000)
    },
    hide() {
      clearTimeout(timer)
      box.hidden = true
    },
  }
}
