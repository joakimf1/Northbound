import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Climate, forecast, conditions } from '../src/world/climate.ts'
test('automatic precipitation respects altitude and season', () => {
  assert.equal(forecast(175, 'summer', 2), 'Rain')
  assert.equal(forecast(175, 'winter', 2), 'Snow')
  assert.equal(forecast(175, 'summer', 110), 'Snow')
})
test('a storm ramps up gradually and surfaces dry after rain', () => {
  const c = new Climate()
  c.advance('Storm', 0.1, true)
  assert.ok(c.values[2]! > 0 && c.values[2]! < 0.2)
  for (let i = 0; i < 120; i++) c.advance('Storm', 0.1, true)
  assert.ok(c.wet > 0.95)
  for (let i = 0; i < 60; i++) c.advance('Clear', 0.1, true)
  assert.ok(c.values[2]! < 0.01 && c.wet > 0.5)
  for (const key of Object.keys(conditions))
    c.advance(key as keyof typeof conditions, 0.1, false)
  assert.ok(c.values.every(Number.isFinite))
})
