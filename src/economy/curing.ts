// Fresh fish and how to keep it. Fresh cod spoils after a few game days
// (src/economy/difficulty.ts: three on normal, two on hard, never on easy),
// which turns a large catch into a choice: sell it while Asmund still pays,
// or hang it on Ottar's racks to dry into dried fish, which keeps, weighs
// little and is what Hallvard wants for a feast.
//
// Drying counts three-hour watches without rain or snow
// (src/simulation/weather.ts), so a wet week holds it up. A sack of salt cures
// ten cod and halves the time. Ottar keeps one fish in six as rent for the
// racks. All numbers are PROPOSED balance.
//
// State lives in world deltas: the racks as [hung at (world seconds), count,
// salted] batches, and the player's catch as [game day, count] entries so the
// oldest cod spoils first. Selling or hanging takes the oldest cod first.
import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { weatherAt } from '../simulation/weather.ts'
import { chestInventory, saveChest } from '../world/holding-state.ts'
import { levelEffects } from './difficulty.ts'
import { keepDays } from './improvements.ts'
import { goods } from './traders.ts'

export const racksId = 'ravnhavn:pier/ottar-racks'
export const catchId = 'ravnhavn:player/catch'
const ottar = 'ravnhavn:npc/fisherman'
const WATCH = 3 * 3600

export const rackCapacity = 30
export const codPerSalt = 10
/** Dry watches a batch needs: a day and a night of dry weather, half salted. */
export const dryWatches = { plain: 8, salted: 4 }
/** Ottar keeps one fish in this many. */
export const rackRent = 6

interface Batch {
  hung: number
  count: number
  salted: boolean
}

function batches(game: GameState): Batch[] {
  const saved = game.deltas.get(racksId)
  if (!Array.isArray(saved)) return []
  const out: Batch[] = []
  for (const entry of saved) {
    if (!Array.isArray(entry)) continue
    const [hung, count, salted] = entry
    if (typeof hung === 'number' && Number.isFinite(hung) && Number.isInteger(count) && (count as number) > 0)
      out.push({ hung, count: count as number, salted: salted === 1 })
  }
  return out
}
function store(game: GameState, list: Batch[]) {
  if (!list.length) game.deltas.revert(racksId)
  else game.deltas.set(racksId, list.map((b) => [b.hung, b.count, b.salted ? 1 : 0]))
}

/** Dry watches a batch has had by `now`, counting up to `need` at most. */
export function dried(hung: number, now: number, need: number) {
  let dry = 0
  for (let w = Math.ceil(hung / WATCH); (w + 1) * WATCH <= now && dry < need; w++)
    if (!weatherAt(w * WATCH + 1).wet) dry++
  return dry
}
const needOf = (b: Batch) => (b.salted ? dryWatches.salted : dryWatches.plain)
const ready = (b: Batch, now: number) => dried(b.hung, now, needOf(b)) >= needOf(b)

export const onRacks = (game: GameState) => batches(game).reduce((n, b) => n + b.count, 0)
export const readyOnRacks = (game: GameState) =>
  batches(game).filter((b) => ready(b, game.clock.state.seconds)).reduce((n, b) => n + b.count, 0)

/** Hangs every fresh cod the player carries, salting what their salt covers. */
export function hangCod(game: GameState) {
  const bag = game.bag.inventory
  const now = game.clock.state.seconds
  const room = rackCapacity - onRacks(game)
  const cod = Math.min(bag.count(goods.cod), room)
  if (room <= 0) return 'The racks are full. Take your dried fish first.'
  if (cod <= 0) return 'Bring me fresh cod and you can hang it here.'
  const sacks = Math.min(bag.count(goods.salt), Math.ceil(cod / codPerSalt))
  const salted = Math.min(cod, sacks * codPerSalt)
  bag.take(goods.cod, cod)
  if (sacks) bag.take(goods.salt, sacks)
  const list = batches(game)
  if (salted) list.push({ hung: now, count: salted, salted: true })
  if (cod - salted) list.push({ hung: now, count: cod - salted, salted: false })
  store(game, list)
  const left = bag.count(goods.cod)
  const parts = [`You hung ${cod} cod on Ottar’s racks`]
  if (salted) parts.push(`salted ${salted} with ${sacks} ${sacks === 1 ? 'sack' : 'sacks'} of salt`)
  return (
    parts.join(' and ') +
    '. ' +
    (salted === cod ? 'Salted, they need half a day of dry weather.' : 'They need a dry day and night.') +
    (left ? ` No room for ${left} more.` : '')
  )
}

