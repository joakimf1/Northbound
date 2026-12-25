// Dyes for whatever he has on. A garment cut from one of the game's figures is
// dyed as the figures are (dress.ts): its cloth is found by its own colour, so
// that leather, fur, metal and embroidery keep theirs.
import { Color, Vector3, Vector4 } from 'three'
import { dyed, worn } from './dress.ts'
import type { Cloth } from './outfits.ts'

/** The first leaves the cloth as it was made. */
export const dyes = {
  Made: 0, Woad: 0x2c4863, Madder: 0x752a2a, Rust: 0x773a20, Ochre: 0x906127, Spruce: 0x254c3e,
  Moss: 0x4a522c, Heather: 0x583853, Walnut: 0x432f20, Charcoal: 0x292a2d, Linen: 0x97876b,
}
export type Dye = keyof typeof dyes

/** The cloth in each garment that takes the dye: what it is made of, not what is sewn or strapped on it. */
const measures: Readonly<Record<string, Cloth>> = {
  // The wool, but not the shirt under it.
  'work-tunic:top': [0.545, 0.295, 0.045, 0.035, 0.1, 0.6, 1.6],
  'work-tunic:legs': [0.448, 0.336, 0.032, 0.05, 0.15, 0.24, 1],
  // The linen shirt under the leather.
  'jerkin:top': [0.425, 0.327, 0.032, 0.12, 0.46, 0.6, 1.6],
  'jerkin:legs': [0.54, 0.292, 0.075, 0.015, 0.12, 0.2, 1],
  // The tunic, but not the sheepskin.
  'hunter:top': [0.384, 0.389, 0.032, 0.025, 0.1, 0.6, 1.6],
  'hunter:legs': [0.418, 0.331, 0.032, 0.055, 0.28, 0.4, 1],
  'coat:top': [0.55, 0.285, 0.075, 0.008, 0.1, 0.4, 1.6],
  // The padded shirt under the rings.
  'mail:top': [0.406, 0.342, 0.028, 0.12, 0.27, 0.5, 1.6],
  'feast:top': [0.92, 0.045, 0.11, 0.004, 0.07, 0.5, 1.6],
  'feast:legs': [0.142, 0.264, 0.045, 0.02, 0.075, 0.3, 1],
  'merchant:legs': [0.415, 0.331, 0.045, 0.05, 0.28, 0.2, 1],
}
/** His own trousers and his fur, which are part of his skin. */
export const ownTrousers: Cloth = [0.47, 0.315, 0.04, 0.025, 0.052, 0.38, 1], ownFur: Cloth = [0.52, 0.31, 0.06, 0.06, 0.28, 1.1, 1.6]
/** Red, green and blue for every bit of light in that cloth, or black for no dye. */
export const dyeOf = (dye: Dye, cloth: Cloth) => dyes[dye] ? dyed(dyes[dye], cloth) : new Color(0)

export interface Bath { dye: { value: Color }; stuff: { value: Vector4 }; span: { value: Vector3 } }
/** What the shader of the cloth `of` ('jerkin:top') needs for `dye`; black leaves it as it was made. */
export function bath(of: string, dye: Dye): Bath {
  const cloth = measures[of] ?? [1, 1, 1, 0, 1, 0, 0]
  return {
    dye: { value: dyeOf(measures[of] ? dye : 'Made', cloth) },
    stuff: { value: new Vector4(cloth[0], cloth[1], cloth[2], cloth[5]) }, span: { value: new Vector3(cloth[3], cloth[4], cloth[6]) },
  }
}
/** In a shader: `bathed(c, h)` is the cloth `c`, `h` metres up, in its dye. */
export const bathing = `
  uniform vec3 dye, span; uniform vec4 stuff;
  ${worn}
  vec3 bathed(vec3 c, float h) {
    float light = dot(c, vec3(.25, .65, .1));
    return mix(c, dye * light, .92 * step(1e-5, dye.r + dye.g + dye.b) * worn(c / max(.0001, c.r + c.g + c.b), light, h, stuff, span));
  }
`
