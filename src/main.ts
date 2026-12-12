import './ui/style.css'
import { WebGLRenderer } from 'three'
import { createView } from './core/view.ts'
import { FixedClock } from './core/clock.ts'
import { createFjord } from './world/fjord.ts'
import { addPier } from './world/pier.ts'
import { FloatTest, type PhysicsWorld } from './world/physics.ts'
import { createStats } from './ui/stats.ts'

function start() {
  const canvas = document.querySelector('canvas')!
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.info.autoReset = false // Include the reflection pass.
  const stats = createStats(renderer)
  const { camera, controls } = createView(canvas)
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
  let last = performance.now()
  document.addEventListener('visibilitychange', () => {
    last = performance.now()
  })
  renderer.setAnimationLoop((now) => {
    if (document.hidden) return
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    const alpha = clock.advance(dt, (step) => physics.step(step))
    marker.position.y = physics.sampleHeight(marker.name, alpha)
    water.material.uniforms.time!.value += Math.min(dt, 0.1)
    controls.update()
    renderer.info.reset()
    renderer.render(scene, camera)
    stats(dt)
  })
}

try {
  start()
} catch (error) {
  const alert = document.querySelector('p')!
  alert.hidden = false
  alert.textContent =
    'Unable to start Northbound. Check WebGL 2 support and hardware acceleration.'
  console.error(error)
}
