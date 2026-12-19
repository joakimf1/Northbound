import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { CURRENT_VERSION, SaveError, parseSave } from '../src/save/format.ts'
import {
  Saver,
  autosaveEvery,
  autosaveSlot,
  backupEvery,
  backupSlot,
  formatPlayTime,
  load,
  manualSlot,
  newGame,
  resetGame,
  snapshot,
  startSeconds,
} from '../src/save/session.ts'
import { MemorySaveStore } from '../src/save/store.ts'
import { WorldClock } from '../src/simulation/calendar.ts'

const at = { position: [1.5, 0.9, -3] as [number, number, number], facing: 1.2 }

function played() {
  const game = newGame()
  game.playSeconds = 3725
  game.clock.skip(86400 * 3)
  const inv = game.bag.inventory
  game.bag.equipment.equip(inv, inv.entries().find((e) => e.stack.item === 'northbound:seax')!.index)
  game.standing.apply('ravnhavn:npc/guard', { kind: 'friendship', delta: -40 })
  game.standing.apply('ravnhavn:npc/hunter', { kind: 'quest', id: 'ravnhavn:quest/elk-hunt', state: 'offered' })
  game.deltas.set('ravnhavn:tree/0001', { felled: true })
  return game
}

test('version 1 saves migrate to 2 with empty standing and the default character', () => {
  const file = snapshot(newGame(), at, 'auto', 'Autosave')
  const old = structuredClone(file) as unknown as {
    version: number
    data: { player: Record<string, unknown> }
  }
  old.version = 1
  delete old.data.player.standing
  delete old.data.player.character
  const migrated = parseSave(old)
  assert.equal(migrated.version, CURRENT_VERSION)
  assert.deepEqual(migrated.data.player.standing, { friendship: {}, flags: [], quests: {} })
  assert.equal(migrated.data.player.character.model, 'meshy-traveller')
  // The input is untouched.
  assert.equal(old.version, 1)
  assert.equal(old.data.player.standing, undefined)
})

test('version 2 saves migrate to 3 with the weapon sheathed', () => {
  const old = structuredClone(snapshot(newGame(), at, 'auto', 'Autosave')) as unknown as {
    version: number
    data: { player: Record<string, unknown> }
  }
  old.version = 2
  delete old.data.player.stance
  const migrated = parseSave(old)
  assert.equal(migrated.version, CURRENT_VERSION)
  assert.deepEqual(migrated.data.player.stance, { drawn: false })
  // A current save without it is damaged, not silently fixed.
  const broken = structuredClone(snapshot(newGame(), at, 'auto', 'Autosave')) as unknown as {
    data: { player: Record<string, unknown> }
  }
  delete broken.data.player.stance
  assert.throws(() => parseSave(broken), SaveError)
})

test('a drawn weapon is saved, loaded and cleared by a new game', () => {
  const source = played()
  source.drawn = true
  const file = parseSave(JSON.parse(JSON.stringify(snapshot(source, at, 'manual-1', 'Manual save'))))
  const target = newGame()
  load(target, file)
  assert.equal(target.drawn, true)
  resetGame(target)
  assert.equal(target.drawn, false)
})

test('a save restores everything, in place and through JSON', () => {
  const source = played()
  const file = parseSave(JSON.parse(JSON.stringify(snapshot(source, at, 'manual-1', 'Manual save'))))
  const target = newGame()
  const inventoryRef = target.bag.inventory
  const standingRef = target.standing
  const transform = load(target, file)
  assert.deepEqual(transform, at)
  assert.equal(target.bag.inventory, inventoryRef, 'inventory object replaced')
  assert.equal(target.standing, standingRef, 'standing object replaced')
  assert.deepEqual(target.bag.inventory.toData(), source.bag.inventory.toData())
  assert.deepEqual(target.bag.equipment.toData(), source.bag.equipment.toData())
  assert.equal(target.standing.friendshipWith('ravnhavn:npc/guard'), -40)
  assert.equal(target.standing.attitude('ravnhavn:npc/guard'), 'rival')
  assert.equal(target.standing.quest('ravnhavn:quest/elk-hunt'), 'offered')
  assert.deepEqual(target.deltas.get('ravnhavn:tree/0001'), { felled: true })
  assert.equal(target.clock.state.seconds, source.clock.state.seconds)
  assert.equal(target.playSeconds, 3725)
})

test('a broken save is refused and leaves the game untouched', () => {
  const file = snapshot(played(), at, 'auto', 'Autosave')
  file.data.player.inventory.slots[0] = { item: 'northbound:nothing', count: 1 }
  const target = newGame()
  const before = target.bag.inventory.toData()
  assert.throws(() => load(target, file), SaveError)
  assert.deepEqual(target.bag.inventory.toData(), before)
  assert.equal(target.standing.friendshipWith('ravnhavn:npc/guard'), 0)
})

