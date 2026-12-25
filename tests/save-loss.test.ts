// What a player could lose a save to: another tab, a game started over, an
// older copy of the game, a bag of another size, storage that is full or out
// of reach. tests/save.spec.ts repeats the storage part in a real browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CURRENT_VERSION, SaveError, type SaveFile } from '../src/save/format.ts'
import { Saver, autosaveSlot, keptSlots, load, manualSlot, newGame, resetGame, snapshot } from '../src/save/session.ts'
import { MemorySaveStore, outlived, worthKeeping } from '../src/save/store.ts'
import { importSave } from '../src/save/transfer.ts'

const hour = 3600
/** A minute of wall clock between any two saves. */
let minute = 0
const now = () => new Date(Date.UTC(2026, 11, 24) + 60000 * minute++)

function tab(store: MemorySaveStore, hours = 0) {
  const game = newGame(), told: string[] = []
  game.playSeconds = hours * hour
  const saver = new Saver(store, (slot, label) => snapshot(game, undefined, slot, label, now()), (text) => told.push(text))
  return { game, saver, told }
}
const slots = async (store: MemorySaveStore) =>
  Object.fromEntries((await store.list()).map((s) => [s.id, 'playSeconds' in s ? s.playSeconds / hour : s.error]))

test('a tab left open does not wipe out what was played in another', async () => {
  const store = new MemorySaveStore(), stale = tab(store, 3), other = tab(store, 10)
  await stale.saver.autosave()
  await other.saver.autosave()
  assert.deepEqual(await slots(store), { auto: 10 }, 'a game grows over its own past')
  await stale.saver.autosave()
  assert.deepEqual(await slots(store), { auto: 3, 'kept-1': 10 })
  assert.equal(stale.told.length, 1)
  // Later saves of the same game do not fill the other places.
  stale.game.playSeconds += 60
  await stale.saver.autosave()
  assert.deepEqual(Object.keys(await slots(store)).sort(), ['auto', 'kept-1'])
  assert.equal(stale.told.length, 1)

  const latest = await stale.saver.latest()
  assert.equal(latest?.id, autosaveSlot)
  const [earlier, ...rest] = await stale.saver.earlier(latest)
  assert.equal(earlier?.playSeconds, 10 * hour)
  assert.equal(rest.length, 0)
  // Taken up again, it is the longest game there is, and no longer on offer.
  const back = tab(store)
  load(back.game, earlier!)
  back.game.playSeconds += 60
  await back.saver.autosave()
  assert.deepEqual(await back.saver.earlier(await back.saver.latest()), [])
})

test('a game started over keeps the one before it, however often', async () => {
  const store = new MemorySaveStore(), { game, saver } = tab(store, 20)
  await saver.autosave()
  await saver.manual()
  for (const played of [2, 2, 6, 7, 8, 9]) {
    resetGame(game)
    game.playSeconds = 60
    await saver.autosave()
    await saver.manual()
    game.playSeconds = played * 60
    await saver.autosave()
  }
  const kept = await saver.earlier(await saver.latest())
  assert.equal(kept[0]?.playSeconds, 20 * hour)
  assert.ok(kept.length <= keptSlots.length)
})

test('minutes of play are not worth keeping, and equal play is the same game', () => {
  const file = (playSeconds: number, id = 'auto', version = CURRENT_VERSION) =>
    ({ ...snapshot(newGame(), undefined, id, id, now()), playSeconds, version }) as SaveFile & Record<string, unknown>
  const next = file(60)
  assert.equal(outlived([], next, keptSlots), undefined)
  assert.equal(outlived([file(worthKeeping - 1)], next, keptSlots), undefined)
  assert.equal(outlived([file(worthKeeping)], next, keptSlots)?.id, 'kept-1')
  assert.equal(outlived([file(5 * hour)], file(5 * hour), keptSlots), undefined)
  assert.equal(outlived([file(5 * hour, 'manual-1')], next, keptSlots), undefined, 'another slot is not in the way')
  // The least played of the kept games makes room.
  const full = [file(9 * hour, 'kept-1'), file(2 * hour, 'kept-2'), file(4 * hour, 'kept-3')]
  assert.equal(outlived([file(5 * hour), ...full], next, keptSlots)?.id, 'kept-2')
  // A save this game is too old to read is kept whatever it says, and stays.
  const ahead = file(0, 'auto', CURRENT_VERSION + 1)
  assert.equal(outlived([ahead, ...full], next, keptSlots)?.id, 'kept-2')
  full[1] = file(0, 'kept-2', CURRENT_VERSION + 1)
  assert.equal(outlived([file(5 * hour), ...full], next, keptSlots)?.id, 'kept-3')
  const newerOnly = keptSlots.map((id) => file(0, id, CURRENT_VERSION + 1))
  assert.equal(outlived([file(5 * hour), ...newerOnly], next, keptSlots), undefined)
})

