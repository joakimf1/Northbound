// Things worth saving silver for. Residents make or sell improvements that
// change how the player's work goes, so the silver from trade and requests
// has somewhere to go (docs/SOAK_REPORT.md: without them it only piles up).
// Each is a dialogue topic with the maker, offered until bought; the gift to
// the hall can be given once a season. Owned improvements are a list in the
// world deltas. Prices and effects are PROPOSED balance.
import type { GameState } from '../save/session.ts'
import { dateOf } from '../simulation/calendar.ts'
import { residents } from '../world/roster.ts'
import { hasHolding } from '../world/holding-state.ts'
import { goods } from './traders.ts'

export const ownedId = 'ravnhavn:player/improvements'
const giftId = 'ravnhavn:hall/gift-season'
const silverPenny = 'northbound:silver-penny'

export type ImprovementId = 'iron-hooks' | 'plough-share' | 'salt-barrel' | 'own-boat' | 'hall-gift'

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
]

const improvementFor = (maker: string, topic: string) =>
  improvements.find((i) => i.maker === maker && i.topic === topic)

function ownedList(game: GameState): ImprovementId[] {
  const saved = game.deltas.get(ownedId)
  if (!Array.isArray(saved)) return []
  return saved.filter((x): x is ImprovementId => improvements.some((i) => i.id === x && !i.seasonal))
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
}
const nameOf = (item: string) => names[item] ?? item

export function buy(game: GameState, i: Improvement) {
  if (!available(game, i)) return
  const bag = game.bag.inventory
  if (bag.count(silverPenny) < i.silver) return `That is ${i.silver} silver, and you are short.`
  for (const m of i.materials ?? [])
    if (bag.count(m.item) < m.count) return `Bring me ${m.count} ${nameOf(m.item)} as well.`
  bag.take(silverPenny, i.silver)
  for (const m of i.materials ?? []) bag.take(m.item, m.count)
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
  (owns(game, 'iron-hooks') ? 0.85 : 1) * (owns(game, 'own-boat') ? 0.6 : 1)
export const ploughBonus = (game: GameState) => (owns(game, 'plough-share') ? 2 : 0)
export const keepDays = (game: GameState) => (owns(game, 'salt-barrel') ? 2 : 0)
