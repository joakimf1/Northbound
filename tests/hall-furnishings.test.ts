import test from 'node:test'
import assert from 'node:assert/strict'
import { hallFurnishings } from '../src/world/hall-furnishings.ts'
import { hall, hallBenches, hallHearth } from '../src/world/hall-layout.ts'

test('hall dressing stays over the benches and hearth in one main-view batch',()=>{
  const mesh = hallFurnishings()
  assert.equal(mesh.layers.mask,2)
  const p = mesh.geometry.attributes.position!
  assert.ok(p.count > 1000 && p.count < 30000)
  for(let i=0;i<p.count;i++){
    assert.ok([hallHearth,...hallBenches].some(b=>
      Math.abs(p.getX(i)+hall.x-b.x)<b.w/2+.04 &&
      Math.abs(p.getZ(i)+hall.z-b.z)<b.d/2+.04))
  }
})
