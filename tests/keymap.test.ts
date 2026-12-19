import test from 'node:test'
import assert from 'node:assert/strict'
import { actions, bind, clean, keyName, keyOf, remap } from '../src/ui/keymap.ts'
import { defaults, parseSettings } from '../src/ui/settings.ts'
import { Earshot } from '../src/ui/captions.ts'
import type { Mix } from '../src/world/soundscape.ts'

const action = (id: string) => actions.find((a) => a.id === id)!

test('every action has its own usual key, and none is reserved', () => {
  const codes = actions.map((a) => a.code)
  assert.equal(new Set(codes).size, codes.length)
  assert.equal(new Set(actions.map((a) => a.id)).size, actions.length)
  assert.deepEqual(remap({}), new Map())
})

test('binding a free key moves the action there and frees its old key', () => {
  const keys = bind({}, 'journal', 'KeyO')
  assert.deepEqual(keys, { journal: 'KeyO' })
  assert.equal(keyOf(keys, action('journal')), 'KeyO')
  assert.deepEqual(remap(keys), new Map([['KeyO', 'KeyL'], ['KeyL', null]]))
})

test('binding a key in use swaps the two actions', () => {
  const keys = bind({}, 'use', 'KeyE')
  assert.deepEqual(keys, { use: 'KeyE', 'turn-right': 'KeyF' })
  assert.deepEqual(remap(keys), new Map([['KeyE', 'KeyF'], ['KeyF', 'KeyE']]))
  // Back to its own key: nothing left to store.
  assert.deepEqual(bind(keys, 'use', 'KeyF'), {})
})

test('Escape, Tab, Enter and the F-keys cannot be bound', () => {
  for (const code of ['Escape', 'Tab', 'Enter', 'F3', 'ControlLeft', 'MetaLeft'])
    assert.deepEqual(bind({}, 'use', code), {}, code)
  assert.deepEqual(bind({}, 'no-such-action', 'KeyO'), {})
})

test('stored bindings are cleaned: unknown, reserved and duplicate keys go', () => {
  assert.deepEqual(clean(null), {})
  assert.deepEqual(clean(['KeyO']), {})
  assert.deepEqual(clean({ journal: 'KeyO', nonsense: 'KeyP', map: 'Escape', bag: 42 }), { journal: 'KeyO' })
  // Two actions claiming one key: the later one swaps with the earlier.
  const both = clean({ journal: 'KeyO', map: 'KeyO' })
  const codes = actions.map((a) => keyOf(both, a))
  assert.equal(new Set(codes).size, codes.length, 'still one key per action')
  assert.equal(keyOf(both, action('map')), 'KeyO')
})

test('key names read as they are printed on the keys', () => {
  assert.deepEqual(['KeyF', 'Digit2', 'Space', 'ShiftLeft', 'ArrowUp', 'Numpad4', 'Semicolon'].map(keyName), ['F', '2', 'Space', 'Left shift', '↑', 'Num 4', ';'])
})

test('settings parse forgivingly', () => {
  assert.deepEqual(parseSettings(null), defaults)
  assert.deepEqual(parseSettings('not json'), defaults)
  assert.deepEqual(parseSettings('[1,2]'), defaults)
  assert.deepEqual(parseSettings('{"scale":1.3,"captions":true,"keys":{"journal":"KeyO"}}'), {
    keys: { journal: 'KeyO' },
    scale: 1.3,
    captions: true,
    objectives: true,
    tips: true,
  })
  assert.equal(parseSettings('{"scale":7}').scale, 1)
  assert.equal(parseSettings('{"objectives":false}').objectives, false)
  assert.equal(parseSettings('{"tips":false}').tips, false)
  assert.equal(parseSettings('{"captions":"yes"}').captions, false)
})

test('a place captions once as it comes into earshot, and again after fading', () => {
  const quiet: Mix = { falls: 0, fire: 0, murmur: 0, forge: 0, harbour: 0, gulls: 0, heights: 0, forest: 0, inside: 0 }
  const ears = new Earshot()
  assert.deepEqual(ears.update(quiet), [])
  assert.deepEqual(ears.update({ ...quiet, forge: 0.5, gulls: 0.4 }), ['A hammer rings on the anvil', 'Gulls cry'])
  assert.deepEqual(ears.update({ ...quiet, forge: 0.6, gulls: 0.2 }), [], 'still heard: no repeat')
  assert.deepEqual(ears.update({ ...quiet, forge: 0.1, gulls: 0.4 }), [], 'gulls dipped but never faded')
  assert.deepEqual(ears.update({ ...quiet, forge: 0.5 }), ['A hammer rings on the anvil'])
})
