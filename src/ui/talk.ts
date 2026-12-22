// Talking to residents. A discreet hint names whoever the player could talk
// to; F opens the conversation; F, Space or Enter moves on; 1–9 or a click
// picks a reply; Escape leaves. While a conversation is open the game holds
// the player still (`active`) and the resident turns to them and talks.
import { Dialogue } from '../npc/dialogue.ts'
import { conversationFor } from '../npc/conversations.ts'
import { reach, talkTarget } from '../npc/interaction.ts'
import type { Standing } from '../npc/standing.ts'
import type { Village } from '../npc/village.ts'
import { residents } from '../world/roster.ts'

/** Leave the conversation if the player ends up this far away. */
const leaveBeyond = reach + 1.5

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  id: string,
  parent: HTMLElement = document.body,
) {
  const node = document.createElement(tag)
  node.id = id
  parent.append(node)
  return node
}

export function talk(
  village: Village,
  standing: Standing,
  respond?: (speaker: string, topic: string) => string | undefined,
  promptFor?: (speaker: string, topic: string) => string | undefined,
  offers?: (speaker: string, topic: string) => boolean,
  /** A line in place of the greeting, read as the conversation opens. */
  hail?: (speaker: string) => string | undefined,
) {
  const hint = element('div', 'talk-hint')
  hint.hidden = true
  const panel = element('section', 'dialogue')
  panel.hidden = true
  panel.setAttribute('aria-live', 'polite')
  // Plain divs: the page styles header and footer as fixed bars.
  const title = document.createElement('div')
  title.className = 'who'
  const text = document.createElement('p')
  const options = document.createElement('ol')
  const keys = document.createElement('div')
  keys.className = 'keys'
  panel.append(title, text, options, keys)

  let target: string | undefined
  let dialogue: Dialogue | undefined
  let speaker: string | undefined
  let player = { x: 0, z: 0 }
  let shown = ''

  // Trade and other systems pick effects up from here (task 5 onward).
  standing.listen((id, effect) => {
    if (effect.kind === 'trade')
      window.dispatchEvent(
        new CustomEvent('northbound:trade', { detail: { speaker: id } }),
      )
  })

  const person = (id: string) => residents.find((r) => r.id === id)

  function render() {
    if (!dialogue || dialogue.closed || !speaker) {
      panel.hidden = true
      shown = ''
      return
    }
    const view = dialogue.view
    const key = JSON.stringify(view)
    if (key === shown) return
    shown = key
    const who = person(speaker)
    title.innerHTML = ''
    const name = document.createElement('b')
    name.textContent = who?.name ?? ''
    const role = document.createElement('small')
    role.textContent = who?.role ?? ''
    title.append(name, role)
    options.innerHTML = ''
    if (view.kind === 'line') {
      text.textContent = view.text
      text.hidden = false
      keys.textContent =
        (view.more ? 'F  Continue' : 'F  Leave') + '   ·   Esc  Leave'
    } else if (view.kind === 'menu') {
      text.hidden = true
      view.options.forEach((o, i) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = `${i + 1}. ${o.prompt}`
        if (o.asked) button.className = 'asked'
        button.addEventListener('click', () => choose(o.id))
        item.append(button)
        options.append(item)
      })
      keys.textContent =
        '1–' + view.options.length + '  Choose   ·   Esc  Leave'
    }
    panel.hidden = false
  }

  function open(id: string) {
    const conversation = conversationFor(id)
    if (!conversation) return
    dialogue = new Dialogue(conversation, standing, respond, promptFor, offers, hail?.(id))
    speaker = id
    hint.hidden = true
    sync()
    render()
  }

  function close() {
    dialogue?.close()
    if (speaker) village.get(speaker)?.talkTo(undefined)
    dialogue = undefined
    speaker = undefined
    target = undefined // Show the hint again on the next update.
    render()
  }

  function choose(id: string) {
    dialogue?.choose(id)
    after()
  }

  function advance() {
    dialogue?.advance()
    after()
  }

  function after() {
    if (dialogue?.closed) close()
    else {
      sync()
      render()
    }
  }

  /** Keeps the resident facing the player and talking while they speak. */
  function sync() {
    if (speaker && dialogue)
      village.get(speaker)?.talkTo(player, dialogue.speaking)
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (!dialogue) {
        if (e.code === 'KeyF' && !e.repeat && target) {
          e.preventDefault()
          open(target)
        }
        return
      }
      // A conversation owns the keyboard: nothing reaches movement.
      const view = dialogue.view
      let handled = true
      if (e.code === 'Escape') close()
      else if (e.code === 'KeyF' || e.code === 'Space' || e.code === 'Enter') {
        if (!e.repeat && view.kind === 'line') advance()
      } else if (/^(Digit|Numpad)[1-9]$/.test(e.code) && view.kind === 'menu') {
        const option = view.options[Number(e.code.slice(-1)) - 1]
        if (option) choose(option.id)
      } else handled = /^(Key[WASDQEGC]|Shift)/.test(e.code)
      if (handled) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    { capture: true },
  )

  return {
    /** True while a conversation is open: hold the player still. */
    get active() {
      return dialogue !== undefined
    },
    get speaking() {
      return dialogue?.speaking ? speaker : undefined
    },
    get speaker() {
      return speaker
    },
    /** Whoever F would open a conversation with. */
    get near() {
      return target
    },
    /** Call each frame; `enabled` is false off the village (the course). */
    update(at: { x: number; z: number }, lookYaw: number, enabled = true) {
      player = { x: at.x, z: at.z }
      if (dialogue && speaker) {
        const agent = village.get(speaker)
        const far =
          !agent ||
          Math.hypot(agent.current.x - at.x, agent.current.z - at.z) >
            leaveBeyond
        if (!enabled || far) close()
        else sync()
      }
      const candidates =
        enabled && !dialogue
          ? village.sample(1).filter((s) => !s.hidden && conversationFor(s.id))
          : []
      const next = talkTarget(player, lookYaw, candidates)?.id
      if (next !== target) {
        target = next
        const who = target ? person(target) : undefined
        hint.hidden = !who
        if (who) {
          hint.innerHTML = ''
          const key = document.createElement('kbd')
          key.textContent = 'F'
          const name = document.createElement('b')
          name.textContent = who.name
          const role = document.createElement('span')
          role.textContent = who.role
          hint.append(key, ' Talk to ', name, ' ', role)
        }
      }
      if (dialogue) hint.hidden = true
    },
    close,
  }
}
