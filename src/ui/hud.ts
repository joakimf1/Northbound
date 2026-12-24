// What lies over the world in play. It has three places and no others, so
// two texts never cover each other: the top (compass, goal, messages), the
// foot (what the keys do here, and the player's health in a fight) and low
// on the left (tips, captions). The world comes first: text here is small,
// short, without boxes, and gone when it is of no use (hud.css, which main.ts
// brings in, so that this can be read without a page).
import { edition, write } from './keys.ts'

export type Place = 'top' | 'foot' | 'side'
const places = new Map<Place, HTMLElement>()

export function hud(place: Place) {
  let node = places.get(place)
  if (!node) {
    node = document.createElement('div')
    node.className = 'hud hud-' + place
    document.body.append(node)
    places.set(place, node)
  }
  return node
}

/** A line in one of the places: shown while it has something to say. */
export function line(id: string, place: Place, className = '') {
  const node = document.createElement('div')
  node.id = id
  node.className = className
  node.hidden = true
  node.setAttribute('role', 'status')
  hud(place).append(node)
  let shown = '',
    written = 0
  return {
    node,
    get shown() {
      return shown
    },
    /** Shows a text whose keys stand in brackets (keys.ts), or nothing. */
    show(say = '') {
      if (say === shown && (!say || written === edition)) return
      shown = say
      written = edition
      write(node, say)
      node.hidden = !say
    },
  }
}

/** What a key does here and now, at the foot of the view: "[F] Board". */
export const prompt = (id: string) => line(id, 'foot', 'prompt')
