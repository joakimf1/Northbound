import test from 'node:test'
import assert from 'node:assert/strict'
import { chest, holdingTargets, house } from '../src/world/homestead-layout.ts'
import { homesteadRoom, lampFlame } from '../src/world/homestead-room.ts'
import { Joinery } from '../src/world/joinery.ts'

function room(plain: boolean) {
  const j = new Joinery(72020, plain), points: [number, number, number][] = []
  homesteadRoom(j)
  let triangles = 0
  for (const g of j.build().values()) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    triangles += g.index!.count / 3
    for (let i = 0; i < p.count; i++) {
      points.push([p.getX(i), p.getY(i), p.getZ(i)])
      assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-3, `normal ${i}`)
    }
  }
  return { points, triangles }
}

test('the furniture stands within the walls and leaves the door and the middle clear', () => {
  for (const plain of [false, true]) {
    const { points, triangles } = room(plain)
    assert.ok(triangles > 100 && triangles < (plain ? 1200 : 9000), String(triangles))
    for (const [x, y, z] of points) {
      assert.ok([x, y, z].every(Number.isFinite))
      assert.ok(Math.abs(x) < house.w / 2 && Math.abs(z) < house.d / 2 && y > -0.03 && y < 1.6, `${x} ${y} ${z}`)
      if (Math.abs(x) < 0.8 && z < 1) assert.fail(`in the way at ${x} ${y} ${z}`)
    }
  }
})

test('the lamp is clear of whoever opens the chest', () => {
  const stand = holdingTargets.find((t) => t.id === 'chest')!
  assert.ok(Math.hypot(house.x + lampFlame.x - stand.x, house.z + lampFlame.z - stand.z) > 0.6)
  assert.ok(house.x + lampFlame.x > chest.x - chest.w / 2 - 0.2)
})
