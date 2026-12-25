// The traveller himself, clothes apart: how his hair and beard are cut, and the
// colours of both, of his skin and of his eyes. A cut that is not his own comes
// from one of the game's figures (tools/hair.ts); garments.ts puts it on him
// and groom.ts colours it.

export interface Growth {
  name: string
  /** His own model's, this much longer in metres. */
  own?: number
  /** `hair-<file>.glb` or `beard-<file>.glb`. */
  file?: string
  /** How thick the stubble round it is, 0 to 1 of all that grows there. */
  stubble?: number
  /** It goes up under a helmet, for it hangs free of his neck. */
  goesUnder?: boolean
}

export const hairstyles = {
  Swept: { name: 'Swept back', own: 0 },
  Short: { name: 'Short', file: 'short', stubble: 0.6 },
  Fringe: { name: 'Short fringe', file: 'fringe', stubble: 0.6 },
  Parted: { name: 'Side parting', file: 'parted', stubble: 0.6 },
  Undercut: { name: 'Undercut', file: 'undercut', stubble: 0.75 },
  Tousled: { name: 'Tousled', file: 'tousled' },
  Shaggy: { name: 'Shaggy', file: 'shaggy' },
  Bobbed: { name: 'Chin length', file: 'bobbed' },
  Wavy: { name: 'Long and wavy', file: 'wavy' },
  Combed: { name: 'Combed back', file: 'combed' },
  Tied: { name: 'Tied at the neck', file: 'tied' },
  Tail: { name: 'High tail', file: 'tail', stubble: 0.8, goesUnder: true },
  Cropped: { name: 'Close-cropped', stubble: 0.9 },
  Shaven: { name: 'Shaven head', stubble: 0.1 },
} satisfies Record<string, Growth>
export type Hairstyle = keyof typeof hairstyles

export const beards = {
  Shaven: { name: 'Clean-shaven', stubble: 0 },
  Stubble: { name: 'Stubble', stubble: 0.4 },
  Moustache: { name: 'Moustache', file: 'moustache' },
  Goatee: { name: 'Goatee', file: 'goatee' },
  Boxed: { name: 'Close beard', file: 'boxed' },
  Trimmed: { name: 'Trimmed', own: -0.024 },
  Natural: { name: 'Natural', own: 0 },
  Full: { name: 'Full', own: 0.033 },
  Long: { name: 'Long', own: 0.065 },
  Pointed: { name: 'Pointed', file: 'pointed' },
  Curly: { name: 'Curly', file: 'curly' },
  Great: { name: 'Great beard', file: 'great' },
  Forked: { name: 'Forked', file: 'forked' },
  Braided: { name: 'Braided', file: 'braided' },
} satisfies Record<string, Growth>
export type Beard = keyof typeof beards

/** The first is his own. */
export const hairColours = {
  Flax: 0x6e5a42, Straw: 0xb0905a, Ash: 0x8b8171, Chestnut: 0x60402d, Umber: 0x3d2b20,
  Auburn: 0x74331f, Copper: 0x95502d, Raven: 0x302a2b, Silver: 0xbab7af, White: 0xe6e1d6,
}
export type HairColour = keyof typeof hairColours
/** His own beard is a little darker than his hair. */
const ownBeard = 0x5a402c
export const beardColours = { Same: 0, ...hairColours }
export type BeardColour = keyof typeof beardColours
export const beardColour = (beard: BeardColour, hair: HairColour) => {
  const colour = beard === 'Same' ? hair : beard
  return colour === 'Flax' ? ownBeard : hairColours[colour]
}

/** What his own skin is multiplied by: red, green, blue. */
export const complexions = {
  Fair: [1, 1, 1], Pale: [1.04, 1.24, 1.42], Ruddy: [0.98, 0.83, 0.8], Tanned: [0.74, 0.66, 0.57],
  Olive: [0.6, 0.64, 0.55], Brown: [0.36, 0.32, 0.28], Dark: [0.165, 0.15, 0.15],
} as const
export type Complexion = keyof typeof complexions

export const eyeColours = { Grey: 0, Blue: 0x5d8fc0, Green: 0x6a8f56, Hazel: 0x9a7436, Brown: 0x5f3d22 }
export type EyeColour = keyof typeof eyeColours
