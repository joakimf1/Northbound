// Save robustness: corrupt a lived-in save in many seeded ways and check that
// the game either refuses it with a SaveError, or loads it into a state that
// every system can run on and that can be saved again. A corrupt world delta
// must fall back to its default, never throw.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { soak } from '../tools/soak.ts'
import { SaveError, decodeSave, encodeSave } from '../src/save/format.ts'
import { load, newGame, snapshot, type GameState } from '../src/save/session.ts'
import type { DeltaValue } from '../src/save/world-deltas.ts'
import { conversations } from '../src/npc/conversations.ts'
import { spread } from '../src/npc/rumours.ts'
import { topics } from '../src/npc/topics.ts'
import { journal } from '../src/npc/journal.ts'
import { feastNote, feastToday } from '../src/npc/feast.ts'
import { spoil } from '../src/economy/curing.ts'
import { buyGoods, sellGoods, tradeView } from '../src/economy/trade.ts'
import { traders } from '../src/economy/traders.ts'
import { economyLevel } from '../src/economy/difficulty.ts'
import { chestInventory, ownHolding, timberLeft } from '../src/world/holding-state.ts'
import { barleyStatus } from '../src/world/barley-state.ts'
import { wellFed } from '../src/npc/market-job.ts'
import { fjordCrossing } from '../src/seafaring/fjord-crossing.ts'
import { ferryStops } from '../src/seafaring/crossing-layout.ts'
import { skillViews } from '../src/simulation/skills.ts'
import { settleEstate, ledgerNotes } from '../src/economy/estate.ts'
import { handNote, dayOfWork, hand } from '../src/economy/farmhand.ts'
import { knarrNotes } from '../src/economy/knarr.ts'
import { emptyWell, inWell } from '../src/seafaring/fishing.ts'
import { levyDue, levyNote, overdue } from '../src/economy/levy.ts'
import { feasts, longhouseNotes } from '../src/economy/longhouse.ts'
import { oathWants, rank } from '../src/economy/rank.ts'

/** A small seeded generator (mulberry32), so failures can be replayed. */
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const junk: DeltaValue[] = [
  null, true, false, 0, -1, 2.5, 1e15, -1e15, '', 'x', 'done', 'search',
  [], [null], [1], [-1, -1], [[1, 2, 3]], [['a', 'b']], [[1e15, -3, true]],
  {}, { a: 1 }, { at: 'x', stock: 'y' }, { at: 0, stock: { x: -5 } }, { purse: -5 },
  { capacity: 3, slots: [null, null, null] }, { capacity: 2, slots: [{ item: 'x', count: 1 }, null] },
  { state: 'active', due: 'soon', item: 'nothing', count: -3 },
]

/** Everything a player could touch in an evening, run against `game`. */
function battery(game: GameState) {
  spread(game)
  spoil(game)
  journal(game)
  feastToday(game)
  feastNote(game)
  economyLevel(game)
  chestInventory(game)
  timberLeft(game)
  barleyStatus(game)
  wellFed(game)
  skillViews(game)
  settleEstate(game)
  ledgerNotes(game)
  handNote(game)
  dayOfWork(game, hand(game)?.job ?? 'fish', 1)
  knarrNotes(game)
  inWell(game)
  emptyWell(game)
  levyDue(game)
  levyNote(game)
  overdue(game)
  longhouseNotes(game)
  feasts(game)
  rank(game)
  oathWants(game)
  const chat = topics(game)
  for (const c of conversations) {
    for (const { id: topic } of c.topics) {
      chat.offers(c.speaker, topic)
      chat.prompt(c.speaker, topic)
      chat.respond(c.speaker, topic)
    }
  }
  for (const t of traders) {
    const view = tradeView(game, t.id)
    for (const offer of view?.sell ?? []) sellGoods(game, t.id, offer.item, 1)
    for (const offer of view?.buy ?? []) buyGoods(game, t.id, offer.item, 1)
  }
  const ferry = fjordCrossing(game)
  for (const stop of ferryStops) ferry.work({ ...stop.landing, grounded: true })
}

