import { passer } from './vegetation-wind.ts'
import { localTrees } from './litter.ts'
import { makeBarleyPlot } from './barley-plot.ts'
import { holdingVerge } from './holding-verge.ts'
import { homestead } from './homestead.ts'
import { settlement } from './settlement.ts'
import { wildlife } from './wildlife.ts'
import { forestFloor } from './forest-floor.ts'
import { waterfront } from './waterfront.ts'
import { windStrength } from './weather.ts'
import { nightLights } from './night-lights.ts'
import { lamps } from './daylight.ts'
import { markers } from './wilds.ts'
import { regionView } from './region-view.ts'
import { landmarks } from './landmarks.ts'
import { ambience } from './ambience.ts'
import { understory } from './understory.ts'
import { Group, Vector2, type Object3D, type Scene, type WebGLRenderer } from 'three'
import { createLand } from './cove.ts'
import { ground, meadow, stream } from './landscape.ts'
import { forest } from './forest.ts'
import { lodge } from './lodge.ts'
import { addCourse } from './training.ts'

/** Draws an object (and its parts) in the main view only, not the reflection. */
export function mainViewOnly(object: Object3D) {
  object.traverse((part) => part.layers.set(1))
}

export function addVale(scene: Scene, time: { value: number }, renderer: WebGLRenderer) {
  const land = createLand()
  const region = regionView(renderer, land)
  const position = new Vector2()
  const grassExtent = { value: 32 }
  const field = meadow(land, { value: position }, grassExtent),
    trees = forest(land),
    cabin = lodge()
  const air = ambience(land, time, cabin.lamps)
  const quay = waterfront(land)
  const fauna = wildlife(time)
  const evening = nightLights(land, time)
  const holding = homestead(land)
  const barley = makeBarleyPlot(land)
  const vale = new Group(),
    lab = new Group()
  addCourse(lab)
  lab.visible = false
  // Skip tiny foreground details in the water reflection pass.
  const details = understory(land)
  for (const child of [...details.children, ...field.children])
    child.layers.set(1)
  // The holding, its barley and the farm fields sit far up the valley or flat
  // on the ground: they never show in the small, rippled reflection either.
  for (const far of [holding.root, barley.root]) mainViewOnly(far)
  vale.add(
    quay.root,
    settlement(land),
    holding.root,
    barley.root,
    holdingVerge(land),
    landmarks(land),
    markers(),
    region.root,
    air.root,
    fauna.root,
    evening.root,
    details,
    forestFloor()(
      localTrees(land),
      land.height,
      79,
    ),
    ground(land),
    field,
    trees.root,
    cabin.root,
    stream(time),
  )
  vale.traverse((part) => {
    if (part.name === 'ravnhavn:field') part.layers.set(1)
  })
  scene.add(vale, lab)
  return {
    land,
    holding,
    barley,
    /** Fish splashes since the last update (for sounds). */
    splashes: fauna.splashes,
    showLab(active: boolean) {
      lab.visible = active
      vale.visible = !active
    },
    update(
      x: number,
      z: number,
      settings: { grass: number; trees: number },
      hour = 12,
    ) {
      if (!vale.visible) return
      evening.update(hour, lamps.value)
      region.update(x, z, settings.trees)
      position.set(x, z)
      passer.value.set(x,z)
      grassExtent.value = settings.grass
      // A 14 m patch is drawn while any part of it (half-diagonal 9.9 m)
      // is inside the grass range; its blades fade on their own.
      const reach = settings.grass + 9.9
      for (const patch of field.children)
        patch.visible =
          position.distanceToSquared(patch.userData.center) < reach ** 2
      trees.update(x, z, settings.trees)
      fauna.update(x, z)
      quay.update(time.value, windStrength.value)
      air.update(time.value, windStrength.value)
      cabin.update(time.value)
    },
  }
}
