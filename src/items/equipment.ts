// Worn and wielded items. Positions combine a slot kind with a layer index, so
// a shirt, tunic, padded jacket and mail shirt can all be worn on the torso.
// Equipping is atomic: displaced items must fit in the inventory or nothing
// changes.
import type { ItemDefinition, ItemRegistry, SlotKind } from './definitions.ts'
import { checkStack, type Inventory, type ItemStack } from './inventory.ts'

/** `slot/layer`, for example `torso/1` or `accessory/0`. */
export type Position = `${SlotKind}/${number}`

export const ACCESSORY_POSITIONS = 2
export const MAX_LAYERS = 4

export type EquipResult =
  | { ok: true; displaced: ItemStack[] }
  | { ok: false; reason: 'not-equippable' | 'inventory-full' | 'empty-slot' }

export type EquipmentData = Partial<Record<Position, ItemStack>>

export class Equipment {
  readonly registry: ItemRegistry
  private worn = new Map<Position, ItemStack>()

  constructor(registry: ItemRegistry) {
    this.registry = registry
  }

  static from(registry: ItemRegistry, data: EquipmentData) {
    const equipment = new Equipment(registry)
    for (const [position, stack] of Object.entries(data)) {
      if (!stack) continue
      checkStack(registry, stack)
      const item = registry.get(stack.item)
      if (stack.count > item.stack) throw new Error('Overfull equipment slot')
      if (!fits(item, position as Position)) {
        throw new Error(`${stack.item} cannot be worn at ${position}`)
      }
      equipment.worn.set(position as Position, { ...stack })
    }
    return equipment
  }

  at(position: Position): Readonly<ItemStack> | undefined {
    return this.worn.get(position)
  }

  setVariant(position: Position, variant: string) {
    const stack = this.worn.get(position)
    if (!stack) return false
    checkStack(this.registry, { ...stack, variant })
    stack.variant = variant
    return true
  }

  entries() {
    return [...this.worn.entries()].map(([position, stack]) => ({
      position,
      stack: stack as Readonly<ItemStack>,
    }))
  }

  /** The definition held in the main hand, for animation family selection. */
  mainHand() {
    const stack = this.worn.get('mainHand/0')
    return stack ? this.registry.get(stack.item) : undefined
  }

  weight() {
    let total = 0
    for (const stack of this.worn.values()) {
      total += this.registry.get(stack.item).weight * stack.count
    }
    return total
  }

  /**
   * Equips the stack in inventory slot `index`. Ammunition equips the whole
   * stack; everything else equips one unit. For accessories, `position`
   * picks which of the two positions to use.
   */
  equip(inventory: Inventory, index: number, position?: Position): EquipResult {
    const source = inventory.at(index)
    if (!source) return { ok: false, reason: 'empty-slot' }
    const item = this.registry.get(source.item)
    const target = position ?? this.defaultPosition(item)
    if (!item.equip || !target || !fits(item, target)) {
      return { ok: false, reason: 'not-equippable' }
    }
    const displacedPositions = new Set<Position>([target])
    if (item.equip.twoHanded) displacedPositions.add('offHand/0')
    if (target === 'offHand/0') {
      const main = this.mainHand()
      if (main?.equip?.twoHanded) displacedPositions.add('mainHand/0')
    }
    const trial = inventory.clone()
    const count = item.equip.slot === 'quiver' ? source.count : 1
    const equipped = trial.takeAt(index, count)!
    const displaced: ItemStack[] = []
    for (const at of displacedPositions) {
      const stack = this.worn.get(at)
      if (!stack) continue
      if (!trial.addAll(stack)) return { ok: false, reason: 'inventory-full' }
      displaced.push(stack)
    }
    inventory.adopt(trial)
    for (const at of displacedPositions) this.worn.delete(at)
    this.worn.set(target, equipped)
    return { ok: true, displaced }
  }

  /** Uses up `count` of the stack at `position` (arrows from the quiver). */
  spend(position: Position, count: number) {
    const stack = this.worn.get(position)
    if (!stack) return 0
    const used = Math.min(count, stack.count)
    if (used >= stack.count) this.worn.delete(position)
    else this.worn.set(position, { ...stack, count: stack.count - used })
    return used
  }

  /** Transfer the held copy, including its finish, to a projectile. */
  releaseMainHand() {
    const item = this.worn.get('mainHand/0')
    this.worn.delete('mainHand/0')
    return item
  }

  /** Moves the item at `position` back into the inventory if it fits. */
  unequip(inventory: Inventory, position: Position): EquipResult {
    const stack = this.worn.get(position)
    if (!stack) return { ok: false, reason: 'empty-slot' }
    if (!inventory.addAll(stack)) return { ok: false, reason: 'inventory-full' }
    this.worn.delete(position)
    return { ok: true, displaced: [stack] }
  }

  /** Replaces this equipment's contents with another's (loading a save). */
  adopt(other: Equipment) {
    this.worn = new Map(
      other.entries().map(({ position, stack }) => [position, { ...stack }]),
    )
  }

  toData(): EquipmentData {
    const data: EquipmentData = {}
    for (const [position, stack] of this.worn) data[position] = { ...stack }
    return data
  }

  private defaultPosition(item: ItemDefinition): Position | undefined {
    const equip = item.equip
    if (!equip) return undefined
    if (equip.slot !== 'accessory') {
      return `${equip.slot}/${equip.layer ?? 0}`
    }
    for (let i = 0; i < ACCESSORY_POSITIONS; i++) {
      if (!this.worn.has(`accessory/${i}`)) return `accessory/${i}`
    }
    return 'accessory/0'
  }
}

function fits(item: ItemDefinition, position: Position) {
  const equip = item.equip
  if (!equip) return false
  const [slot, layerText] = position.split('/') as [SlotKind, string]
  const layer = Number(layerText)
  if (slot !== equip.slot || !Number.isInteger(layer) || layer < 0) return false
  if (slot === 'accessory') return layer < ACCESSORY_POSITIONS
  return layer === (equip.layer ?? 0) && layer < MAX_LAYERS
}
