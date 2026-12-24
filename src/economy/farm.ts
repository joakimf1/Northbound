// The yard shares the smallholding's goods, paid days and daily reckoning.
// Work is measured in shifts so a joiner can start or leave mid-build.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { hasHolding } from '../world/holding-state.ts'
import { owns } from './improvements.ts'
import { takeGoods } from './longhouse.ts'
import { ownedId, ownedIds, storeWork } from './owned.ts'
import { goods } from './traders.ts'

export const silver = 'northbound:silver-penny'
export const farmDay = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
export const outbuildings = ['storehouse', 'smithy', 'stable', 'pier'] as const
export const sites = [...outbuildings, 'hamlet'] as const
export type Site = typeof sites[number]
const base = 'ravnhavn:property/yard/'
const key = (id: Site) => id === 'storehouse' ? storeWork : base + id
const joiner = base + 'joiner'
const stock = base + 'stock'
export const plans = {
  storehouse: { name: 'Storehouse', cost: 90, boards: 8, iron: 0, shifts: 4, effect: 'Room for 30 stacks in the chest.' },
  smithy: { name: 'Smithy', cost: 110, boards: 6, iron: 3, shifts: 6, effect: 'Forge arrows from iron and pine.' },
  stable: { name: 'Stable', cost: 80, boards: 10, iron: 0, shifts: 4, effect: 'Shelter a breeding ram and raise lambs.' },
  pier: { name: 'Fishing pier', cost: 100, boards: 8, iron: 1, shifts: 6, effect: 'West of the harbour. Two dried fish a day.' },
  hamlet: { name: 'Birch Haven', cost: 300, boards: 18, iron: 4, shifts: 10, effect: 'Two new households settle here and pay 5 silver a day into your chest.' },
}

export function complete(game: GameState, id: Site) {
  return id === 'storehouse' ? owns(game, id) : game.deltas.get(key(id)) === true
}

export function project(game: GameState) {
  for (const id of sites) {
    const value = game.deltas.get(key(id))
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < plans[id].shifts && !complete(game, id))
      return { id, done: value, left: plans[id].shifts - value }
  }
}

export function stage(game: GameState, id: Site) {
  if (!hasHolding(game)) return 0
  if (complete(game, id)) return 3
  const p = project(game)
  return p?.id === id ? (p.done * 2 >= plans[id].shifts ? 2 : 1) : 0
}

export function charter(game: GameState) {
  return [
    { label: 'Buy the freehold from Hallvard', met: owns(game, 'freehold') },
    { label: 'Finish all four outbuildings', met: outbuildings.every(id => complete(game, id)) },
    { label: 'Raise a lamb to adulthood', met: flock(game).grown > 0 },
  ]
}

export function commission(game: GameState, id: Site) {
  if (!hasHolding(game)) return 'Claim the smallholding first.'
  if (complete(game, id)) return 'Already standing.'
  if (project(game)) return 'Finish the current work first.'
  if (id === 'hamlet' && charter(game).some(r => !r.met)) return 'The settlement needs more preparation.'
  const p = plans[id]
  const materials: { item: string; count: number }[] = [{ item: goods.board, count: p.boards }]
  if (p.iron) materials.push({ item: goods.iron, count: p.iron })
  if (game.bag.inventory.count(silver) < p.cost) return 'Carry the silver in your bag.'
  if (!takeGoods(game, materials)) return 'Not enough materials in your bag and chest.'
  game.bag.inventory.take(silver, p.cost)
  game.deltas.set(key(id), 0)
  return p.name + ' · The first posts are in.'
}

