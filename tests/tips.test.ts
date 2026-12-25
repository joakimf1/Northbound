import assert from 'node:assert/strict'
import { test } from 'node:test'
import { manners } from '../src/combat/manners.ts'
import { nextTip, seenTips, tipGap, tips, type TipContext } from '../src/npc/tips.ts'
import { load, newGame, snapshot } from '../src/save/session.ts'
import { plain } from '../src/ui/keys.ts'

const quiet: TipContext = {
  hour: 10,
  season: 'spring',
  wet: false,
  gale: false,
  aboard: false,
  bagFull: false,
  freshCod: 0,
  silver: 0,
  holding: false,
  drawn: false,
  aiming: false,
  hunted: false,
  played: 30,
}

test('nothing to say on a quiet spring morning', () => {
  assert.equal(nextTip(newGame(), quiet, Infinity), undefined)
})

test('each tip once, never within the gap of the last', () => {
  const game = newGame()
  const night = { ...quiet, hour: 22 }
  assert.equal(nextTip(game, night, tipGap - 1), undefined, 'too soon')
  assert.equal(nextTip(game, night, tipGap)?.id, 'night')
  assert.deepEqual(seenTips(game), ['night'])
  assert.equal(nextTip(game, night, Infinity), undefined, 'once only')
})

test('how a raider fights is told as he is met, whatever was said before', () => {
  const game = newGame()
  assert.equal(nextTip(game, { ...quiet, hour: 22 }, Infinity)?.id, 'night')
  const met = nextTip(game, { ...quiet, hour: 22, facing: 'spear' }, 1)
  assert.equal(met?.id, 'raider-spear', 'it is of no use after the fight')
  assert.equal(met?.text, manners.spear.advice)
  assert.equal(nextTip(game, { ...quiet, facing: 'spear' }, Infinity), undefined, 'once only')
  assert.equal(nextTip(game, { ...quiet, facing: 'shield' }, 1)?.id, 'raider-shield')
})

test('danger comes first, then the rest in turn', () => {
  const game = newGame()
  const busy = { ...quiet, hour: 23, hunted: true, drawn: true, wet: true }
  assert.equal(nextTip(game, busy, Infinity)?.id, 'hunted')
  assert.equal(nextTip(game, busy, Infinity)?.id, 'blade')
  assert.equal(nextTip(game, busy, Infinity)?.id, 'night')
  assert.equal(nextTip(game, busy, Infinity)?.id, 'rain')
  assert.equal(nextTip(game, busy, Infinity), undefined)
})

test('a gale is not also rain, and time played brings the journal and the map', () => {
  const game = newGame()
  assert.equal(nextTip(game, { ...quiet, wet: true, gale: true }, Infinity)?.id, 'gale')
  assert.equal(nextTip(game, { ...quiet, wet: true, gale: true }, Infinity), undefined)
  assert.equal(nextTip(game, { ...quiet, played: 240 }, Infinity)?.id, 'journal')
  assert.equal(nextTip(game, { ...quiet, played: 480 }, Infinity)?.id, 'map')
})

test('tips seen are kept in a save, and a damaged list reads as none', () => {
  const game = newGame()
  nextTip(game, { ...quiet, season: 'winter' }, Infinity)
  const copy = newGame()
  load(copy, snapshot(game, undefined, 'manual-1', 'Tips'))
  assert.deepEqual(seenTips(copy), ['winter'])
  copy.deltas.set('ravnhavn:player/tips-seen', 'nonsense')
  assert.deepEqual(seenTips(copy), [])
})

test('every tip has its own id and is short enough to read while playing', () => {
  assert.equal(new Set(tips.map((t) => t.id)).size, tips.length)
  for (const t of tips) assert.ok(plain(t.text).length <= 66, t.id + ': ' + plain(t.text))
})
