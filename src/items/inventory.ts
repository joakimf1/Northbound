// Slot-based inventory of physical goods. Each slot holds one stack or is
// empty, so a grid UI can mirror it directly. Operations that would only
// partly succeed report what happened instead of throwing.
import type { ItemId, ItemRegistry } from './definitions.ts'

export interface ItemStack {
  item: ItemId
  count: number
  /** 0 (broken) to 1 (new). Only for items that do not stack. */
  condition?: number
  /** Cosmetic variant ID from the definition. Never affects stats. */
  variant?: string
}

export interface InventoryData {
  capacity: number
  slots: (ItemStack | null)[]
}

export class Inventory {
  readonly registry: ItemRegistry
  private slots: (ItemStack | null)[]

  constructor(registry: ItemRegistry, capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new Error('Inventory capacity must be a positive integer')
    }
    this.registry = registry
    this.slots = new Array(capacity).fill(null)
  }

  static from(registry: ItemRegistry, data: InventoryData) {
    const inventory = new Inventory(registry, data.capacity)
    if (data.slots.length !== data.capacity) {
      throw new Error('Inventory data does not match its capacity')
    }
    data.slots.forEach((stack, index) => {
      if (stack) {
        // Incoming batches may span slots, a restored slot never can.
        checkStack(registry, stack)
        if (stack.count > registry.get(stack.item).stack) throw new Error('Overfull inventory slot')
        inventory.slots[index] = { ...stack }
      }
    })
    return inventory
  }

  get capacity() {
    return this.slots.length
  }

  /** Read-only view of a slot. */
  at(index: number): Readonly<ItemStack> | null {
    return this.slots[this.index(index)] ?? null
  }

  entries() {
    return this.slots.flatMap((stack, index) =>
      stack ? [{ index, stack: stack as Readonly<ItemStack> }] : [],
    )
  }

  count(item: ItemId) {
    let total = 0
    for (const stack of this.slots)
      if (stack?.item === item) total += stack.count
    return total
  }

  /** Total kilograms carried. */
  weight() {
    let total = 0
    for (const stack of this.slots) {
      if (stack) total += this.registry.get(stack.item).weight * stack.count
    }
    return total
  }

  freeSlots() {
    return this.slots.filter((stack) => !stack).length
  }

  /** How many of `count` units would fit. */
  room(stack: ItemStack) {
    checkStack(this.registry, stack)
    const max = this.registry.get(stack.item).stack
    let room = 0
    for (const slot of this.slots) {
      if (!slot) room += max
      else if (canMerge(slot, stack)) room += max - slot.count
      if (room >= stack.count) return stack.count
    }
    return room
  }

  /**
   * Adds as much as fits, topping up matching stacks before using empty
   * slots. Returns the number of units that did not fit.
   */
  add(stack: ItemStack) {
    checkStack(this.registry, stack)
    const max = this.registry.get(stack.item).stack
    let left = stack.count
    for (const slot of this.slots) {
      if (left === 0) break
      if (slot && canMerge(slot, stack) && slot.count < max) {
        const moved = Math.min(left, max - slot.count)
        slot.count += moved
        left -= moved
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i]) continue
      const moved = Math.min(left, max)
      this.slots[i] = { ...stack, count: moved }
      left -= moved
    }
    return left
  }

  /** Adds everything or nothing. */
  addAll(stack: ItemStack) {
    if (this.room(stack) < stack.count) return false
    this.add(stack)
    return true
  }

  /**
   * Removes `count` units of `item`, newest slots first, or nothing if there
   * are not enough. Returns the removed stacks.
   */
  take(item: ItemId, count: number): ItemStack[] | undefined {
    if (!Number.isInteger(count) || count < 1) throw new Error('Invalid count')
    if (this.count(item) < count) return undefined
    const taken: ItemStack[] = []
    for (let i = this.slots.length - 1; i >= 0 && count > 0; i--) {
      const slot = this.slots[i]
      if (slot?.item !== item) continue
      const moved = Math.min(count, slot.count)
      taken.push({ ...slot, count: moved })
      slot.count -= moved
      count -= moved
      if (slot.count === 0) this.slots[i] = null
    }
    return taken
  }

  /** Removes up to `count` units from one slot. */
  takeAt(index: number, count = Infinity): ItemStack | undefined {
    const slot = this.slots[this.index(index)]
    if (!slot) return undefined
    const moved = Math.min(count, slot.count)
    if (!(moved >= 1)) throw new Error('Invalid count')
    slot.count -= moved
    if (slot.count === 0) this.slots[index] = null
    return { ...slot, count: moved }
  }

  /** Puts a stack into an empty slot. */
  placeAt(index: number, stack: ItemStack) {
    checkStack(this.registry, stack)
    if (this.slots[this.index(index)]) return false
    if (stack.count > this.registry.get(stack.item).stack) return false
    this.slots[index] = { ...stack }
    return true
  }

  /** Drag and drop: merges into a matching stack, otherwise swaps. */
  move(from: number, to: number) {
    const a = this.slots[this.index(from)]
    const b = this.slots[this.index(to)]
    if (!a || from === to) return
    if (b && canMerge(a, b)) {
      const max = this.registry.get(a.item).stack
      const moved = Math.min(a.count, max - b.count)
      b.count += moved
      a.count -= moved
      if (a.count === 0) this.slots[from] = null
      return
    }
    this.slots[from] = b ?? null
    this.slots[to] = a
  }

  /** Splits `count` units into the first empty slot. Returns its index. */
  split(index: number, count: number) {
    const slot = this.slots[this.index(index)]
    if (!slot || !Number.isInteger(count) || count < 1 || count >= slot.count) {
      return undefined
    }
    const empty = this.slots.indexOf(null)
    if (empty < 0) return undefined
    slot.count -= count
    this.slots[empty] = { ...slot, count }
    return empty
  }

  clone() {
    return Inventory.from(this.registry, this.toData())
  }

  /** Replaces this inventory's contents with another's, for atomic updates. */
  adopt(other: Inventory) {
    if (other.capacity !== this.capacity) throw new Error('Capacity mismatch')
    this.slots = other.toData().slots
  }

  toData(): InventoryData {
    return {
      capacity: this.capacity,
      slots: this.slots.map((stack) => (stack ? { ...stack } : null)),
    }
  }

  private index(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= this.slots.length) {
      throw new Error('Inventory slot out of range: ' + index)
    }
    return index
  }
}

function canMerge(a: ItemStack, b: ItemStack) {
  return (
    a.item === b.item &&
    a.condition === undefined &&
    b.condition === undefined &&
    a.variant === b.variant
  )
}

export function checkStack(registry: ItemRegistry, stack: ItemStack) {
  const item = registry.get(stack.item)
  if (!Number.isInteger(stack.count) || stack.count < 1) {
    throw new Error('Invalid count for ' + stack.item)
  }
  if (stack.condition !== undefined) {
    if (item.stack !== 1) throw new Error('Stackable items have no condition')
    if (!(stack.condition >= 0 && stack.condition <= 1)) {
      throw new Error('Condition must be between 0 and 1')
    }
  }
  if (stack.variant !== undefined && !item.variants?.includes(stack.variant)) {
    throw new Error(`Unknown variant ${stack.variant} for ${stack.item}`)
  }
}
