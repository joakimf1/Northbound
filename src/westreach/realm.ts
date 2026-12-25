// Westreach as a whole: raised step by step while the ship is at sea, updated
// while the traveller is ashore, and let go when they sail home, so that it
// costs nothing the rest of the time.
import * as T from 'three'
import type { Species } from '../world/grove.ts'
import { outlook } from '../world/grove.ts'
import { skylineWoods } from '../world/mountains.ts'
import { seaSurface, type SeaSurface } from '../world/sea.ts'
import { openFires } from '../world/night-lights.ts'
import { lamps } from '../world/daylight.ts'
import { basalt, columns } from './basalt.ts'
import { coast } from './coast.ts'
import { berth, built } from './fossavik.ts'
import { greens } from './greens.ts'
import { measure } from './ground.ts'
import { knarrView } from './knarr.ts'
import { shore } from './land.ts'
import { skyline } from './skyline.ts'
import { terrain } from './terrain.ts'
import { sites } from './sites.ts'
import { smokes, village } from './village.ts'
import { vapours, waters } from './waters.ts'

export interface Host {
  scene: T.Scene
  renderer: T.WebGLRenderer
  time: T.IUniform<number>
  water: T.Mesh
  species: readonly [Species, Species]
}
/** Runs a job to its end, handing on every pause. */
function* through<R>(job: Generator<unknown, R>, from: number, to: number, steps: number): Generator<number, R> {
  for (let k = 0; ; k++) {
    const { done, value } = job.next()
    if (done) return value as R
    yield from + (to - from) * Math.min(1, k / steps)
  }
}

/** Makes the land; every pause says how far it has come, 0–1. */
export function* raise({ scene, renderer, time, water, species }: Host) {
  const root = new T.Group()
  root.name = 'westreach'
  const ground = yield* through(measure(), 0, 0.36, 96)
  const sea = seaSurface(coast(ground))
  yield 0.38
  const land = terrain(ground)
  yield* through(land.build(), 0.38, 0.55, 77)
  const rivers = waters(time, ground)
  yield 0.58
  const pillars = columns(ground)
  root.add(land.root, rivers.root, basalt(pillars))
  yield 0.61
  const behind = skyline(time)
  root.add(behind.root)
  yield 0.65
  const growing = greens(renderer, species, ground, built)
  yield* through(growing.build(), 0.65, 0.82, 80)
  root.add(growing.root)
  const town = yield* through(village(ground), 0.82, 0.97, 14)
  const ship = knarrView(berth, 0)
  const clock = { value: 0 }, fire = openFires([town.fire], clock)
  root.add(town.root, sites(ground), ship.root, fire, vapours(time, smokes(), 130))
  const view = outlook()
  let spot = { x: 0, z: 0, trees: 42 }
  scene.add(root)
  ;(water.userData.coast as (surface?: SeaSurface) => void)(sea)
  skylineWoods(behind.fells, -25)

  return {
    root, ground, pillars,
    /** The trees and stones of a tile, for the physics. */
    growth: growing.at,
    /** How loud running water is, 0–1. */
    water: rivers.loud,
    update(x: number, z: number, settings: { grass: number; trees: number }, dt = 0, wind = 1) {
      land.update(x, z)
      growing.update(x, z, settings)
      skylineWoods(behind.fells, -25)
      clock.value += dt
      town.update(clock.value)
      ship.update(clock.value, wind)
      fire.visible = lamps.value > 0.05 && Math.hypot(x - town.fire.x, z - town.fire.z) < 70
      spot = { x, z, trees: settings.trees }
    },
    /** After the camera has moved. */
    look(camera: T.PerspectiveCamera, mirror: boolean) {
      growing.look(camera, spot.x, spot.z, spot.trees, view, view.turn(camera, mirror))
    },
    /** How far inland, negative at sea. */
    inland: (x: number, z: number) => shore(x) - z,
    leave() {
      ;(water.userData.coast as () => void)()
      scene.remove(root)
      root.traverse((node) => {
        if (node instanceof T.Mesh) node.geometry.dispose()
        if (node instanceof T.InstancedMesh) node.dispose()
        if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
      })
      sea.deep.dispose()
      sea.shoal.dispose()
      land.dispose()
    },
  }
}
export type Westreach = ReturnType<typeof raise> extends Generator<number, infer R> ? R : never