/** Takes down every dry batch, less Ottar's share. */
export function collectFish(game: GameState) {
  const now = game.clock.state.seconds
  const list = batches(game)
  const done = list.filter((b) => ready(b, now))
  if (!done.length)
    return list.length ? 'Not dry yet. Rain sets it back.' : 'You have nothing on my racks.'
  const count = done.reduce((n, b) => n + b.count, 0)
  const rent = Math.floor(count / rackRent)
  const yours = count - rent
  if (!game.bag.inventory.addAll({ item: goods.driedFish, count: yours }))
    return `Make room for ${yours} dried fish first.`
  store(game, list.filter((b) => !done.includes(b)))
  return `Here: ${yours} dried fish` + (rent ? `. I kept ${rent} for the racks, as agreed.` : '.')
}

/** Ottar's racks in the dialogue. */
export function offersCuring(game: GameState, speaker: string, topic: string) {
  if (speaker !== ottar) return true
  if (topic === 'hang-cod') return game.bag.inventory.count(goods.cod) > 0
  if (topic === 'collect-fish') return onRacks(game) > 0
  return true
}
export function curingReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== ottar) return
  if (topic === 'hang-cod') return hangCod(game)
  if (topic === 'collect-fish') return collectFish(game)
}

/** Journal lines: what is drying and what will spoil. */
export function curingNotes(game: GameState) {
  const notes: string[] = []
  const now = game.clock.state.seconds
  const list = batches(game)
  const done = list.filter((b) => ready(b, now)).reduce((n, b) => n + b.count, 0)
  const drying = list.reduce((n, b) => n + b.count, 0) - done
  if (done) notes.push(`Ottar’s racks · ${done} fish dry. Ask Ottar for them.`)
  if (drying) notes.push(`Ottar’s racks · ${drying} cod drying. Dry weather speeds it, rain stops it.`)
  const base = levelEffects(game).spoilDays
  const days = base === undefined ? undefined : base + keepDays(game)
  if (days !== undefined) {
    const today = Math.floor(now / SECONDS_PER_DAY)
    const soon = catchLog(game)
      .filter(([day]) => today - day >= days - 1)
      .reduce((n, [, count]) => n + count, 0)
    if (soon) notes.push(`${soon} fresh cod will spoil by tomorrow. Sell it or hang it to dry.`)
  }
  return notes
}

function catchLog(game: GameState): [number, number][] {
  const saved = game.deltas.get(catchId)
  if (!Array.isArray(saved)) return []
  return saved.filter(
    (e): e is [number, number] =>
      Array.isArray(e) && Number.isInteger(e[0]) && Number.isInteger(e[1]) && (e[1] as number) > 0,
  )
}

function heldCod(game: GameState) {
  let chest
  try {
    chest = chestInventory(game)
  } catch {
    chest = undefined
  }
  return { bag: game.bag.inventory.count(goods.cod), chest, inChest: chest?.count(goods.cod) ?? 0 }
}

/**
 * Brings the catch log in line with the cod the player holds (bag and chest)
 * and lets cod past its days spoil. Call every few seconds; returns a message
 * when something spoiled.
 */
export function spoil(game: GameState) {
  const today = Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
  const held = heldCod(game)
  const total = held.bag + held.inChest
  const log = catchLog(game).sort((a, b) => a[0] - b[0])
  let logged = log.reduce((n, [, c]) => n + c, 0)
  // New cod (a catch, a gift, an old save) counts from today.
  if (total > logged) {
    log.push([today, total - logged])
    logged = total
  }
  // Cod sold, hung or eaten by the gulls: the oldest went first.
  while (logged > total && log.length) {
    const first = log[0]!
    const cut = Math.min(first[1], logged - total)
    first[1] -= cut
    logged -= cut
    if (!first[1]) log.shift()
  }
  const base = levelEffects(game).spoilDays
  const days = base === undefined ? undefined : base + keepDays(game)
  let rotten = 0
  if (days !== undefined)
    while (log.length && today - log[0]![0] >= days) rotten += log.shift()![1]
  if (rotten) {
    const fromBag = Math.min(rotten, held.bag)
    if (fromBag) game.bag.inventory.take(goods.cod, fromBag)
    const fromChest = Math.min(rotten - fromBag, held.inChest)
    if (fromChest && held.chest) {
      held.chest.take(goods.cod, fromChest)
      saveChest(game, held.chest)
    }
  }
  if (log.length) game.deltas.set(catchId, log)
  else game.deltas.revert(catchId)
  if (rotten) return `${rotten} fresh cod ${rotten === 1 ? 'has' : 'have'} spoiled. Dried or sold, it keeps.`
}
