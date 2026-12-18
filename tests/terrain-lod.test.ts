import test from 'node:test'
import assert from 'node:assert/strict'
import { coarseGrid, regionRanges } from '../src/world/terrain-lod.ts'
import { profiles } from '../src/core/quality.ts'

test('coarse terrain covers the tile with all 200 unit boundary edges', () => {
  const grid = coarseGrid(50)
  const edges = new Map<string, number>()
  let area = 0
  for (let i=0; i<grid.length; i+=3) {
    const a = grid[i]!, b = grid[i+1]!, c = grid[i+2]!
    const z = (n:number) => Math.floor(n/51)
    const twice = (z(b)-z(a))*(c%51-a%51)-(z(c)-z(a))*(b%51-a%51)
    assert.ok(twice > 0)
    area += twice
    for (const [u,v] of [[a,b],[b,c],[c,a]] as const) {
      const key = [Math.min(u,v),Math.max(u,v)].join(',')
      edges.set(key, (edges.get(key) ?? 0)+1)
    }
  }
  assert.equal(area, 5000)
  assert.ok(grid.length/3 < 1700)
  assert.equal([...edges.values()].filter(n => n===1).length,200)
  for (let i=0;i<50;i++)
    for (const a of [i,2550+i,51*i,51*i+50])
      assert.equal(edges.get([a,a+(a===i || a===2550+i ? 1 : 51)].join(',')),1)
})
test('profiles keep ground detailed under visible trees', () => {
  for (const p of Object.values(profiles)) {
    const r = regionRanges(p.trees)
    assert.ok(r.floor < r.fine && r.fine < r.forest && r.forest < r.terrain)
  }
})
