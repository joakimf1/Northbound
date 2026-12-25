import { hiddenVales } from './hollows/index.ts'
import { below } from './hollows/layout.ts'
import { motion as travelMotion } from './character/traversal.ts'
import { wading } from './world/wading.ts'
import { barrowWatch } from './world/barrow-view.ts'
import { ravenbite } from './items/armoury.ts'
import { footprints } from './world/footprints.ts'
import { sprayBudget } from './world/watercourse.ts'

import { roadWork } from './ui/road-work.ts'
import { outposts } from './world/fjord-outposts.ts'
import { fairView } from './world/fair-view.ts'
import { fairCounter } from './npc/fair.ts'
import { fairOpen } from './npc/fair-time.ts'
import { styleVillage } from './character/village-style.ts'
import { animateFace } from './character/appearance.ts'
import { moveCloth } from './character/cloth-motion.ts'
import { eastLandingView, withEastDeck } from './seafaring/east-landing-view.ts'
import { fjordCrossing } from './seafaring/fjord-crossing.ts'
import { ferryView } from './seafaring/ferry-view.ts'
import { applyFinish, finishFor } from './items/finishes.ts'
import { propPose, residentProps } from './character/prop-pose.ts'
import { playerStrokes } from './character/player-strokes.ts'
import { heldProps } from './items/ravnhavn-set.ts'
import { appearanceEditor } from './ui/appearance.ts'
import { boardingMotion } from './seafaring/boarding-motion.ts'
import { boatControls } from './ui/boat-controls.ts'
import { grasp } from './character/grasp.ts'
import { rowingPose } from './character/rowing.ts'
import { fishingTrip } from './seafaring/fishing.ts'
import { sailingTrip } from './seafaring/sailing-trip.ts'
import { calmed, iceOn } from './seafaring/ice.ts'
import { holesIn, iceFishing } from './seafaring/ice-fishing.ts'
import { iceView } from './world/ice-view.ts'
import { sailingBoatView } from './seafaring/sailing-boat-view.ts'
import { skiffView } from './seafaring/skiff-view.ts'
import { fjordVisibility } from './world/fjord-visibility.ts'
import {
  barleyStage,
  barleyStatus,
} from './world/barley-state.ts'
import { holdingPanel } from './ui/holding.ts'
import { tradePanel } from './ui/trade.ts'
import { journalPanel } from './ui/journal.ts'
import { joinFeast } from './npc/feast.ts'
import { cycleEconomyLevel, economyLevel, levelNames } from './economy/difficulty.ts'
import { eastLandingHarbour } from './economy/traders.ts'
import { westreach } from './westreach/stay.ts'
import { ashore as beach } from './westreach/spots.ts'
import { chartKnown, goAshore, stayId } from './westreach/passage.ts'
import { westreachPage } from './ui/map/westreach.ts'
import { onImprove, skillNames } from './simulation/skills.ts'
import { requestNotes } from './economy/requests.ts'
import { topics } from './npc/topics.ts'
import { playTick } from './simulation/play-tick.ts'
import { roofFixed, timberLeft } from './world/holding-state.ts'
import { roadTraffic, roadMarks, type Feedback } from './world/road-traffic.ts'
import { localMap } from './ui/local-map.ts'
import { atlas } from './ui/map/atlas.ts'
import { fjordNotes, fjordSpots } from './ui/map/day-marks.ts'
import { hrafnfjord } from './ui/map/hrafnfjord.ts'
import { fieldController } from './character/field-controller.ts'
import { rainfall } from './world/seasons.ts'
import { wellFed } from './npc/market-job.ts'
import { dayControls } from './world/daylight.ts'
import { onCourse, weather, windStrength, windTime, wetness, snowOnGround } from './world/weather.ts'
import { applyDetail, quality } from './core/quality.ts'
import { createCompass, type Target } from './ui/compass.ts'
import { headingOf, readMarkers, writeMarkers, type Spot } from './ui/navigation.ts'
import { deliveryId } from './npc/market-job.ts'
import { ownHolding } from './world/holding-state.ts'
import { house } from './world/homestead-layout.ts'
import type { WorldDeltas } from './save/world-deltas.ts'
import { placesSound } from './world/places-sound.ts'
import { governor } from './core/device.ts'
import { contact, footsteps, footing } from './character/steps.ts'
import { outfit } from './character/outfit.ts'
import { lighting } from './core/lighting.ts'
import './ui/style.css'
// Kept out of the pure settings and screen modules, which tests import.
import './ui/ui-scale.css'
import './ui/hud.css'
import { MathUtils, WebGLRenderer, PCFShadowMap, type Object3D } from 'three'
import { createView } from './core/view.ts'
import { FixedClock } from './core/clock.ts'
import { createFjord } from './world/fjord.ts'
import { addPier } from './world/pier.ts'
import { regionHeight } from './world/region.ts'
import { FloatTest, type PhysicsWorld } from './world/physics.ts'
import { createStats } from './ui/stats.ts'

import RAPIER from '@dimforge/rapier3d-compat'
import { mantle } from './character/mantle.ts'
import { Animator } from './character/animation.ts'
import { Motor, residentRadius } from './character/motor.ts'
import { blocksCamera, coversTraveller } from './character/camera-clearance.ts'
import { nearestFirst } from './core/draw-order.ts'
import { snapToTexels } from './core/shadow-snap.ts'
import './core/shadow-filter.ts'
import { shadowRate } from './core/shadow-rate.ts'
import { reflection } from './core/reflection.ts'
import { longhouseView } from './world/hall.ts'
import { underRoof } from './world/firelight.ts'
import { lamplight } from './core/lamplight.ts'
import { archeryContest } from './combat/contest-session.ts'
import { loadArchery } from './combat/archery-view.ts'
import { Vector3 as V3 } from 'three'
import { keyboard } from './character/input.ts'
import { touchControls } from './ui/touch.ts'
import { loadRig } from './character/rig.ts'
import { loadMeshyTraveller } from './character/meshy.ts'
import { loadResidents, type Residents } from './character/residents.ts'
import { deck, lab, spawn } from './world/course.ts'
import { addVale } from './world/vale.ts'
import { followSkyline } from './world/mountains.ts'
import { farmAnimals } from './world/animals.ts'
import { farmyard } from './world/farmyard.ts'
import { addProps } from './world/props.ts'
import { exposure, travelWear } from './character/travel-wear.ts'
import { hutDistance } from './world/cove.ts'
import { onHallFloor } from './world/hall-layout.ts'
import { bladeWear } from './character/battle-wear.ts'
import { stainCloth } from './character/appearance.ts'
import { combatHealth } from './ui/combat-health.ts'
import { hunt } from './world/hunt.ts'
import { huntView } from './world/hunt-view.ts'
import { start as trailhead } from './world/cove.ts'
import { contactShadow, layFlat } from './world/training.ts'
import { labPanel } from './ui/lab.ts'
import { talk } from './ui/talk.ts'
import { Saver, manualSlot, newGame, resetGame } from './save/session.ts'
import { importSave } from './save/transfer.ts'
import { menus } from './ui/menu.ts'
import { gear } from './character/gear.ts'
import { boutScore } from './ui/bout-score.ts'
import { combatSounds } from './combat/sounds.ts'
import { dummyPlace, loadDummy } from './world/dummy.ts'
import { arms as armsOf, arrowItem, arrowsLeft, hasBow } from './combat/arms.ts'
import { Manoeuvres } from './combat/manoeuvres.ts'
import { manoeuvrePose } from './character/manoeuvre-pose.ts'
import { foes as foesOf } from './combat/foes.ts'
import { loadSparringPartner } from './character/sparring-partner.ts'
import { encounterHint } from './ui/encounter-hint.ts'
import { actions as keyActions, installKeymap, keyOf } from './ui/keymap.ts'
import { movedKeys } from './ui/keys.ts'
import { line } from './ui/hud.ts'
import { applyScale, loadSettings } from './ui/settings.ts'
import { settingsPage, type SettingsHost } from './ui/settings-panel.ts'
import { Earshot, blowCaptions, captionBar } from './ui/captions.ts'
import { soundscape } from './world/soundscape.ts'
import { music } from './music/music.ts'
import { dangerFrom, moodAt } from './music/scene.ts'
import { itemModel } from './items/item-models.ts'
import { loadItemAssets, loadWarGear } from './items/item-assets.ts'
import { packView } from './ui/pack-view.ts'
import './ui/fieldbook.css'
import './ui/inventory.css'
import { inventoryPanel } from './ui/inventory.ts'
import { groundFor, hashStart as startAt, isStart } from './boot/hash-starts.ts'
import { arrive, finishGuide, objective, skipGuide } from './npc/first-day.ts'
import { known } from './npc/whereabouts.ts'
import { chooseBackground } from './npc/backgrounds.ts'
import { questMarks } from './npc/quest-marks.ts'
import { elkAbroad, elkGround, elkQuest, ketil } from './npc/elk-hunt.ts'
import { stageOf } from './npc/quests.ts'
import { arrivalCard } from './ui/arrival.ts'
import { objectiveLine } from './ui/objective.ts'
import { nextTip, tipShown } from './npc/tips.ts'
import { tipBox } from './ui/tip-box.ts'
import { dateOf, SECONDS_PER_DAY as daySeconds } from './simulation/calendar.ts'
import { weatherAt } from './simulation/weather.ts'
import { residents as roster } from './world/roster.ts'
import { defenceOf, devEnabled } from './dev/tools.ts'
import { developerSection } from './ui/developer.ts'
import { captureGame, restoreGame, saveStore } from './boot/saving.ts'
import { Panels } from './ui/panels.ts'

