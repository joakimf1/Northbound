import test from 'node:test'
import assert from 'node:assert/strict'
import { ItemRegistry, validateItem } from '../src/items/definitions.ts'
import { starterItems } from '../src/items/catalog.ts'
import { Inventory } from '../src/items/inventory.ts'
import { Equipment } from '../src/items/equipment.ts'
import { registry as shipped } from '../src/items/kit.ts'
import { pictured } from '../src/items/pictures.ts'

const registry = new ItemRegistry(starterItems)

test('every item has a picture for the inventory', () => {
  const missing = shipped.all().map((item) => item.id.split(':')[1]!).filter((name) => !pictured(name))
  assert.deepEqual(missing, [], 'add them to tools/item-pictures and run it')
  for (const name of ['satchel', 'rations']) assert.ok(pictured(name), name)
})

test('the proposed starter catalog is valid and frozen', () => {
  assert.equal(registry.all().length, starterItems.length)
  const seax = registry.get('northbound:seax')
  assert.throws(() => {
    ;(seax as { weight: number }).weight = 9
  })
  assert.throws(() => {
    ;(seax.equip as { slot: string }).slot = 'head'
  })
  assert.throws(() => registry.get('northbound:missing'), /Unknown item/)
  assert.throws(
    () => registry.register({ ...starterItems[0]! }),
    /Duplicate item/,
  )
})

test('definitions are validated', () => {
  const base = {
    id: 'test:thing',
    name: 'Thing',
    category: 'misc' as const,
    weight: 1,
    stack: 1,
  }
  assert.equal(validateItem(base), undefined)
  assert.match(validateItem({ ...base, id: 'Thing' })!, /namespace/)
  assert.match(validateItem({ ...base, weight: -1 })!, /weight/)
  assert.match(validateItem({ ...base, stack: 0 })!, /stack/)
  assert.match(
    validateItem({ ...base, stack: 5, equip: { slot: 'head' } })!,
    /do not stack/,
  )
  assert.match(
    validateItem({ ...base, equip: { slot: 'offHand', twoHanded: true } })!,
    /main hand/,
  )
  assert.match(
    validateItem({ ...base, equip: { slot: 'torso', layer: 7 } })!,
    /layer/,
  )
})

test('stacks merge, overflow into free slots and report what did not fit', () => {
  const bag = new Inventory(registry, 3)
  assert.equal(bag.add({ item: 'northbound:arrow', count: 30 }), 0)
  assert.equal(bag.add({ item: 'northbound:arrow', count: 30 }), 0)
  assert.deepEqual(
    bag.entries().map((e) => e.stack.count),
    [40, 20],
  )
  assert.equal(bag.add({ item: 'northbound:seax', count: 2 }), 1)
  assert.equal(bag.freeSlots(), 0)
  assert.equal(bag.room({ item: 'northbound:arrow', count: 50 }), 20)
  assert.equal(bag.addAll({ item: 'northbound:arrow', count: 21 }), false)
  assert.equal(bag.count('northbound:arrow'), 60)
  assert.ok(Math.abs(bag.weight() - (60 * 0.03 + 0.4)) < 1e-9)
})

test('taking is all or nothing and per-instance state never merges', () => {
  const bag = new Inventory(registry, 4)
  bag.add({ item: 'northbound:dried-fish', count: 25 })
  assert.equal(bag.take('northbound:dried-fish', 30), undefined)
  assert.equal(bag.count('northbound:dried-fish'), 25)
  const taken = bag.take('northbound:dried-fish', 7)!
  assert.equal(
    taken.reduce((n, s) => n + s.count, 0),
    7,
  )
  assert.equal(bag.count('northbound:dried-fish'), 18)
  bag.add({ item: 'northbound:wool-cloak', count: 1, variant: 'blue' })
  bag.add({ item: 'northbound:wool-cloak', count: 1, variant: 'madder' })
  // 18 fish in one slot, and the two cloak variants stay apart.
  assert.equal(bag.freeSlots(), 1)
  assert.throws(
    () => bag.add({ item: 'northbound:dried-fish', count: 1, condition: 0.5 }),
    /no condition/,
  )
  assert.throws(
    () => bag.add({ item: 'northbound:seax', count: 1, variant: 'gold' }),
    /Unknown variant/,
  )
})

test('move merges or swaps, split uses the first empty slot', () => {
  const bag = new Inventory(registry, 4)
  bag.placeAt(0, { item: 'northbound:arrow', count: 30 })
  bag.placeAt(2, { item: 'northbound:arrow', count: 25 })
  bag.move(2, 0)
  assert.equal(bag.at(0)!.count, 40)
  assert.equal(bag.at(2)!.count, 15)
  bag.placeAt(3, { item: 'northbound:seax', count: 1 })
  bag.move(3, 0)
  assert.equal(bag.at(0)!.item, 'northbound:seax')
  assert.equal(bag.at(3)!.item, 'northbound:arrow')
  assert.equal(bag.split(3, 10), 1)
  assert.deepEqual([bag.at(1)!.count, bag.at(3)!.count], [10, 30])
  assert.equal(bag.split(3, 30), undefined)
})

