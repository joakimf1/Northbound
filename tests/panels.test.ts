import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { Panels, panelNames, type PanelName } from '../src/ui/panels.ts'

function fake(...open: PanelName[]) {
  const panels = new Panels()
  for (const name of panelNames) panels.register(name, () => open.includes(name))
  return panels
}

test('any open panel blocks, unless it is the one named', () => {
  assert.equal(fake().anyOpen(), false)
  assert.equal(fake('map').anyOpen(), true)
  assert.equal(fake('map').anyOpen('map'), false, 'the map may stay open while it updates')
  assert.equal(fake('map', 'trading').anyOpen('map'), true)
  assert.equal(fake('trading').anyOpen('holding'), true, 'the holding prompt hides while trading')
  assert.equal(fake('notebook').anyOpen('map', 'holding'), true)
})

test('a panel registers once, and a forgotten one is reported', () => {
  const panels = new Panels()
  assert.deepEqual(panels.missing(), [...panelNames])
  panels.register('menu', () => false)
  assert.throws(() => panels.register('menu', () => false), /twice/)
  assert.deepEqual(panels.missing(), panelNames.filter((n) => n !== 'menu'))
  // Registered before the panel exists: the conversation loads later.
  let talking: { active: boolean } | undefined
  panels.register('talking', () => !!talking?.active)
  assert.equal(panels.anyOpen(), false)
  talking = { active: true }
  assert.equal(panels.anyOpen(), true)
})

// Each modal panel module in src/ui, by the name it is registered under.
// A new module with `get active()` must be added here and to panelNames.
const modules: Record<string, PanelName> = {
  'talk.ts': 'talking',
  'inventory.ts': 'belongings',
  'menu.ts': 'menu',
  'arrival.ts': 'arrival',
  'local-map.ts': 'map',
  'holding.ts': 'holding',
  'trade.ts': 'trading',
  'journal.ts': 'notebook',
  'voyage.ts': 'voyage',
}

test('every modal panel in src/ui is named and registered exactly once', () => {
  const ui = new URL('../src/ui/', import.meta.url)
  const withActive = readdirSync(ui)
    .filter((file) => file.endsWith('.ts'))
    .filter((file) => /get active\(\)/.test(readFileSync(new URL(file, ui), 'utf8')))
  assert.deepEqual(withActive.sort(), Object.keys(modules).sort(), 'a panel module is missing from the list')
  assert.deepEqual(Object.values(modules).sort(), [...panelNames].sort())
  const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
  for (const name of panelNames)
    assert.equal(
      source.split(`panels.register('${name}'`).length - 1,
      1,
      `${name} is registered once in main.ts`,
    )
})
