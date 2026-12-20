// A ship of your own (night list item 10). A freeholder can have Eirik build a
// knarr (the improvement 'own-knarr'). Asmund knows the markets and sends her
// trading with what is in your smallholding chest: dried fish, wool and pine
// boards. South to Kaupang is a long voyage that pays best and
// brings back salt and iron; the northern fairs are shorter and pay less. The
// crew want their wage before they row out. Storm days at sea cut what she
// earns and may cost the cargo (never the ship). When she is home, the silver
// and anything she brought back go into the chest, and a line says so.
// Like the hall's knarr (src/economy/knarr.ts), the outcome is a pure
// function of the days at sea, so loading a save tells the same story.
// State: the delta 'ravnhavn:player/voyage' = {p: port, o: day out, b: day
// due, v: cargo's worth at home}, absent while she is at her moorings.
// Every number is PROPOSED balance; the ports are working names.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY, dateOf } from '../simulation/calendar.ts'
import { patternOn } from '../simulation/weather.ts'
import { chestInventory, hasHolding, saveChest } from '../world/holding-state.ts'
import { owns } from './improvements.ts'
import { goods, traders } from './traders.ts'

export const voyageId = 'ravnhavn:player/voyage'
export const asmund = 'ravnhavn:npc/merchant'
const silver = 'northbound:silver-penny'
/** The crew's wage for one voyage, paid from the bag. */
export const crewWage = 15
/**
 * What a market wants from Ravnhavn: stockfish, wool and boards. Not barley,
 * which the flock and the feasts need at home (the soak found voyages taking
 * the winter fodder).
 */
export const cargoGoods: readonly string[] = [goods.driedFish, goods.wool, goods.board]

export type PortId = 'south' | 'north'
export interface Port {
  id: PortId
  name: string
  days: number
  /** Silver for each silver of worth at home, before the weather. */
  rate: number
  /** Brought home in the hold. */
  returns: readonly (readonly [item: string, count: number])[]
}
export const ports: Record<PortId, Port> = {
  south: { id: 'south', name: 'Kaupang', days: 10, rate: 1.6, returns: [[goods.salt, 6], [goods.iron, 3]] },
  north: { id: 'north', name: 'the northern fairs', days: 6, rate: 1.3, returns: [] },
}
/** Each storm day at sea: the share of earnings lost, and the chance the cargo goes over the side. */
export const stormCut = 0.1
export const lossPerStorm = 0.05

const today = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
export const hasKnarr = (game: GameState) => owns(game, 'own-knarr')

interface Voyage {
  p: PortId
  o: number
  b: number
  v: number
}

export function voyageOf(game: GameState): Voyage | undefined {
  const v = game.deltas.get(voyageId) as Partial<Voyage> | null | undefined
  if (!v || typeof v !== 'object') return undefined
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
  if ((v.p !== 'south' && v.p !== 'north') || !num(v.o) || !num(v.b) || !num(v.v)) return undefined
  return { p: v.p, o: Math.floor(v.o!), b: Math.floor(v.b!), v: Math.max(0, v.v!) }
}

