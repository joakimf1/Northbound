// Saves as files: export and import, and golden saves from every format
// version. The fixtures in tests/fixtures are real saves of one game state
// written by version 1, 2 and 3; they must load forever.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CURRENT_VERSION, SaveError, encodeSave } from '../src/save/format.ts'
import { load, manualSlot, newGame, snapshot } from '../src/save/session.ts'
import { exportName, exportText, importLimit, importSave } from '../src/save/transfer.ts'
import { ownHolding } from '../src/world/holding-state.ts'

const fixture = (version: number) => readFileSync(new URL(`./fixtures/save-v${version}.json`, import.meta.url), 'utf8')
const now = new Date('2026-12-18T20:00:00Z')

for (const version of [1, 2, 3]) {
  test(`a version ${version} save still loads, with everything it held`, () => {
    const file = importSave(fixture(version), manualSlot, now)
    assert.equal(file.version, CURRENT_VERSION)
    assert.equal(file.id, manualSlot)
    assert.equal(file.label, 'Imported save')
    assert.equal(file.savedAt, now.toISOString())
    const game = newGame()
    const at = load(game, file)
    assert.deepEqual(at, { position: [12.5, 3.25, -40], facing: 1.25 })
    assert.equal(game.playSeconds, 4210)
    assert.equal(file.gameDate, 'Day 3 of Summer, Year 1, 14:20')
    assert.equal(game.bag.inventory.count('northbound:fresh-cod'), 4)
    assert.equal(game.bag.inventory.count('northbound:silver-penny'), 37)
    assert.deepEqual(game.deltas.get('ravnhavn:tree/0042'), { felled: true })
    assert.equal(game.drawn, false)
    // Standing arrived in version 2; older saves start with nobody known.
    assert.equal(game.standing.friendshipWith('ravnhavn:npc/merchant'), version >= 2 ? 12 : 0)
    assert.equal(game.standing.has(ownHolding), version >= 2)
  })
}

test('the save format has not changed without a new version', () => {
  // If this fails, SaveData changed: bump CURRENT_VERSION, add a migration in
  // src/save/format.ts and a fixture for the new version.
  const keys = (value: unknown): unknown =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.keys(value).sort()
      : typeof value
  const golden = JSON.parse(fixture(CURRENT_VERSION))
  const fresh = JSON.parse(encodeSave(snapshot(newGame(), { position: [0, 0, 0], facing: 0 }, 'auto', 'Autosave')))
  assert.equal(golden.version, CURRENT_VERSION, `add tests/fixtures/save-v${CURRENT_VERSION}.json`)
  for (const path of [[], ['data'], ['data', 'calendar'], ['data', 'player'], ['data', 'player', 'inventory'],
    ['data', 'player', 'standing'], ['data', 'player', 'character'], ['data', 'player', 'stance'], ['data', 'player', 'transform']]) {
    const at = (root: any) => path.reduce((v, k) => v?.[k], root)
    assert.deepEqual(keys(at(fresh)), keys(at(golden)), 'shape of ' + (path.join('.') || 'the file'))
  }
})

test('an exported save imports back to the same game', () => {
  const game = newGame()
  load(game, importSave(fixture(3), manualSlot, now))
  const file = snapshot(game, undefined, manualSlot, 'Exported save', now)
  assert.equal(exportName(file), 'northbound-day-3-of-summer-year-1-14-20.json')
  const back = newGame()
  load(back, importSave(exportText(file), manualSlot, now))
  assert.deepEqual(snapshot(back, undefined, 'x', 'x', now), snapshot(game, undefined, 'x', 'x', now))
})

test('files that are not saves are refused with a message for the menu', () => {
  const refused = (text: string) => {
    try {
      importSave(text, manualSlot, now)
    } catch (error) {
      assert.ok(error instanceof SaveError)
      return error.message
    }
    assert.fail('accepted ' + text.slice(0, 40))
  }
  assert.equal(refused('hello'), 'Save file is not valid JSON')
  assert.equal(refused('{"format":"other"}'), 'Not a Northbound save')
  assert.equal(refused(' '.repeat(importLimit + 1)), 'That file is too large to be a save')
  const newer = JSON.parse(fixture(3))
  newer.version = CURRENT_VERSION + 1
  assert.equal(refused(JSON.stringify(newer)), `Save version ${CURRENT_VERSION + 1} is newer than this game (${CURRENT_VERSION})`)
  const strange = JSON.parse(fixture(3))
  strange.data.player.inventory.slots[0] = { item: 'northbound:dragon-egg', count: 1 }
  assert.equal(refused(JSON.stringify(strange)), 'That save holds things this game does not know')
})
