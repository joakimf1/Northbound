// A first-time tip (src/npc/tips.ts), low on the left: longer-lived than a
// message so it can be read, and never a button. Hidden with the interface.
import { line } from './hud.ts'

export function tipBox() {
  const tip = line('tip', 'side')
  tip.node.setAttribute('aria-live', 'polite')
  let timer = 0
  return {
    show(say: string, seconds: number) {
      tip.show(say)
      clearTimeout(timer)
      timer = window.setTimeout(() => tip.show(), seconds * 1000)
    },
    hide() {
      clearTimeout(timer)
      tip.show()
    },
  }
}
