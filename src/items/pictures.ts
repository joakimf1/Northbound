// Where each item's picture is on the sheet that tools/item-pictures.mjs
// renders (public/assets/items/pictures.webp).
import sheet from './pictures.json' with { type: 'json' }

const url = '/assets/items/pictures.webp'
const cells = new Map(sheet.names.map((name, i) => [name, i]))

// The two barrow rings use the same silversmith's band with different finishes.
const ringTint = new Map([
  ['fox-ring', 'sepia(1) saturate(3.7)'],
  ['whale-ring', 'sepia(1) hue-rotate(155deg) saturate(2.4)'],
])
const band = (name: string) => (ringTint.has(name) ? 'silver-ring' : name)

/** Whether the sheet has a picture of `name`, an id without its namespace. */
export const pictured = (name: string) => cells.has(band(name))

/** A picture as an element that fills its parent; empty for an unknown name. */
export function picture(name: string) {
  const node = document.createElement('i')
  node.className = 'picture'
  node.setAttribute('aria-hidden', 'true')
  const cell = cells.get(band(name))
  if (ringTint.has(name)) node.style.filter = ringTint.get(name)!
  if (cell !== undefined) {
    node.style.backgroundImage = `url("${url}")`
    node.style.backgroundSize = `${sheet.columns * 100}% ${sheet.rows * 100}%`
    node.style.backgroundPosition = `${((cell % sheet.columns) / (sheet.columns - 1)) * 100}% ${(Math.floor(cell / sheet.columns) / (sheet.rows - 1)) * 100}%`
  }
  return node
}
