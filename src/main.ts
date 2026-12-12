import './ui/style.css'
import { WebGLRenderer } from 'three'
import { createView } from './core/view.ts'
import { FixedClock } from './core/clock.ts'
import { createFjord } from './world/fjord.ts'
import { addPier } from './world/pier.ts'
import { FloatTest, type PhysicsWorld } from './world/physics.ts'
import { createStats } from './ui/stats.ts'

import RAPIER from '@dimforge/rapier3d-compat'
import { Animator } from './character/animation.ts'
import { Motor } from './character/motor.ts'
import { keyboard } from './character/input.ts'
import { loadRig } from './character/rig.ts'
import { lab, spawn } from './world/course.ts'
import { addCourse, contactShadow } from './world/training.ts'
import { labPanel } from './ui/lab.ts'

async function start() {
  const canvas = document.querySelector('canvas')!
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.info.autoReset = false // Include the reflection pass.
  const stats = createStats(renderer)
  const view = createView(canvas)
  const camera = view.camera
  const { scene, water } = createFjord()
  const marker = addPier(scene)
  const physics: PhysicsWorld = new FloatTest()
  const clock = new FixedClock()
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / Math.max(1, innerHeight)
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  addCourse(scene)
  const [rig] = await Promise.all([loadRig('traveller'), RAPIER.init()])
  scene.add(rig.root)
  const shadow = contactShadow(scene)
  const motor = new Motor()
  const animation = new Animator()
  function reset(course: boolean) {
    motor.reset(course ? lab : spawn)
    view.reset()
    input.clear()
    panel.live()
  }
  const input = keyboard(reset)
  const panel = labPanel(() => reset(true), input.clear)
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
      physics.step(step)
      if (preview !== 'Live') input.clear()
      else if (motor.step(step, input.read(view.yaw))) {
        input.clear()
        view.reset()
      }
    })
    marker.position.y = physics.sampleHeight(marker.name, alpha)
    water.material.uniforms.time!.value += Math.min(dt, 0.1)
    const pose = motor.sample(preview === 'Live' ? alpha : 1)
    const frame = Math.min(dt, 0.1)
    rig.root.position.set(pose.x, pose.y - 0.015, pose.z)
    rig.root.rotation.y = pose.yaw
    rig.root.visible = view.follow(pose, motor, frame) > 0.48
    if (!panel.paused) animation.update(rig, pose, frame, preview)
    shadow.visible = pose.grounded
    shadow.position.set(pose.x, pose.y - 0.006, pose.z)
    const status = !pose.grounded
      ? 'Airborne'
      : pose.speed < 0.07
        ? 'Idle'
        : pose.speed < 2
          ? 'Walk'
          : pose.speed < 4
            ? 'Jog'
            : 'Sprint'
    const hint = pose.z > 16 ? ' · 22° / stairs / 50°' : ''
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
    renderer.render(scene, camera)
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
