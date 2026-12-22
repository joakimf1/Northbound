import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceCover, cover } from '../src/world/seasons.ts'
import { mountainHeight } from '../src/world/mountains.ts'
import { regionHeight } from '../src/world/region.ts'
import { creek } from '../src/world/cove.ts'
import { capacity, footprints, printSurface } from '../src/world/footprints.ts'
import { profiles } from '../src/core/quality.ts'
import { across, boulders, rows, stream, wake } from '../src/world/watercourse.ts'

const trail = { x: 0, z: 26, y: regionHeight(0,26), yaw: 0 }

test('seasonal cover follows elapsed time and thaws in spring', () => {
  cover.value.setScalar(0)
  for (let i=0;i<10;i++) advanceCover('winter',0,0,.1)
  const winter = cover.value.z
  cover.value.setScalar(0)
  advanceCover('winter',0,0,1)
  assert.ok(winter > .9 && Math.abs(winter-cover.value.z) < 1e-6)
  advanceCover('spring',0,0,3)
  assert.ok(cover.value.z < .01)
  advanceCover('autumn',0,0,3)
  assert.ok(cover.value.y > .99)
  advanceCover('summer',0,0,3)
  assert.ok(cover.value.y < .01 && cover.value.x > .99)
})

test('only soft ground holds prints, excluding decks and water', () => {
  assert.equal(printSurface(trail,0,0),undefined)
  assert.equal(printSurface(trail,0,.38),'mud')
  assert.equal(printSurface(trail,1,.38),'snow')
  assert.equal(printSurface({...trail,y:trail.y+.3},1,1),undefined)
  for (const [x,z] of [[0,3],[creek(220),220],[17.6,15.9]] as const)
    assert.equal(printSurface({x,z,y:regionHeight(x,z)},1,1),undefined)
})

test('alternating prints reuse a single bounded buffer and expire', () => {
  const time = { value: 0 }, tracks = footprints(time)
  cover.value.z = 1
  for (let i=0;i<capacity+2;i++) tracks.step(trail,i%2*.5)
  const geo = tracks.mesh.geometry
  assert.ok(geo.attributes.position!.getX(0) < geo.attributes.position!.getX(4))
  // Compare the outside edge at the toe and heel of the two newest prints.
  const boots = geo.attributes.position!
  assert.ok(boots.getX(3) < boots.getX(0))
  assert.ok(boots.getX(6) > boots.getX(5))
  assert.equal(geo.drawRange.count,capacity*6)
  time.value = 32
  tracks.update(true)
  assert.equal(tracks.mesh.visible,false)
  tracks.step(trail,0)
  assert.equal(geo.drawRange.count,6)
  tracks.update(false)
  assert.equal(tracks.mesh.visible,false)
})

test('the two plunge pools have bounded spray and a submerged channel centre', () => {
  const water = stream({ value: 0 })
  assert.equal(water.children.filter(o => o.type === 'Points').length,2)
  const flow = water.geometry.attributes.flow!
  const row = across+1, middle = across/2
  for (let i=0;i<flow.count;i+=row) {
    assert.ok(flow.getY(i)<0 && flow.getY(i+across)<0, 'exposed bank at '+ i/row/rows)
    assert.ok(flow.getY(i+middle)>0, 'dry channel at '+ i/row/rows)
  }
  for (const [i,z] of [224,294].entries()) {
    assert.equal(water.children[i]!.position.z,z)
    assert.ok(flow.getY(z*rows*row+middle) > .35)
    assert.ok(flow.getW(z*rows*row+middle) > .9)
  }
  assert.deepEqual(Object.values(profiles).map(p => p.spray),[30,70,128,224])
})

test('boulders stand in the current and break the water below them only', () => {
  assert.ok(boulders.length > 30)
  for (const b of boulders) {
    assert.ok(Math.abs(b.x-creek(b.z)) < 1.4)
    assert.ok(wake(b.x,b.z) > .9)
    assert.ok(wake(b.x,b.z+1.5) < .01 || boulders.some(o => o!==b && Math.abs(o.z-b.z-1.5)<3.5))
  }
  assert.equal(wake(creek(5),5),0)
})

test('the distant ridges keep their perimeter submerged and vary with seed', () => {
  for (let i=-10;i<=10;i++)
    assert.equal(mountainHeight(i/10,1,182,11),-3)
  assert.notEqual(mountainHeight(.25,.2,182,11),mountainHeight(.25,.2,182,8))
})

test('fjord swell stays bounded and crests stand higher than the troughs', async () => {
  const { swellAt } = await import('../src/world/waves.ts')
  let lowest = 0,
    highest = 0
  for (let i = 0; i < 3000; i++) {
    const h = swellAt(3, -7, i * 0.04, 2.9)
    lowest = Math.min(h, lowest)
    highest = Math.max(h, highest)
    assert.equal(h, swellAt(3, -7, i * 0.04, 50))
    assert.ok(Math.abs(h) < 0.27)
  }
  assert.ok(highest > 0.18 && highest > -lowest)
})

test('a hearth batches its sparks with the flames and the ground cover has folded leaves', async () => {
  const { openFires } = await import('../src/world/night-lights.ts')
  const { woodSorrel } = await import('../src/world/ground-leaves.ts')
  const { Vector3 } = await import('three')
  const glow = openFires([new Vector3()], { value: 0 })
  const info = glow.geometry.getAttribute('info')
  assert.ok(Array.from({ length: info.count }, (_, i) => info.getX(i)).includes(4))
  assert.equal(glow.children.length, 0)
  const geo = woodSorrel()
  geo.computeBoundingBox()
  assert.ok(geo.boundingBox!.max.y < 0.25 && geo.boundingBox!.max.y > 0.12)
  assert.ok(geo.index && geo.index.count < 1300)
})

test('only the largest stone in a cluster hosts ground cover', async () => {
  const { litter } = await import('../src/world/litter.ts')
  const trees = Array.from({ length: 60 }, (_, i) => ({ x: -40 - i, z: 85 }))
  const { stones } = litter(trees, () => 3, 79)
  assert.ok(stones.length > 0)
  for (let i = 0; i < stones.length; i += 3) {
    const cluster = stones.slice(i, i + 3)
    const hosts = cluster.filter((stone) => stone.sheltersLeaves)
    assert.equal(hosts.length, 1)
    assert.equal(hosts[0]!.size, Math.max(...cluster.map((stone) => stone.size)))
  }
})
