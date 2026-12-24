// What the traveller can wear: his tunic, his trousers with the shoes that go
// with them, and what he has over his shoulders. Each but his own was cut from
// one of the game's figures (tools/garments.ts); garments.ts puts them on him.
import type { Cloak } from './cloaks.ts'

export interface Garment {
  name: string
  about: string
  /** `garment-<file>.glb`; none for what his own model has on. */
  file?: string
}

export const tunics = {
  Travelling: { name: 'Travelling tunic', about: 'Dyed wool with a woven border. It takes the dye you choose.' },
  Work: { name: 'Work tunic', about: 'Torn brown wool over a linen shirt.', file: 'work-tunic' },
  Jerkin: { name: 'Leather jerkin', about: 'A woodsman’s jerkin, linen sleeves and bound forearms.', file: 'jerkin' },
  Hunter: { name: 'Hunter’s jacket', about: 'Sheepskin with a hood, over a green tunic.', file: 'hunter' },
  Winter: { name: 'Winter coat', about: 'Heavy, much-mended wool with a fur collar and a rope belt.', file: 'coat' },
  Mail: { name: 'Mail shirt', about: 'Riveted rings over a padded shirt.', file: 'mail' },
  Feast: { name: 'Feast tunic', about: 'Madder-red wool with gold borders and a blue shoulder cloth.', file: 'feast' },
} satisfies Record<string, Garment>
export type Tunic = keyof typeof tunics

export const trousers = {
  Travelling: { name: 'Travelling trousers', about: 'Brown wool with linen leg wraps and low shoes.' },
  Work: { name: 'Work trousers', about: 'Straight grey-green wool and ankle boots.', file: 'work-tunic' },
  Leather: { name: 'Leather trousers', about: 'Worn hide, strapped below the knee.', file: 'jerkin' },
  Hunter: { name: 'Hunter’s trousers', about: 'Grey wool, green leg wraps and soft boots.', file: 'hunter' },
  Woven: { name: 'Woven trousers', about: 'Wide, with a diamond weave, over turned shoes.', file: 'merchant' },
  Feast: { name: 'Feast trousers', about: 'Wide blue wool in tall riding boots.', file: 'feast' },
} satisfies Record<string, Garment>
export type Trousers = keyof typeof trousers

/** Those he can always choose; the wool cloak is an item in the bag. */
export const mantles = {
  None: { name: 'No cloak', about: 'Nothing over the shoulders.' },
  Fur: { name: 'Fur mantle', about: 'A pelt over the shoulders, held by two bronze clasps.' },
  Leather: { name: 'Leather mantle', about: 'A short shoulder cape of oiled hide.' },
  Scout: { name: 'Scout’s cloak', about: 'Green wool with a slanting hem.' },
  Voyager: { name: 'Voyager’s cloak', about: 'Long blue wool with a woven border.' },
  Herald: { name: 'Herald’s cloak', about: 'Red wool, gold borders and a pointed hem.' },
} satisfies Record<Exclude<Cloak, 'Wool'>, Garment>

/** The parts of his clothes he can change, by what a saved look calls them. */
export const wardrobe = { tunic: tunics, trousers, cloak: mantles }
export type Part = keyof typeof wardrobe
export const garment = (part: Part, choice: string): Garment => (wardrobe[part] as Record<string, Garment>)[choice]!
