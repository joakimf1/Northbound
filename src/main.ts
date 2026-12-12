import {
  barleyPrompt,
  barleyReply,
  barleyStage,
  barleyStatus,
} from './world/barley-state.ts'
import { holdingPanel } from './ui/holding.ts'
import { claimReply, roofFixed, timberLeft } from './world/holding-state.ts'
import { localMap } from './ui/local-map.ts'
import { eatStew, marketReply, wellFed } from './npc/market-job.ts'
import { dayControls } from './world/daylight.ts'
import { weather } from './world/weather.ts'
import { regionHeight } from './world/region.ts'
import { quality } from './core/quality.ts'
import { contact, footsteps } from './character/steps.ts'
import { outfit } from './character/outfit.ts'
import { lighting } from './core/lighting.ts'
import './ui/style.css'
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
import { Motor } from './character/motor.ts'
import { keyboard } from './character/input.ts'
import { loadRig } from './character/rig.ts'
import { loadMeshyTraveller } from './character/meshy.ts'
import { loadResidents, type Residents } from './character/residents.ts'
import { lab, spawn } from './world/course.ts'
import { addVale } from './world/vale.ts'
import { addProps } from './world/props.ts'
import { start as trailhead } from './world/cove.ts'
import { contactShadow } from './world/training.ts'
import { labPanel } from './ui/lab.ts'
import { talk } from './ui/talk.ts'
import { Saver, load, newGame, resetGame, snapshot } from './save/session.ts'
import { IndexedDbSaveStore, MemorySaveStore } from './save/store.ts'
import { menus } from './ui/menu.ts'
import { gear } from './character/gear.ts'
import { inventoryPanel } from './ui/inventory.ts'

