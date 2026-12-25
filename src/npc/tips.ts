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
  /** One sentence at most, with its keys in brackets (src/ui/keys.ts). */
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
    text: '[X] Draw a blade  [B] Guard, then strike',
    when: (c) => c.hunted,
  },
  {
    id: 'gale',
    text: 'No boats leave in a gale. Cod will be dear tomorrow.',
    when: (c) => c.gale,
  },
  {
    id: 'aboard',
    text: 'Ease back to the mooring to tie up.',
    when: (c) => c.aboard,
  },
  {
    id: 'bag-full',
    text: 'Your bag is full. Sell some, or keep it in a chest at home.',
    when: (c) => c.bagFull,
  },
  {
    id: 'bow',
    text: '[Right click] Hold to draw  [Click] Shoot. Aim a little high.',
    when: (c) => c.aiming,
  },
  {
    id: 'blade',
    text: '[Click] Strike; hold for a heavy blow  [B] Guard  [Space] Dodge',
    when: (c) => c.drawn,
  },
  {
    id: 'cod',
    text: 'Fresh cod keeps three days. Sell it, or have Ottar dry it.',
    when: (c) => c.freshCod > 0,
  },
  {
    id: 'night',
    text: 'Night falls. An outlaw waits on the smallholding lane some nights.',
    when: (c) => c.hour >= 20.5 || c.hour < 4,
  },
  {
    id: 'rain',
    text: 'Cod bite sooner in the rain, but none dries.',
    when: (c) => c.wet && !c.gale,
  },
  {
    id: 'winter',
    text: 'Winter: no barley grows, and a flock eats from your chest.',
    when: (c) => c.season === 'winter',
  },
  {
    id: 'ice',
    text: 'The bight past the creek bears. Keep inside the spruce twigs.',
    when: (c) => !!c.ice,
  },
  {
    id: 'home',
    text: 'At your chest or workbench, press F and choose Manage farm to build, hire workers or raise sheep. The shed roof takes six boards.',
    when: (c) => c.holding,
  },
  {
    id: 'silver',
    text: 'Silver buys better gear. Ask people what they make.',
    when: (c) => c.silver >= 40,
  },
  {
    id: 'journal',
    text: '[L] Journal: your promises, and ideas for what to do',
    when: (c) => c.played >= 240,
  },
  {
    id: 'map',
    text: '[M] Map. Click it, and the compass points the way.',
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
