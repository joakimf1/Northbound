// Where the raiders at the roads may set their feet (src/world/footing.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { camp, lines } from '../src/economy/caravans.ts'
import { footing } from '../src/world/footing.ts'
import { regionHeight, regionTile, span } from '../src/world/region.ts'

test('raiders keep to dry ground, clear of trunks and rocks', () => {
  const open = footing()
  let water = 0, trunks = 0, rocks = 0
  for (let x = -480; x <= 480; x += 48) for (let z = -480; z <= 480; z += 48) {
    if (regionHeight(x, z) > 0.5) continue
    water++
    assert.ok(!open(x, z), `stands in the water at ${x}, ${z}`)
  }
  for (const line of lines) {
    const at = camp(line)
    const tile = regionTile(Math.floor(at.x / span) + ',' + Math.floor(at.z / span))
    for (const tree of tile.trees) {
      trunks++
      assert.ok(!open(tree.x, tree.z), 'inside a trunk')
    }
    for (const rock of tile.rocks) if (rock.size > 0.4) {
      rocks++
      assert.ok(!open(rock.x, rock.z), 'on a rock')
    }
  }
  assert.ok(water > 10 && trunks > 10 && rocks > 3, `${water} ${trunks} ${rocks}`)
})

test('every camp has room for a fight, and what stands there is walked round', () => {
  for (const line of lines) {
    const at = camp(line), open = footing(), blocked = footing(() => [{ x: at.x, z: at.z, radius: 1.2 }])
    assert.ok(open(at.x, at.z), line.id)
    let free = 0, all = 0
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
      all++
      if (open(at.x + x, at.z + z)) free++
    }
    assert.ok(free / all > 0.6, `${line.id}: ${(free / all).toFixed(2)} of the ground at the camp is open`)
    assert.ok(!blocked(at.x + 1.3, at.z) && blocked(at.x + 1.6, at.z) === open(at.x + 1.6, at.z))
  }
})
