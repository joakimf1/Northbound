// Texts that name keys. "[F] Board  [Shift+P] Rob" is a key and its words,
// twice: the key is drawn as a small key, with the letter the player has put
// that action on. Everything drawn over the world is written this way, so a
// letter is never typed out in the middle of a sentence.
import { actions, keyName } from './keymap.ts'

export interface Part {
  /** Usual keys, as written: "F", "Shift+P", "Space", "Right button". */
  keys: string[]
  text: string
}

/** Splits a text into words and the keys in front of them. */
export function parts(say: string): Part[] {
  const out: Part[] = []
  for (const piece of say.split(/(\[[^\]]+\])/)) {
    const text = piece.trim()
    if (!text) continue
    const key = /^\[(.+)\]$/.exec(text)?.[1]
    const last = out.at(-1)
    if (!key) {
      if (last && last.keys.length && !last.text) last.text = text
      else out.push({ keys: [], text })
    } else if (last && last.keys.length && !last.text) last.keys.push(key)
    else out.push({ keys: [key], text: '' })
  }
  return out
}

/** The code the game listens for, for a key as written, if an action uses it. */
export function codeOf(key: string) {
  const code = /^[A-Z]$/.test(key) ? 'Key' + key : /^\d$/.test(key) ? 'Digit' + key : key
  return actions.some((a) => a.code === code) ? code : undefined
}

/** The same text without marks, for a screen reader or a test. */
export const plain = (say: string) =>
  parts(say).map((p) => [...p.keys, p.text].filter(Boolean).join(' ')).join('  ')

let real: (code: string) => string = (code) => code
/** Rises when the keys move, so what is on screen can be written again. */
export let edition = 0
/** Tells which key an action's usual code is on now (keymap.ts). */
export function movedKeys(by: (code: string) => string) {
  real = by
  edition++
}
let pictures: ReadonlyMap<string, string> | undefined
/**
 * With fingers on the screen (touch.ts): the pictures on the buttons that
 * stand in for keys, by usual code. They take the letters' place in texts.
 */
export function drawnKeys(by: ReadonlyMap<string, string>) {
  pictures = by
  edition++
}
/** The mouse's part in a fight, on a device without a mouse. */
const pointer: Record<string, string> = { Click: 'KeyZ', 'Right click': 'KeyB' }
/** The name of the key that does what `code` usually does. */
export const nameOf = (code: string) => keyName(real(code))
const label = (key: string) =>
  key.split('+').map((k) => {
    const code = codeOf(k)
    return code ? nameOf(code) : k
  }).join(' ')

/** Sends what a key would send, from the page body: for buttons that stand in for keys. */
export function press(type: 'keydown' | 'keyup', usual: string, shiftKey = false) {
  const code = real(usual)
  const key =
    code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code
  document.body.dispatchEvent(new KeyboardEvent(type, { code, key, shiftKey, bubbles: true, cancelable: true }))
}
export function tap(code: string, shiftKey = false) {
  press('keydown', code, shiftKey)
  press('keyup', code, shiftKey)
}

/** Writes a text into `node`, its keys drawn as keys. */
export function write(node: HTMLElement, say: string) {
  node.replaceChildren(
    ...parts(say).map(({ keys, text }) => {
      const part = document.createElement('span')
      part.className = 'part'
      for (const key of keys) {
        const picture = pictures?.get(codeOf(key) ?? pointer[key] ?? '')
        // A key without a button of its own: the words are the button.
        if (pictures && !picture) continue
        const k = document.createElement('kbd')
        if (picture) k.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${picture}"/></svg>`
        else k.textContent = label(key)
        part.append(k)
      }
      if (text) part.append(part.childNodes.length ? ' ' + text : text)
      // One key alone can be pressed by touching its words (touch.ts).
      const code = keys.length === 1 ? codeOf(keys[0]!.replace('Shift+', '')) : undefined
      if (code) {
        part.dataset.code = code
        if (keys[0]!.startsWith('Shift+')) part.dataset.shift = ''
      }
      return part
    }),
  )
}
