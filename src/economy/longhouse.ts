// The player's longhouse and the feasts held in it (docs/LONG_TERM.md). A
// freeholder asks Eirik to build it in four stages: each is paid in silver
// when it starts, takes its materials from the bag and then the smallholding
// chest, and stands after some days of the crew's work. Once it stands,
// Hallvard proclaims a feast in it once a season; the first feast at Yule
// opens the way to the hersir oath (src/economy/rank.ts). Completion is a
// pure function of the day, so a loaded save or skipped time agrees; the
// estate (src/economy/estate.ts) only announces it. Every number is PROPOSED.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../simulation/calendar.ts'
import { chestInventory, saveChest } from '../world/holding-state.ts'
import { residents } from '../world/roster.ts'
import { ownedIds } from './owned.ts'
import { goods } from './traders.ts'

export const longhouseId = 'ravnhavn:player/longhouse'
export const feastId = 'ravnhavn:player/feast'
export const hersirFlag = 'ravnhavn:player/hersir'
const eirik = 'ravnhavn:npc/shipwright'
const hallvard = 'ravnhavn:npc/chieftain'
const silver = 'northbound:silver-penny'
export const venison = 'northbound:venison'
export const boar = 'northbound:boar-meat'

type Goods = readonly { item: string; count: number }[]
export interface Stage {
  name: string
  silver: number
  materials: Goods
  days: number
  /** Eirik, as the crew starts. */
  say: string
  /** The ledger, as it stands. */
  done: string
}

export const stages: readonly Stage[] = [
  {
    name: 'footings and sill beams',
    silver: 80,
    materials: [{ item: goods.timber, count: 20 }],
    days: 4,
    say: 'We dig to the hard ground and lay stone under every post. A house is only as good as what it stands on.',
    done: 'The footings and sill beams of your longhouse are laid.',
  },
  {
    name: 'posts and frame',
    silver: 140,
    materials: [
      { item: goods.timber, count: 30 },
      { item: goods.iron, count: 6 },
    ],
    days: 6,
    say: 'Two rows of posts, and the beams pegged and riveted across them. You will see the shape of her from the fjord.',
    done: 'The posts and frame of your longhouse stand.',
  },
  {
    name: 'walls and roof',
    silver: 160,
    materials: [{ item: goods.board, count: 60 }],
    days: 8,
    say: 'Boards for the walls, and the roof laid steep so the snow slides. This is the long part.',
    done: 'Your longhouse has walls and a roof.',
  },
  {
    name: 'hearth, benches and door',
    silver: 120,
    materials: [
      { item: goods.board, count: 20 },
      { item: goods.iron, count: 4 },
      { item: goods.wool, count: 10 },
    ],
    days: 5,
    say: 'A long hearth down the middle, benches along the walls, and a door that shuts. Then it is a home.',
    done: 'Your longhouse is finished: hearth, benches and door. The hall is yours to fill.',
  },
]

/** Silver for mead and ale at a feast in your hall, and the food the table needs. */
export const feastSilver = 60
export const feastFood: Goods = [
  { item: goods.driedFish, count: 10 },
  { item: goods.barley, count: 10 },
]
export const feastMeat = 6
/** The furnishings (src/economy/improvements.ts): each warms every feast by one. */
export const furnishings = ['high-seat', 'hangings', 'horns'] as const

const today = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
const seasonIndex = (day: number) => Math.floor(day / 30)
export const isFreeholder = (game: GameState) => ownedIds(game).includes('freehold')
export const isHersir = (game: GameState) => game.standing.has(hersirFlag)

/** The work as saved: stages started (0–4) and the day the last one stands. A damaged value reads as none. */
export function longhouse(game: GameState) {
  const saved = game.deltas.get(longhouseId)
  if (!Array.isArray(saved) || saved.length !== 2) return { started: 0, ready: 0 }
  const [started, ready] = saved
  if (!Number.isInteger(started) || !Number.isInteger(ready)) return { started: 0, ready: 0 }
  if ((started as number) < 0 || (started as number) > stages.length) return { started: 0, ready: 0 }
  return { started: started as number, ready: ready as number }
}

