import { boundaries, riverbed } from '../hollows/layout.ts'
import { restAt } from './rest.ts'
import { Obstacles, crossingAt, type Crossing } from './obstacles.ts'
import { Footing, immersion, traction, type Stance, type Travel } from './traversal.ts'
import type { HitZone } from '../combat/contact.ts'
import {
  house,
  houseWalls,
  chest,
  shed,
  bench,
  timberPile,
} from '../world/homestead-layout.ts'
import { dwellings, forge, forgeFixtures } from '../world/ravnhavn-layout.ts'
import type { Solid as FarmSolid } from '../world/farm-layout.ts'
import { sites } from '../world/sites.ts'
import {
  archeryRange,
  bautaStone,
  cairn,
  oldArch,
  fallsLedge,
  shipStones,
} from '../world/routes.ts'
import {
  hall,
  hallBenches,
  hallBridge,
  hallHearth,
  hallPosts,
  hallWalls,
} from '../world/hall-layout.ts'
import {
  keysAt,
  limit,
  span,
  regionHeight,
  regionTile,
} from '../world/region.ts'
import { hut, type Land } from '../world/cove.ts'
import { solids } from '../world/hrafnfjord.ts'
import { camp, campYaw } from '../world/hunt-camp.ts'
import { shipsBoat } from '../seafaring/berths.ts'
import { iceInside, iceRows, iceTop } from '../seafaring/ice.ts'
import { hole } from '../seafaring/ice-fishing.ts'
import { sledge } from '../world/ice-places.ts'
import { counter, fromPitch, pitches, solids as stallSolids } from '../world/fair-places.ts'
import RAPIER from '@dimforge/rapier3d-compat'
import { course, deck, posts, spawn } from '../world/course.ts'
import { furniture, furnitureSize } from '../world/roster.ts'

export interface Command {
  /** Metres per second during a committed dodge or closing step. */
  burst?: { x:number; z:number }
  x: number
  z: number
  pace: 'walk' | 'jog' | 'sprint'
  jump: boolean
  stance?: Stance
  speedScale?: number
  /**
   * Strafe: keep facing this yaw while moving (walk pace only), so sideways
   * and backward input sidesteps and backs up instead of turning around.
   */
  turnToFace?: boolean
  face?: number
  /** In flight only: up (1) or down (−1). */
  rise?: number
}
export const speeds = { walk: 1.55, jog: 3.35, sprint: 5.6 }
/** Developer flight speeds (m/s; src/dev/tools.ts). */
export const flightSpeeds = { walk: 4, jog: 14, sprint: 45 }
/** Proposed strafe speeds (m/s) while facing a fixed direction. */
export const strafeSpeeds = { side: 1.2, back: 1.1 }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const halfHeight = 0.9
// Residents block the traveller but not the camera or the foot rays: their
// colliders belong to group 2 only, while those queries look at group 1. A
// resident the camera passes through is hidden instead (camera-clearance.ts).
const residentGroups = 0x0002ffff
const sceneryOnly = 0xffff0001
export const residentRadius = 0.28

/** A standing resident: a capsule from the ground at y up to its height. */
export interface ResidentBody {
  id: string
  x: number
  y: number
  z: number
  stature: number
  /** Wide quadrupeds use a ground footprint. Projectiles use the hunt ellipsoids. */
  footprint?: number
}
const orientation = (pitch: number) => ({
  x: Math.sin(pitch / 2),
  y: 0,
  z: 0,
  w: Math.cos(pitch / 2),
})
function initial(at: typeof spawn) {
  return {
    ...at,
    y: deck + 0.015,
    yaw: 0,
    speed: 0,
    grounded: true,
    vy: 0,
    /** Horizontal velocity in the body's frame: forward and to the right. */
    forward: 0,
    side: 0,
    /** Yaw rate in radians per second (positive turns left). */
    turn: 0,
  }
}
export type Pose = ReturnType<typeof initial> & {travel?:Travel}

/** A land of its own, away from Hrafnfjord (src/westreach/realm.ts). */
export interface Realm {
  /** Its ground and everything built on it, once. */
  build(world: RAPIER.World): void
  /** What grows and lies in the square at column i, row j of `span` metres. */
  growth(i: number, j: number): { trees: readonly Solid[]; rocks: readonly Solid[] }
  within(x: number, z: number): boolean
  /** Where someone who falls into the sea comes ashore. */
  landing: { x: number; y: number; z: number; yaw: number }
  immersion: typeof immersion
}
type Solid = { x: number; y: number; z: number; size: number }

