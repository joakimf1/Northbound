import { grovePose, huldra } from './huldra.ts'
import { trollFace } from './troll-face.ts'
import { trollPose } from './troll-pose.ts'
import type { Encounters } from './encounters.ts'
import { wisps } from './wisps.ts'
import * as T from 'three'
import { figure } from '../character/figure-models.ts'
import { frostfang } from '../character/sparring-partner.ts'
import { stone } from '../world/fjord-forms.ts'
import { project, surface } from '../world/grain.ts'
import { bed, below, distance, type Ground, type Point } from './layout.ts'
import { manifests, remembered, spirits } from './lore.ts'
import type { GameState } from '../save/session.ts'
import type { ResidentBody } from '../character/motor.ts'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
function anchor(model: T.Object3D, pattern: RegExp) {
  let joint: T.Object3D = model
  model.traverse((o) => {
    if (o instanceof T.Bone && pattern.test(o.name)) joint = o
  })
  // Author in the standing figure's metre space before the first mixer pose.
  const frame = new T.Group()
  model.add(frame)
  joint.attach(frame)
  return frame
}

function mane(model: T.Object3D) {
  const head = anchor(model, /Head$/),
    chest = anchor(model, /Spine2$/)
  const granite = new T.MeshStandardMaterial({ ...surface('rock'), color: 0x7f8375 })
  const moss = new T.MeshStandardMaterial({ ...surface('earth'), color: 0x56603a })
  const amber = new T.MeshStandardMaterial({ color: 0xd29a46, emissive: 0xb35912 })
  let seed = 51
  function boulder(
    frame: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material = granite,
  ) {
    const g = stone(seed++, false, material === granite ? 10 : 6)
      .scale(w, h, d)
      .translate(x, y, z)
    const mesh = new T.Mesh(project(g), material)
    mesh.castShadow = true
    frame.add(mesh)
  }
  head.add(trollFace())
  for (const sign of [-1, 1]) {
    boulder(head, sign * 0.067, 1.77, 0.167, 0.018, 0.009, 0.013, amber)
    boulder(head, sign * 0.163, 1.746, 0.04, 0.062, 0.073, 0.034)
    boulder(chest, sign * 0.206, 1.535, -0.06, 0.187, 0.15, 0.181)
    for (let i = 0; i < 11; i++) {
      const f = i * 0.69
      boulder(
        chest,
        sign * (0.23 + 0.115 * Math.sin(f)),
        1.64 - 0.067 * Math.cos(f),
        0.113 * Math.cos(f),
        0.061,
        0.048,
        0.078,
        moss,
      )
    }
  }
  for (let i = 0; i < 9; i++)
    boulder(head, 0.118 * Math.sin(i * 0.71), 1.925, 0.09 * Math.cos(i * 0.71), 0.049, 0.044, 0.064, moss)
}

export function witnesses(game: GameState, ground: Ground, encounters: Encounters) {
  const root = new T.Group(),
    bodies: ResidentBody[] = []
  const lights = wisps(root, ground)
  const views = spirits.map((s) => {
    const group = new T.Group(),
      { x, z } = s.at
    const y = s.under ? bed(x, z) : ground(x, z)
    const giant = s.id === 'troll'
    group.name = 'ravnhavn:hollows/' + s.id
    group.position.set(x, y, z)
    if (giant) group.scale.setScalar(1.73)
    root.add(group)
    let fade = 1
    let pose: ReturnType<typeof trollPose> | undefined
    let loading = false,
      mixer: T.AnimationMixer | undefined,
      maiden: ReturnType<typeof grovePose> | undefined
    async function load() {
      const { root: model, clips } = await (s.id === 'draug'
        ? frostfang()
        : giant
          ? figure('raider-chief/hermit')
          : huldra())
      model.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.castShadow = true
        o.frustumCulled = false
        if (o.material instanceof T.MeshStandardMaterial && s.id !== 'huldra') {
          if (!giant) o.material = o.material.clone()
          o.material.color.set(giant ? 0x837e65 : 0x91baca)
          o.material.emissive.set(giant ? 0x0a0a07 : 0x15374a)
        }
      })
      if (giant) {
        mane(model)
        pose = trollPose(model)
        encounters.ready = true
      } else if (s.id === 'huldra') maiden = grovePose(model)
      group.add(model)
      if (maiden) return
      mixer = new T.AnimationMixer(model)
      const clip =
        clips.find((c) => c.name === (giant ? 'Idle' : 'Talk')) ??
        clips.find((c) => c.name.startsWith('Idle')) ??
        clips[0]
      if (clip) mixer.clipAction(clip).play()
    }
    let audience = false
    let greeted = false
    group.visible = false
    return (p: Point, dt: number, time: number) => {
      const range = distance(s.at, p)
      const nearby = below(p) === s.under && range < 27
      const visible = nearby && (giant ? encounters.present : manifests(game, s))
      group.visible = visible
      if (s.id === 'huldra') {
        const told = remembered(game, 'huldra')
        if (nearby && range < 4 && told && !greeted && maiden && fade > 0) audience = true
        greeted = told
        if (!nearby || visible) audience = false
        group.visible = visible || audience
        lights(group.visible, encounters.hidden, time)
        if (!group.visible) maiden?.reset()
      }
      if (!group.visible) return
      if (!loading) {
        loading = true
        void load().catch((e) => console.warn('Unable to draw witness', s.name, e))
      }
      const yaw = Math.atan2(p.x - x, p.z - z)
      if (maiden) {
        fade = maiden.update(dt, yaw, range, p.y - y + 1.58, audience || encounters.hidden > 0)
        group.visible = fade > 0
        if (!group.visible && audience && dt > 0) audience = false
        if (fade > 0.75 && !audience && !encounters.hidden)
          bodies.push({ id: group.name, x, z, y, stature: 1.71 })
        return
      }
      if (s.id === 'huldra') return
      const delta = yaw - group.rotation.y
      group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (mixer ? 1 - Math.exp(-dt * 3) : 1)
      if (giant && encounters.fight.move) group.rotation.y = encounters.fight.yaw
      pose?.restore()
      mixer?.update(dt * (giant ? 0.6 : 0.88))
      pose?.pose(encounters.fight, encounters.yieldTime)
      if (mixer)
        bodies.push({
          id: group.name,
          x,
          z,
          y,
          stature: giant ? 3.2 : 1.7,
          footprint: giant ? 0.68 : undefined,
        })
    }
  })
  return {
    root,
    bodies,
    update(p: Point, enabled: boolean, dt: number, time: number) {
      root.visible = enabled
      bodies.length = 0
      if (enabled) for (const update of views) update(p, dt, time)
    },
  }
}
