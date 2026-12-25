// Things worth saving silver for. Residents make or sell improvements that
// change how the player's work goes, so the silver from trade and requests
// has somewhere to go (docs/SOAK_REPORT.md: without them it only piles up).
// Each is a dialogue topic with the maker, offered until bought; the gift to
// the hall can be given once a season. Owned improvements are a list in the
// world deltas. The larger purchases (the field, the storehouse, the flock
// and the færing) are here too; docs/PROPERTY.md has the plan. Materials are
// taken from the bag first, then the smallholding chest. Prices and effects
// are PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { dateOf } from '../simulation/calendar.ts'
import { residents } from '../world/roster.ts'
import { hasHolding } from '../world/holding-state.ts'
import { sigrid } from '../world/market-day.ts'
import { hallBuilt, holdingCount, takeGoods } from './longhouse.ts'
import { ownedId, ownedIds, storeWork } from './owned.ts'
import { goods } from './traders.ts'

export { ownedId }
const giftId = 'ravnhavn:hall/gift-season'
const silverPenny = 'northbound:silver-penny'

export type ImprovementId =
  | 'iron-hooks'
  | 'plough-share'
  | 'salt-barrel'
  | 'own-boat'
  | 'hall-gift'
  | 'lower-field'
  | 'storehouse'
  | 'flock'
  | 'faering'
  | 'freehold'
  | 'high-seat'
  | 'hangings'
  | 'horns'
  | 'own-knarr'

export interface Improvement {
  id: ImprovementId
  name: string
  /** Resident who makes or sells it, and the dialogue topic. */
  maker: string
  topic: string
  silver: number
  materials?: { item: string; count: number }[]
  /** What it does, for the journal. */
  effect: string
  /** Offered only when this holds. */
  requires?: (game: GameState) => boolean
  /** What the maker says on handing it over. */
  say: string
  /** Given again each season rather than owned. */
  seasonal?: boolean
}