export class Motor {
  private world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  private controller = this.world.createCharacterController(0.015)
  private body = this.world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased(),
  )
  private capsule = this.world.createCollider(
    RAPIER.ColliderDesc.capsule(halfHeight - 0.305, 0.305),
    this.body,
  )
  private obstacles = new Obstacles(this.world,this.capsule)
  private footing = new Footing()
  private crossing?: Crossing
  private half = halfHeight
  private cameraShape = new RAPIER.Ball(0.17)
  private residents = new Map<string, RAPIER.RigidBody>()
  private vx = 0
  /** Standing in strafe mode, the body only turns once the view is far off. */
  private aligning = false
  private vz = 0
  current:Pose = initial(spawn)
  previous:Pose = initial(spawn)
  /** Developer flight: no gravity, no collisions (src/dev/tools.ts). */
  private flight = false

  private regional = false
  private realm?: Realm
  private cell = ''
  private active = new Map<string, RAPIER.Collider[]>()
  private stream(x: number, z: number) {
    if (!this.regional) return
    const cell = Math.floor(x / span) + ',' + Math.floor(z / span)
    if (this.cell === cell) return
    this.cell = cell
    if (this.realm) return this.surround(this.realm, Math.floor(x / span), Math.floor(z / span))
    const wanted = new Set(keysAt(x, z, 1))
    for (const [key, colliders] of this.active)
      if (!wanted.has(key)) {
        this.obstacles.unload(key,colliders)
        for (const collider of colliders)
          this.world.removeCollider(collider, false)
        this.active.delete(key)
      }
    for (const key of wanted) {
      if (this.active.has(key)) continue
      const t = regionTile(key),
        shape = RAPIER.ColliderDesc
      const colliders = [
        this.world.createCollider(
          shape.trimesh(
            t.positions,
            t.indices,
            RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
          ),
        ),
      ]
      for (const p of t.trees)
        colliders.push(
          this.world.createCollider(
            shape
              .cylinder(p.size * 0.39, p.size * 0.019)
              .setTranslation(p.x, p.y + p.size * 0.36, p.z),
          ),
        )
      for (const p of t.rocks)
        if (p.size > .35) colliders.push(this.obstacles.rock(p))
      colliders.push(...this.obstacles.tile(key,t))
      for (const box of solids) {
        if (Math.floor(box.x/span)+','+Math.floor(box.z/span) !== key) continue
        colliders.push(this.world.createCollider(
          shape.cuboid(box.w/2,box.h/2,box.d/2)
            .setTranslation(box.x,box.y,box.z)
            .setRotation({x:0,y:Math.sin(box.yaw/2),z:0,w:Math.cos(box.yaw/2)}),
        ))
      }
      this.active.set(key, colliders)
    }
  }
  /** The trees and rocks round the traveller in a realm. */
  private surround(realm: Realm, i: number, j: number) {
    const wanted = new Map(Array.from({ length: 9 }, (_, k) => {
      const at = [i - 1 + (k % 3), j - 1 + Math.floor(k / 3)] as const
      return [at.join(','), at]
    }))
    for (const [key, colliders] of this.active) {
      if (wanted.has(key)) continue
      this.obstacles.unload(key, colliders)
      for (const collider of colliders) this.world.removeCollider(collider, false)
      this.active.delete(key)
    }
    for (const [key, at] of wanted) {
      if (this.active.has(key)) continue
      const { trees, rocks } = realm.growth(...at)
      this.active.set(key, [
        ...trees.map(({ x, y, z, size }) => this.world.createCollider(
          RAPIER.ColliderDesc.cylinder(size * 0.39, 0.02 * size + 0.02).setTranslation(x, y + size * 0.36, z))),
        ...rocks.filter((rock) => rock.size > 0.35).map((rock) => this.obstacles.rock(rock)),
      ])
    }
  }
  /** Lets go of the physics of a realm that is left for good. */
  leave() {
    this.world.free()
  }
  get loadedTiles() {
    return this.active.size
  }
  constructor(land?: Land, realm?: Realm) {
    this.regional = !!land || !!realm
    if (realm) {
      this.realm = realm
      realm.build(this.world)
      this.configure()
      this.reset(realm.landing, realm.landing.y, realm.landing.yaw)
      return
    }
    const shape = RAPIER.ColliderDesc
    this.world.createCollider(
      shape.cuboid(1.325, 0.07, 5.115).setTranslation(0, 0.83, -0.965),
    )
    for (const { x, z } of posts)
      this.world.createCollider(
        shape.cylinder(1.25, 0.156).setTranslation(x, 0.38, z),
      )
    if (land) {
      const cave = riverbed()
      this.world.createCollider(shape.trimesh(cave.points, cave.triangles, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES))
      for (const { x,y,z,w,h,d } of boundaries(land.height))
        this.world.createCollider(shape.cuboid(w/2,h/2,d/2).setTranslation(x,y,z))
      this.world.createCollider(
        shape.trimesh(
          land.positions,
          land.indices,
          RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
        ),
      )
      this.world.createCollider(
        shape.cuboid(3.13, 2.6, 3.56).setTranslation(hut.x, hut.y + 2.5, hut.z),
      )
      for (const { x, z, w, d, h } of [...sites.slice(1), ...dwellings])
        this.world.createCollider(
          shape
            .cuboid(w / 2, h / 2 + 0.3, d / 2)
            .setTranslation(x, land.height(x, z) + h / 2 - 0.3, z),
        )
      const forgeY = land.height(forge.x, forge.z)
      for (const box of forgeFixtures)
        this.world.createCollider(
          shape
            .cuboid(box.w / 2, box.h / 2 + 0.22, box.d / 2)
            .setTranslation(
              forge.x + box.x,
              forgeY + box.h / 2 - 0.22,
              forge.z + box.z,
            ),
        )
      const houseFloor = land.height(house.x, house.z)
      for (const part of [...houseWalls, chest, shed, bench, timberPile]) {
        const y =
          part === shed || part === bench || part === timberPile
            ? land.height(part.x, part.z)
            : houseFloor
        this.world.createCollider(
          shape
            .cuboid(part.w / 2, part.h / 2 + 0.15, part.d / 2)
            .setTranslation(part.x, y + part.h / 2 - 0.15, part.z),
        )
      }
      // The longhouse: a floor at exactly its level, walls with the two
      // doorways, the benches, the hearth and the roof posts; and the bridge.
      this.world.createCollider(
        shape
          .cuboid(hall.w / 2, 0.2, hall.d / 2)
          .setTranslation(hall.x, hall.floor - 0.2, hall.z),
      )
      for (const part of [...hallWalls(), ...hallBenches, hallHearth])
        this.world.createCollider(
          shape
            .cuboid(part.w / 2, part.h / 2 + 0.15, part.d / 2)
            .setTranslation(part.x, hall.floor + part.h / 2 - 0.15, part.z),
        )
      for (const post of hallPosts)
        this.world.createCollider(
          shape
            .cylinder(1.6, post.radius)
            .setTranslation(post.x, hall.floor + 1.6, post.z),
        )
      this.world.createCollider(
        shape
          .cuboid(hallBridge.w / 2, 0.1, hallBridge.d / 2)
          .setTranslation(hallBridge.x, hallBridge.y - 0.1, hallBridge.z),
      )
      // The Fulmar's boat on the beach.
      this.world.createCollider(
        shape
          .cuboid(shipsBoat.wide / 2 - 0.1, 0.5, shipsBoat.long / 2 - 0.15)
          .setTranslation(shipsBoat.x, regionHeight(shipsBoat.x, shipsBoat.z) + 0.1, shipsBoat.z)
          .setRotation({ x: 0, y: Math.sin(shipsBoat.yaw / 2), z: 0, w: Math.cos(shipsBoat.yaw / 2) }),
      )
      // Landmarks: the ship setting and memorial stone, the falls ledge
      // (a slab the traveller can stand on) and the cairn.
      for (const side of [-1, 1]) {
        const x = oldArch.x + side * oldArch.half, foot = regionHeight(x, oldArch.z)
        this.world.createCollider(
          shape.cuboid(oldArch.w / 2, oldArch.spring / 2 + 0.3, oldArch.d / 2).setTranslation(x, foot + oldArch.spring / 2, oldArch.z),
        )
      }
      for (const stone of [...shipStones(), bautaStone])
        this.world.createCollider(
          shape
            .cylinder(stone.h / 2, stone.r)
            .setTranslation(
              stone.x,
              land.height(stone.x, stone.z) + stone.h / 2 - 0.15,
              stone.z,
            ),
        )
      // The archery target's stand.
      // The archery target's straw and stand, behind its painted face (the
      // face itself is tested exactly by the archery code).
      {
        const { mark, target } = archeryRange
        const dx = mark.x - target.x,
          dz = mark.z - target.z,
          d = Math.hypot(dx, dz)
        const back = archeryRange.depth / 2 - 0.4
        this.world.createCollider(
          shape
            .cuboid(0.65, 1, 0.3)
            .setTranslation(
              target.x + (dx / d) * back,
              land.height(target.x, target.z) + 1,
              target.z + (dz / d) * back,
            )
            .setRotation({
              x: 0,
              y: Math.sin(Math.atan2(dx, dz) / 2),
              z: 0,
              w: Math.cos(Math.atan2(dx, dz) / 2),
            }),
        )
      }
      // The smoking rack and the tanning frame of the hunting camp.
      for (const [{ x, z }, yaw, w, d] of [[camp.smoke, campYaw.smoke, 1.05, 0.5], [camp.tan, campYaw.tan, 0.95, 0.2]] as const)
        this.world.createCollider(
          shape
            .cuboid(w, 1, d)
            .setTranslation(x, land.height(x, z) + 1, z)
            .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
        )
      const ledgeTop = regionHeight(fallsLedge.x, fallsLedge.z) + 0.12
      this.world.createCollider(
        shape
          .cuboid(fallsLedge.w / 2, 0.2, fallsLedge.d / 2)
          .setTranslation(fallsLedge.x, ledgeTop - 0.2, fallsLedge.z)
          .setRotation({
            x: 0,
            y: Math.sin(fallsLedge.yaw / 2),
            z: 0,
            w: Math.cos(fallsLedge.yaw / 2),
          }),
      )
      this.world.createCollider(
        shape
          .cylinder(cairn.h / 2, cairn.r)
          .setTranslation(
            cairn.x,
            regionHeight(cairn.x, cairn.z) + cairn.h / 2,
            cairn.z,
          ),
      )
      for (const { x, y, z, size } of land.trees)
        this.world.createCollider(
          shape
            .cylinder(size * 0.39, 0.019 * size)
            .setTranslation(x, y + size * 0.36, z),
        )
      for (const rock of land.rocks)
        if (rock.size > .35) this.obstacles.rock(rock)
      this.obstacles.local(land)
      for (const f of furniture) {
        const { w, h, d } = furnitureSize[f.kind]
        const y = f.y ?? land.height(f.x, f.z)
        this.world.createCollider(
          shape
            .cuboid(w / 2, h / 2, d / 2)
            .setTranslation(f.x, y + h / 2, f.z)
            .setRotation({
              x: 0,
              y: Math.sin(f.yaw / 2),
              z: 0,
              w: Math.cos(f.yaw / 2),
            }),
        )
      }
      for (const [x, z] of [
        [-2.25, 6],
        [2.45, 16],
      ] as const)
        this.world.createCollider(
          shape.cylinder(1, 0.11).setTranslation(x, land.height(x, z) + 1, z),
        )
    } else
      for (const b of course)
        this.world.createCollider(
          shape
            .cuboid(b.w / 2, b.h / 2, b.d / 2)
            .setTranslation(b.x, b.y, b.z)
            .setRotation(orientation(b.pitch)),
        )
    this.configure()
    this.reset(spawn)
  }
  private configure() {
    this.controller.enableAutostep(0.24, 0.22, false)
    this.controller.enableSnapToGround(0.24)
    this.controller.setMaxSlopeClimbAngle((36 * Math.PI) / 180)
    this.controller.setMinSlopeSlideAngle((40 * Math.PI) / 180)
  }
  reset(at: typeof spawn, height = deck, yaw = 0) {
    this.crossing=undefined
    this.footing=new Footing()
    this.half=halfHeight
    this.capsule.setHalfHeight(halfHeight-.305)
    this.stream(at.x, at.z)
    this.aligning = false
    this.vx = this.vz = 0
    this.previous = this.current = { ...initial(at), y: height + 0.015, yaw }
    this.body.setTranslation({ ...at, y: this.current.y + halfHeight }, true)
    this.world.step()
  }
  get flying() {
    return this.flight
  }
  /**
   * Starts or ends developer flight. Ending it lets the traveller fall to
   * whatever is below; from under the ground, they come up onto it first.
   */
  setFlying(on: boolean) {
    if (on === this.flight) return
    this.flight = on
    this.vx = this.vz = 0
    if (on) {
      this.crossing=undefined
      this.half=halfHeight
      this.capsule.setHalfHeight(halfHeight-.305)
      return
    }
    const p = this.current
    const down = (from: number, reach: number) =>
      this.world.castRay(new RAPIER.Ray({ x: p.x, y: from, z: p.z }, { x: 0, y: -1, z: 0 }), reach, true, undefined, sceneryOnly, this.capsule)
    if (down(p.y + 0.5, 5000)) return
    const top = 2000
    const ground = down(top, top + 100)
    if (ground) this.reset(p, top - ground.timeOfImpact, p.yaw)
  }
  private ice: RAPIER.Collider[] = []
  private icy = ''
  /**
   * The winter ice while it bears (seafaring/ice.ts), Ottar's sledge on it,
   * and a stub over each open hole to keep feet out.
   */
  setIce(firm: boolean, holes: readonly { x: number; z: number }[]) {
    const key = firm ? 'ice' + holes.map((h) => `|${h.x},${h.z}`).join('') : ''
    if (key === this.icy || !this.regional || this.realm) return
    const fresh = !this.icy
    this.icy = key
    for (const collider of this.ice) this.world.removeCollider(collider, false)
    this.ice = []
    if (!firm) return
    const shape = RAPIER.ColliderDesc
    for (const { x, z, w, d } of iceRows())
      this.ice.push(this.world.createCollider(shape.cuboid(w / 2, 0.15, d / 2).setTranslation(x, iceTop - 0.15, z)))
    this.ice.push(this.world.createCollider(
      shape.cuboid(sledge.w / 2, sledge.h / 2, sledge.d / 2)
        .setTranslation(sledge.x, iceTop + sledge.h / 2, sledge.z)
        .setRotation({ x: 0, y: Math.sin(sledge.yaw / 2), z: 0, w: Math.cos(sledge.yaw / 2) }),
    ))
    for (const h of holes)
      this.ice.push(this.world.createCollider(
        shape.cylinder(0.4, hole.radius * 0.8).setTranslation(h.x, iceTop + 0.4, h.z).setCollisionGroups(residentGroups),
      ))
    // Someone wading where it froze is lifted onto it.
    const p = this.current
    if (fresh && !this.flight && p.y < iceTop && iceInside(p.x, p.z) > 0) this.reset(p, iceTop, p.yaw)
  }
  private yard: RAPIER.Collider[] = []
  private stalls: RAPIER.Collider[] = []
  /** Refresh only on a stage change or when loading a different holding. */
  setFarm(solids: FarmSolid[]) {
    for (const collider of this.yard) this.world.removeCollider(collider, false)
    this.yard = []
    for (const { x, y, z, w, h, d } of solids) {
      this.yard.push(this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)))
      // A day may end with the player standing inside an unfinished frame.
      const at = this.current
      if (w > 3 && h > 3 && Math.abs(at.x - x) < w / 2 + .32 && Math.abs(at.z - z) < d / 2 + .32) {
        const front = z - d / 2 - 1
        this.reset({ x, z: front }, regionHeight(x, front), at.yaw)
      }
    }
  }

  /** The market-day stalls (world/fair-places.ts) while they stand. */
  setFair(up: boolean) {
    if (up === !!this.stalls.length || !this.regional || this.realm) return
    for (const collider of this.stalls) this.world.removeCollider(collider, false)
    this.stalls = []
    if (!up) return
    const at = this.current
    let caught: { x: number; z: number } | undefined
    for (const p of pitches)
      for (const s of stallSolids(p)) {
        const { x, z } = fromPitch(p, s.x, s.z), foot = regionHeight(x, z)
        this.stalls.push(this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(s.w / 2, (s.h + 0.3) / 2, s.d / 2)
            .setTranslation(x, foot + (s.h - 0.3) / 2, z)
            .setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }),
        ))
        // In the pitch's own frame: is the traveller standing in it?
        const dx = at.x - x, dz = at.z - z, c = Math.cos(p.yaw), n = Math.sin(p.yaw)
        if (Math.abs(dx * c - dz * n) < s.w / 2 + 0.35 && Math.abs(dx * n + dz * c) < s.d / 2 + 0.35)
          caught = fromPitch(p, 0, counter.z + 1.4)
      }
    if (caught && !this.flight) this.reset(caught, regionHeight(caught.x, caught.z), at.yaw)
  }
  /** One step of flight: along the view, up and down, through anything. */
  private fly(dt: number, input: Command) {
    const p = this.current
    this.previous = p
    const speed = flightSpeeds[input.pace] * (input.speedScale ?? 1)
    const norm = Math.max(1, Math.hypot(input.x, input.z))
    const edge = this.regional ? limit - 1 : 148
    const clamp = (v: number) => Math.max(-edge, Math.min(edge, v))
    const x = clamp(p.x + (input.x / norm) * speed * dt)
    const z = clamp(p.z + (input.z / norm) * speed * dt)
    const y = Math.max(-0.5, Math.min(600, p.y + (input.rise ?? 0) * speed * dt))
    const yaw = Math.hypot(input.x, input.z) > 0.01 ? Math.atan2(-input.x, -input.z) : p.yaw
    // Standing still in the air: no stride, no fall, no landing.
    this.current = { x, y, z, yaw, speed: 0, grounded: true, vy: 0, forward: 0, side: 0, turn: 0 }
    this.body.setTranslation({ x, y: y + halfHeight, z }, true)
    this.stream(x, z)
    // Keeps the scene queries current, so landing finds the streamed ground.
    this.world.timestep = dt
    this.world.step()
    return false
  }
  rest() {
    return restAt(this.current,p=>this.obstacles.seat(p),(x,z)=>{
      for(const body of this.residents.values()){
        const at=body.translation()
        if(Math.hypot(x-at.x,z-at.z)<.58)return true
      }
      return false
    })
  }
  injure(zone:HitZone) {
    if (!this.flight) this.footing.wound(zone)
  }
  private posture(wanted:Stance) {
    const p=this.current
    const half=wanted==='stand' ? halfHeight : wanted==='crawl' ? .42 : .71
    if (half===this.half) return wanted
    if (half>this.half) {
      const roof=this.world.castShape({x:p.x,y:p.y+2*this.half-.305,z:p.z},orientation(0),
        {x:0,y:1,z:0},new RAPIER.Ball(.305),0,2*(half-this.half),true,undefined,undefined,this.capsule)
      if (roof) return this.half===.42 ? 'crawl' : 'sneak'
    }
    this.half=half
    this.capsule.setHalfHeight(half-.305)
    this.body.setTranslation({x:p.x,y:p.y+half,z:p.z},true)
    this.world.propagateModifiedBodyPositionsToColliders()
    return wanted
  }
  private traverse(c:Crossing,dt:number,travel:Travel) {
    const p=this.current
    c.phase=Math.min(1,c.phase+dt/c.duration)
    const at=crossingAt(c)
    if (!this.obstacles.clear(p,at)) {
      // Someone stepped onto the landing. Resume gravity from the last safe point.
      this.crossing=undefined
      return false
    }
    this.vx=this.vz=0
    const yaw=p.yaw+wrap(c.yaw-p.yaw)*Math.min(1,14*dt)
    if(c.phase<1) travel.climb={phase:c.phase,grip:c.grip}
    else this.crossing=undefined
    this.current={...at,yaw,grounded:c.phase===1,speed:0,side:0,turn:0,forward:0,vy:0,travel}
    this.body.setNextKinematicTranslation({...at,y:at.y+halfHeight})
    this.stream(at.x,at.z)
    this.world.timestep=dt
    this.world.step()
    return true
  }
  step(dt: number, input: Command) {
    if (this.flight) return this.fly(dt, input)
    const p = this.current
    this.previous = p
    const norm = Math.hypot(input.x, input.z)
    const immersed=this.realm?.immersion ?? immersion
    const depth=this.regional && p.grounded ? immersed(p) : 0
    const stance=this.posture(this.crossing || depth>.16 || !p.grounded ? 'stand' : input.stance ?? 'stand')
    const sin=Math.sin(p.yaw), cos=Math.cos(p.yaw)
    const grade=(x:number,z:number)=>p.grounded ?
      (this.floor(p.x+x*.36,p.y,p.z+z*.36)-this.floor(p.x-x*.36,p.y,p.z-z*.36))/.72 : 0
    const travel=this.footing.tick(dt,stance,depth,this.obstacles.brush(p),
      grade(-sin,-cos),grade(cos,-sin),Math.max(0,p.forward),p.grounded)
    const jump=input.jump && p.grounded && stance==='stand' && depth<.35 && !travel.trip
    if(!this.crossing && jump && this.regional && norm>.1)
      this.crossing=this.obstacles.probe(p,input.x/norm,input.z/norm)
    if(this.crossing && this.traverse(this.crossing,dt,travel))return false
    const strafing = input.face !== undefined && input.pace === 'walk'
    let scale = speeds[input.pace] / Math.max(1, norm)
    if (strafing && norm > 0) {
      // An ellipse of speeds: full walk forward, slower sideways and back.
      const f =
        -Math.sin(input.face!) * input.x - Math.cos(input.face!) * input.z
      const r =
        Math.cos(input.face!) * input.x - Math.sin(input.face!) * input.z
      const ahead = f >= 0 ? speeds.walk : strafeSpeeds.back
      scale =
        Math.min(1, norm) /
        norm /
        Math.hypot(f / norm / ahead, r / norm / strafeSpeeds.side)
    }
    const wanted = norm ? Math.atan2(-input.x, -input.z) : p.yaw
    // From a standstill, turn toward the new direction before pushing off.
    const facing = strafing ? 1 : Math.max(0, Math.cos(wrap(wanted - p.yaw)))
    const speedBefore = Math.hypot(this.vx, this.vz)
    const pivot = 1 - (1 - facing) * Math.max(0, 1 - speedBefore / 1.5) * .8
    if(stance!=='stand') scale=Math.min(scale,(stance==='crawl' ? .66 : 1.16)/Math.max(1,norm))
    scale *= (input.speedScale ?? 1)*traction(travel)
    const dx = input.x * scale - this.vx,
      dz = input.z * scale - this.vz
    // Brake into a reversal before pushing off in the new direction. Ease
    // both ends of the stride, retaining a finite last step to a full stop.
    const braking = this.vx * dx + this.vz * dz < 0
    const drive = 10 + 5 * Math.min(1, speedBefore / 1.7)
    const brake = 11 + 6 * Math.min(1, speedBefore / 2)
    const acceleration = !p.grounded ? 4 : braking ? brake : drive * pivot
    const change = Math.hypot(dx, dz)
    const accelerationLimit = Math.min(acceleration, 3 + 16 * change)
    const blend = Math.min(1, (dt * accelerationLimit) / (change || 1))
    this.vx += dx * blend
    this.vz += dz * blend
    // Use the same swept capsule, slopes and walls as ordinary movement.
    if (input.burst && p.grounded) {
      this.vx = input.burst.x * traction(travel)
      this.vz = input.burst.z * traction(travel)
    }
    let vy = jump ? 5.35 : (p.grounded ? 0 : p.vy) - 16 * dt
    this.controller.computeColliderMovement(this.capsule, {
      x: this.vx * dt,
      y: vy * dt,
      z: this.vz * dt,
    })
    const move = this.controller.computedMovement()
    const grounded = vy <= 0 && this.controller.computedGrounded()
    if (grounded && !p.grounded && p.vy < -8.3 &&
      (!this.regional || immersed({x:p.x+move.x,y:p.y+move.y,z:p.z+move.z})<.12))
      this.injure('legs')
    if (grounded) vy = 0
    const speed = Math.hypot(move.x, move.z) / dt
    const delta = strafing
      ? input.face! - p.yaw
      : speed > 0.08
        ? (p.speed < 1 && norm ? wanted : Math.atan2(-move.x, -move.z)) - p.yaw
        : norm
          ? wanted - p.yaw
          : input.face !== undefined
            ? input.face - p.yaw
            : 0
    // A sprint traces a wider arc than a pivot. Ease out near the
    // desired heading without overshooting when a command is released.
    let rate = strafing ? 10 : 15 - 8 * Math.min(1, speed / speeds.sprint)
    // A closing step can turn into a grip even inside the idle turn threshold.
    if (strafing && !norm && !input.burst && !input.turnToFace) {
      const error = Math.abs(wrap(input.face! - p.yaw))
      if (error > 1.1) this.aligning = true
      else if (error < 0.05) this.aligning = false
      rate = this.aligning ? 4.5 : 0
    } else this.aligning = false
    const error = wrap(delta)
    const cap = dt * Math.min(rate, .35 + 16 * Math.abs(error))
    const yaw = p.yaw + Math.max(-cap, Math.min(cap, error))
    const forward = (-Math.sin(yaw) * move.x - Math.cos(yaw) * move.z) / dt
    const side = (Math.cos(yaw) * move.x - Math.sin(yaw) * move.z) / dt
    const x = p.x + move.x,
      y = p.y + move.y,
      z = p.z + move.z
    const turn = (yaw - p.yaw) / dt
    this.current = { x, y, z, yaw, speed, grounded, vy, forward, side, turn, travel }
    this.body.setNextKinematicTranslation({ x, y: y + this.half, z })
    this.stream(x, z)
    this.world.timestep = dt
    this.world.step()
    if (
      y < -0.7 || (this.realm ? !this.realm.within(x, z) :
      Math.max(Math.abs(x), Math.abs(z)) > (this.regional ? limit - 0.5 : 149))
    ) {
      const home = this.realm?.landing
      if (home) this.reset(home, home.y, home.yaw)
      else this.reset(spawn)
      return true
    }
    return false
  }
  /**
   * Places a kinematic capsule for each resident. Call it again with new
   * positions (once per tick, before step) to move them; ids missing from
   * `bodies` are removed.
   */
  setResidents(bodies: readonly ResidentBody[]) {
    const seen = new Set<string>()
    for (const { id, x, y, z, stature, footprint } of bodies) {
      seen.add(id)
      const at = { x, y: y + stature / 2, z }
      const existing = this.residents.get(id)
      if (existing) {
        existing.setNextKinematicTranslation(at)
        continue
      }
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          at.x,
          at.y,
          at.z,
        ),
      )
      this.world.createCollider(
        footprint ? RAPIER.ColliderDesc.cylinder(stature/2, footprint).setCollisionGroups(0x0004ffff) :
        RAPIER.ColliderDesc.capsule(
          Math.max(0.1, stature / 2 - residentRadius),
          residentRadius,
        ).setCollisionGroups(residentGroups),
        body,
      )
      this.residents.set(id, body)
    }
    for (const [id, body] of this.residents)
      if (!seen.has(id)) {
        this.world.removeRigidBody(body)
        this.residents.delete(id)
      }
  }
  sample(alpha: number): Pose {
    const p = this.previous,
      c = this.current
    const lerp = (a: number, b: number) => a + (b - a) * alpha
    return {
      ...c,
      x: lerp(p.x, c.x),
      y: lerp(p.y, c.y),
      z: lerp(p.z, c.z),
      yaw: lerp(p.yaw, c.yaw),
      speed: lerp(p.speed, c.speed),
      forward: lerp(p.forward, c.forward),
      side: lerp(p.side, c.side),
      turn: lerp(p.turn, c.turn),
    }
  }
  floor(x: number, y: number, z: number) {
    const ray = new RAPIER.Ray({ x, y: y + 0.36, z }, { x: 0, y: -1, z: 0 })
    const hit = this.world.castRay(
      ray,
      0.78,
      true,
      undefined,
      sceneryOnly,
      this.capsule,
    )
    return hit ? y + 0.36 - hit.timeOfImpact : y
  }
  cameraDistance(
    origin: RAPIER.Vector,
    direction: RAPIER.Vector,
    distance: number,
  ) {
    const hit = this.world.castShape(
      origin,
      orientation(0),
      direction,
      this.cameraShape,
      0,
      distance,
      true,
      undefined,
      sceneryOnly,
      this.capsule,
    )
    return hit ? Math.max(0, hit.time_of_impact - 0.03) : distance
  }
  /**
   * The first thing a straight segment strikes: scenery, the terrain or a
   * resident (whose id is given). The traveller's own capsule is ignored.
   */
  castSegment(
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
  ): { fraction: number; resident?: string } | undefined {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z
    const length = Math.hypot(dx, dy, dz)
    if (length < 1e-6) return undefined
    const ray = new RAPIER.Ray(from, {
      x: dx / length,
      y: dy / length,
      z: dz / length,
    })
    const hit = this.world.castRay(
      ray,
      length,
      true,
      undefined,
      0xffff0003,
      this.capsule,
    )
    if (!hit) return undefined
    let resident: string | undefined
    for (const [id, body] of this.residents)
      if (body.collider(0).handle === hit.collider.handle) resident = id
    return { fraction: hit.timeOfImpact / length, resident }
  }
  dispose() {
    this.world.free()
  }
}
