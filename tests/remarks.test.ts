import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { remark } from '../src/combat/remarks.ts'

test('every moment has a remark, whatever the random number', () => {
  for (const moment of ['touched', 'touch-player', 'parried', 'guarded-often'] as const)
    for (const r of [0, 0.5, 0.999999, 1]) assert.ok(remark(moment, () => r).length > 3)
})
