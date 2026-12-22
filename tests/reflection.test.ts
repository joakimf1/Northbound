import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh } from 'three'
import { mirrorShore, reflection } from '../src/core/reflection.ts'

test('a figure is mirrored by the shore only, and its unmirrored parts never', () => {
  const root = new Group(), coat = new Mesh(), fur = new Mesh()
  fur.layers.set(1)
  root.add(coat, fur)
  const at = reflection(root), masks = () => [root, coat, fur].map((part) => part.layers.mask)
  at(3)
  assert.deepEqual(masks(), [1, 1, 2])
  at(mirrorShore + 5)
  assert.deepEqual(masks(), [2, 2, 2])
  at(mirrorShore)
  assert.deepEqual(masks(), [2, 2, 2], 'slack on the line')
  at(-4)
  assert.deepEqual(masks(), [1, 1, 2])
})
