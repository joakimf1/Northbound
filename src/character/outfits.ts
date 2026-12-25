// Clothes and faces for the rigged Community figures (figures.ts), so one
// model can be several people. This is only the measurements and the dyes;
// dress.ts puts them on. No outfit adds a texture or a file.
export type Figure = 'outlaw' | 'raider-chief' | 'raider-hooded' | 'raider-masked' |
  'settler-smith' | 'settler-woodsman' | 'settler-hand' | 'settler-elder' |
  'settler-widow' | 'settler-wife' | 'settler-maid'
export const weaves = ['plain', 'bands', 'stripes', 'checks'] as const
export type Weave = (typeof weaves)[number]

/**
 * Where a garment is on the model: its share of red and green (blue is the
 * rest), how far a thread may stray from that, its darkest and lightest
 * thread, and the heights in metres it is worn between, at rest.
 */
export type Cloth = readonly [red: number, green: number, stray: number, dark: number, light: number, low: number, high: number]
/** Beard and brows: lowest and highest point, half the width, how far forward, the hair's own lightness. */
type Hair = readonly [low: number, high: number, half: number, front: number, own: number]

/** The front of the body between two heights, and half its width at the top and at the bottom. */
type Apron = readonly [top: number, bottom: number, halfTop: number, halfBottom: number]

/** With an apron, that is the whole of the second garment, stains and all. */
export const wardrobe: Readonly<Record<Figure, { main: Cloth; second: Cloth; hair?: Hair; apron?: Apron }>> = {
  // The coat, and the leg wraps with the cap.
  outlaw: { main: [0.55, 0.28, 0.075, 0.004, 0.1, 0.4, 1.53], second: [0.44, 0.32, 0.04, 0.012, 0.3, 0.13, 0.52], hair: [1.5, 1.69, 0.085, 0.02, 0.05] },
  // The linen shirt, and the trousers.
  'raider-chief': { main: [0.42, 0.33, 0.045, 0.1, 0.6, 0.55, 1.52], second: [0.44, 0.32, 0.05, 0.03, 0.2, 0.3, 0.72], hair: [1.4, 1.79, 0.1, 0.03, 0.3] },
  // Hood, cape and trousers, and the tunic under them.
  'raider-hooded': { main: [0.4, 0.34, 0.035, 0.014, 0.1, 0.3, 1.8], second: [0.45, 0.33, 0.035, 0.06, 0.26, 0.6, 1.3], hair: [1.45, 1.57, 0.07, 0.03, 0.02] },
  // Everything light, and the dark cloth of the mask, sash and wraps.
  'raider-masked': { main: [0.42, 0.32, 0.03, 0.1, 0.42, 0.3, 1.8], second: [0.46, 0.315, 0.04, 0.018, 0.085, 0.1, 1.6] },
  // The shirt, and the trousers. The apron stays leather.
  'settler-smith': { main: [0.42, 0.34, 0.045, 0.05, 0.3, 0.95, 1.53], second: [0.45, 0.33, 0.035, 0.016, 0.06, 0.15, 0.66], hair: [1.5, 1.8, 0.14, -0.2, 0.025] },
  // The vest, and the shirt.
  'settler-woodsman': { main: [0.57, 0.275, 0.1, 0.006, 0.08, 0.85, 1.52], second: [0.425, 0.33, 0.035, 0.13, 0.45, 0.4, 1.5], hair: [1.52, 1.79, 0.14, -0.2, 0.05] },
  // The tunic, and the trousers.
  'settler-hand': { main: [0.405, 0.33, 0.035, 0.15, 0.65, 0.72, 1.4], second: [0.455, 0.32, 0.035, 0.04, 0.25, 0.3, 0.88], hair: [1.52, 1.76, 0.14, -0.2, 0.06] },
  // The coat, and the leg wraps.
  'settler-elder': { main: [0.385, 0.35, 0.035, 0.03, 0.13, 0.4, 1.5], second: [0.39, 0.33, 0.03, 0.09, 0.3, 0.1, 0.62], hair: [1.45, 1.76, 0.14, -0.2, 0.15] },
  // The dress, and the apron over it.
  'settler-widow': { main: [0.36, 0.335, 0.075, 0.008, 0.028, 0.25, 1.35], second: [0.42, 0.33, 0.035, 0.046, 0.11, 0.25, 1.02], hair: [1.4, 1.63, 0.14, -0.2, 0.09] },
  // The dress, and the headscarf.
  'settler-wife': { main: [0.25, 0.32, 0.075, 0.013, 0.06, 0.08, 1.35], second: [0.43, 0.32, 0.035, 0.1, 0.35, 1.34, 1.66] },
  // The dress, and the apron over it.
  'settler-maid': { main: [0.39, 0.34, 0.04, 0.01, 0.06, 0.25, 1.37], second: [0.4, 0.34, 0.035, 0.065, 0.2, 0.25, 1.36], apron: [1.23, 0.455, 0.1, 0.235] },
}

