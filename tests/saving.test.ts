import test from 'node:test'
import assert from 'node:assert/strict'
import { captureGame, restoreGame, type RestoreParts } from '../src/boot/saving.ts'
import { newGame, snapshot } from '../src/save/session.ts'
import { SaveError } from '../src/save/format.ts'
import { skiffId, landing } from '../src/seafaring/fishing.ts'
import { sailingBoatId } from '../src/seafaring/sailing-trip.ts'
import { deck } from '../src/world/course.ts'

/** Boats that log what is done to them and board from their saved delta. */
function fakes(canDraw = true) {
  const log: string[] = []
  const boat = (name: string) => ({
    aboard: false,
    sail: false,
    landing: { x: name.length, y: 2, z: -name.length },
    save: () => log.push(name + '.save'),
    restore(data?: unknown) {
      log.push(name + '.restore')
      this.aboard = data === 'aboard' || (name === 'ferry' && ferryAboard)
    },
  })
  let ferryAboard = false
  const parts = {
    trip: boat('trip'),
    sailing: boat('sailing'),
    ferry: boat('ferry'),
    fresh: () => log.push('fresh'),
    sailingBoat: { reset: (raised?: boolean) => log.push(`sailingBoat.reset(${raised})`) },
    skiff: { reset: (aboard?: boolean) => log.push(`skiff.reset(${aboard})`) },
    canDraw: () => canDraw,
    draw: () => log.push('draw'),
  } satisfies RestoreParts
  return { parts, log, boardFerry: () => (ferryAboard = true) }
}

function saved(setup: (game: ReturnType<typeof newGame>) => void = () => {}) {
  const game = newGame()
  setup(game)
  return snapshot(game, { position: [4, 1.215, 9], facing: 0.5 }, 'auto', 'Autosave')
}

test('ashore: the boats reset, the skiff restores, a drawn blade is drawn again', () => {
  const { parts, log } = fakes()
  const at = restoreGame(newGame(), saved((g) => (g.drawn = true)), parts)
  assert.deepEqual(log, [
    'fresh',
    'sailing.restore',
    'ferry.restore',
    'trip.restore',
    'sailingBoat.reset(true)',
    'skiff.reset(false)',
    'draw',
  ])
  assert.equal(at!.x, 4)
  assert.equal(at!.z, 9)
  assert.equal(at!.facing, 0.5)
  assert.ok(Math.abs(at!.y - 1.2) < 1e-9, 'the ground, 15 mm below the saved position')
})

test('sailing: neither the ferry nor the skiff is restored, and no blade is drawn', () => {
  const { parts, log } = fakes()
  restoreGame(newGame(), saved((g) => {
    g.drawn = true
    g.deltas.set(sailingBoatId, 'aboard')
  }), parts)
  assert.deepEqual(log, ['fresh', 'sailing.restore', 'sailingBoat.reset(false)', 'skiff.reset(false)'])
})

test('on the ferry: the skiff stays at its mooring', () => {
  const { parts, log, boardFerry } = fakes()
  boardFerry()
  restoreGame(newGame(), saved((g) => g.deltas.set(skiffId, 'aboard')), parts)
  assert.ok(log.includes('ferry.restore'))
  assert.ok(!log.includes('trip.restore'))
})

test('in the skiff: it is restored, and the view shows the traveller aboard', () => {
  const { parts, log } = fakes()
  restoreGame(newGame(), saved((g) => g.deltas.set(skiffId, 'aboard')), parts)
  assert.ok(log.includes('trip.restore'))
  assert.ok(log.includes('skiff.reset(true)'))
})

test('a blade is drawn again only if the hand can hold one', () => {
  const { parts, log } = fakes(false)
  restoreGame(newGame(), saved((g) => (g.drawn = true)), parts)
  assert.ok(!log.includes('draw'))
})

test('a save that cannot be loaded changes nothing', () => {
  const { parts, log } = fakes()
  const game = newGame()
  const file = structuredClone(saved())
  ;(file.data as { world: unknown }).world = { 'Not an id': 1 }
  assert.throws(() => restoreGame(game, file, parts), SaveError)
  assert.deepEqual(log, [])
})

test('aboard, the save puts the traveller back on the landing the boat left from', () => {
  const pose = { x: 30, y: 4, z: 40, yaw: 1 }
  const ashore = fakes()
  const file = captureGame(newGame(), ashore.parts, pose, true, 'auto', 'Autosave')
  assert.deepEqual(file.data.player.transform, { position: [30, 4, 40], facing: 1 })
  assert.equal(file.data.player.stance.drawn, true)
  assert.deepEqual(ashore.log, ['trip.save', 'sailing.save', 'ferry.save'])

  const skiff = fakes()
  skiff.parts.trip.aboard = true
  const inSkiff = captureGame(newGame(), skiff.parts, pose, false, 'auto', 'Autosave')
  assert.deepEqual(inSkiff.data.player.transform, { position: [landing.x, deck + 0.015, landing.z], facing: 0 })

  const ferry = fakes()
  ferry.parts.ferry.aboard = true
  ferry.parts.sailing.aboard = true
  const onFerry = captureGame(newGame(), ferry.parts, pose, false, 'auto', 'Autosave')
  assert.deepEqual(onFerry.data.player.transform, { position: [5, 2.015, -5], facing: 0 })
})
