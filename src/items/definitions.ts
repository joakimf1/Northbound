// Item definitions: immutable, data-driven descriptions keyed by stable IDs.
// Instances (stacks in inventories, worn equipment) refer to these by ID and
// carry only per-instance state such as condition and cosmetic appearance.

/** Stable namespaced ID such as `northbound:seax`. Never reuse or rename. */
export type ItemId = string

const ID_PATTERN = /^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$/

export const ITEM_CATEGORIES = [
  'weapon',
  'shield',
  'armor',
  'clothing',
  'ammunition',
  'tool',
  'material',
  'food',
  'trade',
  'misc',
] as const
export type ItemCategory = (typeof ITEM_CATEGORIES)[number]

/** Where an item can be worn. Accessories have two positions. */
export const SLOT_KINDS = [
  'head',
  'shoulders',
  'torso',
  'hands',
  'legs',
  'feet',
  'cloak',
  'belt',
  'mainHand',
  'offHand',
  'ranged',
  'quiver',
  'accessory',
] as const
export type SlotKind = (typeof SLOT_KINDS)[number]

/** Weapon families from GAME_DESIGN.md. Each maps to its own animation set. */
export const WEAPON_FAMILIES = [
  'sword',
  'axe',
  'twoHandedAxe',
  'bow',
  'shield',
  'spear',
  'seax',
  'unarmed',
] as const
export type WeaponFamily = (typeof WEAPON_FAMILIES)[number]

export interface EquipSpec {
  slot: SlotKind
  /** Occupies both hands; only valid for `mainHand`. */
  twoHanded?: boolean
  family?: WeaponFamily
  /** Garment layer for clipping order: lower layers are worn underneath. */
  layer?: number
}

export interface ItemDefinition {
  id: ItemId
  /** English display name. */
  name: string
  category: ItemCategory
  /** Kilograms per unit. */
  weight: number
  /** Most units in one inventory stack. 1 for items with their own state. */
  stack: number
  /** Proposed reference value in silver; markets set actual prices. */
  baseValue?: number
  equip?: EquipSpec
  /** Asset registry ID of the model, when one exists. */
  model?: string
  /** Rig IDs the model is fitted to; omitted when not worn visibly. */
  rigs?: string[]
  /** Cosmetic variant IDs; appearance never changes stats. */
  variants?: string[]
  tags?: string[]
}

export class ItemRegistry {
  private readonly items = new Map<ItemId, Readonly<ItemDefinition>>()

  constructor(definitions: Iterable<ItemDefinition> = []) {
    for (const definition of definitions) this.register(definition)
  }

  register(definition: ItemDefinition) {
    const problem = validateItem(definition)
    if (problem) throw new Error(`Invalid item ${definition.id}: ${problem}`)
    if (this.items.has(definition.id)) {
      throw new Error('Duplicate item: ' + definition.id)
    }
    this.items.set(definition.id, deepFreeze(structuredClone(definition)))
  }

  has(id: ItemId) {
    return this.items.has(id)
  }

  get(id: ItemId) {
    const item = this.items.get(id)
    if (!item) throw new Error('Unknown item: ' + id)
    return item
  }

  find(id: ItemId) {
    return this.items.get(id)
  }

  all() {
    return [...this.items.values()]
  }
}

/** Returns a reason the definition is invalid, or undefined. */
export function validateItem(item: ItemDefinition): string | undefined {
  if (!ID_PATTERN.test(item.id)) return 'ID must look like namespace:name'
  if (!item.name.trim()) return 'missing name'
  if (!ITEM_CATEGORIES.includes(item.category)) return 'unknown category'
  if (!(item.weight >= 0 && Number.isFinite(item.weight))) {
    return 'weight must be a finite number of kilograms'
  }
  if (!Number.isInteger(item.stack) || item.stack < 1) {
    return 'stack must be a positive integer'
  }
  if (item.baseValue !== undefined && !(item.baseValue >= 0)) {
    return 'base value must not be negative'
  }
  const equip = item.equip
  if (equip) {
    if (!SLOT_KINDS.includes(equip.slot)) return 'unknown slot'
    if (item.stack !== 1 && equip.slot !== 'quiver') {
      return 'worn items other than ammunition do not stack'
    }
    if (equip.twoHanded && equip.slot !== 'mainHand') {
      return 'two-handed items go in the main hand'
    }
    if (equip.family && !WEAPON_FAMILIES.includes(equip.family)) {
      return 'unknown weapon family'
    }
    const layer = equip.layer ?? 0
    if (!Number.isInteger(layer) || layer < 0 || layer > 3) {
      return 'layer must be an integer from 0 to 3'
    }
  }
  if (item.variants && new Set(item.variants).size !== item.variants.length) {
    return 'duplicate variant'
  }
  return undefined
}

function deepFreeze<T>(value: T): Readonly<T> {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child)
    Object.freeze(value)
  }
  return value
}
