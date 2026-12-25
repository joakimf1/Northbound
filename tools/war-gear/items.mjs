// Everything the war gear file holds, by the name of the item, and what its
// materials look like.
import * as faces from './faces.mjs'
import { all as guards } from './guards.mjs'
import { all as helmets } from './helmets.mjs'
import { all as shields } from './shields.mjs'

export const items = { ...helmets, ...shields, ...guards }

/** The painted side of a shield: a picture of its own, and the paints it is made with. */
const face = (of, paints) => ({ of, called: 'shield_face', extras: { paints } })
/**
 * Which picture a material shows (materials.mjs, faces.mjs) and its own colour
 * over it, or a plain colour without a picture. The names, or what they are
 * `called` in the file, tell src/items/finishes.ts what can be painted.
 */
export const looks = {
  iron: { of: 'iron' },
  brass: { of: 'brass' },
  foil: { of: 'foil' },
  mail: { of: 'mail' },
  mail_edge: { of: 'mail', cut: true },
  leather: { of: 'leather', called: 'tanned', colour: [0.36, 0.17, 0.075] },
  leather_dark: { of: 'leather', called: 'tanned_dark', colour: [0.085, 0.052, 0.034] },
  wool: { of: 'felt', colour: [0.27, 0.035, 0.026] },
  thread: { of: 'felt', colour: [0.86, 0.72, 0.5] },
  braid: { of: 'braid' },
  fur: { of: 'fur' },
  rawhide: { of: 'leather', colour: [1.0, 0.78, 0.5] },
  ship_face: face('ship_face', faces.ship.paints),
  battered_face: face('battered_face', faces.battered.paints),
  oaken_face: face('oaken_face', faces.oaken.paints),
  gilded_face: face('gilded_face', faces.gilded.paints),
  hide_face: face('hide_face', faces.hide.paints),
  shield_back: { of: 'planking' },
  shield_iron: { of: 'iron' },
  shield_brass: { of: 'brass' },
  garnet: { colour: [0.24, 0.004, 0.008], rough: 0.16 },
}
