import { footprints } from './world/footprints.ts'
import { sprayBudget } from './world/watercourse.ts'

import { roadWork } from './ui/road-work.ts'
import { outposts } from './world/fjord-outposts.ts'
import { styleVillage } from './character/village-style.ts'
import { animateFace } from './character/appearance.ts'
import { moveCloth } from './character/cloth-motion.ts'
import { eastLandingView, withEastDeck } from './seafaring/east-landing-view.ts'
import { fjordCrossing } from './seafaring/fjord-crossing.ts'
import { ferryView } from './seafaring/ferry-view.ts'
import { ferryStops } from './seafaring/crossing-layout.ts'
import { addCrossingMapOverlay } from './seafaring/crossing-map.ts'
import { applyFinish, finishFor } from './items/finishes.ts'
import { propPose, residentProps } from './character/prop-pose.ts'
import { heldProps } from './items/ravnhavn-set.ts'
import { appearanceEditor } from './ui/appearance.ts'
import { boardingMotion } from './seafaring/boarding-motion.ts'
import { boatControls } from './ui/boat-controls.ts'
import { rowingPose } from './character/rowing.ts'
import {
  fishingTrip,
  landing,
  skiffId,
} from './seafaring/fishing.ts'
import {
  sailingBoatId,
  sailingLanding,
  sailingTrip,
} from './seafaring/sailing-trip.ts'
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
import { drawTime, onImprove, practice, skillNames } from './simulation/skills.ts'
import { requestNotes } from './economy/requests.ts'
import { spoil } from './economy/curing.ts'
import { topics } from './npc/topics.ts'
import { spread } from './npc/rumours.ts'
import { roofFixed, timberLeft } from './world/holding-state.ts'
import { roadTraffic, roadMarks } from './world/road-traffic.ts'
import { lines } from './economy/caravans.ts'
import { localMap } from './ui/local-map.ts'
import { eatStew, wellFed } from './npc/market-job.ts'
import { dayControls } from './world/daylight.ts'
import { weather, windStrength, wetness, snowOnGround } from './world/weather.ts'
import { regionHeight } from './world/region.ts'
import { quality } from './core/quality.ts'
import { createCompass, type Target } from './ui/compass.ts'
import { headingOf, readMarkers, writeMarkers, type Spot } from './ui/navigation.ts'
import { deliveryId } from './npc/market-job.ts'
import { ownHolding } from './world/holding-state.ts'
import { house } from './world/homestead-layout.ts'
import type { WorldDeltas } from './save/world-deltas.ts'
import { placesSound } from './world/places-sound.ts'
import { governor } from './core/device.ts'
import { contact, footsteps } from './character/steps.ts'
import { outfit } from './character/outfit.ts'
import { lighting } from './core/lighting.ts'
import './ui/style.css'
// Kept out of the pure settings and captions modules, which tests import.
import './ui/ui-scale.css'
import './ui/captions.css'
import { WebGLRenderer, PCFShadowMap } from 'three'
import { createView } from './core/view.ts'
import { FixedClock } from './core/clock.ts'
import { createFjord } from './world/fjord.ts'
import { addPier } from './world/pier.ts'
import { FloatTest, type PhysicsWorld } from './world/physics.ts'
import { createStats } from './ui/stats.ts'

import RAPIER from '@dimforge/rapier3d-compat'
import { mantle } from './character/mantle.ts'
import { Animator } from './character/animation.ts'
import { Motor, residentRadius } from './character/motor.ts'
import { blocksCamera } from './character/camera-clearance.ts'
import { snapToTexels } from './core/shadow-snap.ts'
import { loadHall } from './world/hall.ts'
import { Bow } from './combat/archery.ts'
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
import { loadAnimals } from './world/animals.ts'
import { addProps } from './world/props.ts'
import { start as trailhead } from './world/cove.ts'
import { contactShadow } from './world/training.ts'
import { labPanel } from './ui/lab.ts'
import { talk } from './ui/talk.ts'
import { Saver, load, manualSlot, newGame, resetGame, snapshot } from './save/session.ts'
import { importSave } from './save/transfer.ts'
import { IndexedDbSaveStore, MemorySaveStore } from './save/store.ts'
import { menus } from './ui/menu.ts'
import { gear } from './character/gear.ts'
import { Sheath } from './character/draw.ts'
import { Strike } from './character/strike.ts'
import { Guard } from './character/guard.ts'
import { Impact } from './combat/impact.ts'
import { strawPuff } from './world/straw-puff.ts'
import { boutScore } from './ui/bout-score.ts'
import { remark } from './combat/remarks.ts'
import { HitLog, sweepHit, type Capsule, type Contact } from './combat/sweep.ts'
import type { Opponent, SparEvent } from './combat/sparring.ts'
import { combatSounds } from './combat/sounds.ts'
import { dummyPlace, dummyTarget, loadDummy } from './world/dummy.ts'
import { loadSparringPartner, yard } from './character/sparring-partner.ts'
import { ambush, beaten, demand, escape, escaped, hail, lurks, nextNightOut, pay, robbed, toll } from './combat/outlaw.ts'
import { encounterHint } from './ui/encounter-hint.ts'
import { installKeymap } from './ui/keymap.ts'
import { applyScale, loadSettings } from './ui/settings.ts'
import { settingsPage, type SettingsHost } from './ui/settings-panel.ts'
import { Earshot, blowCaptions, captionBar } from './ui/captions.ts'
import { soundscape } from './world/soundscape.ts'
import { SECONDS_PER_DAY } from './simulation/calendar.ts'
import { itemModel } from './items/item-models.ts'
import { loadItemAssets } from './items/item-assets.ts'
import { Quaternion, Vector3 } from 'three'
import { inventoryPanel } from './ui/inventory.ts'

// Accessibility settings, and the key layer in front of every other key
// listener (installed before the game builds anything).
const access: SettingsHost = {
  settings: loadSettings(),
  keymap: { capture() {}, cancel() {}, refresh() {} },
}
access.keymap = installKeymap(() => access.settings.keys)
applyScale(access.settings.scale)

