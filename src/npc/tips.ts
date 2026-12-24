// First-time tips (the owner's night list, item 2): a short note the first
// time something happens that a newcomer may not understand: the first night,
// rain, a gale, a full bag, a boat, a drawn blade, the bow, wolves, winter,
// silver to spend, the smallholding, and each kind of raider. Each is shown
// once per game and kept in the world deltas, so a new game shows them again
// and a save remembers.
// Pure: main.ts builds the context each second and shows what this returns.
import { manners, type Manner } from '../combat/manners.ts'
import type { GameState } from '../save/session.ts'
import type { Season } from '../simulation/calendar.ts'

export const seenId = 'ravnhavn:player/tips-seen'
/** Real seconds between two tips, so one can be read before the next. */
export const tipGap = 20
/** Real seconds a tip stays up. */
export const tipShown = 9

/** What main.ts knows this second. */
export interface TipContext {
  /** Hour of the day, 0–24. */
  hour: number
  season: Season
  /** The bight past the creek bears (src/seafaring/ice.ts). */
  ice?: boolean
  wet: boolean
  gale: boolean
  aboard: boolean
  bagFull: boolean
  freshCod: number
  silver: number
  holding: boolean
  drawn: boolean
  aiming: boolean
  /** Wolves or the bear are after the player. */
  hunted: boolean
  /** How the raider fights who is after the player. */
  facing?: Manner
  /** Real seconds played this game. */
  played: number
}

export interface Tip {
  id: string
  text: string
  /** Of no use a while later, so it does not wait for the last one to be read. */
  now?: boolean
  when(c: TipContext): boolean
}

export const tips: readonly Tip[] = [
  ...Object.entries(manners).map(([manner, { advice }]) => ({
    id: 'raider-' + manner,
    text: advice,
    now: true,
    when: (c: TipContext) => c.facing === manner,
  })),
  {
    id: 'hunted',
    text: 'Wolves hunt in pairs and the bear hits hard. With a blade drawn (X), hold B to guard and strike between their attacks, or get back onto the trail.',
    when: (c) => c.hunted,
  },
  {
    id: 'gale',
    text: 'A gale: no boat leaves the pier today, the ferry included. Tomorrow cod will be short, and dear at the market.',
    when: (c) => c.gale,
  },
  {
    id: 'aboard',
    text: 'In a boat, W and S row and A and D steer. Ease back to the mooring and press F to tie up.',
    when: (c) => c.aboard,
  },
  {
    id: 'bag-full',
    text: 'Your bag is full. Sell at the market, or keep goods in the chest at your smallholding once you have one. I opens the bag.',
    when: (c) => c.bagFull,
  },
  {
    id: 'bow',
    text: 'Hold the right mouse button to draw the bow, then press Z or click to shoot. Allow for the drop. Walk up to an arrow in the straw and press F to pull it out.',
    when: (c) => c.aiming,
  },
  {
    id: 'blade',
    text: 'Click again and again for a string of strokes. Hold the button for a heavy blow, which goes through a guard. Hold B to guard, and press Space to step out of the way.',
    when: (c) => c.drawn,
  },
  {
    id: 'cod',
    text: 'Fresh cod keeps about three days. Sell it to Asmund, or ask Ottar to hang it on his racks to dry.',
    when: (c) => c.freshCod > 0,
  },
  {
    id: 'night',
    text: 'Night falls. Ravnhavn gathers in the longhouse, then goes to bed. Some nights an outlaw waits on the lane to the smallholding, and the burial mound is no place to be after dark.',
    when: (c) => c.hour >= 20.5 || c.hour < 4,
  },
  {
    id: 'rain',
    text: 'Rain: the cod bite sooner, but the drying racks stop. Ask Ottar whether the weather will hold, or look in the journal (L).',
    when: (c) => c.wet && !c.gale,
  },
  {
    id: 'winter',
    text: 'Winter. Barley will not grow, and a flock eats barley from your chest.',
    when: (c) => c.season === 'winter',
  },
  {
    id: 'ice',
    text: 'The bight past the creek has frozen hard enough to walk on. Keep inside the spruce twigs. Cut a hole with N and lower your line with F.',
    when: (c) => !!c.ice,
  },
  {
    id: 'home',
    text: 'Your smallholding: the chest keeps goods, the workbench planes timber into boards, and the plot grows barley. The shed roof wants six boards.',
    when: (c) => c.holding,
  },
  {
    id: 'silver',
    text: 'Silver buys improvements: iron hooks from Torstein, a salt barrel from Asmund, in time a boat from Eirik. Ask people what they make.',
    when: (c) => c.silver >= 40,
  },
  {
    id: 'journal',
    text: 'The journal (L) keeps what you have promised, ideas for what to do, and how people regard you.',
    when: (c) => c.played >= 240,
  },
  {
    id: 'map',
    text: 'M opens the map. Click it to set a marker, and the compass at the top points the way.',
    when: (c) => c.played >= 480,
  },
]

export function seenTips(game: GameState): string[] {
  const saved = game.deltas.get(seenId)
  return Array.isArray(saved) ? saved.filter((s): s is string => typeof s === 'string') : []
}

/**
 * The tip to show now, marked seen, or undefined. `since` is the real
 * seconds since the last tip; within `tipGap` of it only what cannot wait.
 */
export function nextTip(game: GameState, c: TipContext, since: number) {
  const seen = new Set(seenTips(game))
  const tip = tips.find((t) => (t.now || since >= tipGap) && !seen.has(t.id) && t.when(c))
  if (!tip) return
  game.deltas.set(seenId, [...seen, tip.id])
  return tip
}
