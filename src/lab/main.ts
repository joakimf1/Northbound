// Character lab entry point: wires simulation, input, camera and rendering.
import '../ui/style.css'
import '../ui/lab.css'
import * as T from 'three'
import { FixedClock } from '../core/clock.ts'
import { FollowCamera } from '../core/follow-camera.ts'
import { CharacterController } from '../characters/controller.ts'
import { createPlaceholderAvatar } from '../characters/placeholder-avatar.ts'
import { DesktopInput } from '../input/desktop.ts'
import { loadRapier, PhysicsScene } from '../physics/rapier.ts'
import { createLabLayout } from '../world/lab-layout.ts'
import { createLabScene } from '../world/lab-scene.ts'
import { createStats } from '../ui/stats.ts'
import { createLabHud } from '../ui/lab-hud.ts'

const capsule = { radius: 0.3, height: 1.8 }
const frameCaps = [0, 30, 60] as const

async function start() {
  const canvas = document.querySelector('canvas')!
  const status = document.querySelector<HTMLElement>('#character')!
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.info.autoReset = false
  const stats = createStats(renderer)
  const layout = createLabLayout()
  const { scene, followSun, updateLabels } = createLabScene(layout)
  status.textContent = 'Loading physics…'
  const physics = new PhysicsScene(await loadRapier(), layout.blocks)
  const [x, y, z] = layout.spawn
  const spawn = { x, y, z }
  const hero = new CharacterController(
    'lab:player',
    physics.createCharacter(capsule, spawn),
    { spawn, killHeight: layout.killHeight },
  )
  const avatar = createPlaceholderAvatar(capsule)
  scene.add(avatar)
  const follow = new FollowCamera()
  const camera = follow.camera
  const input = new DesktopInput(canvas)
  const hud = createLabHud(status)
  const clock = new FixedClock()
  const probe = physics.clearance.bind(physics)

  // Return focus to the scene so Space jumps instead of pressing the button.
  for (const button of document.querySelectorAll('button')) {
    button.addEventListener('click', () => button.blur())
  }
  document.querySelector('#respawn')!.addEventListener('click', () => {
    hero.respawn()
  })
  let cap = 0
  const capButton = document.querySelector<HTMLButtonElement>('#cap')!
  capButton.addEventListener('click', () => {
    cap = frameCaps[(frameCaps.indexOf(cap as 0) + 1) % frameCaps.length]!
    capButton.textContent = 'Frame cap: ' + (cap ? cap + ' fps' : 'off')
  })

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
  const pose = { x: 0, y: 0, z: 0, facing: 0 }
  renderer.setAnimationLoop((now) => {
    if (document.hidden) return
    // The frame cap emulates slower displays for stride and contact checks.
    if (cap && now - last < 1000 / cap - 1) return
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    const look = input.takeLook()
    follow.look(look.x, look.y, look.zoom)
    const intent = input.sample(follow.heading)
    let stepped = false
    const alpha = clock.advance(dt, (step) => {
      hero.step(intent, step)
      intent.jump = false
      stepped = true
    })
    if (stepped) input.consumeJump()
    hero.pose(alpha, pose)
    avatar.position.set(pose.x, pose.y, pose.z)
    avatar.rotation.y = pose.facing
    follow.update(pose, Math.min(dt, 0.1), probe)
    followSun(pose.x, pose.y, pose.z)
    updateLabels(camera.position)
    renderer.info.reset()
    renderer.render(scene, camera)
    stats(dt)
    hud(dt, hero, input)
  })
  document.body.dataset.ready = 'true'
}

start().catch((error) => {
  const alert = document.querySelector('p')!
  alert.hidden = false
  alert.textContent =
    'Unable to start the character lab. Check WebGL 2 support and hardware acceleration.'
  console.error(error)
})
