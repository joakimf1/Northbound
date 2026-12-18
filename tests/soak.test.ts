import assert from 'node:assert/strict'
import { test } from 'node:test'
import { check, soak } from '../tools/soak.ts'

// A shorter run of tools/soak.ts: three weeks of a scripted player on each
// preset must leave silver, stock, purses, friendship and the save sane.
for (const level of ['normal', 'hard', 'easy'] as const)
  test(`three weeks of play on ${level} leave the world sane`, () => {
    const { game, rows } = soak(21, level)
    assert.deepEqual(check(game, rows), [])
    assert.ok(rows.at(-1)!.silver > rows[0]!.silver, 'the player earns')
    assert.ok(rows.some((r) => r.needsMet > 0), 'needs are met')
    assert.ok(rows.some((r) => r.freight > 0), 'freight is carried')
    if (level === 'easy') assert.ok(rows.every((r) => r.spoiled === 0))
    else assert.ok(rows.some((r) => r.spoiled > 0), 'fish spoils')
  })