async function start() {
  const canvas = document.querySelector('canvas')!
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.info.autoReset = false // Include the reflection pass.
  const stats = createStats(renderer)
  const places = placesSound()
  const watchdog = governor()
  const view = createView(canvas)
  touchControls(view, canvas)
  const camera = view.camera
  camera.layers.enable(1)
  const { scene, water, time, light, sun, backdrop } = createFjord()
  const cycle = dayControls()
  const changeWeather = weather(scene, light, backdrop, cycle.clock, sun, water)
  const post = lighting(renderer, camera, sun)
  const marker = addPier(scene)
  const physics: PhysicsWorld = new FloatTest()
  const clock = new FixedClock()
  const preset = document.querySelector<HTMLSelectElement>('#quality')!
  let settings = quality(preset.value)
  function resize() {
    settings = quality(preset.value)
    sprayBudget.value = settings.spray
    water.userData.hz = settings.hz
    if (light.shadow.mapSize.x !== settings.shadow) {
      light.shadow.map?.dispose()
      light.shadow.map = null
      light.shadow.mapSize.setScalar(settings.shadow)
    }
    const mirror = water.material.uniforms.mirrorSampler!.value.renderTarget
    mirror?.setSize(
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
  const vale = addVale(scene, time)
  const frontier = outposts()
  scene.add(frontier.root)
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
  const bag = game.bag
  const standing = game.standing
  const heldPose = meshy && propPose(body)
  let villageStyles: ReturnType<typeof styleVillage> | undefined
  let expressionTime = 0
  let villageGear: ReturnType<typeof residentProps> | undefined
  const worn = meshy ? gear(meshy.model, meshy.rigId, itemModel) : undefined
  function syncGear() {
    worn?.sync(bag.equipment)
    for (const { stack } of bag.equipment.entries()) {
      const finish = finishFor(stack.item, stack.variant)
      if (!finish) continue
      const model = meshy?.model.getObjectByName('gear:' + stack.item)
      if (model) applyFinish(model, finish)
    }
  }
  // The seax is drawn and sheathed with X; it starts in its sheath.
  const blade = new Sheath()
  const grip = { position: new Vector3(), rotation: new Quaternion() }
  // Left click stabs with the drawn seax (drawing it first if sheathed).
  const strike = new Strike()
  const guard = new Guard()
  // Press 2 for the bow: hold the right button to draw, click to loose.
  const bow = new Bow()
  const bowItem = 'northbound:hunting-bow',
    arrowItem = 'northbound:arrow'
  const arrowsLeft = () =>
    (bag.equipment.at('quiver/0')?.count ?? 0) + bag.inventory.count(arrowItem)
  /** Puts the bow (and arrows) on if they are only carried. */
  function readyBow() {
    if (bag.equipment.at('ranged/0')?.item !== bowItem) {
      const at = bag.inventory.entries().find((e) => e.stack.item === bowItem)
      if (!at) return false
      bag.equipment.equip(bag.inventory, at.index)
    }
    if (!bag.equipment.at('quiver/0')) {
      const at = bag.inventory.entries().find((e) => e.stack.item === arrowItem)
      if (at) bag.equipment.equip(bag.inventory, at.index)
    }
    worn?.sync(bag.equipment)
    belongings.refresh()
    return bag.equipment.at('ranged/0')?.item === bowItem
  }
  function spendArrow() {
    if (bag.equipment.spend('quiver/0', 1)) return
    bag.inventory.take(arrowItem, 1)
  }
  const aimFrom = new V3(),
    aimDir = new V3(),
    shoulder = new V3(),
    bowHand = new V3(),
    stringHand = new V3(),
    cheek = new V3(),
    bodyRight = new V3()
  // Hits stop the fighters for a moment and shake the view.
  const impact = new Impact()
  const straw = strawPuff(scene)
  const score = boutScore('Brand', 3)
  const hitLog = new HitLog()
  const captions = captionBar(() => access.settings.captions)
  const earshot = new Earshot()
  const sound = combatSounds()
  const playCombat: typeof sound = (kind, strength) => {
    sound(kind, strength)
    captions.say(blowCaptions[kind] ?? '')
  }
  /** Brand's axe, swept against the player like the player's blade. */
  const axe = {
    base: new Vector3(),
    tip: new Vector3(),
    last: [new Vector3(), new Vector3()] as const,
    valid: false,
  }
  /** The outlaw's axe, swept the same way. */
  const outlawAxe = {
    base: new Vector3(),
    tip: new Vector3(),
    last: [new Vector3(), new Vector3()] as const,
    valid: false,
  }
  const playerCapsule: Capsule = { x: 0, z: 0, y0: 0, y1: 0, radius: 0.32 }
  const edge = {
    base: new Vector3(),
    tip: new Vector3(),
    last: [new Vector3(), new Vector3()] as const,
    valid: false,
  }
  /** Things the blade can hit where the player is now. */
  const targets: {
    id: string
    capsule: Capsule
    active: () => boolean
    struck: (contact: Contact, dx: number, dz: number) => void
  }[] = []
  let strikeFacing = 0
  let strikeCount = 0
  /** Faces a target close by within `cone` of `yaw`, or `yaw` itself. */
  function aimAt(at: { x: number; z: number }, yaw: number, cone = 1.6) {
    let best = yaw,
      closest = 2.6
    for (const target of targets) {
      if (!target.active()) continue
      const dx = target.capsule.x - at.x,
        dz = target.capsule.z - at.z
      const distance = Math.hypot(dx, dz)
      const toward = Math.atan2(-dx, -dz)
      const off = Math.atan2(Math.sin(toward - yaw), Math.cos(toward - yaw))
      if (distance < closest && Math.abs(off) < cone) {
        closest = distance
        best = toward
      }
    }
    return best
  }
  const appearance = meshy && appearanceEditor(meshy.model)
  let mainItem: string | undefined
  const belongings = inventoryPanel(bag, {
    appearance,
    changed: () => {
      if (bag.equipment.at('ranged/0')?.item !== bowItem) bow.reset()
      if (mainItem !== bag.equipment.mainHand()?.id) {
        mainItem = bag.equipment.mainHand()?.id
        blade.reset()
        strike.reset()
        guard.reset()
      }
      syncGear()
    },
    canOpen: () =>
      !talking?.active && !menu.active && !map.active && !(holding.active || trading.active || notebook.active),
    use: (slot) => eatStew(game, slot),
  })
  scene.add(body)
  const shadow = contactShadow(scene)
  rig.root.traverse((node) => {
    node.castShadow = true
    node.receiveShadow = true
  })
  const outside = new Motor(withEastDeck(vale.land)),
    training = new Motor()
  // The straw dummy on the course: solid, and a target for the blade.
  training.setResidents([{ id: 'dummy', ...dummyPlace, stature: 1.75 }])
  // The archery range and the bow's models load in the background too.
  let archery: Awaited<ReturnType<typeof loadArchery>> | undefined
  loadArchery(scene, vale.land.height, () => {
    const n = archery?.collect() ?? 0
    if (!n) return
    bag.inventory.add({ item: arrowItem, count: n })
    belongings.refresh()
    menu.say(`You pull ${n} arrow${n === 1 ? '' : 's'} from the straw.`)
  })
    .then((loaded) => (archery = loaded))
    .catch((error) => console.warn('Archery unavailable', error))
  // The longhouse loads in the background, like the residents.
  let hallView: Awaited<ReturnType<typeof loadHall>> | undefined
  loadHall(scene)
    .then((loaded) => (hallView = loaded))
    .catch((error) => console.warn('Longhouse unavailable', error))
  // Sheep and hens at the smallholding and ravens on the roofs.
  let animals: Awaited<ReturnType<typeof loadAnimals>> | undefined
  const listenDir = new V3()
  loadAnimals(scene, vale.land.height)
    .then((loaded) => (animals = loaded))
    .catch((error) => console.warn('Animals unavailable', error))
  let dummy: Awaited<ReturnType<typeof loadDummy>> | undefined
  loadDummy(scene)
    .then((loaded) => {
      dummy = loaded
      loaded.root.visible = motor === training
      targets.push({
        id: 'dummy',
        capsule: dummyTarget,
        active: () => motor === training,
        struck(contact, dx, dz) {
          const force = Math.min(1, contact.travel / 0.12)
          loaded.sway.push(dx, dz, force)
          playCombat('straw', Math.min(1, contact.travel / 0.1))
          impact.hit(0.5 * force)
          const [x, y, z] = contact.point
          straw.burst(x, y, z, dx, dz, force)
        },
      })
    })
    .catch((error) => console.warn('Training dummy unavailable', error))
  let motor = outside
  motor.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
  // Ravnhavn's residents load in the background; the game never waits for them.
  let residents: Residents | undefined
  let talking: ReturnType<typeof talk> | undefined
  // Ketil's challenge at the archery range.
  const contestBoard = document.createElement('div')
  contestBoard.id = 'contest'
  contestBoard.hidden = true
  contestBoard.setAttribute('aria-live', 'polite')
  document.body.append(contestBoard)
  const contest = archeryContest({
    game,
    village: () => residents?.village,
    stick: (share, angle) => archery?.stick(share, angle),
    say: (text) => menu.say(text),
    hasBow: () =>
      bag.equipment.at('ranged/0')?.item === bowItem ||
      bag.inventory.count(bowItem) > 0,
    arrows: () => arrowsLeft(),
    hour: () => (cycle.clock.state.seconds % 86400) / 3600,
    twang: () => playCombat('swing', 0.3),
    display: (text) => {
      contestBoard.hidden = text === undefined
      contestBoard.textContent = text ?? ''
    },
  })
  if (location.hash !== '#procedural')
    loadResidents(scene, vale.land.height)
      .then((loaded) => {
        residents = loaded
        villageStyles = styleVillage(loaded.group)
        villageGear = residentProps(loaded.group)
        loaded.village.syncSchedule(cycle.clock.state.seconds, true)
        const chat = topics(game, contest)
        talking = talk(loaded.village, standing, chat.respond, chat.prompt, chat.offers)
        loaded.setVisible(motor === outside)
      })
      .catch((error) => console.warn('Residents unavailable', error))
  // Brand spars in the yard: draw a blade near him to start a bout.
  type Foe = Awaited<ReturnType<typeof loadSparringPartner>>
  let partner: Foe | undefined
  let partnerSaw = 0
  /** His swings the player has guarded in a row, for a remark. */
  let guardedRun = 0
  if (location.hash !== '#procedural')
    loadSparringPartner(scene, vale.land.height)
      .then((loaded) => {
        partner = loaded
        loaded.root.visible = motor === outside
        targets.push({
          id: 'partner',
          capsule: loaded.target,
          active: () => motor === outside && loaded.bout.fighting,
          struck() {
            const result = loaded.bout.struck()
            const { player, partner: his } = loaded.bout.score
            if (result === 'blocked') playCombat('block')
            else if (result) playCombat('hit')
            if (result) impact.hit(result === 'blocked' ? 0.3 : result === 'yielded' ? 1 : 0.75)
            if (result === 'touched')
              menu.say(`Touch! ${player}–${his}. ${remark('touched')}`)
            if (result === 'yielded')
              menu.say(`Brand yields, ${player}–${his}. "Well struck. Again?"`)
          },
        })
      })
      .catch((error) => console.warn('Sparring partner unavailable', error))
  // Some nights an outlaw blocks the lane to the smallholding
  // (src/combat/outlaw.ts): Brand's model and bout, somewhere darker.
  let outlaw: Foe | undefined
  let outlawSaw = 0
  /** Hidden; stepped out with his demand; or fighting. */
  let encounter: 'hidden' | 'demand' | 'fight' = 'hidden'
  const terms = encounterHint()
  if (location.hash !== '#procedural')
    loadSparringPartner(scene, vale.land.height, ambush, 'outlaw')
      .then((loaded) => {
        outlaw = loaded
        loaded.root.visible = false
        targets.push({
          id: 'outlaw',
          capsule: loaded.target,
          active: () => motor === outside && loaded.bout.fighting,
          struck() {
            const result = loaded.bout.struck()
            const { player, partner: his } = loaded.bout.score
            if (result === 'blocked') playCombat('block')
            else if (result) playCombat('hit')
            if (result) impact.hit(result === 'blocked' ? 0.3 : result === 'yielded' ? 1 : 0.75)
            if (result === 'touched') menu.say(`Touch! ${player}–${his}.`)
            if (result === 'yielded') {
              encounter = 'hidden'
              menu.say(beaten(game))
              refreshBelongings()
            }
          },
        })
      })
      .catch((error) => console.warn('Outlaw unavailable', error))
  // F while he waits for an answer: pay his toll.
  addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'KeyF' || event.repeat || encounter !== 'demand' || menu.active || talking?.active) return
      if (motor !== outside) return
      event.preventDefault()
      event.stopImmediatePropagation()
      encounter = 'hidden'
      menu.say(pay(game))
      refreshBelongings()
    },
    { capture: true },
  )
  /**
   * A foe's turn this frame: his bout against the player's strokes and guard,
   * and his axe swept from last frame's place to this one's.
   */
  function duel(
    foe: Foe,
    swing: typeof axe,
    saw: number,
    armed: boolean,
    at: { x: number; y: number; z: number; yaw: number },
    fight: number,
  ): SparEvent[] {
    const opponent: Opponent = {
      x: at.x,
      z: at.z,
      armed,
      strikes: strike.count !== saw && strike.playing,
      striking: strike.playing && strike.time <= strike.stroke.hit[1],
      yaw: at.yaw,
      guard: guard.parrying ? 'parry' : guard.up ? 'up' : 'none',
    }
    const events = foe.bout.update(fight, opponent)
    foe.update(fight)
    const axeHeld = foe.axe(swing.base, swing.tip)
    if (axeHeld && swing.valid && foe.bout.cutting) {
      playerCapsule.x = at.x
      playerCapsule.z = at.z
      playerCapsule.y0 = at.y + 0.3
      playerCapsule.y1 = at.y + 1.5
      if (
        sweepHit(
          swing.last[0].toArray(),
          swing.last[1].toArray(),
          swing.base.toArray(),
          swing.tip.toArray(),
          playerCapsule,
        )
      )
        events.push(...foe.bout.axeLanded(opponent))
    }
    swing.valid = axeHeld
    swing.last[0].copy(swing.base)
    swing.last[1].copy(swing.tip)
    return events
  }
  /** Sounds, flinches and remarks every foe's bout shares. */
  function aftermath(events: SparEvent[], foe: Foe, name: string, teaches = true) {
    // Brand teaches as he fights; the outlaw only fights.
    const said = (kind: Parameters<typeof remark>[0]) => (teaches ? ' ' + remark(kind) : '')
    for (const event of events) {
      const { player, partner: his } = foe.bout.score
      if (event.kind === 'swing') playCombat('swing', 0.8)
      if (event.kind === 'touch-player') {
        meshy?.flinch()
        playCombat('hit')
        impact.hit(0.9)
        menu.say(`${name} touches you, ${player}–${his}.${said('touch-player')}`)
        guardedRun = 0
      }
      if (event.kind === 'guarded') {
        playCombat('block')
        impact.hit(0.35)
        if (teaches && ++guardedRun % 3 === 0) menu.say(`${name}: ${remark('guarded-often')}`)
      }
      if (event.kind === 'parried') {
        playCombat('block', 1.25)
        impact.hit(0.6)
        menu.say(`Parried! ${name} is off balance.${said('parried')}`)
        guardedRun = 0
      }
    }
  }
  /** Residents, Brand, road traffic and an outlaw who has stepped out are solid; the fixed tick moves their colliders. */
  const solidBodies = () => [
    ...(residents?.bodies() ?? []),
    ...(partner ? [partner.body()] : []),
    ...traffic.bodies(),
    ...(outlaw && encounter !== 'hidden' ? [outlaw.body()] : []),
  ]
  // Test starts by URL hash; New Game keeps them.
  const reviewViews: Record<
    string,
    { x: number; y?: number; z: number; yaw: number; pitch: number }
  > = {
    waypost: { x:202, z:506, yaw:Math.PI-.16, pitch:.1 },
    'harbour-dusk': { x:1160,z:10,yaw:Math.PI+.25,pitch:.08 },
    caravan: { x:1.3, z:31.5, yaw: Math.PI, pitch: .16 },
    ambush: { x:-1.6, z:282, yaw: Math.PI+.35, pitch: .14 },
    ferry: { ...ferryStops[0].landing, yaw: 0, pitch: 0.12 },
    'east-landing': { ...ferryStops[1].landing, yaw: Math.PI, pitch: 0.16 },
    sailboat: { ...sailingLanding, y: deck, yaw: 0, pitch: 0.12 },
    'view-sailboat': { x: 0, y: deck, z: -0.5, yaw: -0.2, pitch: 0.08 },
    'view-pier': { x: 0, z: 3, yaw: Math.PI, pitch: 0.21 },
    'view-market': { x: 0, z: 9, yaw: -2.53, pitch: 0.25 },
    'view-holding': { x: -5.9, z: 63.85, yaw: 2.76, pitch: 0.25 },
    // Over the footbridge toward the longhouse, and inside by the hearth.
    'view-hall': { x: 5.2, z: 14.2, yaw: -1.35, pitch: 0.12 },
    'view-hall-inside': { x: 17.6, z: 15.9, yaw: -1.62, pitch: 0.46 },
    // The burial mound and ship setting, and the ledge above the falls.
    'view-mound': { x: 77.5, z: 3.4, yaw: -1.45, pitch: 0.18 },
    // At the shooting mark, facing the straw target 15 m east.
    'view-range': { x: 18, z: 22, yaw: -Math.PI / 2, pitch: -0.06 },
    'view-cascade': { x: 10.25, z: 220.6, yaw: -2.75, pitch: -0.09 },

    'vikstrand': { x: 1160, z: 7, yaw: Math.PI, pitch: .15 },
    'ironwood': { x: 610, z: 1162, yaw: Math.PI, pitch: .17 },
    'iron-mine': { x: 610, z: 1195, yaw: Math.PI, pitch: .13 },
    'view-falls': { x: 8.4, z: 228.2, yaw: -0.9, pitch: 0.32 },
    // The sheep on the slope west of the smallholding, the hens in its yard.
    'view-pasture': { x: -16.2, z: 63.2, yaw: 2.09, pitch: 0.16 },
    'view-yard': { x: -4.4, z: 62.4, yaw: 2.3, pitch: 0.34 },
    // Toward the netmaker's cottage, where a raven usually sits.
    'view-raven': { x: 3.6, z: 20.5, yaw: -3.07, pitch: -0.12 },
    // The fronts of the hearth-house and the cottage at the wood's edge.
    'view-houses': { x: -9.3, z: 24.6, yaw: 2.71, pitch: 0.08 },
  }
  function hashStart() {
    if(location.hash==='#harbour-dusk')game.clock.state.seconds=20.5*3600
    if(location.hash==='#ambush')game.clock.state.seconds=lines[0]!.raid-58
    if (location.hash === '#uplands')
      motor.reset({ x: 0, z: 260 }, regionHeight(0, 260))
    if (location.hash === '#market')
      motor.reset({ x: 3.8, z: 18.9 }, vale.land.height(3.8, 18.9))
    if (location.hash === '#yard')
      motor.reset(
        { x: yard.x, z: yard.z - 3.2 },
        vale.land.height(yard.x, yard.z - 3.2),
        Math.PI,
      )
    if (location.hash === '#forge')
      motor.reset({ x: -11.4, z: 25 }, vale.land.height(-11.4, 25))
    // At the fork below the holding lane, 21:00 on a night the outlaw is out.
    if (location.hash === '#outlaw') {
      cycle.clock.state.seconds = nextNightOut(1) * SECONDS_PER_DAY + 21 * 3600
      motor.reset({ x: 0.3, z: 54 }, vale.land.height(0.3, 54), 2.61)
      view.aim(2.61, 0.12)
    }
    // Fixed review views along the pier → market → holding route
    // (docs/RAVNHAVN_LAYOUT.md): the traveller faces away from the camera.
    const review = reviewViews[location.hash.slice(1)]
    if (review) {
      // A set height, else the region's ground beyond the cove (the falls
      // ledge), else the cove's.
      const ground =
        review.y ??
        (Math.max(Math.abs(review.x),Math.abs(review.z)) > 140
          ? regionHeight(review.x, review.z) + 0.2
          : vale.land.height(review.x, review.z))
      motor.reset(review, ground, review.yaw)
      view.aim(review.yaw, review.pitch)
    }
  }
  hashStart()
  const playStep = footsteps()
  const tracks = footprints(time)
  scene.add(tracks.mesh)
  let airborne = false
  let descent = 0
  const animation = new Animator()
  const cloth = mantle(rig)
  function reset(place: 'course' | 'pier' | 'trail', preserveBerth = false) {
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
    if (partner) partner.root.visible = !course
    if (outlaw && course) outlaw.root.visible = false
    if (hallView) hallView.root.visible = !course
    archery?.setVisible(!course)
    bow.reset()
    strike.reset()
    guard.reset()
    if (place === 'trail')
      motor.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
    else motor.reset(course ? lab : spawn)
    airborne = false
    view.reset()
    input.clear()
    panel.live()
  }
  function travel(place: 'course' | 'pier' | 'trail') {
    if (aboard() || boarding.active) {
      menu.say('Tie up at the pier before going ashore.')
      return
    }
    reset(place, true)
  }
  const input = keyboard(travel)
  const panel = labPanel(
    () => travel(motor === training ? 'trail' : 'course'),
    input.clear,
  )
  // Saving: IndexedDB where available, autosave every minute of play and
  // when the page is hidden, a manual slot in the pause menu.
  const store =
    typeof indexedDB === 'undefined'
      ? new MemorySaveStore()
      : new IndexedDbSaveStore()
  const saver = new Saver(store, (slot, label) => {
    // A stroke or a draw in progress saves as drawn.
    game.drawn = blade.state === 'drawn' || blade.state === 'drawing'
    trip.save()
    sailing.save()
    ferry.save()
    const shore = ferry.aboard
      ? ferry.landing
      : sailing.aboard ? sailing.landing : { ...landing, y: deck }
    const { x, y, z, yaw } = outside.current
    return snapshot(
      game,
      aboard()
        ? { position: [shore.x, shore.y + 0.015, shore.z], facing: 0 }
        : { position: [x, y, z], facing: yaw },
      slot,
      label,
    )
  })
  function refreshBelongings() {
    bow.reset()
    bow.drawSeconds = drawTime(game)
    mainItem = bag.equipment.mainHand()?.id
    blade.reset()
    strike.reset()
    guard.reset()
    syncGear()
    belongings.refresh()
  }
  const menu = menus(
    {
      appearance,
      newGame() {
        resetGame(game)
        contest.reset()
        refreshBelongings()
        reset('trail')
        residents?.village.syncSchedule(cycle.clock.state.seconds, true)
        hashStart()
      },
      async continueGame(file) {
        try {
          const at = load(game, file)
          contest.reset()
          refreshBelongings()
          reset('trail')
          sailing.restore(game.deltas.get(sailingBoatId))
          if (!sailing.aboard) ferry.restore()
          if (!aboard()) trip.restore(game.deltas.get(skiffId))
          sailingBoat.reset(!sailing.aboard || sailing.sail)
          skiff.reset(trip.aboard)
          if (!aboard() && game.drawn &&
              (worn?.canSheathe('mainHand') || heldProps.has(bag.equipment.mainHand()?.id ?? '')))
            blade.setDrawn()
          if (at) {
            const [x, y, z] = at.position
            outside.reset({ x, z }, y - 0.015, at.facing)
          }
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
      settings: (panel, back) => settingsPage(panel, access, back),
      economy: {
        label: () => levelNames[economyLevel(game)],
        cycle: () => levelNames[cycleEconomyLevel(game)],
      },
    },
    {
      canPause: () =>
        !talking?.active &&
        !belongings.active &&
        !map.active &&
        !(holding.active || trading.active || notebook.active),
    },
  )
  const holding = holdingPanel(game, input.clear, refreshBelongings)
  // A trader's "trade" topic leaves the conversation for the trade panel.
  const trading = tradePanel(game, input.clear, refreshBelongings)
  onImprove((skill, title) =>
    menu.say(`${skillNames[skill]} improved: you are now ${title.toLowerCase()}.`),
  )
  const notebook = journalPanel(
    game,
    () =>
      !menu.active &&
      !talking?.active &&
      !belongings.active &&
      !map.active &&
      !holding.active &&
      !trading.active,
    input.clear,
  )
  window.addEventListener('northbound:trade', (event) => {
    const speaker = (event as CustomEvent<{ speaker: string }>).detail.speaker
    queueMicrotask(() => {
      talking?.close()
      trading.open(speaker)
    })
  })
  // Markers the player sets on the map are kept with the game's other
  // changes to the world, so a save carries them.
  const markersId = 'ravnhavn:map/markers'
  let kept: { from: WorldDeltas; list: Spot[] } | undefined
  const markers = {
    get(): Spot[] {
      if (kept?.from !== game.deltas)
        kept = { from: game.deltas, list: readMarkers(game.deltas.get(markersId)) }
      return kept.list
    },
    set(list: Spot[]) {
      if (list.length) game.deltas.set(markersId, writeMarkers(list))
      else game.deltas.revert(markersId)
      kept = { from: game.deltas, list }
    },
  }
  const map = localMap(
    vale.land,
    standing,
    () =>
      !menu.active &&
      !talking?.active &&
      !belongings.active &&
      !(holding.active || trading.active || notebook.active) &&
      motor === outside,
    input.clear,
    () => barleyStatus(game),
    markers,
    () => requestNotes(game),
    () => roadMarks(game),
  )
  const compass = createCompass()
  addCrossingMapOverlay()
  const boatInteraction = boatControls(
    [trip, sailing, ferry],
    () => outside.current,
    () =>
      motor === outside &&
      !boarding.active &&
      panel.preview === 'Live' &&
      !menu.active &&
      !belongings.active &&
      !talking?.active &&
      !(holding.active || trading.active || notebook.active) &&
      !map.active,
    (boat, previous) => {
      boardingType = boat === ferry ? 'ferry' : boat === sailing ? 'sailboat' : 'skiff'
      input.clear()
      bow.reset()
      guard.reset()
      blade.reset()
      strike.reset()
      airborne = false
      if (!boat.aboard) outside.reset(boat.landing, boat.landing.y ?? deck)
      boarding.start(outside.current, previous, boat.aboard)
    },
    menu.say,
  )
  const work = roadWork(game, () => motor===outside && !aboard() && !boarding.active &&
    panel.preview==='Live' && !trading.active && !notebook.active && !menu.active && !map.active && !holding.active &&
    !talking?.active && !belongings.active && !strike.committed && !bow.aiming,
    () => outside.current, destination => {
      input.clear()
      outside.reset(destination,destination.y,Math.PI)
      view.aim(Math.PI,.15)
      residents?.village.syncSchedule(cycle.clock.state.seconds,true)
      airborne=false
    }, menu.say, trading.open, refreshBelongings)
  const traffic=roadTraffic(scene,game,()=>motor===outside && !aboard() && !boarding.active &&
    panel.preview==='Live' && !trading.active && !notebook.active && !menu.active && !map.active &&
    !holding.active && !talking?.active && !belongings.active,()=>outside.current,trading.open,
    menu.say,()=>belongings.refresh(),sound=>{
      playCombat(sound==='hurt'?'hit':sound)
      if(sound!=='swing')impact.hit(sound==='hit'?.75:.35)
      if(sound==='hurt')meshy?.flinch()
    })
  targets.push(...traffic.targets)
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
  renderer.setAnimationLoop((now) => {
    if (document.hidden) return
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    const preview = panel.preview
    const alpha = clock.advance(dt, (step) => {
      if(!trading.active)cycle.clock.step(step)
      physics.step(step)
      // In a conversation the player stands still.
      const held =
        talking?.active ||
        belongings.active ||
        menu.active ||
        map.active ||
        (holding.active || trading.active || notebook.active)
      if (held) input.clear()
      else {
        game.playSeconds += step
        saver.tick(step)
        // Fresh fish keeps a few days (src/economy/curing.ts).
        if (Math.floor(game.playSeconds / 2) !== Math.floor((game.playSeconds - step) / 2)) {
          spread(game)
          const spoiled = spoil(game)
          if (spoiled) {
            menu.say(spoiled)
            refreshBelongings()
          }
        }
      }
      const command = input.read(aboard() ? 0 : view.yaw)
      // Committed to a stroke: stand and turn to where it was aimed.
      if (strike.committed) {
        command.x = command.z = 0
        command.jump = false
        command.face = strikeFacing
        // Not the careful-walk strafe, which only turns past a threshold.
        command.pace = 'jog'
      } else if (bow.aiming) {
        // Drawing: walk slowly, facing where the view looks.
        command.jump = false
        command.face = view.yaw
        command.pace = 'walk'
      } else if (guard.held) {
        // Guarding: face the opponent (or the view) and step carefully.
        command.jump = false
        // Any opponent close by, even behind the view.
        command.face = aimAt(motor.current, view.yaw, Math.PI + 0.1)
        // Standing, turn at once; moving, strafe at a walk.
        command.pace = command.x || command.z ? 'walk' : 'jog'
      }
      if (preview !== 'Live') input.clear()
      else if (boarding.active || aboard()) {
        if (!held && !boarding.active) {
          if (sailing.aboard) sailing.step(step, -command.z, command.x, windStrength.value)
          else if (trip.aboard) trip.step(step, -command.z, command.x)
        }
      } else if (
        motor.step(step, {
          ...command,
          speedScale: motor === outside && wellFed(game) ? 1.08 : 1,
        })
      ) {
        input.clear()
        airborne = false
        view.reset()
      }
      if (motor === outside) {
        residents?.step(
          step,
          ferry.aboard ? ferry.sample(1) :
            sailing.aboard ? sailing.sample(1) : trip.aboard ? trip.sample(1) : motor.current,
          cycle.clock.state.seconds,
        )
        outside.setResidents(solidBodies())
      }
    })
    marker.position.y = physics.sampleHeight(marker.name, alpha)
    water.material.uniforms.time!.value += Math.min(dt, 0.1)
    const ashore = motor.sample(preview === 'Live' ? alpha : 1)
    const frame = Math.min(dt, 0.1)
    time.value += frame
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
    const outsideVisible = motor === outside
    landingPier.visible = outsideVisible
    ferryBoat.update(ferry.sample(alpha), time.value, windStrength.value, outsideVisible, frame)
    const boatView = atSailboat ? sailingBoat : skiff
    const { pose, seat } = boarding.pose(ashore, atFerry ? ferryBoat.rider : boatView.rider, aboard())
    const onBoat = aboard() || boarding.active
    const boatPrompt = boatInteraction.update(ashore)
    map.update(pose)
    frontier.root.visible=outsideVisible
    if(outsideVisible)frontier.update(pose.x,pose.z,frame)
    work(pose,outsideVisible)
    if(!menu.active)traffic.update(trading.active?0:frame,pose,outsideVisible && !onBoat,guard.parrying?'parry':guard.up?'up':'none')
    {
      camera.getWorldDirection(listenDir)
      const targets: Target[] = markers
        .get()
        .map((m, i) => ({ ...m, kind: 'marker' as const, label: 'Marker ' + (i + 1) }))
      if (standing.quest(deliveryId) === 'active')
        targets.push({ x: 3.6, z: 14, kind: 'quest', label: 'Delivery' })
      if (standing.has(ownHolding))
        targets.push({ x: house.x, z: house.z, kind: 'home', label: 'Your smallholding' })
      compass.update(
        headingOf(Math.atan2(-listenDir.x, -listenDir.z)),
        pose,
        targets,
        motor === outside && !menu.active,
      )
    }
    holding.update(
      pose,
      motor === outside &&
        preview === 'Live' &&
        !talking?.active &&
        !menu.active &&
        !map.active &&
        !belongings.active,
    )
    vale.holding.update(roofFixed(game), timberLeft(game) > 0)
    vale.barley.update(barleyStage(game))
    cycle.sync()
    changeWeather(frame, pose, motor === training)
    tracks.update(motor === outside)
    backdrop.position.set(pose.x, 0, pose.z)
    const hour = (cycle.clock.state.seconds % 86400) / 3600
    vale.update(pose.x, pose.z, settings, hour)
    // Places caption as they come into earshot (every half second).
    if (motor === outside && access.settings.captions && Math.floor(now / 500) !== Math.floor((now - dt * 1000) / 500))
      for (const line of earshot.update(soundscape(pose.x, pose.y, pose.z, hour))) captions.say(line)
    if (motor === outside) {
      camera.getWorldDirection(listenDir)
      places(
        { x: pose.x, y: pose.y, z: pose.z, yaw: Math.atan2(-listenDir.x, -listenDir.z) },
        hour,
        windStrength.value,
        frame,
      )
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
    body.visible = view.follow(pose, motor, frame) > 0.48
    water.visible = pose.z < 230 && (motor === training || canSeeFjord(camera))
    water.userData.distant = pose.z > 100 && motor !== training
    dummy?.update(frame)
    hallView?.update(frame, pose.x, pose.z)
    straw.update(frame, () => dummyPlace.y)
    if (!panel.paused) {
      expressionTime += frame
      if (meshy) animateFace(meshy.model, expressionTime)
      heldPose?.restore()
      if (motor === outside) {
        const honour = joinFeast(game, pose)
        if (honour) menu.say(honour)
        villageGear?.restore()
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
          animals.update(frame, cycle.clock.state.seconds, pose, listener)
          for (const s of vale.splashes) animals.splash(s.x, s.z, s.size, listener)
        }
      }
      talking?.update(
        pose,
        view.yaw,
        !onBoat &&
          !boatPrompt &&
          motor === outside &&
          preview === 'Live' &&
          !map.active &&
          !(holding.active || trading.active || notebook.active) &&
          !menu.active &&
          !belongings.active,
      )
      const phase = meshy ? meshy.phase : animation.phase
      const sheathable = !!meshy?.armed && !!worn?.canSheathe('mainHand')
      const carried = !!meshy?.armed && !onBoat &&
        heldProps.has(bag.equipment.mainHand()?.id ?? '')
      if (!carried && !sheathable) blade.reset()
      const busy =
        talking?.active ||
        belongings.active ||
        menu.active ||
        map.active ||
        (holding.active || trading.active || notebook.active)
      const live = (sheathable || carried) && !onBoat && !busy && preview === 'Live'
      const attack = input.takeAttack()
      const draw = input.takeDraw()
      if (input.takeBow() && !onBoat && !busy && preview === 'Live') {
        if (bow.state !== 'away') bow.toggle()
        else if (blade.state !== 'sheathed')
          menu.say(sheathable ? 'Sheathe the seax first (X).' : 'Put down what you hold first (X).')
        else if (!readyBow()) menu.say('You carry no bow.')
        else bow.toggle()
      }
      const bowOut = bow.state !== 'away'
      if (carried && live && !bowOut && (attack || input.guarding) && blade.state !== 'drawn')
        blade.ready(true)
      if (attack && live && !bowOut && meshy?.canStrike) strike.press(blade)
      if (draw && live && !bowOut && !strike.playing && !strike.queued) {
        if (sheathable) blade.toggle()
        else blade.ready(!blade.inHand)
      }
      // Hit-stop: the fighters' clocks slow for a moment after a blow.
      const fight = frame * impact.update(frame)
      view.shake(impact.shake)
      blade.update(fight)
      const swingBefore = strike.time
      strike.update(fight, blade)
      guard.update(
        fight,
        live && !bowOut && !!meshy?.canGuard && input.guarding,
        blade,
        strike,
      )
      for (const event of bow.update(fight, {
        aim: bowOut && !busy && !onBoat && input.guarding,
        loose: bowOut && attack && !busy,
        arrows: arrowsLeft(),
      })) {
        if (event.kind === 'empty') menu.say('No arrows left.')
        if (event.kind === 'loose' && archery) {
          // Aim where the view's centre falls, from the bow hand.
          camera.getWorldDirection(aimDir)
          aimFrom.copy(camera.position).addScaledVector(aimDir, 200)
          const seen = motor.castSegment(camera.position, aimFrom)
          if (seen) aimFrom.lerpVectors(camera.position, aimFrom, seen.fraction)
          spendArrow()
          belongings.refresh()
          contest.loose(archery.loose(bowHand, aimFrom, event.power), pose)
          playCombat('swing', 0.45)
        }
      }
      view.zoom(bow.aiming ? Math.min(1, bow.draw * 3) : 0)
      archery?.showMark(bow.aiming)
      // Arrows in flight, and what they strike.
      for (const shot of archery?.update(fight, (a, b) =>
        motor === outside ? motor.castSegment(a, b) : undefined,
      ) ?? []) {
        contest.shot(shot)
        if (shot.kind === 'target') {
          practice(game, 'archery', 1 + shot.score / 5)
          bow.drawSeconds = drawTime(game)
        }
        if (shot.kind === 'target')
          menu.say(
            shot.score === 10
              ? 'Bullseye! 10 points.'
              : `Hit: ${shot.score} point${shot.score === 1 ? '' : 's'}.`,
          )
        else if (shot.kind === 'resident' && !traffic.arrow(shot.id))
          menu.say('The arrow glances off. "Watch where you shoot!"')
      }
      archery?.near(pose.x, pose.z)
      contest.update(frame, pose)
      if (strike.count !== strikeCount) {
        // A new stroke aims where the camera looks, or at a target close
        // by and roughly ahead.
        strikeCount = strike.count
        strikeFacing = aimAt(pose, view.yaw)
      }
      if (
        strike.playing &&
        swingBefore < strike.stroke.hit[0] &&
        strike.time >= strike.stroke.hit[0]
      )
        playCombat('swing')
      const bladeOut = blade.state === 'drawn' || blade.state === 'drawing'
      // Brand watches the player's blade and fights back.
      if (partner && motor === outside) {
        const events = duel(partner, axe, partnerSaw, bladeOut, pose, fight)
        partnerSaw = strike.count
        for (const event of events) {
          const { player, partner: his } = partner.bout.score
          if (event.kind === 'challenge')
            menu.say('Brand: "Three touches wins. Guard yourself!"')
          if (event.kind === 'won')
            menu.say(`Brand wins the bout, ${his}–${player}. "Again?"`)
        }
        aftermath(events, partner, 'Brand')
      }
      // The outlaw steps out, waits for an answer and fights a refusal.
      if (outlaw && motor === outside) {
        const away = Math.hypot(pose.x - ambush.x, pose.z - ambush.z)
        if (encounter === 'hidden' && !onBoat && away < hail && lurks(game)) {
          encounter = 'demand'
          menu.say(demand(game))
        } else if (encounter === 'demand') {
          // Paid, or first light: the night is over for him.
          if (!lurks(game)) encounter = 'hidden'
          // Drawing a blade, or pushing past him, is an answer too.
          else if (bladeOut || away < 2.2) encounter = 'fight'
          else if (away > escape) {
            encounter = 'hidden'
            menu.say(escaped(game))
          }
        } else if (encounter === 'fight' && outlaw.bout.state === 'waiting' && away > escape) {
          encounter = 'hidden'
          menu.say(escaped(game))
        }
        if (encounter !== 'hidden' || outlaw.bout.state !== 'waiting') {
          const events = duel(outlaw, outlawAxe, outlawSaw, encounter === 'fight', pose, fight)
          for (const event of events) {
            if (event.kind === 'challenge') menu.say('The outlaw: "Have it your way!"')
            // Ran more than 12 m from the fight.
            if (event.kind === 'reset' && encounter === 'fight') {
              encounter = 'hidden'
              menu.say(escaped(game))
            }
          }
          aftermath(events, outlaw, 'The outlaw', false)
          if (events.some((e) => e.kind === 'won')) {
            encounter = 'hidden'
            const said = robbed(game)
            refreshBelongings()
            // After this frame: he leaves the player at the foot of the trail.
            queueMicrotask(() => {
              reset('trail', true)
              menu.say(said)
            })
          }
        }
        outlawSaw = strike.count
        // He shows while he speaks or fights, and runs for the trees after yielding.
        const bout = outlaw.bout
        outlaw.root.visible =
          encounter !== 'hidden' || (bout.state === 'yielded' && bout.time < 2.4)
        terms.show(
          encounter === 'demand'
            ? toll(game)
              ? `F Pay ${toll(game)} silver · X Draw and fight · Run`
              : 'Walk on'
            : undefined,
        )
      } else terms.show(undefined)
      // The score and the view follow whichever bout is on.
      const foe = motor !== outside ? undefined : [outlaw, partner].find((f) => f && f.bout.state !== 'waiting')
      score.show(foe?.bout.score, foe === outlaw ? 'Outlaw' : 'Brand')
      view.lock(
        foe?.bout.fighting ? Math.atan2(pose.x - foe.bout.x, pose.z - foe.bout.z) : undefined,
      )
      if (meshy) {
        meshy.update(
          pose,
          fight,
          onBoat ? undefined : (x, y, z) => motor.floor(x, y, z),
          blade,
          strike,
          guard,
        )
        worn?.stow('mainHand', !blade.inHand)
        const handsFree = !onBoat && bow.inHand <= .5
        worn?.showHeld(handsFree)
        // The archer's arms: bow arm toward the aim, drawing hand to the cheek.
        const back = worn?.node('ranged')
        if (back) back.visible = bow.inHand <= .5
        if (bow.inHand > 0 && archery) {
          const { leftShoulder, head } = meshy.bones
          const raise = Math.min(1, bow.draw * 3)
          bodyRight.set(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw))
          // At rest the bow is held low and forward; drawn, along the view.
          aimDir.set(-Math.sin(pose.yaw), -0.75, -Math.cos(pose.yaw)).normalize()
          if (raise > 0) {
            camera.getWorldDirection(aimFrom)
            aimDir.lerp(aimFrom, raise).normalize()
          }
          leftShoulder.getWorldPosition(shoulder)
          bowHand.copy(shoulder).addScaledVector(aimDir, 0.6)
          head.getWorldPosition(cheek)
          cheek.addScaledVector(bodyRight, 0.07).add(new V3(0, -0.06, 0))
          stringHand
            .copy(bowHand)
            .addScaledVector(aimDir, -0.12)
            .lerp(cheek, bow.draw)
          meshy.aim(bowHand, stringHand, bow.inHand)
          meshy.bones.leftHand.getWorldPosition(bowHand)
          meshy.bones.rightHand.getWorldPosition(stringHand)
        }
        archery?.pose(
          bow.inHand,
          bowHand,
          stringHand,
          aimDir,
          bow.nocking === 0 && arrowsLeft() > 0,
        )
        if (handsFree) heldPose?.update(strike, guard.weight, blade.guard)
        // Close the hand on the sheathed grip as it draws or lets go.
        if (
          blade.reach > 0 &&
          worn?.gripTarget('mainHand', grip.position, grip.rotation)
        )
          meshy.reach(grip.position, grip.rotation, blade.reach)
        // The blade sweeps from last frame's place to this one's.
        const held = !!worn?.bladeSegment('mainHand', edge.base, edge.tip)
        if (held && edge.valid && strike.cutting)
          for (const target of targets) {
            if (!target.active()) continue
            const contact = sweepHit(
              edge.last[0].toArray(),
              edge.last[1].toArray(),
              edge.base.toArray(),
              edge.tip.toArray(),
              target.capsule,
            )
            if (contact && hitLog.first(strike.count, target.id))
              target.struck(
                contact,
                contact.point[0] - pose.x,
                contact.point[2] - pose.z,
              )
          }
        edge.valid = held
        edge.last[0].copy(edge.base)
        edge.last[1].copy(edge.tip)
      } else
        animation.update(rig, pose, frame, preview, (x, y, z) =>
          motor.floor(x, y, z),
        )
      const rightGrip = carried ? 1 : sheathable ? Math.max(blade.inHand ? 1 : 0, blade.reach) : 0
      const leftGrip = worn?.node('offHand')?.visible ? 1 : bow.inHand
      sit(boatView, atFerry ? 0 : seat, atFerry ? 0 : hands,
        onBoat ? 0 : rightGrip * (1 - bow.inHand), onBoat ? 0 : leftGrip)
      if (meshy) moveCloth(meshy.model, fight, pose, windStrength.value, atFerry ? 0 : seat)
      const next = meshy ? meshy.phase : animation.phase
      if (
        preview === 'Live' &&
        !onBoat && pose.grounded &&
        ((airborne && descent > 1.7) || (pose.speed > 0.12 && contact(phase, next)))
      ) {
        playStep(pose, motor === training, airborne ? descent : 0, wetness.value, snowOnGround.value)
        if (!onBoat && motor === outside) tracks.step(pose, next)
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
      shadow.rotation.set(
        -Math.PI / 2 + Math.atan2(dz, 0.3),
        0,
        Math.atan2(dx, 0.3),
        'ZXY',
      )
    }
    const displayedSpeed = sailing.aboard
      ? sailing.speed
      : trip.aboard ? trip.speed : pose.speed
    const status = ferry.aboard ? 'Aboard ferry' : sailing.aboard
      ? 'Aboard sailboat'
      : trip.aboard
        ? 'Aboard skiff'
        : !pose.grounded
          ? 'Airborne'
          : pose.speed < 0.07
            ? 'Idle'
            : pose.speed < 2
              ? 'Walk'
              : pose.speed < 4
                ? 'Jog'
                : 'Sprint'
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

    // The camera keeps its distance from residents; one it is inside is
    // hidden for this frame instead (camera-clearance.ts).
    if (motor === outside)
      for (const body of solidBodies()) {
        const root =
          body.id === 'sparring-partner'
            ? partner?.root
            : body.id === 'outlaw'
              ? outlaw?.root
              : traffic.actor(body.id) ?? residents?.group.getObjectByName(body.id)
        if (!root) continue
        const hidden = blocksCamera(camera.position, body, residentRadius)
        if (hidden) root.visible = false
        // Brand, like the residents, is not drawn far away (90 m).
        else if (body.id === 'sparring-partner')
          root.visible = Math.hypot(body.x - pose.x, body.z - pose.z) < 90
      }
    renderer.info.reset()
    post.draw(scene, view.enhanced)
    stats(dt)
    if (watchdog.frame(dt) && view.lower()) watchdog.settle()
  })
}

start().catch((error) => {
  const alert = document.querySelector('p')!
  alert.hidden = false
  alert.textContent =
    'Unable to start Northbound. Check WebGL 2 support and the character asset.'
  console.error(error)
})
