// What stops the traveller in Westreach: the ground itself, houses, jetty,
// bridge and everything else that was built, and the columns of basalt.
// Trees and stones come and go with the traveller (Motor.surround).
import RAPIER from '@dimforge/rapier3d-compat'
import type { Realm } from '../character/motor.ts'
import type { Column } from './basalt.ts'
import { beacon, berth, boats, bridge, common, fold, hay, houses, jetty, landing, pitch, racks, ramp } from './fossavik.ts'
import { area, cell, type Ground } from './ground.ts'
import type { Growth } from './land.ts'
import { bounds, cliff, lake, mouth, outlet, pool, river, riverHalf, riverLevel, shore, springs } from './land.ts'

const shape = RAPIER.ColliderDesc
const turn = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
/** The water one can stand in: its surface here, or the sea's. */
export function surface(x: number, z: number) {
  if (Math.hypot(x - pool.x, z - pool.z) < pool.r + 2) return riverLevel(Math.max(z, pool.z))
  if (z > outlet && z < mouth && Math.abs(x - river(z)) < riverHalf(z) + 1.6) return riverLevel(z)
  if (Math.abs(x - lake.x) < 108 && Math.abs(z - lake.z) < 64) return lake.level
  for (const s of springs) if (Math.hypot(x - s.x, z - s.z) < s.r + 0.6) return s.level - 0.06
  return 0
}

/** Its physics, on ground that has been measured. */
export function realm(ground: Ground, columns: readonly Column[], growth: (i: number, j: number) => { trees: Growth[]; rocks: Growth[] }): Realm {
  return {
    growth, landing,
    immersion: ({ x, y, z }) => Math.max(0, surface(x, z) - y),
    within(x, z) {
      // Out of one's depth in the lake, or beyond the land.
      return x > bounds.x0 && x < bounds.x1 && z > bounds.z0 && z < bounds.z1 && surface(x, z) - ground.at(x, z) < 1.35
    },
    build(world) {
      const { cols, rows, x0, z0 } = area, heights = new Float32Array(cols * rows)
      // Rapier wants it a column at a time.
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) heights[i * rows + j] = ground.y[j * cols + i]!
      const wide = (cols - 1) * cell, deep = (rows - 1) * cell
      world.createCollider(shape.heightfield(rows - 1, cols - 1, heights, { x: wide, y: 1, z: deep }).setTranslation(x0 + wide / 2, 0, z0 + deep / 2))

      const box = (x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) =>
        world.createCollider(shape.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(turn(yaw)))
      const post = (x: number, y: number, z: number, h: number, r: number) => world.createCollider(shape.cylinder(h / 2, r).setTranslation(x, y, z))
      for (const h of houses) {
        const c = Math.cos(h.yaw), s = Math.sin(h.yaw), at = (x: number, z: number) => [h.x + x * c + z * s, h.z - x * s + z * c] as const
        if (h.kind === 'boats') {
          // Open toward the sea: two long walls, the back, and the boat.
          for (const side of [-1, 1]) { const [x, z] = at(side * (h.w / 2 - 0.45), 0); box(x, h.y + 1, z, 0.95, 2.6, h.d, h.yaw) }
          const [x, z] = at(0, h.d / 2 - 0.5)
          box(x, h.y + 1.6, z, h.w, 3.8, 1, h.yaw)
          const [bx, bz] = at(0, 0.4)
          box(bx, h.y + 0.5, bz, 1.7, 1.1, 5.8, h.yaw)
        } else box(h.x, h.y + h.h / 2 - 0.3, h.z, h.w - 0.06, h.h + 0.6, h.d - 0.1, h.yaw)
        // The roof, for whoever looks at it from above and for the camera.
        const X = h.w / 2 + 0.1, Z = h.d / 2 + 0.15, top = h.h + (h.w / 2) * pitch + 0.15
        const roof = shape.convexHull(new Float32Array([-X, h.h, -Z, X, h.h, -Z, 0, top, -Z, -X, h.h, Z, X, h.h, Z, 0, top, Z]))
        if (roof) world.createCollider(roof.setTranslation(h.x, h.y, h.z).setRotation(turn(h.yaw)))
      }
      const long = jetty.south - jetty.north
      box(jetty.x, jetty.top - 0.07, jetty.north + long / 2, jetty.width, 0.14, long)
      const run = jetty.north - ramp.north, rise = jetty.top - ramp.y, tilt = Math.atan2(rise, run) / 2
      world.createCollider(shape.cuboid(jetty.width / 2, 0.07, Math.hypot(run, rise) / 2)
        .setTranslation(jetty.x, (jetty.top + ramp.y) / 2 - 0.07, jetty.north - run / 2).setRotation({ x: -Math.sin(tilt), y: 0, z: 0, w: Math.cos(tilt) }))
      for (const z of [56.5, 60.6, 64.7, 68.8, 72.9, 77.5])
        for (const s of [-1, 1]) post(jetty.x + s * (jetty.width / 2 - 0.12), jetty.top + 0.2, z, 1.1, 0.15)
      box(berth.x, 1, berth.z, 4.1, 3.4, 12.6)
      // The deck of the bridge and its rails; the banks meet it level.
      box(bridge.x, bridge.y + 0.02, bridge.z, bridge.wide, 0.14, bridge.long + 0.3, bridge.yaw)
      for (const s of [-1, 1]) box(bridge.x - bridge.run.z * s * (bridge.wide / 2 + 0.05), bridge.y + 0.5, bridge.z + bridge.run.x * s * (bridge.wide / 2 + 0.05), 0.1, 1.2, bridge.long, bridge.yaw)
      for (const r of racks) box(r.x, ground.at(r.x, r.z) + 1.2, r.z, 3.7, 2.6, 1.1, r.yaw)
      for (const b of boats) box(b.x, ground.at(b.x, b.z) + 0.45, b.z, 1.6, 1.1, 5.8, b.yaw)
      for (let i = 0; i < 30; i++) {
        const a = ((i + 0.5) / 30) * Math.PI * 2, x = fold.x + Math.cos(a) * fold.r, z = fold.z + Math.sin(a) * fold.r
        box(x, ground.at(x, z) + 0.55, z, 0.5, 1.6, (Math.PI * 2 * fold.r) / 30 + 0.1, -a)
      }
      for (const r of hay) post(r.x, ground.at(r.x, r.z) + r.h / 2, r.z, r.h, r.h * 0.44)
      post(beacon.x, ground.at(beacon.x, beacon.z) + 0.8, beacon.z, 2.4, 1.7)
      const y = ground.at(common.x, common.z)
      post(common.x, y + 0.12, common.z, 0.36, 0.95)
      for (const s of [-1, 1]) box(common.x, y + 0.3, common.z + s * 1.75, 2.4, 0.6, 0.36)
      box(jetty.x + 1.24, 1, 58.6, 0.14, 3, 0.14)
      for (const c of columns) {
        // Those out in the surf and deep in the cliffs are never touched.
        if (c.z > shore(c.x) + 12 && cliff(c.x) > 0.2) continue
        post(c.x, c.top - 1, c.z, 2, c.r * 0.92)
      }
    },
  }
}
