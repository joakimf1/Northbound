import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { cartTracks } from '../src/world/cart-tracks.ts'
import { pineStem } from '../src/world/tree-bark.ts'
import { trail } from '../src/world/cove.ts'

test('cart ruts follow both the village trail and the last approach to Ironwood',()=>{
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([
    trail(26)-.59,2,26, trail(26)+.59,2,26, 610.59,92,1150, 610,92,1150, 0,0,-4, 625,92,1150,
  ],3))
  cartTracks(g)
  const lane=g.attributes.cartLane!
  for(const i of [0,1,2]) {
    assert.ok(Math.abs(Math.hypot(lane.getX(i),lane.getY(i))-.59)<.001)
    assert.equal(lane.getZ(i),1)
  }
  assert.ok(lane.getX(0)*lane.getX(1)<0)
  assert.equal(lane.getX(3),0)
  assert.equal(lane.getZ(4),0)
  assert.equal(lane.getZ(5),0)
})

test('pine bark follows the trunk and widens into a rooted foot',()=>{
  const g=pineStem()
  const p=g.attributes.position!
  assert.ok(Math.hypot(p.getX(p.count-1),p.getZ(p.count-1))>.025)
  assert.ok(g.attributes.uv!.getX(0)>g.attributes.uv!.getX(p.count-1))
})
