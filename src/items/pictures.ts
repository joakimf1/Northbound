// Where each item's picture is on the sheets that tools/item-pictures.mjs
// renders: public/assets/items/pictures.webp, and clothes.webp for the clothes
// he can choose (src/character/clothes.ts).
import clothes from './clothes.json' with { type: 'json' }
import sheet from './pictures.json' with { type: 'json' }

const items = '/assets/items/pictures.webp', garments = '/assets/items/clothes.webp'

/** Whether the sheet has a picture of `name`, an id without its namespace. */
export const pictured = (name: string) => sheet.names.includes(name)

/** A picture as an element that fills its parent; empty for an unknown name. */
export const picture = (name: string) => from(items, sheet, name)
/** One of a garment, `tunic-Work`; his own tunic has one for every dye. */
export const clothesPicture = (name: string) => from(garments, clothes, name)

function from(url: string, sheet: { columns: number; rows: number; names: string[] }, name: string) {
  const node = document.createElement('i')
  node.className = 'picture'
  node.setAttribute('aria-hidden', 'true')
  const cell = sheet.names.indexOf(name)
  if (cell >= 0) {
    node.style.backgroundImage = `url("${url}")`
    node.style.backgroundSize = `${sheet.columns * 100}% ${sheet.rows * 100}%`
    node.style.backgroundPosition = `${((cell % sheet.columns) / (sheet.columns - 1)) * 100}% ${(Math.floor(cell / sheet.columns) / (sheet.rows - 1)) * 100}%`
  }
  return node
}