export const improvements: readonly Improvement[] = [
  {
    id: 'iron-hooks',
    name: 'Iron hooks',
    maker: 'ravnhavn:npc/smith',
    topic: 'hooks',
    silver: 25,
    effect: 'Bites last longer and the fishing ground rests less between catches.',
    say: 'Barbed and tempered. Your cod will not shake these.',
  },
  {
    id: 'plough-share',
    name: 'Iron plough share',
    maker: 'ravnhavn:npc/smith',
    topic: 'plough',
    silver: 30,
    materials: [{ item: goods.iron, count: 2 }],
    effect: 'Two more sheaves from every barley harvest.',
    requires: (game) => hasHolding(game),
    say: 'Your own iron, my work. Turn the ground deep and it will pay you back.',
  },
  {
    id: 'salt-barrel',
    name: 'Salt barrel',
    maker: 'ravnhavn:npc/merchant',
    topic: 'barrel',
    silver: 20,
    effect: 'Fresh cod keeps two days longer.',
    say: 'Pack them in layers with the salt between. They keep, as long as you do not open it every hour.',
  },
  {
    id: 'own-boat',
    name: 'A boat of your own',
    maker: 'ravnhavn:npc/shipwright',
    topic: 'own-boat',
    silver: 120,
    materials: [{ item: goods.board, count: 10 }],
    effect: 'Two lines out: the fishing ground rests far less between catches.',
    requires: (game) => game.standing.quest('ravnhavn:quest/missing-boat') === 'done',
    say: 'After what you did for Ottar’s boat, I will build yours with care. Two thwarts and room for a second line. She is tied beside his.',
  },
  {
    id: 'hall-gift',
    name: 'Gift to the hall',
    maker: 'ravnhavn:npc/chieftain',
    topic: 'gift',
    silver: 50,
    effect: 'Everyone in Ravnhavn thinks a little better of you. Once a season.',
    seasonal: true,
    say: 'Silver for the hall’s table and the hall’s ship. This will be remembered at every hearth.',
  },
  {
    id: 'lower-field',
    name: 'The lower field',
    maker: 'ravnhavn:npc/chieftain',
    topic: 'field',
    silver: 220,
    effect: 'Four more sheaves from every barley harvest, and twice the barley from a hired hand.',
    requires: (game) => hasHolding(game),
    say: 'The strip below your house runs down to the stream. It has lain fallow since old Grim died. Plough it, and it is yours as long as you keep it.',
  },
  {
    id: 'storehouse',
    name: 'A storehouse',
    maker: 'ravnhavn:npc/shipwright',
    topic: 'storehouse',
    silver: 140,
    materials: [{ item: goods.board, count: 8 }],
    effect: 'The smallholding chest holds 30 stacks instead of 12.',
    requires: (game) => hasHolding(game) && !game.deltas.has(storeWork),
    say: 'Raised on posts, so the damp and the mice stay out. Your chest goes inside, and there is room for a season’s work around it.',
  },
  {
    id: 'flock',
    name: 'Six ewes',
    maker: sigrid,
    topic: 'flock',
    silver: 160,
    effect: 'A wool a day into the chest, from spring to autumn.',
    requires: (game) => hasHolding(game),
    say: 'Six good ewes. They know the hill above your house better than you do. Shear them when the fleece hangs, and they will keep you in wool.',
  },
  {
    id: 'faering',
    name: 'A færing with a fish well',
    maker: 'ravnhavn:npc/shipwright',
    topic: 'faering',
    silver: 300,
    materials: [
      { item: goods.board, count: 12 },
      { item: goods.iron, count: 2 },
    ],
    effect: 'Three lines out, and a well that keeps 36 cod alive when your bag is full.',
    requires: (game) => owns(game, 'own-boat'),
    say: 'Four oars and a well amidships with holes to the sea. Your cod swim home with you and keep until you land them.',
  },
  // The long road (docs/LONG_TERM.md).
  {
    id: 'freehold',
    name: 'The freehold of your land',
    maker: 'ravnhavn:npc/chieftain',
    topic: 'freehold',
    silver: 600,
    effect: 'The smallholding and the lower field are yours, not the hall’s: the levy instead of rent, and you may build a longhouse.',
    requires: (game) =>
      hasHolding(game) && owns(game, 'lower-field') && game.standing.friendshipWith('ravnhavn:npc/chieftain') >= freeholdFriendship,
    say: 'Then it is yours, and your children’s after you. A freeholder pays the levy and stands with the hall when it calls. Do not forget either.',
  },
  {
    id: 'high-seat',
    name: 'A carved high seat',
    maker: 'ravnhavn:npc/shipwright',
    topic: 'high-seat',
    silver: 220,
    materials: [{ item: goods.board, count: 10 }],
    effect: 'Every feast in your hall warms the village one more.',
    requires: (game) => hallBuilt(game),
    say: 'Two posts carved with the Raven and the fjord. Sit in it and people will look at you differently.',
  },
  {
    id: 'hangings',
    name: 'Wall hangings of woven wool',
    maker: sigrid,
    topic: 'hangings',
    silver: 90,
    materials: [{ item: goods.wool, count: 20 }],
    effect: 'Every feast in your hall warms the village one more.',
    requires: (game) => hallBuilt(game),
    say: 'Woven over a winter, from your own fleece. Hang them where the draught comes in, and where people can see them.',
  },
  {
    id: 'horns',
    name: 'Silver-mounted drinking horns',
    maker: 'ravnhavn:npc/smith',
    topic: 'horns',
    silver: 180,
    materials: [{ item: goods.iron, count: 2 }],
    effect: 'Every feast in your hall warms the village one more.',
    requires: (game) => hallBuilt(game),
    say: 'Twelve horns, rimmed and footed with silver. A guest who drinks from one will tell of it.',
  },
  // A ship of your own (src/economy/voyage.ts).
  {
    id: 'own-knarr',
    name: 'A knarr of your own',
    maker: 'ravnhavn:npc/shipwright',
    topic: 'own-knarr',
    silver: 900,
    materials: [
      { item: goods.board, count: 30 },
      { item: goods.iron, count: 6 },
    ],
    effect: 'A trading ship: Asmund sends her to market with the goods in your chest.',
    requires: (game) => owns(game, 'freehold'),
    say: 'A deep-bellied knarr, oak-keeled, with a hold for a season’s goods. She will be tied at my yard. Ask Asmund where to send her; he knows the markets.',
  },
]
/** Friendship with Hallvard before he sells the freehold. */
export const freeholdFriendship = 20

const improvementFor = (maker: string, topic: string) =>
  improvements.find((i) => i.maker === maker && i.topic === topic)

function ownedList(game: GameState): ImprovementId[] {
  return ownedIds(game).filter((x): x is ImprovementId => improvements.some((i) => i.id === x && !i.seasonal))
}
export const owns = (game: GameState, id: ImprovementId) => ownedList(game).includes(id)

const seasonKey = (game: GameState) => {
  const d = dateOf(game.clock.state.seconds)
  return `${d.year}-${d.season}`
}