export const joinerWage = 48
export const joinerTerm = 6
export function shiftsLeft(game: GameState, day = farmDay(game)) {
  const end = game.deltas.get(joiner)
  return typeof end === 'number' && Number.isSafeInteger(end) && end <= day + joinerTerm ? Math.max(0, end - day) : 0
}
export function hireJoiner(game: GameState) {
  if (!hasHolding(game)) return 'Claim the smallholding first.'
  if (shiftsLeft(game)) return 'Inga is already working here.'
  if (!game.bag.inventory.take(silver, joinerWage)) return 'Not enough silver in your bag.'
  game.deltas.set(joiner, farmDay(game) + joinerTerm)
  return 'Inga doubles building speed for six days, including today.'
}

export const lambLimit = 4
export const ramCost = 55
export const feed = 4
export const gestation = 5
export const nursing = 3
export function flock(game: GameState) {
  const raw = game.deltas.get(stock)
  const empty = { ram: false, grown: 0, days: 0 }
  if (!owns(game, 'flock') || !Array.isArray(raw)) return empty
  const [grown, days] = raw
  if (typeof grown !== 'number' || !Number.isInteger(grown) || grown < 0 || grown > lambLimit ||
      typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > gestation + nursing ||
      (grown === lambLimit && days)) return empty
  return { ram: true, grown, days }
}

export function tendFlock(game: GameState) {
  if (!hasHolding(game) || !owns(game, 'flock') || !complete(game, 'stable')) return 'You need six ewes and a stable.'
  const { ram, grown, days } = flock(game)
  if (days || grown >= lambLimit) return 'There is no room for another lamb.'
  if (!ram) {
    if (!game.bag.inventory.take(silver, ramCost)) return 'Not enough silver for the ram.'
    game.deltas.set(stock, [0, 0])
    return 'The new ram is at the stable.'
  }
  if (!takeGoods(game, [{ item: goods.barley, count: feed }])) return 'Set aside four barley for breeding.'
  game.deltas.set(stock, [grown, gestation + nursing])
  return 'One ewe has been paired with the ram.'
}

export function forgeArrows(game: GameState) {
  if (!hasHolding(game) || !complete(game, 'smithy')) return 'Build a smithy first.'
  const arrows = { item: goods.arrow, count: 12 }
  const bag = game.bag.inventory
  if (bag.room(arrows) < arrows.count) return 'Make space in your bag for twelve arrows.'
  if (!takeGoods(game, [{ item: goods.iron, count: 1 }, { item: goods.board, count: 1 }]))
    return 'You need one iron bar and one board.'
  bag.addAll(arrows)
  return 'Twelve arrows added to your bag.'
}

/** Production uses the buildings standing at dawn. Finish work at dusk. */
export function farmDayEnd(game: GameState, day: number, made: Record<string, number>) {
  const news: string[] = []
  if (complete(game, 'pier')) made[goods.driedFish] = (made[goods.driedFish] ?? 0) + 2
  if (complete(game, 'hamlet')) made[silver] = 5
  const { grown, days } = flock(game)
  const wool = made[goods.wool]
  if (wool) made[goods.wool] = wool + Math.ceil(grown / 2)
  if (days) {
    game.deltas.set(stock, [grown + Number(days === 1), days - 1])
    if (days === nursing + 1) news.push('A lamb was born at the stable.')
    if (days === 1) news.push('The young ewe has joined your flock.')
  }
  const extra = shiftsLeft(game, day)
  if (extra === 1) news.push('Inga’s last paid shift is over.')
  const job = project(game)
  if (job) {
    const done = job.done + (extra ? 2 : 1)
    const p = plans[job.id]
    if (done < p.shifts) {
      game.deltas.set(key(job.id), done)
      if (job.done < p.shifts / 2 && done >= p.shifts / 2) news.push(p.name + ' · The frame is up.')
    } else {
      if (job.id === 'storehouse') {
        game.deltas.revert(storeWork)
        game.deltas.set(ownedId, [...ownedIds(game), job.id])
      } else game.deltas.set(key(job.id), true)
      news.push(job.id === 'hamlet' ? 'Birch Haven is founded. Two households have moved in.' : p.name + ' · Work complete.')
    }
  }
  return news
}
