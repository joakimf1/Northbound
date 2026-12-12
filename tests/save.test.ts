import test from 'node:test'
import assert from 'node:assert/strict'
import { ItemRegistry } from '../src/items/definitions.ts'
import { starterItems } from '../src/items/catalog.ts'
import { Inventory } from '../src/items/inventory.ts'
import { Equipment } from '../src/items/equipment.ts'
import { WorldClock, secondsAt } from '../src/simulation/calendar.ts'
import { WorldDeltas } from '../src/save/world-deltas.ts'
import {
  CURRENT_VERSION,
  SaveError,
  captureSave,
  decodeSave,
  encodeSave,
  parseSave,
  restoreSave,
  type SaveFile,
} from '../src/save/format.ts'
import { MemorySaveStore } from '../src/save/store.ts'

const registry = new ItemRegistry(starterItems)

function sampleSave(id = 'manual-1', now = new Date('2026-12-12T10:00:00Z')) {
  const clock = new WorldClock({
    seconds: secondsAt({
      year: 2,
      season: 'summer',
      dayOfSeason: 4,
      hour: 15,
      minute: 30,
    }),
  })
  const inventory = new Inventory(registry, 12)
  inventory.add({ item: 'northbound:dried-fish', count: 6 })
  inventory.add({ item: 'northbound:sword', count: 1, condition: 0.75 })
  inventory.add({ item: 'northbound:wool-tunic', count: 1, variant: 'madder' })
  const equipment = new Equipment(registry)
  equipment.equip(inventory, 2)
  const deltas = new WorldDeltas()
  deltas.set('ravnhavn:tree/0042', { felled: true, at: clock.state.seconds })
  deltas.set('ravnhavn:chest/smithy', null)
  return captureSave(
    {
      clock,
      inventory,
      equipment,
      deltas,
      transform: { position: [1.5, 0.2, -12], facing: 0.4 },
    },
    { id, label: 'Before the voyage', playSeconds: 5400, now },
  )
}

test('a save round-trips through JSON and restores live state', () => {
  const file = sampleSave()
  assert.equal(file.version, CURRENT_VERSION)
  assert.equal(file.gameDate, 'Day 4 of Summer, Year 2, 15:30')
  const loaded = decodeSave(encodeSave(file))
  assert.deepEqual(loaded, file)
  const live = restoreSave(loaded, registry)
  assert.equal(live.clock.date.season, 'summer')
  assert.equal(live.inventory.count('northbound:dried-fish'), 6)
  assert.equal(live.equipment.at('torso/1')!.variant, 'madder')
  assert.deepEqual(live.deltas.get('ravnhavn:tree/0042'), {
    felled: true,
    at: file.data.calendar.seconds,
  })
  assert.equal(live.deltas.get('ravnhavn:chest/smithy'), null)
  assert.deepEqual(live.transform, { position: [1.5, 0.2, -12], facing: 0.4 })
  // Saving the restored state reproduces the same data.
  const again = captureSave(live, {
    id: file.id,
    label: file.label,
    playSeconds: file.playSeconds,
    now: new Date(file.savedAt),
  })
  assert.deepEqual(again, file)
})

test('migrations run in order and never touch the input', () => {
  const old = { ...sampleSave(), version: 1 } as unknown as Record<
    string,
    unknown
  >
  const frozen = JSON.stringify(old)
  const steps: number[] = []
  const migrations = {
    1: (data: unknown) => {
      steps.push(1)
      return { ...(data as object), weather: 'fair' }
    },
    2: (data: unknown) => {
      steps.push(2)
      const { weather, ...rest } = data as { weather: string }
      return { ...rest, climate: { weather } }
    },
  }
  const file = parseSave(old, migrations, 3)
  assert.deepEqual(steps, [1, 2])
  assert.equal(file.version, 3)
  assert.deepEqual((file.data as unknown as { climate: object }).climate, {
    weather: 'fair',
  })
  assert.equal(JSON.stringify(old), frozen)
  assert.throws(
    () => parseSave(old, { 1: migrations[1] }, 3),
    /No migration from version 2/,
  )
})

test('newer, foreign and damaged saves are refused with SaveError', () => {
  const file = sampleSave()
  assert.throws(
    () => parseSave({ ...file, version: CURRENT_VERSION + 1 }),
    /newer/,
  )
  assert.throws(() => parseSave({ ...file, format: 'other' }), SaveError)
  assert.throws(() => decodeSave('{not json'), /not valid JSON/)
  const broken = structuredClone(file) as unknown as {
    data: { calendar: object }
  }
  broken.data.calendar = { seconds: 'noon' }
  assert.throws(() => parseSave(broken), /calendar/)
  const badTransform = structuredClone(file)
  badTransform.data.player.transform!.position = [0, Number.NaN, 0]
  assert.throws(
    () => parseSave(JSON.parse(JSON.stringify(badTransform))),
    /transform/,
  )
  const unknownItem = structuredClone(file)
  unknownItem.data.player.inventory.slots[0] = {
    item: 'northbound:retired',
    count: 1,
  }
  assert.throws(
    () => restoreSave(unknownItem, registry),
    (error: Error) => {
      return (
        error instanceof SaveError && /Unknown item/.test(String(error.cause))
      )
    },
  )
})

test('world deltas accept stable IDs and plain JSON only', () => {
  const deltas = new WorldDeltas()
  assert.throws(() => deltas.set('Tree 42', true), /Invalid entity ID/)
  assert.throws(() => deltas.set('ravnhavn:tree/1', Number.NaN), /Non-finite/)
  assert.throws(
    () => deltas.set('ravnhavn:tree/1', new Date() as unknown as null),
    /plain JSON/,
  )
  const record = { felled: true }
  deltas.set('ravnhavn:tree/1', record)
  record.felled = false
  assert.deepEqual(deltas.get('ravnhavn:tree/1'), { felled: true })
  deltas.set('ravnhavn:boat/knarr', { moored: 'pier' })
  assert.deepEqual(deltas.ids('ravnhavn:tree/'), ['ravnhavn:tree/1'])
  assert.ok(deltas.revert('ravnhavn:tree/1'))
  assert.equal(deltas.has('ravnhavn:tree/1'), false)
})

test('the memory store lists newest first and flags unreadable saves', async () => {
  const store = new MemorySaveStore()
  await store.write(sampleSave('auto', new Date('2026-12-12T09:00:00Z')))
  await store.write(sampleSave('manual-1', new Date('2026-12-12T11:00:00Z')))
  ;(store as unknown as { saves: Map<string, string> }).saves.set(
    'manual-2',
    JSON.stringify({ format: 'northbound-save', version: 99 }),
  )
  const list = await store.list()
  assert.deepEqual(
    list.map((entry) => entry.id),
    ['manual-1', 'auto', 'manual-2'],
  )
  assert.match((list[2] as { error: string }).error, /newer/)
  const read = (await store.read('auto')) as SaveFile
  assert.equal(read.savedAt, '2026-12-12T09:00:00.000Z')
  await store.remove('auto')
  assert.equal(await store.read('auto'), undefined)
})
