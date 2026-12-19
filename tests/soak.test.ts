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

// The long road (docs/LONG_TERM.md): a year on each preset. The bot pays the
// hall on time, keeps the flock fed, and on normal reaches the oath in the
// first winter without the silver piling up as it did before.
for (const level of ['normal', 'hard', 'easy'] as const)
  test(`a year on ${level} walks the long road`, () => {
    const { game, rows } = soak(120, level)
    assert.deepEqual(check(game, rows), [])
    const day = (event: RegExp) => rows.find((r) => event.test(r.event))?.day
    assert.ok((day(/freehold bought/) ?? 999) < 75, 'the freehold is bought before autumn ends')
    assert.ok((day(/longhouse stands/) ?? 999) < 100, 'the longhouse stands by early winter')
    assert.ok(day(/sworn hersir/) !== undefined, 'the oath is sworn in the first winter')
    assert.ok(rows.some((r) => r.levy > 0), 'the hall is paid')
    if (level === 'normal') assert.ok(rows.at(-1)!.silver < 3500, 'silver no longer piles up as before')
  })