/**
 * Eyes, for blinking and speech: how far to the side of the middle, how high,
 * half the distance between them, and how light the skin is.
 */
export const eyes: Partial<Record<Figure, readonly [side: number, up: number, half: number, tone: number]>> = {
  outlaw: [0.002, 1.647, 0.036, 1],
  'raider-chief': [0.001, 1.782, 0.034, 1],
  'settler-smith': [0, 1.666, 0.031, 1],
  'settler-woodsman': [-0.005, 1.657, 0.032, 1],
  'settler-hand': [0, 1.631, 0.03, 1.1],
  'settler-elder': [-0.007, 1.617, 0.03, 1],
  'settler-widow': [0.001, 1.486, 0.03, 1],
  'settler-wife': [0, 1.53, 0.028, 1],
  'settler-maid': [0, 1.503, 0.031, 1.1],
}

export interface Outfit {
  /** Dye of the main garment. Without one it keeps its own colour. */
  main?: number
  /** Dye of the second garment. */
  second?: number
  weave?: Weave
  /** The other thread of a woven pattern. */
  thread?: number
  hair?: number
  /** 1 is the model's own complexion, less is darker and more weathered. */
  skin?: number
  /** Mud up the legs and hem, 0 to 1. */
  mud?: number
  /** Height beside the model's own. */
  build?: number
}

// Muted plant dyes, undyed wool and iron-black, as in the residents' clothes.
const madder = 0x7a3527, woad = 0x3d5468, weld = 0x94793f, moss = 0x55603a, bark = 0x5a4029,
  walnut = 0x3c2c21, ash = 0x77736a, soot = 0x34322f, linen = 0xa99d85, heather = 0x5d4a5a, pine = 0x3b4529
const fair = 0xb08a55, copper = 0x8a4526, brown = 0x4d3322, black = 0x1d1815, grey = 0x86817a