/** Offered right now: not owned (or not given this season) and its requirement met. */
export function available(game: GameState, i: Improvement) {
  if (i.requires && !i.requires(game)) return false
  if (i.seasonal) return game.deltas.get(giftId) !== seasonKey(game)
  return !owns(game, i.id)
}

/** The prompt shown for the topic, with the price. */
export function priceText(i: Improvement) {
  const parts = [`${i.silver} silver`, ...(i.materials ?? []).map((m) => `${m.count} ${nameOf(m.item)}`)]
  return parts.join(', ')
}
const names: Record<string, string> = {
  [goods.iron]: 'iron bars',
  [goods.board]: 'pine boards',
  [goods.wool]: 'wool',
}
const nameOf = (item: string) => names[item] ?? item

export function buy(game: GameState, i: Improvement) {
  if (!available(game, i)) return
  const bag = game.bag.inventory
  if (bag.count(silverPenny) < i.silver) return `That is ${i.silver} silver, and you are short.`
  // Materials come from the bag first, then the smallholding chest.
  for (const m of i.materials ?? [])
    if (holdingCount(game, m.item) < m.count) return `Bring me ${m.count} ${nameOf(m.item)} as well.`
  if (!takeGoods(game, i.materials ?? [])) return
  bag.take(silverPenny, i.silver)
  if (i.seasonal) {
    game.deltas.set(giftId, seasonKey(game))
    for (const r of residents) game.standing.apply(r.id, { kind: 'friendship', delta: 4 })
  } else game.deltas.set(ownedId, [...ownedList(game), i.id])
  return i.say
}

/** Dialogue: hides improvement topics that are bought or not yet possible. */
export function offersImprovement(game: GameState, speaker: string, topic: string) {
  const i = improvementFor(speaker, topic)
  return !i || available(game, i)
}
export function improvementReply(game: GameState, speaker: string, topic: string) {
  const i = improvementFor(speaker, topic)
  return i && buy(game, i)
}
export function improvementPrompt(_game: GameState, speaker: string, topic: string) {
  const i = improvementFor(speaker, topic)
  return i && `${promptOf(i)} (${priceText(i)})`
}
const prompts: Record<ImprovementId, string> = {
  'iron-hooks': 'Could you forge me iron hooks?',
  'plough-share': 'Could you make me a plough share?',
  'salt-barrel': 'Do you have a salt barrel for my catch?',
  'own-boat': 'Would you build me a boat of my own?',
  'hall-gift': 'I would give a gift to the hall.',
  'lower-field': 'Would you sell me the field below my house?',
  storehouse: 'Would you build me a storehouse at my holding?',
  flock: 'Would you sell me a few of your sheep?',
  faering: 'Would you build me a bigger boat?',
  freehold: 'Would you sell me the freehold of my land?',
  'high-seat': 'Would you carve me a high seat for my hall?',
  hangings: 'Would you weave hangings for my hall from my wool?',
  horns: 'Would you make me drinking horns mounted in silver?',
  'own-knarr': 'Would you build me a trading ship, a knarr of my own?',
}
const promptOf = (i: Improvement) => prompts[i.id]

/** Journal: what the player owns, and what is on offer. */
export function improvementNotes(game: GameState) {
  const owned = ownedList(game).map((id) => improvements.find((i) => i.id === id)!)
  const offered = improvements.filter((i) => available(game, i))
  return {
    owned: owned.map((i) => `${i.name}: ${i.effect}`),
    offered: offered.map(
      (i) => `${residents.find((r) => r.id === i.maker)?.name ?? 'Someone'} · ${i.name} (${priceText(i)}): ${i.effect}`,
    ),
  }
}

// Effects, read by the systems they change.
/** Extra seconds a bite lasts. */
export const hookBonus = (game: GameState) => (owns(game, 'iron-hooks') ? 0.8 : 0)
/** Factor on the rest between catches. */
export const restFactor = (game: GameState) =>
  (owns(game, 'iron-hooks') ? 0.85 : 1) * (owns(game, 'own-boat') ? 0.6 : 1) * (owns(game, 'faering') ? 0.75 : 1)
export const ploughBonus = (game: GameState) => (owns(game, 'plough-share') ? 2 : 0)
/** Extra sheaves from every barley harvest. */
export const fieldBonus = (game: GameState) => (owns(game, 'lower-field') ? 4 : 0)
/** Live cod the færing's well holds; none without one. */
export const wellSize = (game: GameState) => (owns(game, 'faering') ? 36 : 0)
export const keepDays = (game: GameState) => (owns(game, 'salt-barrel') ? 2 : 0)
