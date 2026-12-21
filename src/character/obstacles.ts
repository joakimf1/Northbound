import type { Rest } from './rest.ts'
import RAPIER from '@dimforge/rapier3d-compat'
import { litter, localTrees, tileSeed } from '../world/litter.ts'
import { regionHeight, type Tile } from '../world/region.ts'
import { harbourRails, mineRails } from '../world/rails.ts'
import { vik, iron } from '../world/hrafnfjord.ts'
import type { Land } from '../world/cove.ts'
import { smoothStep, type Point } from './traversal.ts'

const straight = { x: 0, y: 0, z: 0, w: 1 }
const down = { x: 0, y: -1, z: 0 }
const standing = new RAPIER.Capsule(0.595, 0.305)
const centre = (p: Point) => ({ ...p, y: p.y + 0.9 })
const between = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
})
export interface Crossing {
  start: Point
  end: Point
  grip: Point
  top: number
  yaw: number
  duration: number
  phase: number
}
export function crossingAt(c: Crossing) {
  // Bring the feet up, swing across the crown and absorb the drop.
  const p = between(c.start, c.end, smoothStep((c.phase - 0.42) / 0.31))
  p.y =
    c.start.y +
    (c.top - c.start.y) * smoothStep((c.phase - .14) / .28) +
    (c.end.y - c.top) * smoothStep((c.phase - 0.73) / 0.27)
  return p
}

export class Obstacles {
  private world: RAPIER.World
  private self: RAPIER.Collider
  private climbable = new Map<number, 'rock' | 'rail' | 'log'>()
  private bushes = new Map<string, Point[]>()
  constructor(world: RAPIER.World, self: RAPIER.Collider) {
    this.world = world
    this.self = self
  }
  private add(desc: RAPIER.ColliderDesc, kind: 'rock' | 'rail' | 'log') {
    const c = this.world.createCollider(desc)
    this.climbable.set(c.handle, kind)
    return c
  }
  private wood(key: string, layout: ReturnType<typeof litter>) {
    this.bushes.set(key, layout.shrubs)
    return layout.logs.map(({ x, y, z, dx, dy, dz, radius }) => {
      const length = Math.hypot(dx, dy, dz),
        n = Math.sqrt(2 * length * (length + dy))
      return this.add(
        RAPIER.ColliderDesc.cylinder(length / 2, radius * 0.91)
          .setRotation({ x: dz / n, y: 0, z: -dx / n, w: (length + dy) / n })
          .setTranslation(x, y, z),
        'log',
      )
    })
  }
  rock({ x, y, z, size }: Point & { size: number }) {
    return this.add(
      RAPIER.ColliderDesc.ball(size * 0.86).setTranslation(
        x,
        y - 0.12 * size,
        z,
      ),
      'rock',
    )
  }
  local(land: Land) {
    this.wood('cove', litter(localTrees(land), land.height, 79))
    for (const [town, rails] of [
      [vik, harbourRails],
      [iron, mineRails],
    ] as const)
      for (const [x, z, dx, dz, count] of rails) {
        const cx = town.x + x + (dx * count) / 2,
          cz = town.z + z + (dz * count) / 2
        this.add(
          RAPIER.ColliderDesc.cuboid(
            (dx * count + 0.14) / 2,
            0.47,
            (dz * count + 0.14) / 2,
          ).setTranslation(cx, town.y + 0.47, cz),
          'rail',
        )
      }
  }
  tile(key: string, t: Tile) {
    return this.wood(key, litter(t.trees, regionHeight, tileSeed(t)))
  }
  unload(key: string, colliders: RAPIER.Collider[]) {
    this.bushes.delete(key)
    for (const c of colliders) this.climbable.delete(c.handle)
  }
  seat(p:Point & {yaw:number}):Rest|undefined {
    let seat:Rest|undefined
    let best=Infinity
    for(let i=0;i<20;i++) {
      const yaw=p.yaw+i*Math.PI/10
      for(const d of [.44,.56,.68,.8]){
        const x=p.x+Math.sin(yaw)*d,z=p.z+Math.cos(yaw)*d
        const hit=this.world.castRayAndGetNormal(new RAPIER.Ray({x,y:p.y+.87,z},down),.74,true,undefined,undefined,this.self)
        if(!hit || hit.normal.y<.81) continue
        const kind=this.climbable.get(hit.collider.handle)
        const y=p.y+.87-hit.timeOfImpact
        if((kind!=='rock' && kind!=='log') || y-p.y>.64 || y-p.y<.16)continue
        const score=d+.19*(1-Math.cos(yaw-p.yaw))+.5*(1-hit.normal.y)
        if(score<best) {
          best=score
          seat={x,y,z,kind,yaw}
        }
      }
    }
    return seat
  }
  brush(p: Point) {
    let d = 1
    for (const list of this.bushes.values())
      for (const b of list) {
        if (
          Math.abs(b.x - p.x) > 1 ||
          Math.abs(b.z - p.z) > 1 ||
          Math.abs(b.y - p.y) > 1
        )
          continue
        d = Math.min(d, (b.x - p.x) ** 2 + (b.z - p.z) ** 2)
      }
    return 1 - smoothStep(d)
  }
  clear(a: Point, b: Point) {
    const delta = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
    return !this.world.castShape(
      centre(a),
      straight,
      delta,
      standing,
      0,
      1,
      false,
      undefined,
      undefined,
      this.self,
    )
  }
  // Only registered obstacles can trigger a climb. Verify the entire capsule
  // path, including headroom, footing and any people on the landing side.
  probe(p: Point, x: number, z: number): Crossing | undefined {
    const start = { x: p.x, y: p.y, z: p.z }
    const point = (d: number, y: number) => ({
      x: p.x + x * d,
      y,
      z: p.z + z * d,
    })
    const ray = (d: number) =>
      this.world.castRayAndGetNormal(
        new RAPIER.Ray(point(d, p.y + 1.38), down),
        2.04,
        true,
        undefined,
        undefined,
        this.self,
      )
    let grip: Point | undefined, end: Point | undefined
    let target: number | undefined
    for (let i = 0; i < 36; i++) {
      const d = 0.21 + i * 0.06
      const hit = ray(d)
      if (!hit) continue
      const y = p.y + 1.38 - hit.timeOfImpact
      const kind = this.climbable.get(hit.collider.handle)
      if (target === undefined && kind && d < 1.08) target = hit.collider.handle
      if (hit.collider.handle !== target) {
        if (
          grip &&
          !kind &&
          hit.normal.y > 0.84 &&
          y >= p.y - 0.48 &&
          y <= p.y + 0.23 &&
          !hit.collider.parent()
        ) {
          end = point(d + 0.012, y + 0.036)
          if (this.clear({ ...end, y: grip.y + 0.09 }, end)) break
          end = undefined
        }
        continue
      }
      if (!grip || y > grip.y) grip = point(d, y)
      if (kind === 'rock' && hit.normal.y > 0.92) end = point(d, y + 0.038)
      if (kind === 'rock' && end && y < grip.y - 0.001) break
    }
    if (!grip || !end || grip.y - p.y < 0.21 || grip.y - p.y > 1.18) return
    const top = grip.y + 0.09
    const raised = { ...start, y: top },
      across = { ...end, y: top }
    if (
      !this.clear(start, raised) ||
      !this.clear(raised, across) ||
      !this.clear(across, end)
    )
      return
    return {
      start,
      end,
      grip,
      top,
      yaw: Math.atan2(-x, -z),
      phase: 0,
      duration: 0.75 + 0.42 * (grip.y - p.y),
    }
  }
}