/** `own` is the model as it came. Every other name is another person. */
export const outfits = {
  outlaw: {
    own: { mud: 0.35 },
    drover: { main: woad, second: linen, weave: 'bands', thread: ash, hair: fair, build: 1.02 },
    charcoal: { main: soot, second: walnut, hair: black, skin: 0.8, mud: 0.7, build: 0.98 },
    pedlar: { main: moss, second: weld, weave: 'checks', thread: walnut, hair: copper, mud: 0.2 },
    farmhand: { main: madder, second: ash, hair: brown, skin: 0.9, mud: 0.5, build: 0.97 },
    // On the roads behind a shield (brigands.ts).
    reaver: { main: heather, second: soot, hair: fair, skin: 0.94, mud: 0.55, build: 1.01 },
    housecarl: { main: bark, second: madder, weave: 'bands', thread: soot, hair: brown, mud: 0.3, build: 1.03 },
    wrecker: { main: pine, second: ash, weave: 'stripes', thread: walnut, hair: grey, skin: 0.86, mud: 0.6, build: 0.99 },
  },
  'raider-chief': {
    own: { mud: 0.3 },
    trapper: { main: moss, second: bark, hair: copper, skin: 0.9, mud: 0.6, build: 0.98 },
    skipper: { main: woad, second: soot, weave: 'bands', thread: linen, hair: fair },
    headman: { main: madder, second: walnut, weave: 'stripes', thread: weld, hair: brown, build: 1.01 },
    hermit: { main: heather, second: ash, hair: grey, skin: 0.82, mud: 0.8, build: 0.96 },
  },
  'raider-hooded': {
    own: { mud: 0.3 },
    forester: { main: bark, second: moss, hair: copper, mud: 0.6, build: 1.02 },
    pilgrim: { main: ash, second: linen, weave: 'bands', thread: walnut, hair: grey, build: 0.97 },
    ferryman: { main: woad, second: ash, hair: brown, skin: 0.88, build: 1.01 },
    exile: { main: madder, second: soot, weave: 'checks', thread: walnut, hair: black, skin: 0.78, mud: 0.7 },
  },
  'raider-masked': {
    own: { mud: 0.3 },
    poacher: { main: moss, second: walnut, mud: 0.6 },
    scout: { main: walnut, second: madder, skin: 0.85, mud: 0.4, build: 1.02 },
    courier: { main: woad, second: soot, weave: 'stripes', thread: ash, build: 0.98 },
    herder: { main: weld, second: bark, weave: 'checks', thread: bark, mud: 0.5 },
  },
  'settler-smith': {
    own: { mud: 0.25 },
    boatbuilder: { main: weld, second: woad, hair: copper, build: 0.98 },
    miller: { main: linen, second: ash, hair: grey, mud: 0.1, build: 0.97 },
    ironmonger: { main: madder, second: soot, hair: grey, mud: 0.2, build: 1.01 },
  },
  'settler-woodsman': {
    own: { mud: 0.3 },
    watchman: { main: woad, second: ash, hair: fair, mud: 0.2, build: 1.02 },
    sawyer: { main: moss, second: weld, hair: black, skin: 0.9, mud: 0.3, build: 0.98 },
  },
  'settler-hand': {
    own: { mud: 0.35 },
    forester: { main: pine, second: walnut, hair: black, mud: 0.5, build: 1.02 },
    fisher: { main: woad, second: soot, weave: 'bands', thread: linen, hair: fair, mud: 0.2 },
  },
  'settler-elder': {
    own: { mud: 0.35 },
    skald: { main: madder, second: walnut, hair: grey, build: 1.01 },
    beggar: { main: ash, second: bark, skin: 0.85, mud: 0.8, build: 0.96 },
  },
  'settler-widow': {
    own: { mud: 0.2 },
    herbalist: { main: moss, second: linen, hair: brown, mud: 0.3, build: 1.01 },
    dealer: { main: madder, second: walnut, weave: 'bands', thread: weld, hair: fair, build: 1.03 },
    hillwife: { main: heather, second: ash, mud: 0.4, build: 0.98 },
  },
  'settler-wife': {
    own: { mud: 0.15 },
    provisioner: { main: moss, second: weld, mud: 0.2, build: 1.02 },
    spinner: { main: heather, second: ash, weave: 'stripes', thread: ash, mud: 0.2, build: 0.98 },
    farmer: { main: weld, second: linen, mud: 0.25, build: 1.01 },
  },
  'settler-maid': {
    own: { mud: 0.3 },
    curer: { main: woad, second: linen, mud: 0.2, build: 1.02 },
    cook: { main: madder, second: linen, build: 0.99 },
    burner: { main: bark, second: soot, skin: 0.85, mud: 0.7, build: 0.98 },
  },
} as const satisfies Record<Figure, Record<string, Outfit>>
export type OutfitName<F extends Figure = Figure> = F extends Figure ? keyof (typeof outfits)[F] : never
