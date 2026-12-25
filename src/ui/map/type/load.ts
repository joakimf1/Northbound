// The Fell types, cut in the 1670s and used here for the charts only
// (docs/ASSET_INTAKE.md).
import { lettered } from '../lettering.ts'
import capitals from './fell-capitals.woff2?inline'
import italic from './fell-italic.woff2?inline'
import roman from './fell-roman.woff2?inline'

let asked = false

/** Loads the types once; `then` runs when the names can be set in them. */
export function loadLettering(then: () => void) {
  if (asked || typeof FontFace === 'undefined') return
  asked = true
  const faces = Object.entries({ roman, italic, capitals }).map(([face, file]) => new FontFace('Northbound ' + face, `url(${file})`))
  Promise.all(faces.map((face) => face.load())).then(
    (loaded) => {
      for (const face of loaded) document.fonts.add(face)
      lettered()
      then()
    },
    () => {},
  )
}
