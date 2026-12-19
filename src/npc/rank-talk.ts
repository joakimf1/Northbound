// Residents react to rank (night list item 7). Rank itself is read from the
// game (src/economy/rank.ts): cottar, freeholder, hersir. This adds what the
// village makes of it:
// - Each resident, the first time you speak to them at a new rank, says
//   something about it in place of their greeting (once per rank; never while
//   they count you a rival). The flag 'hailed:<speaker>:<rank>' marks it said.
// - Ulf and Hallvard address a hersir as one from then on.
// - A new rank is news: Hallvard tells it, and it spreads as a rumour
//   (src/npc/rumours.ts) that warms everyone a little. `noticeRank` runs from
//   the play tick; the last rank told is the delta 'ravnhavn:player/rank-told'.
// The text is working text, not approved lore.
import type { GameState } from '../save/session.ts'
import { rank, type Rank } from '../economy/rank.ts'
import { metFlag } from './dialogue.ts'
import { tell } from './rumours.ts'

export const toldId = 'ravnhavn:player/rank-told'
export const hailedFlag = (speaker: string, at: Rank) => `hailed:${speaker}:${at}`
const order: readonly Rank[] = ['traveller', 'cottar', 'freeholder', 'hersir']
const hallvard = 'ravnhavn:npc/chieftain'
const ulf = 'ravnhavn:npc/guard'

type Lines = Partial<Record<Rank, string>>

/** What each resident says the first time they see you at a rank. */
export const hails: Readonly<Record<string, Lines>> = {
  [hallvard]: {
    cottar: 'Settled in? Keep the roof mended and the field turned, and the land is yours to work.',
    freeholder: 'Freeholder. You hold of no one now, not even of me. Use it well.',
    hersir: 'My hersir. When the hall calls, I will look for you first.',
  },
  'ravnhavn:npc/wise-woman': {
    cottar: 'The smallholding takes to you, I think. Houses know who lives in them.',
    freeholder: 'Land of your own. Your grandchildren will thank you, if you have any.',
    hersir: 'An oath is a heavy thing. Carry it straight and it will not bend your back.',
  },
  [ulf]: {
    cottar: 'So you are staying. Then you are no stranger here any more. Mind the hall’s peace all the same.',
    freeholder: 'Freeholder now, they say. I will stop asking your business.',
    hersir: 'Hersir. The watch is yours to ask about, any hour.',
  },
  'ravnhavn:npc/smith': {
    cottar: 'You have the old smallholding? Its door hinge is my work. Bring it here when it rusts through.',
    freeholder: 'A freeholder needs tools that last. Come to me, not to the traders.',
    hersir: 'Hersir. Anything you bring me gets an edge first, before the rest.',
  },
  'ravnhavn:npc/shipwright': {
    cottar: 'A neighbour above the farms, then. Good. The village needs hands that stay.',
    freeholder: 'Freehold land. Now all you want is a keel under you, and you are a fjord man.',
    hersir: 'Hallvard’s hersir. My father built for the last one. I would build for you.',
  },
  'ravnhavn:npc/fisherman': {
    cottar: 'You took the smallholding? You will still want fish. They do not grow in barley.',
    freeholder: 'Freeholder. Not bad for someone who came off a trader’s boat with one chest.',
    hersir: 'A hersir who has gutted cod at my racks. That is a story I will tell.',
  },
  'ravnhavn:npc/merchant': {
    cottar: 'A cottar now. You will be buying salt and iron and selling what the land gives. Come to me first.',
    freeholder: 'Freeholders pay their debts and are owed theirs. I like doing business with freeholders.',
    hersir: 'Hersir. I will keep my best for you, and I will still haggle.',
  },
  'ravnhavn:npc/farmer-woman': {
    cottar: 'The smallholding has good soil above the stones. Turn it before the weeds do and it will feed you.',
    freeholder: 'Your own land. Mine has been in my family four lifetimes. Look after it and it looks after you.',
    hersir: 'Hersir! Then I expect you at the harvest, not off at sea.',
  },
  'ravnhavn:npc/hunter': {
    cottar: 'Up the lane now? The woods begin at your door. Tell me if anything big comes near your fence.',
    freeholder: 'Freeholder. Then you can hunt your own land without asking anyone.',
    hersir: 'A hersir who can draw a bow. Hallvard chose well.',
  },
  'ravnhavn:npc/labourer': {
    cottar: 'You got a roof before I did. Well. Good for you.',
    freeholder: 'Your own land! I carry boards for other men, and you came north with one chest.',
    hersir: 'Hersir. If you ever need a strong back, I am still here.',
  },
}

/** Said in place of the usual greeting at a rank, once the hail is spent. */
export const addresses: Readonly<Record<string, Lines>> = {
  [hallvard]: { hersir: 'My hersir. Sit, if you have the time. What is it?' },
  [ulf]: { hersir: 'Hersir. All quiet on the watch.' },
}

/**
 * The line a resident opens with because of your rank, or undefined for
 * their usual greeting. Marks a hail said.
 */
export function hailFor(game: GameState, speaker: string) {
  const at = rank(game)
  if (at === 'traveller' || game.standing.attitude(speaker) === 'rival') return undefined
  const flag = hailedFlag(speaker, at)
  const hail = hails[speaker]?.[at]
  if (hail && !game.standing.has(flag)) {
    game.standing.apply(speaker, { kind: 'flag', id: flag })
    return hail
  }
  return game.standing.has(metFlag(speaker)) ? addresses[speaker]?.[at] : undefined
}

function told(game: GameState): Rank {
  const saved = game.deltas.get(toldId)
  return order.find((r) => r === saved) ?? 'traveller'
}

/**
 * Starts the rumour of a new rank once, when the player has risen above the
 * last one told. Returns the rank told, or undefined.
 */
export function noticeRank(game: GameState) {
  const now = rank(game)
  if (order.indexOf(now) <= order.indexOf(told(game))) return undefined
  game.deltas.set(toldId, now)
  if (now !== 'traveller') tell(game, now, hallvard)
  return now
}