test('a new game resets everything in place', () => {
  const game = played()
  const standing = game.standing
  resetGame(game)
  assert.equal(game.standing, standing)
  assert.equal(game.playSeconds, 0)
  assert.equal(game.bag.equipment.entries().length, 0)
  assert.equal(game.standing.friendshipWith('ravnhavn:npc/guard'), 0)
  assert.equal(game.deltas.has('ravnhavn:tree/0001'), false)
  assert.equal(game.bag.inventory.count('northbound:seax'), 1)
})

test('autosave runs once a minute of play, into its own slot', async () => {
  const store = new MemorySaveStore()
  const game = played()
  const saver = new Saver(store, (slot, label) => snapshot(game, at, slot, label))
  for (let i = 0; i < autosaveEvery - 1; i++) saver.tick(1)
  assert.equal((await store.list()).length, 0)
  saver.tick(1)
  await saver.autosave().catch(() => undefined)
  assert.deepEqual((await store.list()).map((s) => s.id), [autosaveSlot])
  // The counter restarted, so the next minute is needed again.
  saver.tick(30)
  await saver.manual()
  assert.deepEqual((await store.list()).map((s) => s.id).sort(), [autosaveSlot, manualSlot].sort())
  assert.equal(saver.error, undefined)
})

test('latest finds the newest readable save and skips damaged ones', async () => {
  const store = new MemorySaveStore()
  const game = played()
  const saver = new Saver(store, (slot, label) => snapshot(game, at, slot, label, new Date(slot === 'auto' ? '2026-12-12T10:00:00Z' : '2026-12-12T09:00:00Z')))
  assert.equal(await saver.latest(), undefined)
  await saver.manual()
  assert.equal((await saver.latest())?.id, manualSlot)
  await saver.autosave()
  assert.equal((await saver.latest())?.id, autosaveSlot)
})

test('a failing store is reported, not thrown, and later saves retry', async () => {
  const store = new MemorySaveStore()
  let fail = true
  const original = store.write.bind(store)
  store.write = async (file) => {
    if (fail) throw new SaveError('disk full')
    return original(file)
  }
  const game = newGame()
  const saver = new Saver(store, (slot, label) => snapshot(game, at, slot, label))
  assert.equal(await saver.manual(), false)
  assert.equal(saver.error, 'disk full')
  fail = false
  assert.equal(await saver.manual(), true)
  assert.equal(saver.error, undefined)
})

test('play time reads in minutes and hours', () => {
  assert.equal(formatPlayTime(0), '0 min')
  assert.equal(formatPlayTime(59 * 60 + 59), '59 min')
  assert.equal(formatPlayTime(3725), '1 h 2 min')
})

test('a game can share the daylight clock; a new game starts at 07:45 at the same speed', () => {
  const shared = new WorldClock({ seconds: 3600, timeScale: 4 })
  const game = newGame(undefined, shared)
  assert.equal(game.clock, shared)
  shared.skip(86400 * 2)
  resetGame(game)
  assert.equal(game.clock, shared)
  assert.equal(shared.state.seconds, startSeconds)
  assert.equal(shared.state.timeScale, 4)
})

test('every ten minutes the previous autosave becomes the backup', async () => {
  const store = new MemorySaveStore()
  const game = played()
  game.playSeconds = 0
  const saver = new Saver(store, (slot, label) => snapshot(game, at, slot, label))
  for (let minute = 1; minute <= backupEvery / 60; minute++) {
    game.playSeconds += 60
    saver.tick(60)
    await new Promise((done) => setImmediate(done))
  }
  const backup = await store.read(backupSlot)
  const auto = await store.read(autosaveSlot)
  assert.equal(backup?.label, 'Backup')
  assert.ok(backup!.playSeconds < auto!.playSeconds, 'the backup is older than the autosave')
  assert.equal(auto!.playSeconds - backup!.playSeconds, 60)
})

test('latest passes over a save that will not restore and says so', async () => {
  const store = new MemorySaveStore()
  const game = played()
  const saver = new Saver(store, (slot, label) =>
    snapshot(game, at, slot, label, new Date(slot === autosaveSlot ? '2026-12-12T10:00:00Z' : '2026-12-12T09:00:00Z')))
  await saver.manual()
  await saver.autosave()
  // The autosave now holds an item this version does not know.
  const broken = (await store.read(autosaveSlot))!
  broken.data.player.inventory.slots[0] = { item: 'northbound:lost-item', count: 1 }
  await store.write(broken)
  const file = await saver.latest()
  assert.equal(file?.id, manualSlot)
  assert.equal(saver.notice, 'One save could not be loaded; Continue uses the manual save instead.')
  await store.remove(manualSlot)
  assert.equal(await saver.latest(), undefined)
  assert.equal(saver.notice, 'One save could not be loaded.')
})

test('the running game exports as a readable file', () => {
  const game = played()
  const saver = new Saver(new MemorySaveStore(), (slot, label) => snapshot(game, at, slot, label))
  const { name, text } = saver.exported()
  assert.match(name, /^northbound-day-\d+-of-[a-z]+-year-\d+-\d\d-\d\d\.json$/)
  assert.match(text, /^\{\n  "format": "northbound-save"/)
  assert.equal(parseSave(JSON.parse(text)).playSeconds, game.playSeconds)
})
