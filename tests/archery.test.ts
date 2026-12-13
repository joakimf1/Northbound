import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  Bow,
  bowTiming,
  arrowSpeed,
  crossFace,
  fly,
  launch,
  score,
  type BowEvent,
  type TargetFace,
} from '../src/combat/archery.ts'

const run = (
  bow: Bow,
  seconds: number,
  aim: boolean,
  arrows = 10,
  dt = 1 / 60,
) => {
  const events: BowEvent['kind'][] = []
  for (let t = 0; t < seconds - 1e-9; t += dt)
    for (const e of bow.update(dt, { aim, loose: false, arrows }))
      events.push(e.kind)
  return events
}

test('the bow comes to hand, draws over its timing and goes away', () => {
  const bow = new Bow()
  assert.equal(bow.inHand, 0)
  bow.toggle()
  assert.deepEqual(run(bow, bowTiming.ready + 0.02, false), ['ready'])
  assert.equal(bow.inHand, 1)
  run(bow, bowTiming.draw / 2, true)
  assert.ok(Math.abs(bow.draw - 0.5) < 0.03)
  run(bow, bowTiming.draw, true)
  assert.equal(bow.draw, 1)
  assert.equal(bow.aiming, true)
  run(bow, 0.3, false)
  assert.equal(bow.draw, 0)
  bow.toggle()
  assert.deepEqual(run(bow, bowTiming.ready + 0.02, false), ['away'])
})

test('loosing needs a quarter draw, sends power and waits to nock', () => {
  const bow = new Bow()
  bow.toggle()
  run(bow, bowTiming.ready + 0.02, false)
  run(bow, 0.1, true)
  assert.deepEqual(
    bow.update(1 / 60, { aim: true, loose: true, arrows: 5 }),
    [],
  )
  run(bow, bowTiming.draw, true)
  const [shot] = bow.update(1 / 60, { aim: true, loose: true, arrows: 5 })
  assert.equal(shot?.kind, 'loose')
  assert.ok(shot?.kind === 'loose' && shot.power > 0.99)
  // Holding on, the next draw starts once the arrow is nocked.
  run(bow, bowTiming.nock - 0.05, true)
  assert.equal(bow.draw, 0)
  run(bow, 0.2, true)
  assert.ok(bow.draw > 0)
})

test('without arrows the bow says so once and sends nothing', () => {
  const bow = new Bow()
  bow.toggle()
  run(bow, bowTiming.ready + 0.02, false)
  run(bow, 1, true, 0)
  assert.deepEqual(
    bow
      .update(1 / 60, { aim: true, loose: true, arrows: 0 })
      .map((e) => e.kind),
    ['empty'],
  )
  run(bow, 1, true, 0)
  assert.deepEqual(
    bow.update(1 / 60, { aim: true, loose: true, arrows: 0 }),
    [],
  )
})

test('an arrow drops under gravity and a full draw carries further', () => {
  const ground = (from: { y: number }, to: { y: number }) =>
    to.y < 0
      ? { fraction: from.y / (from.y - to.y), kind: 'ground' }
      : undefined
  const range = (power: number) => {
    const f = launch({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0.08, z: -1 }, power)
    for (let i = 0; i < 2000; i++) if (fly(f, 1 / 120, ground)) break
    assert.ok(Math.abs(f.position.y) < 1e-6)
    return -f.position.z
  }
  const weak = range(0.3),
    strong = range(1)
  assert.ok(strong > weak * 1.6, `${weak} ${strong}`)
  assert.ok(strong > 30 && strong < 120, String(strong))
  assert.ok(arrowSpeed(1) > arrowSpeed(0.25))
})

test('aimed level at a target 15 m away, a full draw drops about 0.3 m and still scores', () => {
  const face: TargetFace = {
    centre: { x: 0, y: 1.5, z: -15 },
    normal: { x: 0, y: 0, z: 1 },
    radius: 0.6,
  }
  const f = launch({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 1)
  let hit
  for (let i = 0; i < 400 && !hit; i++)
    hit = fly(f, 1 / 120, (a, b) => {
      const c = crossFace(face, a, b)
      return c && { fraction: c.fraction, kind: 'target' }
    })
  assert.equal(hit?.kind, 'target')
  const drop = 1.5 - f.position.y
  // g t² / 2 with t = 15 / 52 s is 0.41 m before drag; slower at the end.
  assert.ok(drop > 0.25 && drop < 0.5, String(drop))
  assert.ok(score(drop, face.radius) > 0)
})

test('faces are only struck from the front, and rings score inside out', () => {
  const face: TargetFace = {
    centre: { x: 0, y: 0, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
    radius: 0.6,
  }
  assert.ok(crossFace(face, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }))
  assert.equal(
    crossFace(face, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 1 }),
    undefined,
  )
  assert.equal(
    crossFace(face, { x: 0.7, y: 0, z: 1 }, { x: 0.7, y: 0, z: -1 }),
    undefined,
  )
  assert.equal(score(0.05, 0.6), 10)
  assert.equal(score(0.25, 0.6), 6)
  assert.equal(score(0.59, 0.6), 1)
  assert.equal(score(0.61, 0.6), 0)
})

test('on the range, an arrow loosed at the face strikes the face, not the stand', async () => {
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default
  await RAPIER.init()
  const { Motor } = await import('../src/character/motor.ts')
  const { createLand } = await import('../src/world/cove.ts')
  const { archeryRange } = await import('../src/world/routes.ts')
  const land = createLand()
  const motor = new Motor(land)
  const { mark, target } = archeryRange
  const g = land.height(target.x, target.z)
  const n = { x: mark.x - target.x, y: 0, z: mark.z - target.z }
  const d = Math.hypot(n.x, n.z)
  const face: TargetFace = {
    centre: {
      x: target.x + (n.x / d) * 0.15,
      y: g + 1.25,
      z: target.z + (n.z / d) * 0.15,
    },
    normal: { x: n.x / d, y: 0, z: n.z / d },
    radius: 0.6,
  }
  const from = { x: mark.x, y: land.height(mark.x, mark.z) + 1.45, z: mark.z }
  // Aimed a little high for the drop.
  const f = launch(
    from,
    {
      x: face.centre.x - from.x,
      y: face.centre.y + 0.35 - from.y,
      z: face.centre.z - from.z,
    },
    1,
  )
  let kind = ''
  for (let i = 0; i < 300 && !kind; i++) {
    const hit = fly(f, 1 / 60, (a, b) => {
      const c = crossFace(face, a, b)
      const o = motor.castSegment(a, b)
      if (c && (!o || c.fraction <= o.fraction))
        return { fraction: c.fraction, kind: 'target' }
      return o && { fraction: o.fraction, kind: 'scenery' }
    })
    if (hit) kind = hit.kind
  }
  assert.equal(kind, 'target')
  motor.dispose()
})
