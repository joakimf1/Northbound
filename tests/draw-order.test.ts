import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, type WebGLRenderer } from 'three'
import { late, nearestFirst, type Drawn } from '../src/core/draw-order.ts'
import { sighted } from '../src/core/sighted.ts'

const thing = (id: number, z: number, material: number, renderOrder = 0): Drawn =>
  ({ id, z, renderOrder, groupOrder: 0, material: { id: material } })
const order = (...all: Drawn[]) => all.sort(nearestFirst).map((d) => d.id)

test('what hides the rest is drawn first, the sky last', () => {
  assert.deepEqual(order(thing(1, 1, 1, late.sky), thing(2, 300, 1), thing(3, 5, 1, 1), thing(4, 2, 1, late.ground), thing(5, 9, 1, late.sea)), [2, 3, 4, 5, 1])
})

test('near things come first, and those at one distance keep their material together', () => {
  assert.deepEqual(order(thing(1, 200, 1), thing(2, 9, 7), thing(3, 15, 3), thing(4, 14, 7), thing(5, 17, 1), thing(6, 0.5, 9), thing(7, 3, 2)), [7, 6, 3, 2, 4, 5, 1])
  // Behind the lens and past the horizon there is still an order.
  assert.deepEqual(order(thing(1, 3000, 1), thing(2, -40, 1)), [2, 1])
})

/** A graphics card that answers `queue` in turn; undefined is not ready yet. */
function card(queue: (boolean | undefined)[]) {
  const calls: string[] = []
  const gl = {
    ANY_SAMPLES_PASSED_CONSERVATIVE: 1, QUERY_RESULT_AVAILABLE: 2, QUERY_RESULT: 3,
    createQuery: () => ({}),
    beginQuery: () => calls.push('begin'),
    endQuery: () => calls.push('end'),
    getQueryParameter: (_: unknown, what: number) => what === 2 ? queue[0] !== undefined || !!queue.shift() : queue.shift(),
  }
  const mesh = new Mesh(), ask = sighted(mesh), renderer = { getContext: () => gl } as unknown as WebGLRenderer
  const draw = () => {
    const call = [renderer, undefined, undefined, undefined, undefined, undefined] as unknown as Parameters<Mesh['onBeforeRender']>
    mesh.onBeforeRender(...call)
    mesh.onAfterRender(...call)
  }
  return { ask, draw, calls }
}

test('a mesh is taken to show until the card has said that it does not', () => {
  const { ask, draw, calls } = card([undefined, false, true])
  assert.equal(ask(), true)
  draw()
  assert.equal(ask(), true, 'no answer yet')
  draw()
  assert.deepEqual(calls, ['begin', 'end'], 'one question at a time')
  assert.equal(ask(), false)
  draw()
  assert.equal(ask(), true)
})

test('a question lost with its context is asked again', () => {
  const { ask, draw, calls } = card([false, ...Array(200).fill(undefined)])
  draw()
  assert.equal(ask(), false)
  draw()
  for (let i = 0; i < 80; i++) ask()
  assert.equal(ask(), true)
  draw()
  assert.equal(calls.length, 6)
})