// Accessibility settings, and the key layer in front of every other key
// listener (installed before the game builds anything).
const access: SettingsHost = {
  settings: loadSettings(),
  keymap: { capture() {}, cancel() {}, refresh() {} },
}
const layer = installKeymap(() => access.settings.keys)
/** The key an action's usual code is on now, for the keys drawn on screen. */
const tellKeys = () =>
  movedKeys((code) => {
    const action = keyActions.find((a) => a.code === code)
    return action ? keyOf(access.settings.keys, action) : code
  })
access.keymap = {
  ...layer,
  refresh() {
    layer.refresh()
    tellKeys()
  },
}
tellKeys()
applyScale(access.settings.scale)

async function start() {
  const canvas = document.querySelector('canvas')!
  const view = createView(canvas)
  // With the effects on, the world is drawn and smoothed off the canvas
  // (core/lighting.ts). Four samples a pixel there as well would be wasted.
  const renderer = new WebGLRenderer({ canvas, antialias: !view.enhanced })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.info.autoReset = false // Include the reflection pass.
  renderer.setOpaqueSort(nearestFirst)
  const stats = createStats(renderer)
  const places = placesSound()
  const watchdog = governor()
  const shadowsDue = shadowRate()
  touchControls(view, canvas)
  const camera = view.camera
  camera.layers.enable(1)
  const { scene, water, mirror, time, light, sun, backdrop } = createFjord()
  const cycle = dayControls()
  const changeWeather = weather(scene, light, cycle.clock, sun, water)
  const post = lighting(renderer, camera, sun)
  // The sky, the sea and the lights go wherever the traveller goes.
  const everywhere = new Set<Object3D>(scene.children.filter((thing) => thing !== backdrop))
  const marker = addPier(scene, regionHeight)
  const physics: PhysicsWorld = new FloatTest()
  const clock = new FixedClock()
  const preset = document.querySelector<HTMLSelectElement>('#quality')!
  let settings = quality(preset.value)
  function resize() {
    settings = quality(preset.value)
    applyDetail(settings)
    sprayBudget.value = settings.spray
    water.userData.hz = settings.hz
    if (light.shadow.mapSize.x !== settings.shadow) {
      light.shadow.map?.dispose()
      light.shadow.map = null
      light.shadow.mapSize.setScalar(settings.shadow)
    }
    water.material.uniforms.mirrorSampler!.value.renderTarget?.setSize(
      Math.round(512 * settings.mirror),
      Math.round(384 * settings.mirror),
    )
    renderer.setPixelRatio(Math.min(devicePixelRatio, settings.scale))
    renderer.setSize(innerWidth, innerHeight)
    post.resize(settings.ao)
    camera.aspect = innerWidth / Math.max(1, innerHeight)
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  preset.addEventListener('change', resize)
  const vale = addVale(scene, time, renderer)
  const frontier = outposts()
  scene.add(frontier.root)
  const fair = fairView(scene, vale.land.height)
  const canSeeFjord = fjordVisibility(vale.land)
  addProps(scene, vale.land.height)
  // The Meshy traveller is the default; #procedural keeps the original fixture.
  const [rig, meshy] = await Promise.all([
    loadRig('traveller'),
    location.hash === '#procedural'
      ? undefined
      : loadMeshyTraveller().catch((error) => {
          console.warn('Meshy traveller unavailable, using fixture', error)
          return undefined
        }),
    RAPIER.init(),
    loadItemAssets(),
  ])
  outfit(rig)
  const body = meshy?.root ?? rig.root
  // Everything a save holds: clock, belongings, standing, world changes.
  const game = newGame(meshy ? undefined : 'procedural', cycle.clock)
  const trip = fishingTrip(game, vale.land.height)
  const skiff = skiffView(scene)
  const sailing = sailingTrip(game, vale.land.height)
  const sailingBoat = sailingBoatView(scene)
  // K at the East Landing pier trades with the harbour there.
  const ferry = fjordCrossing(game, () => trading.open(eastLandingHarbour))
  const ferryBoat = ferryView(scene)
  const landingPier = eastLandingView(scene, vale.land.height)
  const aboard = () => sailing.aboard || trip.aboard || ferry.aboard
  let boardingType: 'ferry' | 'sailboat' | 'skiff' = 'skiff'
  const boarding = boardingMotion()
  const sit = rowingPose(body, rig, meshy?.model)
  // The modal panels register as they are made (src/ui/panels.ts).
  const panels = new Panels()
  const bag = game.bag
  const standing = game.standing
  const heldPose = meshy && propPose(body)
  const strokes = meshy && playerStrokes(meshy.root, meshy.model)
  let villageStyles: ReturnType<typeof styleVillage> | undefined
  let expressionTime = 0
  let villageGear: ReturnType<typeof residentProps> | undefined
  const worn = meshy ? gear(meshy.model, meshy.rigId, itemModel, true) : undefined
  const edgeWear = bladeWear()
  let wearing = game.deltas
  function syncGear() {
    edgeWear.clear()
    worn?.sync(bag.equipment)
    appearance?.cloak(!!bag.equipment.at('cloak/0'))
    underRoof(body)
    for (const { stack } of bag.equipment.entries()) {
      const finish = finishFor(stack.item, stack.variant)
      if (!finish) continue
      const model = meshy?.model.getObjectByName('gear:' + stack.item)
      if (model) applyFinish(model, finish)
    }
  }
  // The seax, the bow and what the blade can hit (src/combat/arms.ts).
  const hunting = hunt(game, vale.land.height, vale.land)
  const drawHunt = huntView(scene, hunting.herd, vale.land.height)
  const arms = armsOf({
    hunting,
    game,
    scene,
    camera,
    view,
    meshy,
    worn,
    play: (kind, strength) => playCombat(kind, strength),
    say: (text) => menu.say(text),
    redrawBag: () => belongings.refresh(),
    motor: () => motor,
    archery: () => archery,
    contest: () => contest,
    wound: force => {
      edgeWear.stain(worn?.node('mainHand'), force)
      if (meshy) stainCloth(meshy.model, .24 * force)
    },
    roadArrow: (id) => traffic.arrow(id),
  })
  const { blade, strike, guard, bow, impact } = arms
  const score = boutScore('Brand', 3)
  const captions = captionBar(() => access.settings.captions)
  const earshot = new Earshot()
  const sound = combatSounds()
  const playCombat: typeof sound = (kind, strength) => {
    sound(kind, strength)
    captions.say(blowCaptions[kind] ?? '')
  }
  const appearance = meshy && appearanceEditor(meshy.model, () => { worn?.refit(); underRoof(body) })
  const outside = new Motor(withEastDeck(vale.land)),
    training = new Motor()
  const moves = new Manoeuvres()
  const poseMove = meshy && manoeuvrePose(body, meshy.model, (x,z) => motor.floor(x,motor.current.y,z))
  const { field, eat, gesture, beginHunt } = fieldController(game, () => motor, hunting,
    () => motor !== training && !aboard() && !boarding.active && panel.preview === 'Live' &&
      !moves.active && !panels.anyOpen('belongings') && !strike.committed && !bow.aiming,
    () => { input.clear(); arms.stow() }, refreshBelongings, text => menu.say(text), vale.land.height)
  window.addEventListener('keydown', e => { if (!panels.anyOpen()) gesture(e) })
  // Fishing through the winter ice: N cuts a hole, F fishes in it.
  const angling = iceFishing(game, field, {
    bed: vale.land.height,
    walker: () => outside.current,
    ready() { input.clear(); arms.stow() },
    say: text => menu.say(text),
    refresh: () => refreshBelongings(),
  })
  const winterIce = iceView(scene)
  const belongings = inventoryPanel(bag, {
    view: meshy && packView(body),
    appearance: appearance?.open,
    wardrobe: appearance,
    changed: () => {
      arms.bagChanged()
      syncGear()
    },
    canOpen: () => !panels.anyOpen('belongings'),
    use: eat,
    go: (code) => dispatchEvent(new KeyboardEvent('keydown', { code })),
  })
  panels.register('belongings', () => belongings.active)
  scene.add(body)
  const mirrored = reflection(body)
  underRoof(body)
  const shadow = contactShadow(scene)
  rig.root.traverse((node) => {
    node.castShadow = true
    node.receiveShadow = true
  })
  // The straw dummy on the course: solid, and a target for the blade.
  training.setResidents([{ id: 'dummy', ...dummyPlace, stature: 1.75 }])
  // The archery range and the bow's models load in the background too.
  let archery: Awaited<ReturnType<typeof loadArchery>> | undefined
  loadArchery(scene, vale.land.height, () => {
    const n = archery?.collect() ?? 0
    if (!n) return
    bag.inventory.add({ item: arrowItem, count: n })
    belongings.refresh()
    menu.say(`${n} arrow${n === 1 ? '' : 's'} back`)
  })
    .then((loaded) => (archery = loaded))
    .catch((error) => console.warn('Archery unavailable', error))
  const hallView = longhouseView(scene, windTime)
  // Sheep and hens at the smallholding and ravens on the roofs.
  const animals = farmAnimals(scene, vale.land.height)
  const farm = farmyard(scene, game, vale.land.height, solids => outside.setFarm(solids))
  const listenDir = new V3()
  let dummy: Awaited<ReturnType<typeof loadDummy>> | undefined
  loadDummy(scene)
    .then((loaded) => {
      dummy = loaded
      loaded.root.visible = motor === training
      arms.addDummy(loaded, () => motor === training)
    })
    .catch((error) => console.warn('Training dummy unavailable', error))
  let motor = outside
  motor.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
  // Ravnhavn's residents load in the background; the game never waits for them.
  let residents: Residents | undefined
  let markClock = 1
  let talking: ReturnType<typeof talk> | undefined
  panels.register('talking', () => !!talking?.active)
  // Ketil's challenge at the archery range.
  const contestBoard = line('contest', 'top')
  const contest = archeryContest({
    game,
    village: () => residents?.village,
    stick: (share, angle) => archery?.stick(share, angle),
    say: (text) => menu.say(text),
    hasBow: () => hasBow(bag),
    arrows: () => arrowsLeft(bag),
    hour: () => (cycle.clock.state.seconds % 86400) / 3600,
    twang: () => playCombat('swing', 0.3),
    display: contestBoard.show,
  })
  if (location.hash !== '#procedural')
    loadResidents(scene, vale.land.height)
      .then((loaded) => {
        residents = loaded
        villageStyles = styleVillage(loaded.group)
        villageGear = residentProps(loaded.group)
        underRoof(loaded.group)
        loaded.village.syncSchedule(cycle.clock.state.seconds, true)
        const chat = topics(game, contest)
        talking = talk(loaded.village, standing, chat.respond, chat.prompt, chat.offers, chat.hail)
        loaded.setVisible(motor === outside)
      })
      .catch((error) => console.warn('Residents unavailable', error))
  // Brand in the yard and, some nights, the outlaw on the holding lane
  // (src/combat/foes.ts), with the line naming the outlaw's terms.
  const terms = encounterHint()
  // Developer settings (src/dev/tools.ts): never wounded, and a faster stride.
  let immortal = false
  let pace = 1
  const defence = () => defenceOf(guard, immortal)
  const foes = foesOf({
    moves,
    edge: (base, tip) => !moves.active && !!worn?.bladeSegment('mainHand', base, tip),
    load:
      location.hash === '#procedural'
        ? undefined
        : (home, name) => loadSparringPartner(scene, vale.land.height, home, name),
    game,
    strike,
    guard,
    impact,
    targets: arms.targets,
    play: playCombat,
    score,
    terms,
    flinch: (zone, hostile) => {
      if (hostile && meshy) stainCloth(meshy.model, .58)
      motor.injure(zone ?? 'body')
      field.stop()
      moves.interrupt()
      meshy?.flinch(zone)
    },
    say: (text) => menu.say(text),
    refreshBelongings,
    outside: () => motor === outside,
    blocked: () => panels.anyOpen(),
    wake: () => reset('trail', true),
    spared: () => immortal,
  })
  /** Residents, Brand, road traffic and an outlaw who has stepped out are solid; the fixed tick moves their colliders. */
  const solidBodies = () => {
    const foe = foes.bodies()
    return [...(residents?.bodies() ?? []), ...foe.brand, ...watch.bodies(), ...traffic.bodies(), ...frontier.life.bodies(), ...fair.folk.bodies(), ...west.bodies(), ...farm.bodies, ...foe.outlaw]
  }
  // Test starts by URL hash (src/boot/hash-starts.ts); New Game keeps them.
  const startFrom = (hash: string) =>
    startAt(hash, {
      game,
      place: (at, y, yaw) => { moves.clear(); field.stop(); motor.reset(at, y, yaw) },
      aim: (yaw, pitch) => view.aim(yaw, pitch),
      height: vale.land.height,
    })
  const hashStart = () => startFrom(location.hash)
  hashStart()
  const playStep = footsteps()
  const wakes=wading()
  scene.add(wakes.root)
  const tracks = footprints(time)
  scene.add(tracks.mesh)
  let airborne = false
  let descent = 0
  const animation = new Animator()
  const cloth = mantle(rig)
  // The far country (src/westreach/): sailed to from the beach by the pier.
  const west = westreach({
    scene, renderer, camera, time, water, game,
    species: vale.species,
    lamps: () => lamps,
    travels: (thing) => everywhere.has(thing) || thing === body || thing === shadow ||
      ['blade-trail', 'straw-puff', 'hunting-bow', 'arrow'].includes(thing.name),
    clearInput: () => input.clear(),
    land(there) {
      settle()
      motor = there ?? outside
      // Rowed ashore, looking up at the village.
      if (!there) outside.reset(beach, regionHeight(beach.x, beach.z), Math.PI)
      residents?.setVisible(!there)
      foes.show(!there)
      archery?.setVisible(!there)
      archery?.leaveLoose()
      view.aim(motor.current.yaw, there ? .04 : .1)
      if (!there) residents?.village.syncSchedule(cycle.clock.state.seconds, true)
      following = undefined
    },
  })
  /** Puts the traveller's hands and feet at rest. */
  function settle() {
    moves.clear()
    field.reset()
    arms.settle()
    airborne = false
    if (meshy) meshy.reset()
    else animation.reset()
    view.reset()
    input.clear()
  }
  function reset(place: 'course' | 'pier' | 'trail', preserveBerth = false) {
    west.leave()
    trip.reset()
    if (!preserveBerth) sailing.reset()
    ferry.reset()
    sailingBoat.reset()
    boarding.reset()
    skiff.reset()
    const course = place === 'course'
    vale.showLab(course)
    document.querySelector('#lab')!.textContent = course
      ? 'Trail (H)'
      : 'Course (T)'
    motor = course ? training : outside
    residents?.setVisible(!course)
    if (dummy) dummy.root.visible = course
    foes.show(!course)
    hallView.root.visible = !course
    archery?.setVisible(!course)
    if (place === 'trail')
      motor.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
    else motor.reset(course ? lab : spawn)
    settle()
    panel.live()
  }
  function travel(place: 'course' | 'pier' | 'trail') {
    if (aboard() || boarding.active) {
      menu.say('Tie up at the pier first.')
      return
    }
    if (west.motor) return menu.say('That is a sea away. Hjalti at the jetty sails for home.')
    reset(place, true)
  }
  const input = keyboard(travel)
  // The first day (src/npc/first-day.ts): the arrival card of a plain new
  // game and the goal under the compass.
  const arrival = arrivalCard(input.clear)
  const goalLine = objectiveLine()
  // Where people are (src/npc/whereabouts.ts): live on the map, and the one
  // the player chose to follow points the compass until they reach them.
  let following: string | undefined
  const whereNow = (id: string) => {
    if (id.startsWith('westreach:')) return west.people().find((p) => p.id === id)
    const agent = residents?.village.agents.find((a) => a.id === id)
    const at = agent?.current ?? roster.find((r) => r.id === id)?.stops[0]
    return at && { x: at.x, z: at.z, indoors: agent?.hidden ?? false }
  }
  /** Where the first day's step points, live for a resident. */
  const goalSpot = () => {
    const t = objective(game)?.target
    if (!t || !('resident' in t)) return t
    const at = whereNow(t.resident)
    return at && { x: at.x, z: at.z, label: roster.find((r) => r.id === t.resident)?.name ?? 'Objective' }
  }
  // First-time tips (src/npc/tips.ts), checked once a second of play.
  const tip = tipBox()
  let tipChecked = 0
  let tipAt = -Infinity
  // Developer tools (src/dev/tools.ts): Esc → Settings → Developer, and O
  // to fly, in a dev build or with ?dev in the address.
  const developer = devEnabled(import.meta.env.DEV, location.search, location.hostname)
  let flight = false
  const setFlying = (on: boolean) => {
    flight = on
    outside.setFlying(on)
    training.setFlying(on)
    west.motor?.setFlying(on)
    input.flying = on
    airborne = false
  }
  const panel = labPanel(
    () => travel(motor === training ? 'trail' : 'course'),
    input.clear,
  )
  // Saving (src/boot/saving.ts): IndexedDB where available, autosave every
  // minute of play and when the page is hidden, a manual slot in the pause menu.
  const boats = { trip, sailing, ferry }
  const saver = new Saver(saveStore(), (slot, label) => {
    west.save()
    // A stroke or a draw in progress saves as drawn.
    return captureGame(game, boats, outside.current, blade.state === 'drawn' || blade.state === 'drawing', slot, label)
  })
  function refreshBelongings() {
    arms.rearm()
    syncGear()
    belongings.refresh()
  }
  // The start does not wait for helmets, shields and guards; stand-ins are worn until they come.
  void loadWarGear().then(() => {
    syncGear()
    belongings.refresh()
  })
  const menu = menus(
    {
      appearance: appearance?.open,
      newGame() {
        setFlying(false)
        resetGame(game)
        contest.reset()
        tip.hide()
        work.begin()
        following = undefined
        // A plain start (no test or review hash) comes ashore at the pier with Ragnar's letter.
        const plain = !isStart(location.hash)
        reset(plain ? 'pier' : 'trail')
        residents?.village.syncSchedule(cycle.clock.state.seconds, true)
        hashStart()
        west.resume()
        refreshBelongings()
        if (plain) {
          // Off the boat, looking up at the village.
          startFrom('#view-pier')
          arrive(game)
          refreshBelongings()
          arrival.open((guided, background) => {
            chooseBackground(game, background)
            if (!guided) skipGuide(game)
            refreshBelongings()
          })
        }
      },
      async continueGame(file) {
        setFlying(false)
        tip.hide()
        work.begin()
        following = undefined
        try {
          const at = restoreGame(game, file, {
            ...boats,
            sailingBoat,
            skiff,
            fresh() {
              contest.reset()
              refreshBelongings()
              reset('trail')
            },
            canDraw: () =>
              !!worn?.canSheathe('mainHand') || heldProps.has(bag.equipment.mainHand()?.id ?? ''),
            draw: () => blade.setDrawn(),
          })
          if (at) outside.reset({ x: at.x, z: at.z }, at.y, at.facing)
          west.resume()
          residents?.village.syncSchedule(cycle.clock.state.seconds, true)
          return true
        } catch (error) {
          console.warn('Cannot load save', error)
          return false
        }
      },
      save: () => saver.manual(),
      async toMain() {
        await saver.autosave()
      },
      latest: () => saver.latest(),
      notice: () => saver.notice,
      exportSave: () => saver.exported(),
      readSave: (text) => importSave(text, manualSlot),
      settings: (panel, back, paused) =>
        settingsPage(panel, access, back, developer && paused ? () => developerSection({
          game,
          flying: () => flight,
          setFlying,
          pace: () => pace,
          setPace: (n) => (pace = n),
          immortal: () => immortal,
          setImmortal: (on) => (immortal = on),
          refresh() {
            refreshBelongings()
            residents?.village.syncSchedule(cycle.clock.state.seconds, true)
          },
          travel(to) {
            if (aboard() || boarding.active) return 'Tie up at the pier before travelling.'
            if (motor !== outside) reset('trail', true)
            game.deltas.revert(stayId)
            field.stop()
            moves.clear()
            outside.reset(to, groundFor(to, vale.land.height), to.yaw)
            view.aim(to.yaw, to.pitch)
            input.clear()
            airborne = false
            menu.close()
            return undefined
          },
          meetRaiders: (band) => traffic.meet(band),
          overseas() {
            if (aboard() || boarding.active) return 'Tie up at the pier before travelling.'
            if (west.motor) return 'You are there already.'
            if (motor !== outside) reset('trail', true)
            goAshore(game)
            menu.close()
            west.resume()
            return undefined
          },
        }) : undefined),
      view: () => panel.open(),
      economy: {
        label: () => levelNames[economyLevel(game)],
        cycle: () => levelNames[cycleEconomyLevel(game)],
      },
    },
    { canPause: () => !panels.anyOpen('menu') },
  )
  panels.register('menu', () => menu.active)
  panels.register('arrival', () => arrival.active)
  if (developer)
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyO' || e.repeat || panels.anyOpen() || aboard() || boarding.active) return
      setFlying(!flight)
      menu.say(flight ? '[Space] Up  [C] Down  [O] Land' : '')
    })
  const holding = holdingPanel(game, input.clear, refreshBelongings)
  panels.register('holding', () => holding.active)
  // A trader's "trade" topic leaves the conversation for the trade panel.
  const trading = tradePanel(game, input.clear, refreshBelongings)
  panels.register('trading', () => trading.active)
  onImprove((skill, title) =>
    menu.say(`${skillNames[skill]} · ${title}`),
  )
  const notebook = journalPanel(game, () => !panels.anyOpen('notebook'), input.clear)
  panels.register('notebook', () => notebook.active)
  window.addEventListener('northbound:trade', (event) => {
    const speaker = (event as CustomEvent<{ speaker: string }>).detail.speaker
    queueMicrotask(() => {
      talking?.close()
      trading.open(speaker)
    })
  })
  // Markers the player sets on the map are kept with the game's other
  // changes to the world, so a save carries them.
  const markersId = () => (west.motor ? 'westreach' : 'ravnhavn') + ':map/markers'
  let kept: { from: WorldDeltas; id: string; list: Spot[] } | undefined
  const markers = {
    get(): Spot[] {
      const id = markersId()
      if (kept?.from !== game.deltas || kept.id !== id)
        kept = { from: game.deltas, id, list: readMarkers(game.deltas.get(id)) }
      return kept.list
    },
    set(list: Spot[]) {
      const id = markersId()
      if (list.length) game.deltas.set(id, writeMarkers(list))
      else game.deltas.revert(id)
      kept = { from: game.deltas, id, list }
    },
  }
  const map = localMap({
    chart: atlas({
      hrafnfjord: {
        country: () => hrafnfjord(vale.land),
        home: { name: 'Ravnhavn', area: { x0: -34, z0: -16, x1: 44, z1: 66 } },
        lived: { x0: -140, z0: -260, x1: 1340, z1: 1240 },
      },
      westreach: westreachPage,
    }),
    where: () => (west.motor ? 'westreach' : 'hrafnfjord'),
    charted: () => ['hrafnfjord', ...(chartKnown(game) ? ['westreach' as const] : [])],
    canOpen: () => !panels.anyOpen('map') && motor !== training,
    clearInput: input.clear,
    markers,
    spots: () => (west.motor ? { errands: west.targets().filter((t) => t.kind === 'quest'), own: [] } : fjordSpots(standing)),
    notes: () => (west.motor ? [] : [...fjordNotes(standing, barleyStatus(game)), ...requestNotes(game)]),
    traffic: () => (west.motor ? [] : roadMarks(game)),
    people: {
      list: () => west.motor ? west.people() :
        known(game).flatMap((p) => {
          const at = whereNow(p.id)
          return at ? [{ id: p.id, name: p.name, met: p.met, ...at }] : []
        }),
      goal: () => (west.motor ? undefined : goalSpot()),
      following: () => following,
      follow: (id) => (following = id),
    },
  })
  panels.register('map', () => map.active)
  panels.register('voyage', () => west.voyaging)
  if (panels.missing().length) console.error('Panels never registered:', panels.missing().join(', '))
  const compass = createCompass()
  const boatInteraction = boatControls(
    [trip, sailing, ferry, {
      // The open holes in the ice use the same key and the same line of help.
      landing: { x: 0, z: 0 },
      aboard: false,
      sample: () => ({ x: 0, z: 0, yaw: 0 }),
      canApproach: (pose) => angling.prompt(pose) !== undefined,
      interact: (pose) => angling.use(pose),
      prompt: (pose) => angling.prompt(pose) ?? '',
    }],
    () => outside.current,
    () => motor === outside && !boarding.active && panel.preview === 'Live' && !panels.anyOpen(),
    (boat, previous) => {
      boardingType = boat === ferry ? 'ferry' : boat === sailing ? 'sailboat' : 'skiff'
      input.clear()
      arms.stow()
      airborne = false
      if (!boat.aboard) outside.reset(boat.landing, boat.landing.y ?? deck)
      boarding.start(outside.current, previous, boat.aboard)
    },
    menu.say,
  )
  const combatFeedback:Feedback = (sound,from)=>{
    if (sound==='parry') guard.parried()
    playCombat(sound==='hurt'?'hit':sound==='parry'||sound==='opened'?'block':sound)
    if(sound!=='swing')impact.hit(sound==='hit'?strike.force:sound==='opened'?.6:.35)
    if(sound==='opened'){
      guard.broken()
      if (strike.playing && !strike.committed) strike.reset()
      field.stop()
      if (from && !immortal) moves.driveBack(from,outside.current)
      meshy?.flinch()
    }
    if(sound==='hurt') {
      if (meshy) stainCloth(meshy.model, .58)
      motor.injure('body')
      field.stop()
      moves.interrupt()
      meshy?.flinch()
    }
  }
  const armedInHills=()=>blade.state==='drawn'||blade.state==='drawing'||bow.state!=='away'
  const vales = hiddenVales(scene,game,vale.land.height,(to,yaw)=>{
    input.clear()
    moves.clear()
    field.stop()
    outside.reset({x:to.x,z:to.z},to.y,yaw)
    view.aim(yaw,.16)
    airborne=false
  },{say:menu.say,feedback:combatFeedback,mighty:()=>strike.mighty})
  arms.targets.push(vales.target)
  const watch = barrowWatch(scene, game, strike, vale.land.height, menu.say, combatFeedback)
  arms.targets.push(watch.target)
  const work = roadWork(game, () => motor!==training && !aboard() && !boarding.active &&
    panel.preview==='Live' && !panels.anyOpen() && !strike.committed && !bow.aiming && !field.busy && !moves.active,
    () => motor.current, destination => {
      input.clear()
      outside.reset(destination,destination.y,Math.PI)
      view.aim(Math.PI,.15)
      residents?.village.syncSchedule(cycle.clock.state.seconds,true)
      airborne=false
    }, menu.say, trading.open, refreshBelongings, {
      dress: at=>vales.interact(outside.current,true,armedInHills()) ?? watch.stone.claim(at) ?? angling.cut(outside.current) ?? beginHunt(at),
      hint: at=>vales.interact(outside.current,false,armedInHills()) || watch.stone.hint(at) || hunting.hint(at),
    }, (at, greet) => west.motor ? west.neighbour(at, greet)
      : talking?.near ? undefined : west.neighbour(at, greet) ?? fair.folk.neighbour(at, greet) ?? frontier.life.neighbour(at, greet),
    at => west.job(at) ?? fairCounter(cycle.clock.state.seconds, at), () => (west.motor ? west : undefined))
  const traffic=roadTraffic(scene,game,()=>motor===outside && !aboard() && !boarding.active &&
    panel.preview==='Live' && !panels.anyOpen(),()=>outside.current,trading.open,
    // No word of the roads crosses the sea.
    text=>{ if(!west.motor)menu.say(text) },()=>belongings.refresh(),combatFeedback,strike)
  arms.targets.push(...traffic.targets)
  for (const q of hunting.herd.filter(q => q.site.danger)) {
    arms.targets.push({
      id: q.site.id, bleeds: true,
      health:()=>({name:q.site.name,hp:q.health,max:q.site.health,player:hunting.remaining(),
        warning:q.windup>0,engaged:q.chasing||q.recoil>0}),
      head: {
        get x(){return q.x+Math.cos(q.yaw)*q.site.chest*.87},
        get z(){return q.z+Math.sin(q.yaw)*q.site.chest*.87},
        get y0(){return q.y+q.site.chest},
        get y1(){return q.y+q.site.chest+.24},
        radius:q.site.kind==='bear'?.31:.24,
      },
      active: () => motor === outside && q.state === 'live',
      capsule: {
        get x() { return q.x },
        get z() { return q.z },
        get y0() { return q.y + .36 },
        get y1() { return q.y + q.site.chest + .15 },
        radius: q.site.kind === 'bear' ? .47 : .34,
      },
      struck: () => {
        const result = hunting.hit(q.site.id, 'blade')
        if (result !== undefined) {
          playCombat('hit', .8)
          impact.hit(strike.force)
          if (q.state === 'down') menu.say(result)
        }
      },
    })
  }
  const health = combatHealth(camera,arms.targets)
  const orchestra = music((line) => captions.say(line))
  const autosaveNow = () => {
    if (!menu.active) void saver.autosave()
  }
  addEventListener('pagehide', autosaveNow)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) autosaveNow()
  })
  let last = performance.now()
  document.addEventListener('visibilitychange', () => {
    last = performance.now()
  })
  const lamps = lamplight(scene)
  renderer.setAnimationLoop((now) => {
    if (document.hidden) return
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    const preview = panel.preview
    west.advance(Math.min(dt, 0.1))
    const alpha = clock.advance(dt, (step) => {
      if(!trading.active)cycle.clock.step(step)
      physics.step(step)
      // In a conversation the player stands still.
      const held = panels.anyOpen()
      if (held) input.clear()
      else playTick(game, step, { tick: (s) => saver.tick(s), say: menu.say, refresh: refreshBelongings, away: !!west.motor })
      const command = input.read(aboard() ? 0 : view.heading)
      // A stroke, a drawn bow or a guard decides where the traveller faces.
      if(strike.committed || guard.held || bow.aiming) command.stance='stand'
      arms.steer(command, motor.current)
      let request = input.takeMove()
      // With a fight on, Space springs aside (with Shift: a roll) instead of up.
      if (command.jump && !request && !held && motor === outside && arms.engaged(motor.current)) {
        request = command.pace === 'sprint' ? 'roll' : 'step'
        command.jump = false
      }
      if (preview !== 'Live' || boarding.active || aboard() || motor === training || motor.flying) {
        field.stop()
        moves.clear()
      } else if (!held) {
        // A clash releases the weapon before the original stroke clip ends.
        const evasive = request === 'step' || request === 'roll'
        const recovered = !strike.playing || strike.release >= 1 || (evasive && !strike.committed)
        if (request && !field.busy && recovered && !strike.queued && bow.state === 'away' &&
            (blade.state === 'drawn' || blade.state === 'sheathed')) {
          const message = moves.begin(request, motor.current, command, motor === outside ? foes.nearest(motor.current) : undefined)
          if (message) menu.say(message)
          if (moves.active) {
            if (strike.playing) strike.reset()
            field.stop()
            guard.reset()
          }
        }
        const idle = !moves.active && blade.state === 'sheathed' && bow.state === 'away' && !input.guarding &&
          !strike.playing && motor.current.speed < .1 && motor.current.grounded &&
          !command.x && !command.z && !command.jump && command.stance === 'stand'
        if (!idle && field.ambient) field.stop()
        field.weather(step, idle, snowOnGround.value, rainfall.value)
        field.step(step, motor.current, command)
        angling.step(step)
        moves.step(step, motor.current, command, foes.resolve)
      }
      outside.setIce(iceOn(cycle.clock.state.seconds) === 'firm', holesIn(game))
      const before = { x: outside.current.x, z: outside.current.z }
      if (preview !== 'Live') input.clear()
      else if (boarding.active || aboard()) {
        if (!held && !boarding.active) {
          if (sailing.aboard) sailing.step(step, -command.z, command.x, windStrength.value)
          else if (trip.aboard) trip.step(step, -command.z, command.x)
        }
      } else if (
        motor.step(step, {
          ...command,
          speedScale: (motor !== training && wellFed(game) ? 1.08 : 1) * pace,
        })
      ) {
        // Fell off the world and was put back: stand, without the fall's pose.
        if (motor === outside && iceOn(cycle.clock.state.seconds) !== 'none' && calmed(before.x, before.z) > .5)
          menu.say('The ice gave way. Ottar hauled you out.')
        if (west.motor) menu.say('The water was stronger than you. Finn pulled you out by the collar, back at the jetty.')
        input.clear()
        airborne = false
        if (meshy) meshy.reset()
        else animation.reset()
        view.reset()
      }
      if (motor !== training) west.step(step, motor.current, cycle.clock.state.seconds)
      if (motor === outside) {
        frontier.life.step(step, motor.current, cycle.clock.state.seconds)
        fair.step(step, motor.current, cycle.clock.state.seconds, residents?.village.about() ?? [])
        outside.setFair(fair.up)
        residents?.step(
          step,
          ferry.aboard ? ferry.sample(1) :
            sailing.aboard ? sailing.sample(1) : trip.aboard ? trip.sample(1) : motor.current,
          cycle.clock.state.seconds,
          fair.folk.about(),
        )
        if (!held && preview === 'Live' && !aboard() && !boarding.active) {
          const stance = defence()
          const event = hunting.step(step, motor.current, stance === 'up' ? 'guard' : stance)
          if (event === 'block' || event === 'miss') playCombat(event === 'block' ? 'block' : 'swing', .7)
          if (event === 'hurt' || event === 'defeat') {
            playCombat('hit', .85)
            impact.hit(.6)
            motor.injure('legs')
            field.stop()
            moves.interrupt()
            if (meshy) stainCloth(meshy.model, .43)
            meshy?.flinch('legs')
          }
          if (event === 'defeat') {
            arms.stow()
            input.clear()
            game.clock.skip(1800)
            outside.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
            view.reset()
            menu.say('Hunters brought you back to Ravnhavn.')
          }
        }
        outside.setResidents([...solidBodies(), ...vales.bodies, ...hunting.bodies(outside.current)])
      }
    })
    marker.position.y = physics.sampleHeight(marker.name, alpha)
    water.material.uniforms.time!.value += Math.min(dt, 0.1)
    const ashore = motor.sample(preview === 'Live' ? alpha : 1)
    const frame = Math.min(dt, 0.1)
    time.value += frame
    if (wearing !== game.deltas) {
      wearing = game.deltas
      edgeWear.clear()
      if (meshy) {
        stainCloth(meshy.model, -1)
        travelWear(meshy.model).set(0,0,0,0)
      }
    }
    edgeWear.step(frame, rainfall.value)
    if (meshy) stainCloth(meshy.model, -frame * (.003 + .04 * rainfall.value))
    if (!menu.active) boarding.advance(frame)
    const atFerry = ferry.aboard || (boarding.active && boardingType === 'ferry')
    const atSailboat = sailing.aboard || (boarding.active && boardingType === 'sailboat')
    const hands = boarding.hands(aboard())
    skiff.update(
      trip,
      alpha,
      time.value,
      windStrength.value,
      motor === outside,
      frame,
      atSailboat || atFerry ? undefined : boarding,
      atSailboat || atFerry ? 0 : hands,
    )
    const sailingPose = sailing.sample(alpha)
    sailingBoat.update(
      atSailboat ? boarding.moor(sailingPose) : sailingPose,
      sailing,
      time.value,
      windStrength.value,
      motor === outside,
      frame,
      atSailboat ? hands : 0,
      !atSailboat,
    )
    const outsideVisible = motor === outside, abroad = !!west.motor
    landingPier.visible = outsideVisible
    ferryBoat.update(ferry.sample(alpha), time.value, windStrength.value, outsideVisible, frame)
    const boatView = atSailboat ? sailingBoat : skiff
    const { pose, seat } = boarding.pose(ashore, atFerry ? ferryBoat.rider : boatView.rider, aboard())
    const onBoat = aboard() || boarding.active
    const boatPrompt = boatInteraction.update(ashore)
    map.update(pose)
    west.update(frame, alpha, pose, windStrength.value, settings)
    frontier.root.visible=outsideVisible
    if (outsideVisible) {
      frontier.update(pose.x, pose.z, frame)
      frontier.life.update(alpha, pose, frame)
    }
    fair.update(alpha, pose, frame, camera, outsideVisible)
    wakes.root.visible=outsideVisible
    wakes.update(frame)
    drawHunt(pose, outsideVisible)
    watch.update(panels.anyOpen()?0:frame,pose,outsideVisible && !onBoat && preview==='Live',
      defence(),immortal ? undefined : pose.yaw+guard.angle)
    vales.update(pose,outsideVisible,panels.anyOpen()||preview!=='Live'?0:frame,time.value,{
      armed:armedInHills(),speed:pose.speed,guard:defence(),guardYaw:immortal?undefined:pose.yaw+guard.angle,
      evading:moves.active?.kind==='step'||moves.active?.kind==='roll'
    })
    work.update(pose,outsideVisible || abroad,game.playSeconds)
    if(!menu.active)traffic.update(trading.active?0:frame,{x:pose.x,z:pose.z,yaw:pose.yaw,swings:strike.committed,
      mighty:strike.committed && strike.mighty},outsideVisible && !onBoat,defence(),immortal ? undefined : pose.yaw+guard.angle)
    {
      camera.getWorldDirection(listenDir)
      const targets: Target[] = markers
        .get()
        .map((m, i) => ({ ...m, kind: 'marker' as const, label: 'Marker ' + (i + 1) }))
      if (abroad) targets.push(...west.targets())
      if (!abroad && standing.quest(deliveryId) === 'active')
        targets.push({ x: 3.6, z: 14, kind: 'quest', label: 'Delivery' })
      if (!abroad && standing.has(ownHolding))
        targets.push({ x: house.x, z: house.z, kind: 'home', label: 'Home' })
      const goal = abroad ? undefined : objective(game)
      const told = goal && access.settings.objectives && !panels.anyOpen() && motor === outside
      const goalAt = goal && goalSpot()
      // The goal line names it and tells how far; the compass shows the way.
      if (goalAt) targets.push({ x: goalAt.x, z: goalAt.z, kind: 'quest', label: told ? '' : goalAt.label })
      // Ketil's elk: the bull's ground while he is abroad, then Ketil.
      if (!abroad && elkAbroad(game)) targets.push({ ...elkGround, kind: 'quest', label: 'Elk' })
      else if (!abroad && stageOf(game, elkQuest) === 'tracking') {
        const at = whereNow(ketil)
        if (at) targets.push({ x: at.x, z: at.z, kind: 'quest', label: 'Ketil' })
      }
      if (following) {
        const at = whereNow(following)
        const name = (abroad ? west.people() : roster).find((r) => r.id === following)?.name ?? 'them'
        if (!at) following = undefined
        else if (Math.hypot(at.x - pose.x, at.z - pose.z) < 3) {
          following = undefined
        } else targets.push({ x: at.x, z: at.z, kind: 'marker', label: name })
      }
      if (finishGuide(game)) {
        menu.say('Ravnhavn is your home now  [L] Ideas')
      }
      if (game.playSeconds - tipChecked >= 1 || game.playSeconds < tipChecked) {
        tipChecked = game.playSeconds
        if (game.playSeconds < tipAt) tipAt = -Infinity
        const seconds = cycle.clock.state.seconds
        const sky = weatherAt(seconds)
        const shown =
          access.settings.tips && motor === outside && panel.preview === 'Live' && !panels.anyOpen()
            ? nextTip(game, {
                hour: (seconds % daySeconds) / 3600,
                season: dateOf(seconds).season,
                ice: iceOn(seconds) === 'firm',
                wet: sky.wet,
                gale: sky.gale,
                aboard: aboard(),
                bagFull: bag.inventory.freeSlots() === 0,
                freshCod: bag.inventory.count('northbound:fresh-cod'),
                silver: bag.inventory.count('northbound:silver-penny'),
                holding: standing.has(ownHolding),
                drawn: blade.state === 'drawn',
                aiming: bow.aiming,
                hunted: hunting.herd.some((q) => q.chasing),
                facing: traffic.facing,
                played: game.playSeconds,
              }, game.playSeconds - tipAt)
            : undefined
        if (shown) {
          tipAt = game.playSeconds
          tip.show(shown.text, tipShown)
        }
      }
      goalLine.show(told ? goal.short : undefined, goalAt && Math.hypot(goalAt.x - pose.x, goalAt.z - pose.z))
      compass.update(
        headingOf(Math.atan2(-listenDir.x, -listenDir.z)),
        pose,
        targets,
        motor !== training && !menu.active,
      )
    }
    holding.update(pose, motor === outside && preview === 'Live' && !panels.anyOpen('holding'))
    vale.holding.update(roofFixed(game), timberLeft(game) > 0)
    farm.update(pose, outsideVisible, frame, time.value)
    vale.barley.update(barleyStage(game))
    winterIce.update(cycle.clock.state.seconds, pose, holesIn(game), field.active?.kind === 'chisel', motor === outside)
    water.material.uniforms.iced!.value = Number(!abroad && iceOn(cycle.clock.state.seconds) !== 'none')
    cycle.sync()
    changeWeather(frame, pose, abroad ? west.elsewhere : motor === training ? onCourse : undefined)
    tracks.update(motor === outside)
    followSkyline(backdrop, pose)
    const hour = (cycle.clock.state.seconds % 86400) / 3600, market = fairOpen(cycle.clock.state.seconds)
    if (!abroad) vale.update(pose.x, pose.z, settings, hour)
    const away = abroad ? west.sounds(pose.x, pose.y, pose.z, hour) : undefined
    // Places caption as they come into earshot (every half second).
    if (motor !== training && access.settings.captions && Math.floor(now / 500) !== Math.floor((now - dt * 1000) / 500))
      for (const line of earshot.update(away?.mix ?? soundscape(pose.x, pose.y, pose.z, hour, market))) captions.say(line)
    if (motor !== training) {
      camera.getWorldDirection(listenDir)
      const ears = { x: pose.x, y: pose.y, z: pose.z, yaw: Math.atan2(-listenDir.x, -listenDir.z) }
      places(ears, hour, windStrength.value, frame, market, away)
      west.listen(frame, cycle.clock.state.seconds, pose, ears)
      // Home encounters cannot be heard across the sea.
      const mood = abroad
        ? moodAt(pose, hour, false, west.name(pose) === 'Fossavik')
        : moodAt(pose, hour, aboard())
      orchestra(dt, { mood, danger: abroad ? 0 : dangerFrom(arms.targets, pose) })
    }
    // The shadow box follows the traveller in whole shadow-map texels, so
    // the shadows of houses and trees stay still while walking.
    const shadowBox = light.shadow.camera
    snapToTexels(
      pose,
      light.userData.direction,
      shadowBox.right - shadowBox.left,
      light.shadow.mapSize.x,
      light.target.position,
    )
    light.position
      .copy(light.target.position)
      .addScaledVector(light.userData.direction, 60)
    body.position.set(pose.x, pose.y - 0.015, pose.z)
    body.rotation.y = pose.yaw
    mirrored(abroad ? west.inland(pose.x, pose.z) : pose.z)
    body.visible = view.follow(pose, motor, frame) > 0.48
    if (abroad) {
      const inland = west.inland(pose.x, pose.z)
      water.visible = inland < 330
      west.look(camera, water.visible)
      water.userData.distant = inland > 100
      water.material.uniforms.inland!.value = 0
    } else {
      water.visible = pose.z < 720 && (motor === training || canSeeFjord(camera))
      vale.look(camera, water.visible)
      water.userData.distant = pose.z > 100 && motor !== training
      water.material.uniforms.inland!.value = motor === training ? 0 : MathUtils.smoothstep(pose.z, 180, 230)
    }
    dummy?.update(frame)
    hallView.update(frame, pose.x, pose.z)
    arms.straw.update(frame, () => dummyPlace.y)
    if (!panel.paused) {
      expressionTime += frame
      if (meshy) {
        const exposed = (abroad || outsideVisible && !below(pose) && !onHallFloor(pose.x,pose.z) && hutDistance(pose.x,pose.z) > 0) &&
          !onBoat && preview === 'Live'
        const dirty = exposed && pose.grounded && wetness.value > .21 &&
          (abroad ? west.underfoot(pose.x,pose.z,wetness.value) : footing(pose.x,pose.z,false,wetness.value,snowOnGround.value)) === 'mud'
        exposure(travelWear(meshy.model),frame,exposed ? rainfall.value : 0,
          exposed ? pose.travel?.water ?? 0 : 0,dirty,pose.speed,strike.playing || guard.held)
        animateFace(meshy.model, expressionTime)
      }
      poseMove?.restore()
      strokes?.restore()
      heldPose?.restore()
      if (motor === outside) {
        const honour = joinFeast(game, pose)
        if (honour) menu.say(honour)
        villageGear?.restore()
        // Quest marks over heads (src/npc/quest-marks.ts), twice a second.
        markClock += frame
        if (residents && markClock > 0.5) {
          markClock = 0
          residents.setMarks(questMarks(game))
        }
        residents?.update(alpha, pose, frame)
        villageGear?.update()
        villageStyles?.update(expressionTime, talking?.speaking)
      }
      if (animals) {
        animals.group.visible = motor === outside
        if (motor === outside) {
          camera.getWorldDirection(listenDir)
          const listener = {
            x: camera.position.x,
            y: camera.position.y,
            z: camera.position.z,
            yaw: Math.atan2(-listenDir.x, -listenDir.z),
          }
          animals.update(frame, cycle.clock.state.seconds, pose, listener,
            watch.stone.state()==='awake' || (bag.equipment.mainHand()?.id===ravenbite && strike.playing))
          for (const s of vale.splashes) animals.splash(s.x, s.z, s.size, listener)
        }
      }
      talking?.update(
        pose,
        view.yaw,
        !onBoat && !boatPrompt && motor === outside && preview === 'Live' && !panels.anyOpen('talking'),
      )
      const phase = meshy ? meshy.phase : animation.phase
      // The weapons (src/combat/arms.ts), then the bouts they meet
      // (src/combat/foes.ts), which lock the view on the foe.
      const handsDown=field.busy || !!pose.travel?.climb || (pose.travel?.crawl ?? 0)>.06
      if(handsDown) arms.stow()
      const fight = arms.update({
        pose,
        frame,
        onBoat,
        busy: panels.anyOpen() || handsDown || !!moves.active,
        evading: moves.active?.kind === 'step' || moves.active?.kind === 'roll',
        live: preview === 'Live',
        outside: motor === outside,
        abroad,
        input,
      })
      const bladeOut = blade.state === 'drawn' || blade.state === 'drawing'
      const freeHands = !!moves.active && moves.active.kind !== 'step'
      if (meshy) {
        meshy.update(
          pose,
          fight,
          onBoat ? undefined : (x, y, z) => motor.floor(x, y, z),
          blade,
          strike,
          guard,
          field.active,
        )
        worn?.stow('mainHand', !blade.inHand || freeHands)
        const handsFree = !freeHands && !handsDown && !onBoat && bow.inHand <= .5
        worn?.showHeld(handsFree)
        // The archer's arms: bow arm toward the aim, drawing hand to the cheek.
        arms.poseBow(pose)
        if (handsFree) {
          heldPose?.update(strike, guard.weight, blade.guard, guard.angle, blade.state === 'sheathed' && !freeHands)
          strokes?.update(fight, strike, (x, y, z) => motor.floor(x, y, z), { ...meshy.stance, guard })
        }
        // Close the hand on the sheathed grip as it draws or lets go.
        arms.closeGrip()
        poseMove?.update(moves.active, fight)
      } else
        animation.update(rig, pose, frame, preview, (x, y, z) =>
          motor.floor(x, y, z),
        )
      // A weapon clash can stop the stroke before either blade reaches a body.
      const rival = foes.update(pose, fight, bladeOut, onBoat, motor === outside)
      const focus = rival ?? (outsideVisible && !onBoat ? arms.follow(pose) : undefined)
      view.watch(focus, bow.state !== 'away' ? 'behind' : !rival && arms.lowFocus ? 'above' : 'beside', arms.shielded)
      if (meshy) arms.sweep(pose)
      sit(boatView, atFerry ? 0 : seat, atFerry ? 0 : hands)
      // Everything is where it should be: the hands close round what they hold.
      if (meshy) grasp(meshy.model).update(frame)
      if (meshy) moveCloth(meshy.model, fight, pose, windStrength.value, atFerry ? 0 : seat, travelWear(meshy.model).x)
      const next = meshy ? meshy.phase : animation.phase
      if (
        preview === 'Live' &&
        !onBoat && pose.grounded &&
        ((airborne && descent > 1.7) || (pose.speed > 0.12 && contact(phase, next)))
      ) {
        playStep(pose, motor === training, airborne ? descent : 0, wetness.value, snowOnGround.value,
          abroad ? west.underfoot(pose.x, pose.z, wetness.value) : undefined)
        if (motor === outside) {
          if((pose.travel?.water ?? 0)>.03) wakes.step(pose,next,airborne ? descent : 0)
          else if(!handsDown) tracks.step(pose, next)
        }
      }
      airborne = preview === 'Live' && !onBoat && !pose.grounded
      descent = airborne ? Math.max(0, -pose.vy) : 0
      if (!meshy)
        cloth(
          frame,
          pose.yaw,
          animation.velocity,
          preview === 'Live' ? pose.vy : 0,
        )
    }
    shadow.visible = pose.grounded && !onBoat
    if (shadow.visible) {
      const { x, y, z } = pose
      const floor = motor.floor(x, y, z)
      shadow.position.set(x, floor + 0.012, z)
      const dx = motor.floor(x + 0.15, y, z) - motor.floor(x - 0.15, y, z)
      const dz = motor.floor(x, y, z + 0.15) - motor.floor(x, y, z - 0.15)
      layFlat(shadow, dx / 0.3, dz / 0.3)
    }
    const displayedSpeed = sailing.aboard
      ? sailing.speed
      : trip.aboard ? trip.speed : pose.speed
    const status = ferry.aboard ? 'Aboard ferry' : sailing.aboard
      ? 'Aboard sailboat'
      : trip.aboard
        ? 'Aboard skiff'
        : moves.label ?? field.label ?? travelMotion(pose.travel) ?? (!pose.grounded
          ? 'Airborne'
          : pose.speed < 0.07
            ? 'Idle'
            : pose.speed < 2
              ? 'Walk'
              : pose.speed < 4
                ? 'Jog'
                : 'Sprint')
    const hint =
      motor === training && pose.z > 16 ? ' · 22° / stairs / 50°' : ''
    panel.show(
      preview === 'Live'
        ? (input.auto ? 'Auto · ' : '') +
            status +
            ' · ' +
            Math.abs(displayedSpeed).toFixed(1) +
            ' m/s' +
            hint
        : 'Inspect · ' + preview,
    )

    // The troll has a wider footprint than the other figures.
    for (const body of vales.bodies) {
      const actor = vales.actor(body.id)
      if (actor && blocksCamera(camera.position, body, body.footprint ?? residentRadius)) actor.visible = false
    }
    // The camera keeps its distance from residents; one it is inside is
    // hidden for this frame instead (camera-clearance.ts).
    if (motor !== training)
      for (const body of abroad ? west.bodies() : solidBodies()) {
        const hidden = blocksCamera(camera.position, body, residentRadius) || coversTraveller(camera.position, pose, body, residentRadius)
        // Brand, like the residents, is not drawn far away (90 m).
        const brand = body.id === 'sparring-partner'
        if (!hidden && !brand) continue
        const root =
          foes.root(body.id) ?? traffic.actor(body.id) ?? frontier.life.actor(body.id) ?? fair.folk.actor(body.id) ?? west.actor(body.id) ?? farm.actor(body.id) ?? residents?.group.getObjectByName(body.id)
        if (root) root.visible = !hidden && Math.hypot(body.x - pose.x, body.z - pose.z) < 90
      }
    health(frame,pose,outsideVisible && !onBoat && preview==='Live' && !panels.anyOpen(),arms.strike)
    renderer.info.reset()
    lamps.update(camera)
    renderer.shadowMap.autoUpdate = shadowsDue(dt, pose, !!light.shadow.map)
    // The inventory covers the world and has a picture of its own to draw.
    if (!belongings.active && !west.hidden) {
      post.draw(scene, view.enhanced, mirror)
      if (watchdog.frame(dt) && view.lower()) watchdog.settle()
    }
    stats(dt)
  })
}

start().catch((error) => {
  const alert = document.querySelector('p')!
  alert.hidden = false
  alert.textContent =
    'Unable to start Northbound. Check WebGL 2 support and the character asset.'
  console.error(error)
})