/** Stages standing on `day`. */
export function stagesDone(game: GameState, day = today(game)) {
  const { started, ready } = longhouse(game)
  return Math.max(0, day < ready ? started - 1 : started)
}
export const hallBuilt = (game: GameState) => stagesDone(game) === stages.length
/** The crew is at work. */
export const building = (game: GameState) => stagesDone(game) < longhouse(game).started

function readChest(game: GameState) {
  try {
    return chestInventory(game)
  } catch {
    return undefined
  }
}

/** How many of `item` the bag and the chest hold between them. */
export function holdingCount(game: GameState, item: string) {
  return game.bag.inventory.count(item) + (readChest(game)?.count(item) ?? 0)
}

/** Takes the goods from the bag first, then the chest; all or nothing. */
export function takeGoods(game: GameState, list: Goods) {
  if (list.some((g) => holdingCount(game, g.item) < g.count)) return false
  const chest = readChest(game)
  for (const { item, count } of list) {
    const fromBag = Math.min(count, game.bag.inventory.count(item))
    if (fromBag) game.bag.inventory.take(item, fromBag)
    if (count > fromBag) chest!.take(item, count - fromBag)
  }
  if (chest) saveChest(game, chest)
  return true
}

const names: Record<string, string> = {
  [goods.timber]: 'pine timber',
  [goods.board]: 'pine boards',
  [goods.iron]: 'iron bars',
  [goods.wool]: 'wool',
  [goods.driedFish]: 'dried fish',
  [goods.barley]: 'barley',
}
const listOf = (list: Goods) => list.map((g) => `${g.count} ${names[g.item] ?? g.item}`).join(', ')
export const stagePrice = (s: Stage) => `${s.silver} silver, ${listOf(s.materials)}`

/** Starts the next stage, if the player is a freeholder and can pay. */
export function startStage(game: GameState) {
  if (!isFreeholder(game)) return 'Build on the hall’s land? Buy the freehold from Hallvard first.'
  if (building(game)) return 'My crew is still at it. One thing at a time.'
  const { started } = longhouse(game)
  const stage = stages[started]
  if (!stage) return 'It is finished. Fill it with people.'
  if (game.bag.inventory.count(silver) < stage.silver) return `The ${stage.name} are ${stage.silver} silver, and you are short.`
  if (!takeGoods(game, stage.materials))
    return `For the ${stage.name} I need ${listOf(stage.materials)}, from your bag or your chest.`
  game.bag.inventory.take(silver, stage.silver)
  game.deltas.set(longhouseId, [started + 1, today(game) + stage.days])
  return `${stage.say} (${stage.days} days)`
}

/** The ledger line for a stage that stands from `day`, if one does. */
export function stageFinishing(game: GameState, day: number) {
  const { started, ready } = longhouse(game)
  return started > 0 && ready === day ? stages[started - 1]!.done : undefined
}

/** Feasts held: the last season index (or -1) and how many at Yule. */
export function feasts(game: GameState) {
  const saved = game.deltas.get(feastId)
  if (!Array.isArray(saved) || saved.length !== 2) return { last: -1, yule: 0 }
  const [last, yule] = saved
  if (!Number.isInteger(last) || !Number.isInteger(yule) || (yule as number) < 0) return { last: -1, yule: 0 }
  return { last: last as number, yule: yule as number }
}

export const canFeast = (game: GameState) => hallBuilt(game) && feasts(game).last !== seasonIndex(today(game))

