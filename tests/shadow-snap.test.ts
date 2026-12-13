import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { lightAxes, snapToTexels } from '../src/core/shadow-snap.ts'

const sun = { x: 0.45, y: 0.8, z: 0.39 }
const span = 52,
  resolution = 1536,
  texel = span / resolution

test('axes match three.js lookAt for a light looking at its target', () => {
  const eye = new Vector3(sun.x, sun.y, sun.z).multiplyScalar(60)
  const m = new Matrix4().lookAt(eye, new Vector3(), new Vector3(0, 1, 0))
  const ex = new Vector3(),
    ey = new Vector3(),
    ez = new Vector3()
  m.extractBasis(ex, ey, ez)
  const a = lightAxes(sun)
  for (const [mine, theirs] of [
    [a.x, ex],
    [a.y, ey],
    [a.z, ez],
  ] as const) {
    assert.ok(Math.abs(mine.x - theirs.x) < 1e-9)
    assert.ok(Math.abs(mine.y - theirs.y) < 1e-9)
    assert.ok(Math.abs(mine.z - theirs.z) < 1e-9)
  }
})

test('a snapped target sits on whole texels across the light view', () => {
  const a = lightAxes(sun)
  for (const t of [
    { x: 0.013, y: 1.2, z: 7.31 },
    { x: -9.04, y: 11.8, z: 66.66 },
  ]) {
    const s = snapToTexels(t, sun, span, resolution)
    const u = (s.x * a.x.x + s.y * a.x.y + s.z * a.x.z) / texel
    const v = (s.x * a.y.x + s.y * a.y.y + s.z * a.y.z) / texel
    assert.ok(Math.abs(u - Math.round(u)) < 1e-6)
    assert.ok(Math.abs(v - Math.round(v)) < 1e-6)
    // Moved less than a texel diagonal, and not along the light.
    assert.ok(
      Math.hypot(s.x - t.x, s.y - t.y, s.z - t.z) <=
        texel * Math.SQRT1_2 + 1e-9,
    )
    const along =
      (s.x - t.x) * a.z.x + (s.y - t.y) * a.z.y + (s.z - t.z) * a.z.z
    assert.ok(Math.abs(along) < 1e-9)
  }
})

test('walking a few centimetres moves the shadow box in a few texel steps', () => {
  // 40 frames of 2 mm each: unsnapped, the box would move every frame.
  const at = { x: 3.2, y: 1.5, z: 12.4 }
  // Only the position across the light's view moves shadow-map texels.
  const a = lightAxes(sun)
  const seen = new Set<string>()
  for (let i = 0; i <= 40; i++) {
    const s = snapToTexels(
      { ...at, z: at.z + i * 0.002 },
      sun,
      span,
      resolution,
    )
    const u = s.x * a.x.x + s.y * a.x.y + s.z * a.x.z
    const v = s.x * a.y.x + s.y * a.y.y + s.z * a.y.z
    seen.add(u.toFixed(6) + ',' + v.toFixed(6))
  }
  assert.ok(seen.size <= 6, String(seen.size))
})

test('an overhead sun still gives a valid basis', () => {
  const a = lightAxes({ x: 0, y: 1, z: 0 })
  assert.ok(Math.abs(Math.hypot(a.x.x, a.x.y, a.x.z) - 1) < 1e-9)
  assert.ok(Math.abs(Math.hypot(a.y.x, a.y.y, a.y.z) - 1) < 1e-9)
})