async function start() {
  const canvas = document.querySelector('canvas')!
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.info.autoReset = false // Include the reflection pass.
  const stats = createStats(renderer)
  const view = createView(canvas)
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
  ])
  outfit(rig)
  const body = meshy?.root ?? rig.root
  // Everything a save holds: clock, belongings, standing, world changes.
  const game = newGame(meshy ? undefined : 'procedural', cycle.clock)
  const bag = game.bag
  const standing = game.standing
  const worn = meshy ? gear(meshy.model, meshy.rigId) : undefined
  const belongings = inventoryPanel(bag, {
    changed: () => worn?.sync(bag.equipment),
    canOpen: () =>
      !talking?.active && !menu.active && !map.active && !holding.active,
    use: (slot) => eatStew(game, slot),
  })
  scene.add(body)
  const shadow = contactShadow(scene)
  rig.root.traverse((node) => {
    node.castShadow = true
    node.receiveShadow = true
  })
  const outside = new Motor(vale.land),
    training = new Motor()
  let motor = outside
  motor.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
  // Ravnhavn's residents load in the background; the game never waits for them.
  let residents: Residents | undefined
  let talking: ReturnType<typeof talk> | undefined
  if (location.hash !== '#procedural')
    loadResidents(scene, vale.land.height)
      .then((loaded) => {
        residents = loaded
        loaded.village.syncSchedule(cycle.clock.state.seconds, true)
        talking = talk(
          loaded.village,
          standing,
          (speaker, topic) =>
            claimReply(game, speaker, topic) ??
            barleyReply(game, speaker, topic) ??
            marketReply(game, speaker, topic),
          (speaker, topic) => barleyPrompt(game, speaker, topic),
        )
        loaded.setVisible(motor === outside)
        // Residents are solid; the fixed tick moves their colliders.
        outside.setResidents(loaded.bodies())
      })
      .catch((error) => console.warn('Residents unavailable', error))
  if (location.hash === '#uplands')
    motor.reset({ x: 0, z: 260 }, regionHeight(0, 260))
  if (location.hash === '#market')
    motor.reset({ x: 3.8, z: 18.9 }, vale.land.height(3.8, 18.9))
  if (location.hash === '#forge')
    motor.reset({ x: -11.4, z: 25 }, vale.land.height(-11.4, 25))
  const playStep = footsteps()
  let airborne = false
  const animation = new Animator()
  const cloth = mantle(rig)
  function reset(place: 'course' | 'pier' | 'trail') {
    const course = place === 'course'
    vale.showLab(course)
    document.querySelector('#lab')!.textContent = course
      ? 'Trail (H)'
      : 'Course (T)'
    motor = course ? training : outside
    residents?.setVisible(!course)
    if (place === 'trail')
      motor.reset(trailhead, vale.land.height(trailhead.x, trailhead.z))
    else motor.reset(course ? lab : spawn)
    airborne = false
    view.reset()
    input.clear()
    panel.live()
  }
  const input = keyboard(reset)
  const panel = labPanel(
    () => reset(motor === training ? 'trail' : 'course'),
    input.clear,
  )
  // Saving: IndexedDB where available, autosave every minute of play and
  // when the page is hidden, a manual slot in the pause menu.
  const store =
    typeof indexedDB === 'undefined'
      ? new MemorySaveStore()
      : new IndexedDbSaveStore()
  const saver = new Saver(store, (slot, label) =>
    snapshot(
      game,
      {
        position: [outside.current.x, outside.current.y, outside.current.z],
        facing: outside.current.yaw,
      },
      slot,
      label,
    ),
  )
  function refreshBelongings() {
    worn?.sync(bag.equipment)
    belongings.refresh()
  }
  const menu = menus(
    {
      newGame() {
        resetGame(game)
        refreshBelongings()
        reset('trail')
        residents?.village.syncSchedule(cycle.clock.state.seconds, true)
      },
      async continueGame(file) {
        try {
          const at = load(game, file)
          refreshBelongings()
          reset('trail')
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
    },
    {
      canPause: () =>
        !talking?.active &&
        !belongings.active &&
        !map.active &&
        !holding.active,
    },
  )
  const holding = holdingPanel(game, input.clear, refreshBelongings)
  const map = localMap(
    vale.land,
    standing,
    () =>
      !menu.active &&
      !talking?.active &&
      !belongings.active &&
      !holding.active &&
      motor === outside,
    input.clear,
    () => barleyStatus(game),
  )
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
      cycle.clock.step(step)
      physics.step(step)
      // In a conversation the player stands still.
      const held =
        talking?.active ||
        belongings.active ||
        menu.active ||
        map.active ||
        holding.active
      if (held) input.clear()
      else {
        game.playSeconds += step
        saver.tick(step)
      }
      if (preview !== 'Live') input.clear()
      else if (
        motor.step(step, {
          ...input.read(view.yaw),
          speedScale: motor === outside && wellFed(game) ? 1.08 : 1,
        })
      ) {
        input.clear()
        airborne = false
        view.reset()
      }
      if (residents && motor === outside) {
        residents.step(step, motor.current, cycle.clock.state.seconds)
        outside.setResidents(residents.bodies())
      }
    })
    marker.position.y = physics.sampleHeight(marker.name, alpha)
    water.material.uniforms.time!.value += Math.min(dt, 0.1)
    const pose = motor.sample(preview === 'Live' ? alpha : 1)
    map.update(pose)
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
    const frame = Math.min(dt, 0.1)
    time.value += frame
    cycle.sync()
    changeWeather(frame, pose, motor === training)
    backdrop.position.set(pose.x, 0, pose.z)
    water.visible = pose.z < 230
    vale.update(pose.x, pose.z, settings)
    light.target.position.set(pose.x, pose.y, pose.z)
    light.position
      .copy(light.target.position)
      .addScaledVector(light.userData.direction, 60)
    body.position.set(pose.x, pose.y - 0.015, pose.z)
    body.rotation.y = pose.yaw
    body.visible = view.follow(pose, motor, frame) > 0.48
    if (!panel.paused) {
      if (motor === outside) residents?.update(alpha, pose, frame)
      talking?.update(
        pose,
        view.yaw,
        motor === outside &&
          preview === 'Live' &&
          !map.active &&
          !holding.active &&
          !menu.active &&
          !belongings.active,
      )
      const phase = meshy ? meshy.phase : animation.phase
      if (meshy) meshy.update(pose, frame, (x, y, z) => motor.floor(x, y, z))
      else
        animation.update(rig, pose, frame, preview, (x, y, z) =>
          motor.floor(x, y, z),
        )
      const next = meshy ? meshy.phase : animation.phase
      if (
        preview === 'Live' &&
        pose.grounded &&
        (airborne || (pose.speed > 0.12 && contact(phase, next)))
      ) {
        playStep(pose, motor === training, airborne)
      }
      airborne = preview === 'Live' && !pose.grounded
      if (!meshy)
        cloth(
          frame,
          pose.yaw,
          animation.velocity,
          preview === 'Live' ? pose.vy : 0,
        )
    }
    shadow.visible = pose.grounded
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
    const status = !pose.grounded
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
            pose.speed.toFixed(1) +
            ' m/s' +
            hint
        : 'Inspect · ' + preview,
    )

    renderer.info.reset()
    post.draw(scene, view.enhanced)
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
