import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, CylinderGeometry, Object3D, Vector3 } from 'three'
import { exposure } from '../src/core/lighting.ts'
import { ling } from '../src/world/forest-plants.ts'
import { earthGrain, projectRound, projectTimber, thirds } from '../src/world/grain.ts'
import { createLand } from '../src/world/cove.ts'
import { fields } from '../src/world/ravnhavn-layout.ts'
import { layFlat } from '../src/world/training.ts'
import { weigh } from '../src/world/turf.ts'

test('a day takes in more light than a night, with the effects and without', () => {
  for (const enhanced of [true, false]) assert.ok(exposure(1, enhanced) > exposure(0.5, enhanced) && exposure(0.5, enhanced) > exposure(0, enhanced))
  assert.equal(exposure(1, true), exposure(1, false))
  assert.ok(exposure(0, false) > exposure(0, true), 'no glow helps the lamps')
})

test("the earth's grain is as long as it is wide", () => {
  const at = (x: number, z: number) => { const [u, v] = earthGrain(x, 0, z); return [u, v] as const }
  const lengths = Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return Math.hypot(...at(Math.cos(a), Math.sin(a))) })
  assert.ok(Math.max(...lengths) / Math.min(...lengths) < 1.01, lengths.join(' '))
})

test('a shadow lies on the slope it falls on', () => {
  const sheet = new Object3D(), n = new Vector3()
  for (const [east, south] of [[0, 0], [0.4, 0], [0, 0.4], [-0.5, 0.3], [0.7, -0.6]] as const) {
    layFlat(sheet, east, south)
    n.set(0, 0, 1).applyEuler(sheet.rotation)
    assert.ok(n.distanceTo(new Vector3(-east, 1, -south).normalize()) < 1e-6, `${east} ${south} ${n.toArray()}`)
  }
})

test('a pixel of a blade weighs as much as the blade covers', () => {
  const out = weigh(new Uint8ClampedArray([200, 100, 50, 255, 200, 100, 50, 0, 255, 255, 255, 128]))
  assert.deepEqual([...out.slice(0, 8)], [200, 100, 50, 255, 0, 0, 0, 0])
  // Half of white, in linear light.
  assert.ok(Math.abs(out[8]! - 188) <= 1 && out[11] === 128)
})

test('ling is small, whole and cheap', () => {
  const g = ling()
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  assert.ok(max.y > 0.18 && max.y < 0.42 && min.y > -0.03, `${min.y} ${max.y}`)
  assert.ok(Math.max(-min.x, max.x, -min.z, max.z) < 0.3)
  assert.ok(g.index!.count / 3 < 1000, String(g.index!.count / 3))
  for (const name of ['position', 'normal', 'color']) assert.ok(g.getAttribute(name).array.every(Number.isFinite), name)
})

test('the grain follows a timber whichever way it lies, and rings its end', () => {
  for (const long of [0, 1, 2]) {
    const size = [0.12, 0.12, 0.12]
    size[long] = 2.4
    const g = projectTimber(new BoxGeometry(...size as [number, number, number]), 3.1)
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv')
    for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]] as const) {
      const way = p.getComponent(b, long) - p.getComponent(a, long), du = uv.getX(b) - uv.getX(a), dv = uv.getY(b) - uv.getY(a)
      if (Math.abs(n.getComponent(i, long)) > 0.9) assert.ok(Math.hypot(du, dv) < 0.2, 'the ends are not stretched')
      else assert.ok(Math.abs(du - way * 0.56) < 1e-5 && Math.abs(dv) < 0.12, `${long}: ${du} ${dv} over ${way} m`)
    }
  }
  const pole = projectRound(new CylinderGeometry(0.2, 0.2, 3, 16), 0.2)
  const p = pole.getAttribute('position'), n = pole.getAttribute('normal'), uv = pole.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)))
    if (Math.abs(n.getY(i)) > 0.9) assert.ok(Math.abs(uv.getY(i) - Math.hypot(p.getX(i), p.getZ(i)) * 0.92) < 1e-6)
    else assert.ok(Math.abs(uv.getX(i) - p.getY(i) * 0.56) < 1e-5)
  }
  // No triangle of the end runs the long way round through all the others.
  for (let i = 0; i < p.count; i += 3) if (n.getY(i) > 0.9) {
    const u = [0, 1, 2].map((k) => uv.getX(i + k))
    assert.ok(Math.max(...u) - Math.min(...u) < 0.1, u.join(' '))
  }
})

test('no turf comes up through the soil of the fields', () => {
  const land = createLand()
  for (const { x, z, w, d } of fields) {
    const xs = thirds(x - w / 2, x + w / 2), zs = thirds(z - d / 2, z + d / 2)
    for (const line of [xs, zs]) for (let i = 1; i < line.length; i++) assert.ok(line[i]! > line[i - 1]! && line[i]! - line[i - 1]! < 0.3334 + 1e-9)
    // Halfway along the edges and the folds of each square, inside of the rim.
    for (let i = 1; i + 2 < xs.length; i++) for (let k = 1; k + 2 < zs.length; k++) {
      const [x0, x1, z0, z1] = [xs[i]!, xs[i + 1]!, zs[k]!, zs[k + 1]!], h = land.height
      for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z0, x0, z1], [x1, z0, x0, z1]] as const)
        assert.ok(h((ax + bx) / 2, (az + bz) / 2) < (h(ax, az) + h(bx, bz)) / 2 + 0.001, `${ax} ${az}`)
    }
  }
})