/** A stable number in [0, 1) for a voyage leaving on `day`. */
function chance(day: number, port: PortId) {
  let h = Math.imul((day + 7) ^ (port === 'south' ? 0x51ed27 : 0x2c1b3c6d), 0x27d4eb2d)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

/** Storm days while at sea: the days after she leaves, up to the day she is due. */
export function stormsAtSea(out: number, back: number) {
  let n = 0
  for (let d = out + 1; d < back; d++) if (patternOn(d) === 'storm') n++
  return n
}

/** What a voyage comes home with: silver, and whether the cargo was lost. */
export function outcome(v: Voyage) {
  const storms = stormsAtSea(v.o, v.b)
  const lost = chance(v.o, v.p) < lossPerStorm * storms
  const weather = Math.max(0.4, 1 - stormCut * storms)
  return { storms, lost, silver: lost ? 0 : Math.round(v.v * ports[v.p].rate * weather) }
}

/** An item's worth at home: the best value any trader gives it. */
const worth = (item: string) =>
  Math.max(1, ...traders.flatMap((t) => t.listings.filter((l) => l.item === item).map((l) => l.value)))

/** Sends the knarr to `port` with the chest's cargo. Returns what Asmund says. */
export function sendVoyage(game: GameState, port: PortId) {
  if (!hasKnarr(game) || voyageOf(game)) return undefined
  const chest = chestInventory(game)
  const load = cargoGoods.map((item) => [item, chest.count(item)] as const).filter(([, n]) => n > 0)
  if (!load.length) return 'Your chest holds nothing a market wants. Fill it with dried fish, wool or boards first.'
  if (game.bag.inventory.count(silver) < crewWage) return `The crew want ${crewWage} silver before they row out.`
  game.bag.inventory.take(silver, crewWage)
  let value = 0
  for (const [item, n] of load) {
    chest.take(item, n)
    value += n * worth(item)
  }
  saveChest(game, chest)
  const out = today(game)
  const p = ports[port]
  game.deltas.set(voyageId, { p: port, o: out, b: out + p.days, v: value })
  return `My men load your chest’s goods, worth some ${value} silver here, and your knarr rows out for ${p.name}. Back in about ${p.days} days, if the weather is kind.`
}

/** The line when she comes home, once; the silver and goods go into the chest. */
export function voyageHome(game: GameState) {
  const v = voyageOf(game)
  if (!v || today(game) < v.b) return undefined
  game.deltas.revert(voyageId)
  const p = ports[v.p]
  const end = outcome(v)
  if (end.lost) return `Your knarr limps home from ${p.name} after ${end.storms === 1 ? 'a storm' : `${end.storms} storm days`}. The cargo went over the side; the crew are alive.`
  const chest = hasHolding(game) ? chestInventory(game) : undefined
  const brought: string[] = []
  const put = (item: string, count: number) => {
    const left = chest ? chest.add({ item, count }) : count
    const fits = left ? Math.min(left, game.bag.inventory.room({ item, count: left })) : 0
    if (fits) game.bag.inventory.addAll({ item, count: fits })
  }
  if (end.silver) put(silver, end.silver)
  for (const [item, count] of p.returns) {
    put(item, count)
    brought.push(`${count} ${game.bag.inventory.registry.get(item).name.toLowerCase()}`)
  }
  if (chest) saveChest(game, chest)
  const hold = brought.length ? `, and ${brought.join(' and ')} from the hold` : ''
  return `Your knarr is home from ${p.name}: ${end.silver} silver${hold}, in your chest.`
}

// Dialogue with Asmund: voyage-south, voyage-north.
const topicPort = (topic: string): PortId | undefined =>
  topic === 'voyage-south' ? 'south' : topic === 'voyage-north' ? 'north' : undefined

export function offersVoyage(game: GameState, speaker: string, topic: string) {
  if (!topicPort(topic)) return true
  return speaker === asmund && hasKnarr(game) && !voyageOf(game)
}

export function voyagePrompt(_game: GameState, speaker: string, topic: string) {
  const port = topicPort(topic)
  if (speaker !== asmund || !port) return undefined
  const p = ports[port]
  return `Send my knarr to ${p.name} with what is in my chest (${p.days} days, crew ${crewWage} silver).`
}

export function voyageReply(game: GameState, speaker: string, topic: string) {
  const port = topicPort(topic)
  return speaker === asmund && port ? sendVoyage(game, port) : undefined
}

/** The journal's estate line. */
export function voyageNotes(game: GameState) {
  if (!hasKnarr(game)) return []
  const v = voyageOf(game)
  if (!v) return ['Your knarr · At her moorings by the boatyard. Fill your chest with dried fish, wool or boards, and Asmund will send her trading.']
  const d = dateOf(v.b * SECONDS_PER_DAY)
  const season = d.season[0]!.toUpperCase() + d.season.slice(1)
  return [`Your knarr · Bound for ${ports[v.p].name}, due home on Day ${d.dayOfSeason} of ${season}.`]
}
