import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contact, footing, impact, stepVolume } from '../src/character/steps.ts'
import { random, creek } from '../src/world/cove.ts'
import { stride } from '../src/character/animation.ts'

test('each cycle triggers two contacts independent of sampling rate', () => {
  for (const frames of [17, 30, 60, 144]) {
    let hits = 0
    for (let i = 0; i < frames; i++)
      if (contact(i / frames, ((i + 1) / frames) % 1)) hits++
    assert.equal(hits, 2)
  }
  assert.equal(contact(0.5, 0.5), false)
  for (const v of [1.55, 3.35, 5.6])
    assert.ok(stride(v + 0.001).length - stride(v - 0.001).length < 0.00001)
})
test('surface lookup and generated impacts differ on pier, trail and bank', () => {
  assert.equal(footing(0, 3, false), 'wood')
  assert.equal(footing(0, 26, false), 'soil')
  assert.equal(footing(creek(17) + 1.6, 17, false), 'stone')
  const waves = (['wood', 'soil', 'stone'] as const).map((k) =>
    impact(k, 44100, random(49)),
  )
  for (const wave of waves) assert.ok(wave.every((v) => Math.abs(v) < 1.5))
  assert.equal(new Set(waves.map((w) => w[175])).size, 3)
})

test('returning a little in the gait cycle does not double a footfall', () => {
  assert.equal(contact(.03, .97), false)
  assert.equal(contact(.52, .48), false)
  assert.equal(contact(.97, .03), true)
  assert.ok(stepVolume(1.55, 0) < stepVolume(5.6, 0))
  assert.ok(stepVolume(0, 3) < stepVolume(0, 8))
})