/** A save that has lived: six soaked days, with the boat quest under way. */
function livedIn() {
  const { game } = soak(6)
  game.deltas.set('ravnhavn:quest/missing-boat', 'cross')
  game.standing.apply('ravnhavn:npc/chieftain', { kind: 'flag', id: ownHolding })
  // Property, so its saved state is there to damage (docs/PROPERTY.md).
  game.deltas.set('ravnhavn:player/improvements', ['own-boat', 'faering', 'flock', 'storehouse', 'lower-field', 'freehold'])
  // The long road (docs/LONG_TERM.md): a longhouse half built, a feast held, rent owed.
  const day = Math.floor(game.clock.state.seconds / 86400)
  game.deltas.set('ravnhavn:player/longhouse', [2, day + 3])
  game.deltas.set('ravnhavn:player/feast', [0, 0])
  game.deltas.set('ravnhavn:hall/levy', [0, -1])
  game.deltas.set('ravnhavn:player/flock-lean', [1, 3])
  game.deltas.set('ravnhavn:player/hand', [5, 14, 'fish'])
  game.deltas.set('ravnhavn:hall/knarr-shares', [1, 2])
  game.deltas.set('ravnhavn:hall/knarr-owed', 30)
  game.deltas.set('ravnhavn:player/fish-well', 4)
  game.deltas.set('ravnhavn:player/estate-day', Math.floor(game.clock.state.seconds / 86400) - 3)
  assert.ok(settleEstate(game).length, 'the estate settled something to save')
  return encodeSave(snapshot(game, { position: [1, 2, 3], facing: 0.5 }, 'auto', 'Autosave'))
}

const stable = (game: GameState) => {
  const { savedAt: _at, ...rest } = snapshot(game, undefined, 'x', 'x', new Date(0))
  return JSON.stringify(rest)
}

/** A loaded game must run and save again; a refused one must be a SaveError. */
function tryLoad(text: string, why: string) {
  const game = newGame()
  const before = stable(game)
  let file
  try {
    file = decodeSave(text)
    load(game, file)
  } catch (error) {
    assert.ok(error instanceof SaveError, `${why}: threw ${(error as Error)?.stack}`)
    assert.equal(stable(game), before, `${why}: a refused save changed the game`)
    return false
  }
  try {
    battery(game)
    decodeSave(encodeSave(snapshot(game, undefined, 'auto', 'Autosave')))
  } catch (error) {
    assert.fail(`${why}: loaded, then ${(error as Error)?.stack}`)
  }
  return true
}

test('the lived-in save loads and runs', () => {
  assert.equal(tryLoad(livedIn(), 'untouched'), true)
})

/** Entity IDs written as literals anywhere in src (saved state and more). */
function literalIds() {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))
  const ids = new Set<string>()
  for (const f of files)
    for (const [, id] of readFileSync('src/' + f, 'utf8').matchAll(/'((?:ravnhavn|eastlanding):[a-z0-9][a-z0-9/._-]*)'/g))
      ids.add(id!)
  return ids
}

test('every world delta, replaced by junk, falls back instead of throwing', () => {
  const text = livedIn()
  const ids = [...new Set([...Object.keys(JSON.parse(text).data.world), ...literalIds()])]
  assert.ok(ids.length >= 40, `only ${ids.length} entity IDs found`)
  for (const id of ids) {
    for (const value of junk) {
      const save = JSON.parse(text)
      save.data.world[id] = value
      assert.equal(tryLoad(JSON.stringify(save), `${id} = ${JSON.stringify(value)}`), true)
    }
  }
})

/** Every path in a JSON tree, as key lists. */
function paths(value: unknown, at: (string | number)[] = []): (string | number)[][] {
  if (value === null || typeof value !== 'object') return [at]
  const keys = Array.isArray(value) ? value.map((_, i) => i) : Object.keys(value)
  return [at, ...keys.flatMap((k) => paths((value as Record<string, unknown>)[k], [...at, k]))]
}

test('random structural damage is refused or survived, never a crash', () => {
  const text = livedIn()
  const all = paths(JSON.parse(text)).filter((p) => p.length > 0)
  const next = random(90)
  const values: unknown[] = [...junk, undefined, 'northbound:sword', 'northbound:silver-penny', 99999, -0.5]
  let loaded = 0
  for (let n = 0; n < 600; n++) {
    const save = JSON.parse(text)
    const path = all[Math.floor(next() * all.length)]!
    let parent = save
    for (const key of path.slice(0, -1)) parent = parent[key]
    const last = path.at(-1)!
    const value = values[Math.floor(next() * values.length)]
    if (value === undefined) {
      if (Array.isArray(parent)) parent.splice(Number(last), 1)
      else delete parent[last]
    } else parent[last] = structuredClone(value)
    if (tryLoad(JSON.stringify(save), `#${n} ${path.join('.')} = ${JSON.stringify(value)}`)) loaded++
  }
  // Both outcomes must occur, or the test is not exercising anything.
  assert.ok(loaded > 50 && loaded < 600, `${loaded} of 600 damaged saves loaded`)
})

test('cut-off and garbled text is refused cleanly', () => {
  const text = livedIn()
  const next = random(7)
  for (let n = 0; n < 200; n++) {
    const at = Math.floor(next() * text.length)
    const cut = text.slice(0, at)
    const garbled = text.slice(0, at) + String.fromCharCode(32 + Math.floor(next() * 90)) + text.slice(at + 1)
    tryLoad(cut, `cut at ${at}`)
    tryLoad(garbled, `garbled at ${at}`)
  }
})
