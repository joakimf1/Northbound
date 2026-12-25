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
import { regionView } from './region-view.ts'
import { oldStones } from './old-stones.ts'
import { ambience } from './ambience.ts'
import { understory } from './understory.ts'
import { nearby } from './nearby.ts'
import { Group, type InstancedMesh, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { createLand } from './cove.ts'
import { ground, stream } from './landscape.ts'
import { turf } from './turf.ts'
import { boulders } from './boulders.ts'
import { standingTrees } from './standing-trees.ts'
import { outlook } from './grove.ts'
import { lodge } from './lodge.ts'
import { addCourse } from './training.ts'

/** Draws an object (and its parts) in the main view only, not the reflection. */
export function mainViewOnly(object: Object3D) {
  object.traverse((part) => part.layers.set(1))
}

export function addVale(scene: Scene, time: { value: number }, renderer: WebGLRenderer) {
  const land = createLand()
  const woods = standingTrees(land)
  const region = regionView(renderer, land, woods)
  const field = turf(),
    cabin = lodge()
  const air = ambience(cabin.lamps)
  const quay = waterfront(land)
  const fauna = wildlife(time)
  const evening = nightLights(land, time)
  const holding = homestead(land, time)
  const barley = makeBarleyPlot(land)
  const vale = new Group(),
    lab = new Group()
  addCourse(lab)
  lab.visible = false
  // Skip tiny foreground details in the water reflection pass.
  const details = understory(land)
  for (const child of details.children) child.layers.set(1)
  const litter = forestFloor()(localTrees(land), land.height, 79)
  const rocks = boulders(land)
  const small = [...details.children, ...litter.children].map((mesh) =>
    nearby(mesh as InstancedMesh, mesh.userData.to ?? 58, mesh.userData.from ?? 0),
  )
  // The holding, its barley and the farm fields sit far up the valley or flat
  // on the ground: they never show in the small, rippled reflection either.
  for (const far of [holding.root, barley.root]) mainViewOnly(far)
  vale.add(
    quay.root,
    settlement(land),
    holding.root,
    barley.root,
    holdingVerge(land),
    oldStones(land),
    region.root,
    air.root,
    fauna.root,
    evening.root,
    details,
    litter,
    ground(land),
    field.group,
    rocks.root,
    woods.root,
    cabin.root,
    stream(time),
  )
  vale.traverse((part) => {
    if (part.name === 'ravnhavn:field') part.layers.set(1)
  })
  scene.add(vale, lab)
  const view = outlook()
  let spot = { x: 0, z: 0, trees: 42 }
  return {
    land,
    holding,
    barley,
    /** Fish splashes since the last update (for sounds). */
    splashes: fauna.splashes,
    /** Spruce and birch, for woods elsewhere too. */
    species: woods.species,
    /** Nothing of home is drawn while the traveller is in another land. */
    leave() {
      lab.visible = vale.visible = false
    },
    showLab(active: boolean) {
      lab.visible = active
      vale.visible = !active
    },
    /** After the camera has moved: draws the trees, ferns and pebbles it
     * looks at. `mirror`: the fjord is in view and reflects the trees. */
    look(camera: PerspectiveCamera, mirror: boolean) {
      if (!vale.visible) return
      const { x, z, trees } = spot, turned = view.turn(camera, mirror)
      woods.update(x, z, trees, view, turned)
      field.look(camera.position.x, camera.position.z)
      for (const field of small) field.update(x, z, view, turned)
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
      passer.value.set(x,z)
      field.update(x, z, settings.grass)
      spot = { x, z, trees: settings.trees }
      rocks.update(x, z)
      fauna.update(x, z)
      quay.update(time.value, windStrength.value)
      air.update(time.value, windStrength.value)
      cabin.update(time.value)
    },
  }
}
