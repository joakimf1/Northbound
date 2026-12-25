import { MathUtils, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { Models } from '../assets/models.ts'
import { characterUrl } from '../character/character-files.ts'

const models = new Models(
  new Map([
    [
      'huldra',
      {
        url: characterUrl('huldra.glb'),
        metersPerUnit: 1,
        rigId: 'grove-v1',
        attribution: 'Original Northbound character and materials, tools/huldra/build.mjs',
      },
    ],
  ]),
)
export const huldra = () => models.instantiate('huldra')

const { sin, cos, PI } = Math
const ease = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b)
const wrap = (a: number) => Math.atan2(sin(a), cos(a))

// The first look is face to face. She turns to show the hollow after
// a quiet approach, or turns away for good at the end of an audience.
export function grovePose(model: Object3D) {
  const joint = (name: string) => model.getObjectByName(name)!
  const balance = joint('Balance'),
    chest = joint('Breath'),
    head = joint('Gaze'),
    lids = joint('Blink')
  const tail = joint('Swish'),
    middle = joint('Sweep'),
    brush = joint('Brush')
  const sides = ['L', 'R'].map((side, i) => {
    const foot = joint('Foot' + side)
    return {
      sign: i ? -1 : 1,
      foot,
      rest: foot.position.clone(),
      elbow: joint('Elbow' + side),
      arm: joint('Arm' + side),
      curl: joint('Curl' + side),
    }
  })
  const finishes: MeshStandardMaterial[] = []
  model.traverse((m) => {
    if (!(m instanceof Mesh && m.material instanceof MeshStandardMaterial)) return
    const material = m.material.clone()
    m.material = material
    if (material.name === 'Eye') material.emissive.setHex(0x041508)
    finishes.push(material)
  })
  let age = 0,
    near = 0,
    leave = 0,
    bearing = 0,
    seen = false
  const restY = balance.position.y
  return {
    reset() {
      age = near = leave = 0
      seen = false
    },
    update(dt: number, yaw: number, range: number, height: number, departing: boolean) {
      if (!seen) {
        bearing = yaw
        seen = true
        // Loading the grove with a drawn bow must not summon her.
        if (departing) leave = 3
      }
      age += dt
      if ((range < 4.6 || near > 0) && !departing) near += dt
      if (range > 6 && near % 17 > 9.12) near = 0
      if (departing) leave += dt
      else if (leave > 0) {
        leave = near = age = 0
        bearing = yaw
      }
      const fade = 1 - ease(1.72, 2.48, leave)
      const phase = near % 17
      const watch = ease(3.4, 5.05, phase) - ease(7.3, 9.12, phase)
      const turn = Math.max(watch, ease(0.08, 1.39, leave))
      const step = sin(PI * turn)
      const look = wrap(yaw - bearing)
      bearing += look * (1 - Math.exp(-dt * 3)) * (1 - turn)
      model.rotation.y = bearing + turn * 2.86
      const breath = sin(2.12 * age),
        sway = sin(age * 1.37)
      const down = Math.atan2(1.58 - height, Math.max(0.65, range))
      balance.position.y = restY + 0.0018 * breath - 0.017 * step * step
      balance.rotation.set(0.009 * breath, -0.14 * step, 0.018 * sway)
      chest.rotation.set(-0.022 * breath, 0.22 * step, 0.014 * cos(age))
      head.rotation.set(
        MathUtils.clamp(down, -0.2, 0.23) * (1 - turn) + 0.025 * sin(2.4 * age),
        MathUtils.clamp(look, -0.48, 0.48) * (1 - turn) - 0.61 * turn + 0.19 * step,
        0.056 * sin(age * 0.83) - 0.061 * turn,
        'YXZ',
      )
      const blink = (age + 1.24) % 4.17
      lids.scale.y = 1 - 0.97 * (ease(0, 0.078, blink) - ease(0.081, 0.195, blink))
      for (const { sign, arm, elbow, curl, foot, rest } of sides) {
        curl.rotation.z = 0.044 * sin(age * 2.45 + sign) + 0.14 * step
        curl.rotation.x = -0.055 + 0.022 * cos(age * 2.1 + sign)
        const beckon = sign < 0 ? (ease(1.35, 2.44, phase) - ease(2.85, 4.21, phase)) * (1 - turn) : 0
        arm.rotation.x = 0.028 - 0.035 * sin(age * 1.6 + sign) - step * (0.12 + 0.09 * sign) - 0.31 * beckon
        elbow.rotation.x = -(sign === 1 ? 0.19 : 0.31) - 0.09 * breath - 0.87 * beckon
        elbow.rotation.z = -sign * (0.012 + 0.39 * beckon)
        elbow.rotation.y = -sign * (0.12 + 0.74 * beckon)
        arm.rotation.z = sign * (0.057 + 0.021 * breath + step * 0.08)
        // Stagger the feet in four short pivot steps. At either end the
        // sole returns exactly to the level patch beneath the grove.
        const beat = (turn * 2 + (sign === 1 ? 0 : 0.5)) % 1
        const lift = sin(PI * Math.min(1, beat * 2)) ** 2
        foot.position.copy(rest)
        foot.position.y += 0.043 * lift
        foot.position.z += sign * 0.038 * sin(beat * 2 * PI) * step
        foot.rotation.y = sign * 0.1 - 0.28 * sin(beat * 2 * PI) * step
      }
      tail.rotation.y = 0.28 * sin(age * 1.84) - 0.18 * step
      middle.rotation.y = 0.31 * sin(age * 1.84 - 0.69)
      brush.rotation.z = 0.26 * cos(age * 1.84 - 1.5)
      const opacity = fade * ease(0, 0.42, age)
      const fading = opacity < 1
      for (const m of finishes) {
        m.opacity = opacity
        if (m.transparent !== fading) {
          m.transparent = fading
          m.needsUpdate = true
        }
      }
      return opacity
    },
  }
}
