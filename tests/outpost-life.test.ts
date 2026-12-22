import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Village } from '../src/npc/village.ts'
import { locals } from '../src/world/outpost-roster.ts'
import { iron, solids, vik } from '../src/world/hrafnfjord.ts'
import { regionHeight } from '../src/world/region.ts'

test('outpost rounds and paths to bed clear buildings and the mine walls', () => {
  assert.equal(new Set(locals.map(l => l.resident.id)).size, locals.length)
  for (const { resident } of locals) {
    const day = resident.day!
    const posts = resident.stops
    const segments = posts.slice(0, day).map((_, i) => [i, (i+1)%day])
    if (resident.bed) {
      segments.push([0,day])
      for (let i = day; i < resident.bed; i++) segments.push([i,i+1])
    }
    for (const [a,b] of segments) {
      const p = posts[a!]!, q = posts[b!]!
      for (let i = 0; i <= 50; i++) {
        const x = p.x + (q.x-p.x)*i/50, z = p.z + (q.z-p.z)*i/50
        const y = regionHeight(x,z)
        assert.ok(y > 0, resident.name)
        for (const box of solids) {
          if (box.y - box.h/2 > y + resident.stature) continue
          const dx = x-box.x, dz = z-box.z
          const c = Math.cos(box.yaw), s = Math.sin(box.yaw)
          const inside = Math.abs(dx*c-dz*s) < box.w/2+.29 && Math.abs(dx*s+dz*c) < box.d/2+.29
          assert.ok(!inside, resident.name + ' near ' + [box.x,box.z] + ' on leg ' + [a,b])
        }
      }
    }
  }
})

test('both towns have foot traffic, sleep at home and retain a night watch', () => {
  for (const place of [iron,vik]) {
    const residents = locals.filter(l => l.place === place).map(l => l.resident)
    const town = new Village(residents, regionHeight)
    town.syncSchedule(10*3600)
    const walkers = new Set<string>()
    for (let i = 0; i < 900; i++) {
      town.step(1/30, undefined, 10*3600 + i/30)
      for (const person of town.agents) if (person.walking) walkers.add(person.id)
    }
    assert.ok(walkers.size >= 4)
    town.syncSchedule(2*3600, true)
    assert.ok(town.bodies().length < residents.length)
    assert.ok(town.bodies().some(body => body.id === locals.find(l => l.place === place && l.trade === 'guard')!.resident.id))
    town.syncSchedule(8*3600, true)
    assert.equal(town.bodies().length, residents.length)
  }
})
