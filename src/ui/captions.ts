// Captions for sounds, for players who cannot hear them (Settings →
// Captions). One-shot sounds (blows, blocks) caption as they play; places
// caption once as they come into earshot (the falls, the forge, the hall),
// using the same levels as the sound mix (world/soundscape.ts), and again
// only after they have faded. Lines stack at the lower left and fade.
import type { Mix } from '../world/soundscape.ts'
import { hud } from './hud.ts'

/** What each place sounds like, in a few words. */
export const placeCaptions: Partial<Record<keyof Mix, string>> = {
  falls: 'The falls roar',
  fire: 'A fire crackles',
  murmur: 'Voices talking',
  forge: 'A hammer rings on the anvil',
  harbour: 'Water slaps against the pier',
  gulls: 'Gulls cry',
  heights: 'Wind over the heights',
  forest: 'Leaves rustle and birds sing',
}

/** Captions for the combat sounds (combat/sounds.ts). */
export const blowCaptions: Record<string, string> = {
  swing: 'A blade whistles',
  hit: 'A blow lands',
  block: 'Wood knocks on wood',
  straw: 'Straw rustles',
}

const heard = 0.35
const gone = 0.15

/** Tracks which places are in earshot; reports those that just came into it. */
export class Earshot {
  private readonly near = new Set<string>()
  update(mix: Mix): string[] {
    const out: string[] = []
    for (const [place, line] of Object.entries(placeCaptions)) {
      const level = mix[place as keyof Mix]
      if (level >= heard && !this.near.has(place)) {
        this.near.add(place)
        out.push(line!)
      } else if (level < gone) this.near.delete(place)
    }
    return out
  }
}

export function captionBar(enabled: () => boolean) {
  const bar = document.createElement('div')
  bar.id = 'captions'
  bar.setAttribute('aria-live', 'polite')
  hud('side').append(bar)
  const lines = new Map<string, { node: HTMLElement; timer: number }>()
  return {
    /** Shows `text` for a few seconds; the same text again only renews it. */
    say(text: string) {
      if (!text || !enabled()) return
      const old = lines.get(text)
      if (old) {
        clearTimeout(old.timer)
        old.timer = window.setTimeout(() => drop(text), 2600)
        return
      }
      const node = document.createElement('p')
      node.textContent = text
      bar.append(node)
      lines.set(text, { node, timer: window.setTimeout(() => drop(text), 2600) })
      // At most three lines.
      while (lines.size > 3) drop(lines.keys().next().value!)
    },
  }
  function drop(text: string) {
    const line = lines.get(text)
    if (!line) return
    clearTimeout(line.timer)
    line.node.remove()
    lines.delete(text)
  }
}
