import { ravnhavnSet } from './ravnhavn-set.ts'
// The player's belongings: one registry from the starter catalog, plus the
// PROPOSED starting kit. The game owns one Bag; the UI, the visible gear and
// (task 6) the save system all work on it.
import { starterItems } from './catalog.ts'
import { ItemRegistry } from './definitions.ts'
import { Equipment, type EquipmentData } from './equipment.ts'
import { Inventory, type InventoryData } from './inventory.ts'
import { warGear } from './war-gear.ts'

export const registry = new ItemRegistry(ravnhavnSet([...starterItems, ...warGear]))
export const inventoryCapacity = 24

export interface Bag {
  inventory: Inventory
  equipment: Equipment
}

/** A traveller off the boat: a blade, an axe, a shield, a bow, a helmet and food. */
export function starterBag(): Bag {
  const inventory = new Inventory(registry, inventoryCapacity)
  for (const [item, count] of [
    ['northbound:seax', 1],
    ['northbound:hand-axe', 1],
    ['northbound:round-shield', 1],
    ['northbound:iron-helmet', 1],
    ['northbound:wool-cloak', 1],
    ['northbound:dried-fish', 4],
    ['northbound:iron-bar', 2],
    ['northbound:fishing-line', 1],
    ['northbound:hunting-bow', 1],
    ['northbound:arrow', 20],
    ['northbound:spear', 1],
    ['northbound:sword', 1],
    ['northbound:broad-axe', 1],
  ] as const)
    inventory.add({ item, count })
  return { inventory, equipment: new Equipment(registry) }
}

export function bagFrom(inventory: InventoryData, equipment: EquipmentData): Bag {
  return {
    inventory: Inventory.from(registry, inventory),
    equipment: Equipment.from(registry, equipment),
  }
}
