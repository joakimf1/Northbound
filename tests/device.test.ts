import assert from 'node:assert/strict'
import { test } from 'node:test'
import { governor, startingSettings, stepDown } from '../src/core/device.ts'

test('a desktop starts high with effects on', () => {
  assert.deepEqual(
    startingSettings({ coarse: false, width: 1920, height: 1080 }),
    { quality: 'High', effects: true },
  )
})

test('a phone starts low without effects, in either orientation', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ] as const)
    assert.deepEqual(startingSettings({ coarse: true, width, height }), {
      quality: 'Low',
      effects: false,
    })
})

test('a tablet starts medium without effects', () => {
  assert.deepEqual(
    startingSettings({ coarse: true, width: 1180, height: 820 }),
    {
      quality: 'Medium',
      effects: false,
    },
  )
})

test('stepping down takes effects first, then each quality, then stops', () => {
  let now: ReturnType<typeof stepDown> = { quality: 'Ultra', effects: true }
  const seen: string[] = []
  while (now) {
    seen.push(`${now.quality}${now.effects ? '+' : ''}`)
    now = stepDown(now)
  }
  assert.deepEqual(seen, ['Ultra+', 'Ultra', 'High', 'Medium', 'Low'])
})

function run(g: ReturnType<typeof governor>, fps: number, seconds: number) {
  let asked = 0
  for (let t = 0; t < seconds; t += 1 / fps) if (g.frame(1 / fps)) asked++
  return asked
}

test('the governor ignores the warm-up and a healthy frame rate', () => {
  const g = governor()
  assert.equal(run(g, 10, 6), 0)
  assert.equal(run(g, 45, 30), 0)
})

test('the governor asks for a step when a whole window is slow', () => {
  const g = governor({ warmup: 0 })
  assert.equal(run(g, 15, 4.2), 1)
})

test('the governor waits after a step before judging again', () => {
  const g = governor({ warmup: 0 })
  assert.equal(run(g, 15, 4.2), 1)
  g.settle(2)
  assert.equal(run(g, 15, 2), 0)
  assert.equal(run(g, 15, 4.2), 1)
})

test('one long stall does not count as a slow window', () => {
  const g = governor({ warmup: 0 })
  g.frame(1.2)
  assert.equal(run(g, 60, 4.2), 0)
  assert.equal(run(g, 15, 8.4), 1)
})