test('a save with another size of bag loads, or is refused by every check alike', async () => {
  const store = new MemorySaveStore(), { game, saver } = tab(store)
  const resized = (capacity: number, id = autosaveSlot) => {
    const file = snapshot(game, undefined, id, 'Autosave', now()), old = file.data.player.inventory.slots
    file.data.player.inventory = { capacity, slots: Array.from({ length: capacity }, (_, i) => old[i] ?? null) }
    return file
  }
  const before = game.bag.inventory.entries()
  const small = resized(before.at(-1)!.index + 1)
  assert.ok(small.data.player.inventory.capacity < game.bag.inventory.capacity)
  const target = newGame()
  target.bag.inventory.takeAt(0)
  load(target, importSave(JSON.stringify(small), manualSlot))
  assert.deepEqual(target.bag.inventory.entries(), before, 'everything keeps its place')
  assert.equal(target.bag.inventory.capacity, game.bag.inventory.capacity)

  // From a larger bag, what lay beyond the edge moves to where there is room.
  const large = resized(60)
  const last = large.data.player.inventory.slots
  ;[last[0], last[59]] = [null, last[0]!]
  load(target, large)
  assert.equal(target.bag.inventory.count(before[0]!.stack.item), game.bag.inventory.count(before[0]!.stack.item))

  const stuffed = resized(60)
  stuffed.data.player.inventory.slots = Array.from({ length: 60 }, () => ({ item: 'northbound:seax', count: 1 }))
  assert.throws(() => load(target, stuffed), SaveError)
  assert.throws(() => importSave(JSON.stringify(stuffed), manualSlot), SaveError)
  await store.write(resized(24, manualSlot))
  await store.write({ ...stuffed, savedAt: now().toISOString() })
  assert.equal((await saver.latest())?.id, manualSlot, 'Continue never offers what will not load')
  assert.match(saver.notice!, /^One save could not be loaded/)
})

test('the player hears once that autosaves fail, and the menu says why', async () => {
  const store = new MemorySaveStore(), { saver, told } = tab(store, 1)
  await saver.autosave()
  const write = store.write
  store.write = async () => { throw new SaveError('Save storage is full') }
  assert.equal(await saver.autosave(), false)
  await saver.autosave()
  assert.equal(told.length, 1)
  assert.match(told[0]!, /Autosave failed/)
  assert.equal((await saver.latest())?.id, autosaveSlot, 'the last good save is still there')
  assert.equal(saver.notice, 'The last save failed (save storage is full).')
  store.write = write
  assert.equal(await saver.autosave(), true)
  await saver.latest()
  assert.equal(saver.notice, undefined)
})

test('storage out of reach is said, not passed off as having no saves', async () => {
  const store = new MemorySaveStore(), { saver } = tab(store)
  store.list = async () => { throw new SaveError('Cannot open save storage') }
  assert.equal(await saver.latest(), undefined)
  assert.equal(saver.notice, 'This browser does not let the game read its saves.')
})

test('a kept game is the last resort for Continue, and no damaged one nags', async () => {
  const store = new MemorySaveStore(), long = tab(store, 10), fresh = tab(store)
  await long.saver.autosave()
  await fresh.saver.autosave()
  assert.equal((await fresh.saver.latest())?.id, autosaveSlot)
  await store.remove(autosaveSlot)
  assert.equal((await fresh.saver.latest())?.id, 'kept-1')
  assert.equal(fresh.saver.notice, undefined)
  const file = (await store.read('kept-1'))!
  file.data.player.inventory.slots[0] = { item: 'northbound:nothing', count: 1 }
  await store.write(file)
  assert.equal(await fresh.saver.latest(), undefined)
  assert.deepEqual(await fresh.saver.earlier(undefined), [])
  assert.equal(fresh.saver.notice, undefined)
})
