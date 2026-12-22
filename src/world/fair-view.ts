// The market along the trail on market days: the stalls (fair-stalls.ts), the
// people behind and before them (fair-folk.ts), and when both are there.
import { Group, Matrix4, Sphere, Vector3, type Camera, type Frustum, type Scene } from 'three'
import { Frustum as View } from 'three'
import type { Obstacle, Point } from '../npc/agent.ts'
import { outpostLife } from '../character/outpost-life.ts'
import { fairAbout, fairOn, fairStands } from '../npc/fair-time.ts'
import { dateOf } from '../simulation/calendar.ts'
import { crafted } from './craft.ts'
import { visitors } from './fair-folk.ts'
import { fairGround, pitches, type Pitch } from './fair-places.ts'
import { stallPlans } from './fair-stalls.ts'
import { furMaterials, villageMaterials } from './village-materials.ts'

type Ground = (x: number, z: number) => number

export function stall(p: Pitch, height: Ground) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), base = height(p.x, p.z)
  const local: Ground = (x, z) => height(p.x + x * c + z * s, p.z - x * s + z * c) - base
  const mesh = crafted(2310 + pitches.indexOf(p), (j) => stallPlans[p.id](j, local, p.w), {
    name: 'ravnhavn:fair/' + p.id, reach: 20, materials: p.id === 'kolbein' ? furMaterials() : villageMaterials(),
  })
  mesh.position.set(p.x, base, p.z)
  mesh.rotation.y = p.yaw
  // Out of sight of the fjord, so left out of its reflection.
  mesh.traverse((part) => part.layers.set(1))
  return mesh
}

/** Seconds between the four stalls while they are made ready at dawn: each
 * takes a frame or more to build. */
const apart = 0.8
/** The stalls go up and come down while nobody is looking or time is skipped;
 * at the latest they go up as the traders come out. */
const unseenBeyond = 60

export function fairView(scene: Scene, height: Ground) {
  const root = new Group(), stalls = new Group()
  const folk = outpostLife(visitors, {
    here: fairOn,
    indoors: (seconds) => { const { hour } = dateOf(seconds); return hour < fairAbout.from || hour >= fairAbout.to },
  })
  stalls.visible = false
  root.add(stalls, folk.root)
  scene.add(root)
  const frustum: Frustum = new View(), matrix = new Matrix4()
  const reach = pitches.map((p) => new Sphere(new Vector3(p.x, height(p.x, p.z) + 1.1, p.z), 2.4))
  let last: number | undefined, seen = false, rest = 0
  const build = (count: number) => {
    for (const p of pitches.slice(stalls.children.length, count)) stalls.add(stall(p, height))
  }
  const near = (at: Point) => pitches.some((p) => Math.hypot(at.x - p.x, at.z - p.z) < 6)
  return {
    folk,
    /** The stalls stand (the motor builds what one bumps into from this). */
    get up() { return stalls.visible },
    step(dt: number, player: Point, seconds: number, crowd: readonly Obstacle[]) {
      const { hour } = dateOf(seconds), wanted = fairOn(seconds) && hour >= fairStands.from && hour < fairStands.to
      const skipped = last === undefined || seconds < last || seconds - last > 45
      last = seconds
      const built = stalls.children.length
      if (built < pitches.length && fairOn(seconds) && hour < fairStands.to && (rest -= dt) <= 0) {
        build(built + 1)
        rest = apart
      }
      if (wanted !== stalls.visible && (skipped || (!seen && !near(player)) || (wanted && hour >= fairAbout.from))) {
        if (wanted) build(pitches.length)
        stalls.visible = wanted
      }
      folk.step(dt, player, seconds, crowd)
    },
    update(alpha: number, player: Point & { y: number }, dt: number, camera: Camera, outside: boolean) {
      root.visible = outside
      if (!outside) return
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      seen = Math.hypot(player.x - fairGround.x, player.z - fairGround.z) < unseenBeyond && reach.some((s) => frustum.intersectsSphere(s))
      folk.update(alpha, player, dt)
    },
  }
}
