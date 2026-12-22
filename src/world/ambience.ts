import { day, lamps as lampLevel } from './daylight.ts'
import * as T from 'three'
import { flock } from './birds.ts'
import { hut, random } from './cove.ts'

function plume() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!,
    rng = random(201)
  for (let i = 0; i < 48; i++) {
    const x = 64 + (rng() - 0.5) * 59,
      y = 64 + (rng() - 0.5) * 59
    const g = ctx.createRadialGradient(x, y, 0, x, y, 12 + rng() * 22)
    g.addColorStop(0, '#f1ece539')
    g.addColorStop(1, '#faf5ed00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  }
  return new T.CanvasTexture(c)
}

export function ambience(lamps: T.PointLight[]) {
  const root = new T.Group(),
    map = plume()
  const smoke = Array.from({ length: 16 }, () => {
    const puff = new T.Sprite(
      new T.SpriteMaterial({ map, depthWrite: false, color: 0x787476 }),
    )
    root.add(puff)
    return puff
  })
  const fire = new T.InstancedMesh(
    new T.SphereGeometry(1, 9, 7),
    new T.MeshBasicMaterial({ color: new T.Color(6, 2.5, 0.4) }),
    lamps.length,
  )
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: new T.Color(5, 1.2, 0.12) }),
    lamps.length * 7,
  )
  // A spark drifting past the lens would fill the picture.
  sparks.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      if (length((modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz) < 1.6) gl_Position = vec4(2., 2., 2., 1.);`)
  }
  fire.frustumCulled = sparks.frustumCulled = false
  root.add(fire, sparks)
  const temp = new T.Object3D()
  const gulls = flock('gull', 5, false)
  root.add(gulls.root)
  const body = new T.Object3D()
  body.scale.setScalar(1.25)
  function update(t: number, windScale = 1) {
    // In rough weather the flock rides the wind farther out and flies lower.
    const rough = T.MathUtils.smoothstep(windScale, 1.15, 2.3)
    const retreat = rough * 28 + (1 - day.value) * 20
    gulls.begin()
    for (let i = 0; i < 5; i++) {
      const a = t * 0.117 + i * 0.102
      const x = 29 * Math.sin(a) + i * 1.2 - 16, z = -29 - retreat + 12 * Math.cos(a) - i * 2
      body.position.set(x, 8.6 - 3 * rough + Math.sin(a * 3 + i) * 1.3 + i * 0.58, z)
      // They fly nose first, banked into the turn and pitching as they climb.
      body.rotation.set(-0.09 * Math.cos(a * 3 + i), Math.atan2(29 * Math.cos(a), -12 * Math.sin(a)), -0.16 + 0.12 * Math.sin(a * 3 + i), 'YXZ')
      body.updateMatrix()
      // A few beats, then a glide.
      const beating = Math.max(0, Math.sin(t * 0.9 + i * 1.7))
      gulls.add(body.matrix, { open: 1, beat: t * 2.6 + i * 0.37, flap: 0.75 * Math.min(1, beating * 2.2), look: 0.35 * Math.sin(t * 0.6 + i * 2), nod: 0.18 })
    }
    gulls.end()
    const wind = windScale * (0.82 + 0.24 * Math.sin(t * 0.71))
    smoke.forEach((p, i) => {
      const age = (t * 0.18 + i / smoke.length) % 1
      p.position.set(
        hut.x + 1.3 + age * age * wind * 4.4,
        hut.y + 5.81 + age * 5.4,
        hut.z - 0.65 + 0.48 * age * Math.sin(t + age * 7),
      )
      p.scale.setScalar(0.65 + age * 3)
      p.material.rotation = age * 2 + t * 0.18 + i
      p.material.opacity =
        (0.12 + 0.43 * day.value) * Math.sin(Math.PI * age) ** 0.65
    })
    fire.visible = sparks.visible = lampLevel.value > 0.15
    lamps.forEach((l, i) => {
      const f = Math.sin(t * 16 + i) + 0.45 * Math.sin(t * 23 + i)
      temp.position.copy(l.position)
      temp.scale.set(0.074, 0.129 + 0.022 * f, 0.074)
      temp.rotation.set(0, 0, 0.14 * f)
      temp.updateMatrix()
      fire.setMatrixAt(i, temp.matrix)
      for (let j = 0; j < 7; j++) {
        const age = (t * (0.62 + j * 0.055) + j * 0.37 + i * 0.23) % 1
        temp.position.copy(l.position)
        temp.position.y += 0.18 + age * (0.47 + 0.082 * j)
        temp.position.x += age * (wind * 0.22 + 0.11 * Math.sin(j + t * 5))
        temp.position.z += age * 0.19 * Math.cos(j * 4 + t)
        temp.scale.set(0.012, 0.029, 0.012).multiplyScalar(1 - age)
        temp.updateMatrix()
        sparks.setMatrixAt(i * 7 + j, temp.matrix)
      }
    })
    fire.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true
  }
  return { root, update }
}