test('inventories round-trip through plain data', () => {
  const bag = new Inventory(registry, 5)
  bag.add({ item: 'northbound:sword', count: 1, condition: 0.8 })
  bag.add({ item: 'northbound:salt', count: 7 })
  const copy = Inventory.from(
    registry,
    JSON.parse(JSON.stringify(bag.toData())),
  )
  assert.deepEqual(copy.toData(), bag.toData())
  assert.throws(
    () => Inventory.from(registry, { capacity: 2, slots: [null] }),
    /capacity/,
  )
})

function outfitted(capacity: number) {
  const bag = new Inventory(registry, capacity)
  const gear = new Equipment(registry)
  return { bag, gear }
}

test('garments layer on the torso and accessories fill two positions', () => {
  const { bag, gear } = outfitted(8)
  for (const item of [
    'linen-shirt',
    'wool-tunic',
    'mail-shirt',
    'silver-ring',
    'silver-ring',
  ]) {
    bag.add({ item: 'northbound:' + item, count: 1 })
  }
  while (bag.entries().length) {
    const result = gear.equip(bag, bag.entries()[0]!.index)
    assert.ok(result.ok)
  }
  assert.deepEqual(
    gear
      .entries()
      .map((e) => e.position)
      .sort(),
    ['accessory/0', 'accessory/1', 'torso/0', 'torso/1', 'torso/3'],
  )
  assert.ok(Math.abs(gear.weight() - (0.4 + 0.9 + 10 + 0.02)) < 1e-9)
})

test('two-handed weapons displace both hands, and a shield displaces them', () => {
  const { bag, gear } = outfitted(4)
  bag.add({ item: 'northbound:sword', count: 1 })
  bag.add({ item: 'northbound:round-shield', count: 1, variant: 'painted' })
  bag.add({ item: 'northbound:dane-axe', count: 1 })
  assert.ok(gear.equip(bag, 0).ok)
  assert.ok(gear.equip(bag, 1).ok)
  const axe = gear.equip(bag, 2)
  assert.ok(axe.ok && axe.displaced.length === 2)
  assert.equal(gear.mainHand()!.equip!.family, 'twoHandedAxe')
  assert.equal(gear.at('offHand/0'), undefined)
  const shield = bag
    .entries()
    .find((e) => e.stack.item === 'northbound:round-shield')!
  const result = gear.equip(bag, shield.index)
  assert.ok(result.ok)
  assert.deepEqual(
    result.displaced.map((s) => s.item),
    ['northbound:dane-axe'],
  )
  assert.equal(gear.at('offHand/0')!.variant, 'painted')
})

test('equipping is atomic when displaced items do not fit', () => {
  const { bag, gear } = outfitted(2)
  bag.add({ item: 'northbound:sword', count: 1 })
  bag.add({ item: 'northbound:round-shield', count: 1 })
  assert.ok(gear.equip(bag, 0).ok)
  assert.ok(gear.equip(bag, 1).ok)
  bag.add({ item: 'northbound:dane-axe', count: 1 })
  bag.add({ item: 'northbound:salt', count: 1 })
  const before = [bag.toData(), gear.toData()]
  const result = gear.equip(bag, 0)
  assert.deepEqual(result, { ok: false, reason: 'inventory-full' })
  assert.deepEqual([bag.toData(), gear.toData()], before)
  assert.deepEqual(gear.unequip(bag, 'mainHand/0'), {
    ok: false,
    reason: 'inventory-full',
  })
})

test('ammunition equips as a whole stack and gear round-trips', () => {
  const { bag, gear } = outfitted(3)
  bag.add({ item: 'northbound:arrow', count: 32 })
  bag.add({ item: 'northbound:dried-fish', count: 3 })
  assert.ok(gear.equip(bag, 0).ok)
  assert.equal(gear.at('quiver/0')!.count, 32)
  assert.deepEqual(gear.equip(bag, 1), { ok: false, reason: 'not-equippable' })
  assert.deepEqual(gear.equip(bag, 2), { ok: false, reason: 'empty-slot' })
  const copy = Equipment.from(
    registry,
    JSON.parse(JSON.stringify(gear.toData())),
  )
  assert.deepEqual(copy.toData(), gear.toData())
  assert.throws(
    () =>
      Equipment.from(registry, {
        'head/0': { item: 'northbound:seax', count: 1 },
      }),
    /cannot be worn/,
  )
})

test('a saved slot cannot contain more than the item stack limit', () => {
  const stack = { item:'northbound:arrow', count:41 }
  assert.throws(()=>Inventory.from(registry,{capacity:1,slots:[stack]}),/Overfull/)
  assert.throws(()=>Equipment.from(registry,{'quiver/0':stack}),/Overfull/)
  const bag = new Inventory(registry,2)
  assert.ok(bag.addAll(stack))
  assert.equal(bag.entries().length,2)
})