/** Hallvard proclaims a feast in the player's hall; the village comes the same evening. */
export function holdFeast(game: GameState) {
  if (!hallBuilt(game)) return 'In what hall? Build one first.'
  const day = today(game)
  if (feasts(game).last === seasonIndex(day)) return 'One feast a season. People have fields to work.'
  if (game.bag.inventory.count(silver) < feastSilver) return `Mead and ale for all of Ravnhavn is ${feastSilver} silver. You are short.`
  const meat = holdingCount(game, venison) + holdingCount(game, boar) >= feastMeat
  const food = meat
    ? [...feastFood]
    : feastFood.map((g) => (g.item === goods.driedFish ? { ...g, count: g.count + feastMeat } : g))
  if (meat) {
    // Venison first, then boar.
    const deer = Math.min(feastMeat, holdingCount(game, venison))
    if (deer) food.push({ item: venison, count: deer })
    if (feastMeat - deer) food.push({ item: boar, count: feastMeat - deer })
  }
  if (!takeGoods(game, food))
    return `A feast needs ${listOf(feastFood)} and ${feastMeat} venison or boar (or ${feastMeat} more dried fish), from your bag or your chest.`
  game.bag.inventory.take(silver, feastSilver)
  const yule = dateOf(day * SECONDS_PER_DAY).season === 'winter'
  const owned = ownedIds(game)
  const warmth = 2 + furnishings.filter((f) => owned.includes(f)).length + (yule ? 2 : 0) + (isHersir(game) ? 1 : 0) - (meat ? 0 : 1)
  for (const r of residents) game.standing.apply(r.id, { kind: 'friendship', delta: warmth + (r.id === hallvard ? 2 : 0) })
  const held = feasts(game)
  game.deltas.set(feastId, [seasonIndex(day), held.yule + (yule ? 1 : 0)])
  return yule
    ? 'I will send word to every hearth: Yule at your hall tonight. They will remember who kept it.'
    : meat
      ? 'I will send word round. Tonight Ravnhavn eats at your hall, and drinks to your name.'
      : 'I will send word round. Fish and ale, no meat, but they will come, and they will drink to your name.'
}

/** Journal lines: the work in progress or the hall, and the feast. */
export function longhouseNotes(game: GameState) {
  const notes: string[] = []
  const { started, ready } = longhouse(game)
  const day = today(game)
  if (building(game)) {
    const left = ready - day
    notes.push(`Your longhouse · Eirik’s crew is at the ${stages[started - 1]!.name}, ${left} day${left === 1 ? '' : 's'} left.`)
  } else if (hallBuilt(game)) {
    notes.push(
      canFeast(game)
        ? 'Your longhouse · It stands. Hallvard will proclaim a feast in it once a season.'
        : 'Your longhouse · It stands. You have held this season’s feast.',
    )
  } else if (started > 0) notes.push(`Your longhouse · ${started} of ${stages.length} stages built. Eirik will raise the next.`)
  return notes
}

// Dialogue: Eirik builds, Hallvard proclaims feasts.
export function offersLonghouse(game: GameState, speaker: string, topic: string) {
  if (speaker === eirik && topic === 'longhouse') return isFreeholder(game) && !building(game) && longhouse(game).started < stages.length
  if (speaker === hallvard && topic === 'hold-feast') return canFeast(game)
  return true
}
export function longhouseReply(game: GameState, speaker: string, topic: string) {
  if (speaker === eirik && topic === 'longhouse') return startStage(game)
  if (speaker === hallvard && topic === 'hold-feast') return holdFeast(game)
  return undefined
}
export function longhousePrompt(game: GameState, speaker: string, topic: string) {
  if (speaker === eirik && topic === 'longhouse') {
    const stage = stages[longhouse(game).started]
    if (!stage) return undefined
    return longhouse(game).started === 0
      ? `Would you build me a longhouse? First the ${stage.name}. (${stagePrice(stage)})`
      : `Raise the next part of my longhouse: the ${stage.name}. (${stagePrice(stage)})`
  }
  if (speaker === hallvard && topic === 'hold-feast')
    return `Proclaim a feast in my hall. (${feastSilver} silver, ${listOf(feastFood)}, ${feastMeat} meat)`
  return undefined
}
