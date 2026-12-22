import test from 'node:test'
import assert from 'node:assert/strict'
import { hall, hallBenches, hallDoors, hallHearth, hallSeats } from '../src/world/hall-layout.ts'
import { hallCoals, hallInterior } from '../src/world/hall-interior.ts'
import { Joinery } from '../src/world/joinery.ts'

function points(plain: boolean) {
  const j = new Joinery(817, plain)
  hallInterior(j)
  const all: [number, number, number][] = []
  let triangles = 0
  for (const g of j.build().values()) {
    const p = g.getAttribute('position')
    triangles += g.index!.count / 3
    for (let i = 0; i < p.count; i++) all.push([p.getX(i), p.getY(i), p.getZ(i)])
  }
  return { all, triangles }
}

test('the room stays within its walls and roof, and out of the way', () => {
  for (const plain of [false, true]) {
    const { all, triangles } = points(plain)
    assert.ok(triangles < (plain ? 8000 : 70000), String(triangles))
    for (const [x, y, z] of all) {
      assert.ok([x, y, z].every(Number.isFinite))
      assert.ok(Math.abs(x) < hall.w / 2 && Math.abs(z) < hall.d / 2 && y > -0.5 && y < hall.h, `${x} ${y} ${z}`)
      // Both doorways are clear below the lintel.
      if (y > 0.2 && y < 2) {
        if (x < -hall.w / 2 + 0.6) assert.ok(Math.abs(z) > hallDoors.west.width / 2 - 0.01, `west door ${x} ${y} ${z}`)
        if (z < -hall.d / 2 + 0.6) assert.ok(Math.abs(x + hall.x - hallDoors.south.x) > hallDoors.south.width / 2 - 0.01, `side door ${x} ${y} ${z}`)
      }
      // Nothing stands higher than a rush on the floor of the aisles.
      if (Math.abs(x) < 6.5 && Math.abs(z) > hallHearth.d / 2 + 0.1 && Math.abs(z) < 2.2 && y < 2) assert.ok(y < 0.08, `aisle ${x} ${y} ${z}`)
    }
  }
})

test('those who sit on the benches are not run through', () => {
  const { all } = points(false)
  for (const seat of Object.values(hallSeats)) {
    const sx = seat.x - hall.x, sz = seat.z - hall.z, back = Math.sign(sz)
    const inside = all.filter(([x, y, z]) => Math.abs(x - sx) < 0.3 && (z - sz) * back > -0.3 && (z - sz) * back < 0.55 && y > hallBenches[0]!.h + 0.12 && y < 1.6)
    assert.equal(inside.length, 0, seat.id)
  }
})

test('the coals lie within the kerb', () => {
  const j = new Joinery(818)
  hallCoals(j)
  const p = j.build().get('plain')!.getAttribute('position')
  for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getX(i)) < hallHearth.w / 2 - 0.1 && Math.abs(p.getZ(i)) < hallHearth.d / 2)
})
