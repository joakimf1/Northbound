import { coastPath } from '../src/world/routes.ts'
import { Box3, InstancedMesh, Matrix4, Raycaster, Vector3 } from 'three'
import { holdingVerge } from '../src/world/holding-verge.ts'
import { homestead } from '../src/world/homestead.ts'
import { createLand } from '../src/world/cove.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trackMask } from '../src/world/route-surface.ts'
import { holdingLane, house } from '../src/world/homestead-layout.ts'
import { wallLog } from '../src/world/timber.ts'

test('the worn surface follows the market lane and holding fork, fading at the texture edges', () => {
  const mask = trackMask()
  const { width, height, data } = mask.image
  const sample = (x: number, z: number) =>
    data[Math.floor((z + 8) * 4) * width + Math.floor((x + 24) * 4)]!
  for (const [x, z] of [[0, 13], ...holdingLane] as const)
    assert.ok(sample(x, z) > 190)
  // The coast path to the burial mound is worn too.
  for (const [x, z] of coastPath.slice(1, -1)) assert.ok(sample(x, z) > 150, `${x},${z}`)
  assert.equal(sample(-3, 10), 0)
  for (let x = 0; x < width; x++) {
    assert.equal(data[x], 0)
    assert.equal(data[width * (height - 1) + x], 0)
  }
  for (let z = 0; z < height; z++) {
    assert.equal(data[width * z], 0)
    assert.equal(data[width * (z + 1) - 1], 0)
  }
  mask.dispose()
})

test('both orientations of the shaped logs keep their specified footprint', () => {
  for (const [w, d] of [
    [4.5, 0.19],
    [0.19, 4.5],
  ] as const) {
    const log = wallLog(-3, 12, 65, w, 0.22, d)
    log.computeBoundingBox()
    const bounds = log.boundingBox!
    assert.ok(Math.abs(bounds.min.x - (-3 - w / 2)) < 1e-5)
    assert.ok(Math.abs(bounds.max.z - (65 + d / 2)) < 1e-5)
    assert.ok(Math.abs(bounds.max.y - 12.11) < 1e-5)
    log.dispose()
  }
})

test('the holding doorway stays clear below a continuous lintel and verge plants stay outside', () => {
  const land = createLand()
  const { root } = homestead(land)
  root.updateMatrixWorld()
  const floor = land.height(house.x, house.z)
  const caster = new Raycaster(
    new Vector3(),
    new Vector3(0, 0, -1),
    0,
    house.d / 2 + 0.3,
  )
  for (const dx of [-0.57, 0, 0.57]) {
    caster.ray.origin.set(house.x + dx, floor + 1.9, house.z)
    assert.equal(caster.intersectObject(root, true).length, 0)
    caster.ray.origin.y = floor + house.h - 0.04
    assert.ok(caster.intersectObject(root, true).length > 0)
  }

  const room = new Box3().setFromCenterAndSize(
    new Vector3(house.x, floor + house.h / 2, house.z),
    new Vector3(house.w, house.h, house.d),
  )
  const transform = new Matrix4()
  for (const mesh of holdingVerge(land).children) {
    assert.ok(mesh instanceof InstancedMesh)
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform)
      const bounds: Box3 = mesh.geometry
        .boundingBox!.clone()
        .applyMatrix4(transform)
      assert.equal(room.intersectsBox(bounds), false)
    }
  }
})
