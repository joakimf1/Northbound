import { ownedIds } from '../economy/owned.ts'
import { Inventory, checkStack, type InventoryData, type ItemStack } from '../items/inventory.ts'
import type { GameState } from '../save/session.ts'
import { holdingId } from './homestead-layout.ts'

export const chief = 'ravnhavn:npc/chieftain'
export const ownHolding = 'owns:' + holdingId
export const wood = 'northbound:pine-timber'
export const board = 'northbound:pine-board'
export const roofCost = 6
const woodStock = 'ravnhavn:property/holding-stormwood'
const fixedRoof = 'ravnhavn:property/holding-shed-roof'
const storage = 'ravnhavn:property/holding-chest'
/** Stacks the chest holds: 12, or 30 once a storehouse stands round it (src/economy/improvements.ts). */
export const chestSlots = (game: GameState) => (ownedIds(game).includes('storehouse') ? 30 : 12)

export function claimReply(game: GameState, speaker: string, topic: string) {
  if (speaker !== chief || topic !== 'take-smallholding') return
  game.standing.apply(chief, { kind: 'flag', id: ownHolding })
  return 'The smallholding above the farms is yours. Follow the uphill lane to the fork. I’ve marked the house on your map. The chest and bench are yours to use.'
}

export const hasHolding = (game: GameState) => game.standing.has(ownHolding)
export const roofFixed = (game: GameState) =>
  game.deltas.get(fixedRoof) === true
export function timberLeft(game: GameState) {
  const count = game.deltas.get(woodStock)
  return typeof count === 'number' ? count : 6
}

export function collectWood(game: GameState) {
  if (!hasHolding(game)) return 'Ask Hallvard about the smallholding first.'
  const left = timberLeft(game)
  if (left < 1) return 'The usable timber has been collected.'
  if (!game.bag.inventory.addAll({ item: wood, count: 1 }))
    return 'Your bag is full.'
  game.deltas.set(woodStock, left - 1)
  return 'Collected one pine timber.'
}

export function planeBoards(game: GameState) {
  if (!hasHolding(game)) return 'Ask Hallvard about the smallholding first.'
  const bag = game.bag.inventory.clone()
  if (!bag.take(wood, 1)) return 'You need one pine timber to make boards.'
  if (!bag.addAll({ item: board, count: 2 }))
    return 'Your bag has no room for the boards.'
  game.bag.inventory.adopt(bag)
  return 'Made two pine boards.'
}

export function fixRoof(game: GameState) {
  if (!hasHolding(game)) return 'Ask Hallvard about the smallholding first.'
  if (roofFixed(game)) return 'The shed roof is sound.'
  if (!game.bag.inventory.take(board, roofCost))
    return 'You need six pine boards to repair the roof.'
  game.deltas.set(fixedRoof, true)
  return 'Repaired the shed roof.'
}

/**
 * The chest's contents. A damaged save keeps every stack that is still valid,
 * in its slot, and drops the rest, so one bad entry never locks the chest.
 */
export function chestInventory(game: GameState) {
  const saved = game.deltas.get(storage) as Partial<InventoryData> | undefined | null
  const registry = game.bag.inventory.registry
  const slots = chestSlots(game)
  const list: unknown[] = Array.isArray(saved?.slots) ? saved.slots : []
  // A stack must be a known item, in a sane count, and no more than one slot holds.
  const valid = (stack: unknown) => {
    try {
      checkStack(registry, stack as ItemStack)
      return (stack as ItemStack).count <= registry.get((stack as ItemStack).item).stack
    } catch {
      return false
    }
  }
  return Inventory.from(registry, {
    capacity: slots,
    slots: Array.from({ length: slots }, (_, i) =>
      list[i] && valid(list[i]) ? (list[i] as ItemStack) : null),
  })
}

/** Writes the chest back after a change made outside `transfer`. */
export function saveChest(game: GameState, chest: Inventory) {
  game.deltas.set(storage, JSON.parse(JSON.stringify(chest.toData())))
}

export function transfer(
  game: GameState,
  direction: 'store' | 'withdraw',
  slot: number,
  all = false,
) {
  if (!hasHolding(game)) return 'Ask Hallvard about the smallholding first.'
  let chest: Inventory
  try {
    chest = chestInventory(game)
  } catch {
    return 'This chest cannot be read.'
  }
  const bag = game.bag.inventory.clone()
  const [source, target] = direction === 'store' ? [bag, chest] : [chest, bag]
  if (!Number.isInteger(slot) || slot < 0 || slot >= source.capacity)
    return 'That slot is unavailable.'
  const stack = source.at(slot)
  if (!stack) return 'That slot is empty.'
  const count = all ? stack.count : 1
  if (!target.addAll({ ...stack, count }))
    return direction === 'store'
      ? 'The chest has no room.'
      : 'Your bag has no room.'
  source.takeAt(slot, count)
  game.deltas.set(storage, JSON.parse(JSON.stringify(chest.toData())))
  game.bag.inventory.adopt(bag)
  return direction === 'store' ? 'Stored in the chest.' : 'Moved to your bag.'
}
