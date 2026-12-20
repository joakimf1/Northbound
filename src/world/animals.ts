// The smallholding's sheep and hens and the ravens of Ravnhavn in the game.
// Behaviour lives in herd.ts and ravens.ts; this file loads the Blender parts
// (tools/animals_model.py), draws every part of a kind as one instanced mesh
// (main view only: they are too small for the water's reflection), tints
// wool and feathers per animal and plays their calls.
import * as T from 'three'
import { Models } from '../assets/models.ts'
import { regionHeight } from './region.ts'
import { iron, vik, sites } from './hrafnfjord.ts'
import { Herd, henKind, sheepKind, type Beast } from './herd.ts'
import { Rookery, perches, type Perch } from './ravens.ts'
import { bautaStone } from './routes.ts'
import { animalSounds, type AnimalSound } from './animal-sounds.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'

const url = '/assets/animals/animals.glb'
const models = new Models(
  new Map([
    [
      'animals',
      {
        url,
        metersPerUnit: 1,
        attribution: 'Northbound, made in Blender by tools/animals_model.py',
      },
    ],
  ]),
)

/** Villsau colours: mostly white, some grey, brown and black. */
const fleeces = [0xf2ede2, 0xf6f1e6, 0x9a948b, 0x6d5241, 0x2c2724, 0xece5d6, 0xe8e2d4]
/** Hens: white, brown, speckled grey; the cockerel is red-brown. */
const plumage = [0xf4efe4, 0xa4643a, 0x8a8478, 0xb87742, 0xefe7d6, 0x5a4a3c, 0x9c4a24]

/** Joints, metres in the animal's frame (see tools/animals_model.py). */
const sheepJoints = {
  height: 0.6,
  neck: new T.Vector3(0, 0.14, 0.4),
  hips: [
    new T.Vector3(0.13, -0.16, 0.29),
    new T.Vector3(-0.13, -0.16, 0.29),
    new T.Vector3(0.13, -0.16, -0.29),
    new T.Vector3(-0.13, -0.16, -0.29),
  ],
}
const henJoints = {
  height: 0.2,
  neck: new T.Vector3(0, 0.07, 0.09),
  hips: [new T.Vector3(0.045, -0.06, -0.01), new T.Vector3(-0.045, -0.06, -0.01)],
}
const ravenShoulders = [new T.Vector3(0.05, 0.03, 0.04), new T.Vector3(-0.05, 0.03, 0.04)]
/** A common raven: about 0.6 m long with a 1.25 m span. */
const ravenSize = 1.3

/**
 * A material whose near-white vertex colours (wool, feathers) are multiplied
 * by a per-instance tint; darker colours (faces, legs, beaks) are kept.
 */
function tinted(source: T.Material) {
  const m = (source as T.MeshStandardMaterial).clone()
  m.vertexColors = true
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tint;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        float pale = smoothstep(.45, .7, min(vColor.r, min(vColor.g, vColor.b)));
        vColor.rgb *= mix(vec3(1.), tint, pale);`,
      )
  }
  m.customProgramCacheKey = () => 'northbound-tint'
  return m
}

function parts(root: T.Object3D) {
  const found = new Map<string, T.Mesh>()
  root.traverse((o) => {
    if ((o as T.Mesh).isMesh) found.set(o.name, o as T.Mesh)
  })
  return found
}

class Batch {
  readonly mesh: T.InstancedMesh
  private readonly tints: T.InstancedBufferAttribute
  private used = 0

  constructor(source: T.Mesh, count: number, shadows: boolean) {
    const geometry = source.geometry.clone()
    this.tints = new T.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3)
    geometry.setAttribute('tint', this.tints)
    this.mesh = new T.InstancedMesh(geometry, tinted(source.material as T.Material), count)
    this.mesh.castShadow = shadows
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.layers.set(1)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.count = 0
  }

  begin() {
    this.used = 0
  }

  add(matrix: T.Matrix4, tint?: T.Color) {
    const i = this.used++
    this.mesh.setMatrixAt(i, matrix)
    if (tint) this.tints.setXYZ(i, tint.r, tint.g, tint.b)
  }

  end() {
    this.mesh.count = this.used
    this.mesh.instanceMatrix.needsUpdate = true
    this.tints.needsUpdate = true
  }
}

export interface Listener {
  x: number
  y: number
  z: number
  /** The camera's yaw (radians, 0 = looking along -z), for left and right. */
  yaw: number
}

export async function loadAnimals(
  scene: T.Scene,
  height: (x: number, z: number) => number,
) {
  const { root: model } = await models.instantiate('animals')
  model.updateMatrixWorld(true)
  const found = parts(model)
  const part = (name: string) => {
    const mesh = found.get(name)
    if (!mesh) throw new Error('animals.glb lacks ' + name)
    return mesh
  }

  const sheep = new Herd(sheepKind, 7, 3, 2)
  const hens = new Herd(henKind, 7, 11)
  // Only one yard is in range at a time. Reuse the same instanced batches.
  const fold = sites.find(site => site.id === 'sheep')!
  const holding = { x: -14, z: 65 }
  const flocks = [
    { centre: holding, sheep, hens },
    { centre: vik, hens: new Herd({ ...henKind, obstacles: [],
      area: [[1158,15],[1162,15],[1162,20],[1158,21]], roost: {x:1158,z:20} }, 5, 43) },
    { centre: iron, sheep: new Herd({ ...sheepKind, obstacles: [],
      area: [[612,1175],[620,1175],[619,1181],[612,1181]] }, 5, 52, 1) },
    { centre: fold, sheep: new Herd({ ...sheepKind, obstacles: [],
      area: [[696,320.9],[702,320.9],[702,322.8],[696,322.8]] }, 4, 17, 1) },
  ]
  function settle(hour: number) {
    for (const flock of flocks) {
      flock.sheep?.seek(hour)
      flock.hens?.seek(hour)
    }
  }
  // The last hen is the cockerel: a little larger and red-brown.
  hens.beasts[6]!.scale = 1.22
  const spots: Perch[] = perches.map((p) =>
    p.id === 'memorial-stone' ? { ...p, x: bautaStone.x, z: bautaStone.z } : { ...p },
  )
  const rooks = new Rookery(spots, 3, 71, (x, z) => height(x, z))

  const batches = {
    sheepBody: new Batch(part('sheep-body'), sheep.beasts.length, true),
    sheepHead: new Batch(part('sheep-head'), sheep.beasts.length, true),
    sheepLeg: new Batch(part('sheep-leg'), sheep.beasts.length * 4, false),
    henBody: new Batch(part('chicken-body'), hens.beasts.length, false),
    henHead: new Batch(part('chicken-head'), hens.beasts.length, false),
    henLeg: new Batch(part('chicken-leg'), hens.beasts.length * 2, false),
    ravenBody: new Batch(part('raven-body'), rooks.birds.length+2, true),
    wingLeft: new Batch(part('raven-wing-left'), rooks.birds.length+2, true),
    wingRight: new Batch(part('raven-wing-right'), rooks.birds.length+2, true),
  }
  const group = new T.Group()
  group.name = 'ravnhavn:animals'
  for (const b of Object.values(batches)) group.add(b.mesh)
  scene.add(group)

  const colour = (hex: number) => new T.Color(hex).convertSRGBToLinear()
  const sheepTint = sheep.beasts.map((_, i) => colour(fleeces[i % fleeces.length]!))
  const henTint = hens.beasts.map((_, i) => colour(plumage[i % plumage.length]!))

  // Perch heights: drop a ray onto each roof or stone once it is in the scene.
  const ray = new T.Raycaster()
  ray.layers.enableAll()
  const down = new T.Vector3(0, -1, 0)
  let probe = 0
  function findPerches() {
    const targets: T.Object3D[] = []
    scene.traverse((o) => {
      const mesh = o as T.Mesh
      if (
        mesh.isMesh &&
        !(mesh as T.InstancedMesh).isInstancedMesh &&
        !(mesh as T.SkinnedMesh).isSkinnedMesh &&
        o !== group &&
        !o.name.startsWith('ravnhavn:animals')
      )
        targets.push(o)
    })
    for (const p of spots) {
      if (p.y !== undefined) continue
      ray.set(new T.Vector3(p.x, 60, p.z), down)
      ray.far = 80
      const hit = ray.intersectObjects(targets, false)[0]
      const ground = height(p.x, p.z)
      // A roof must stand above the ground; the stone may be low.
      if (hit && hit.point.y > ground + (p.id === 'memorial-stone' ? 0.5 : 1.4))
        p.y = hit.point.y + 0.02
    }
  }

  const call = animalSounds()
  const matrix = new T.Matrix4(),
    body = new T.Matrix4(),
    local = new T.Matrix4()
  const q = new T.Quaternion(),
    e = new T.Euler(),
    v = new T.Vector3(),
    s = new T.Vector3()

  function hear(kind: AnimalSound, x: number, y: number, z: number, at: Listener, strength = 1) {
    const dx = x - at.x,
      dz = z - at.z
    const distance = Math.hypot(dx, y - at.y, dz)
    // The camera looks along (-sin yaw, -cos yaw); its right is (cos, -sin).
    const side = (dx * Math.cos(at.yaw) - dz * Math.sin(at.yaw)) / (Math.hypot(dx, dz) || 1)
    call(kind, distance, side, strength)
  }

  /** A body frame on the ground: yaw, the slope's pitch and roll, a bob. */
  function frame(b: Beast, rise: number, lift: number, ground: typeof height) {
    const k = b.scale
    const ahead = 0.35 * k
    const fx = Math.sin(b.yaw),
      fz = Math.cos(b.yaw)
    const y = ground(b.x, b.z)
    const pitch = Math.atan2(ground(b.x + fx * ahead, b.z + fz * ahead) - ground(b.x - fx * ahead, b.z - fz * ahead), 2 * ahead)
    const roll = Math.atan2(ground(b.x + fz * 0.2, b.z - fx * 0.2) - ground(b.x - fz * 0.2, b.z + fx * 0.2), 0.4)
    e.set(-pitch, b.yaw, roll * 0.6, 'YXZ')
    q.setFromEuler(e)
    v.set(b.x, y + (rise + lift) * k, b.z)
    s.setScalar(k)
    return body.compose(v, q, s)
  }

  function joint(parent: T.Matrix4, at: T.Vector3, rx: number, ry = 0, rz = 0) {
    e.set(rx, ry, rz, 'YXZ')
    q.setFromEuler(e)
    local.compose(at, q, s.setScalar(1))
    return matrix.multiplyMatrices(parent, local)
  }

  let last = -1, circle=0, following=0
  return {
    group,
    /** Puts everyone where they belong at this hour (a load or a time skip). */
    seek(seconds: number) {
      const hour = (seconds % SECONDS_PER_DAY) / 3600
      settle(hour)
    },
    update(
      dt: number,
      seconds: number,
      player: { x: number; y: number; z: number; speed: number },
      listener: Listener,
      omen=false,
    ) {
      const hour = (seconds % SECONDS_PER_DAY) / 3600
      if (last < 0 || Math.abs(seconds - last) > 900) {
        settle(hour)
      }
      last = seconds
      if ((probe -= dt) <= 0) {
        probe = 2
        if (spots.some((p) => p.y === undefined)) findPerches()
      }

      const flock = flocks.find(({centre}) => Math.hypot(player.x - centre.x, player.z - centre.z) < 110)
      for (const batch of Object.values(batches)) batch.begin()
      if (flock) {
        const { sheep, hens } = flock
        const ground = flock.centre === holding ? height : regionHeight
        sheep?.step(dt, player, hour)
        hens?.step(dt, player, hour)
        for (const b of sheep?.beasts ?? []) {
          const lie = b.rest
          const trot = Math.min(1, b.speed / 1.2)
          const bob = Math.abs(Math.sin(b.gait * Math.PI * 2)) * 0.035 * trot
          const parent = frame(b, sheepJoints.height * (1 - 0.52 * lie), bob, ground).clone()
          batches.sheepBody.add(parent, sheepTint[b.id])
          // Head down to graze, up to watch; a little sway while chewing.
          const graze = b.head * (1 - lie * 0.5)
          const chew = Math.sin(seconds * 3.1 + b.id) * 0.05 * graze
          batches.sheepHead.add(
            joint(parent, sheepJoints.neck, 1.05 * graze - 0.2 * (1 - graze) + chew, chew * 2),
            sheepTint[b.id],
          )
          sheepJoints.hips.forEach((hip, i) => {
            const pair = i === 0 || i === 3 ? 0 : 0.5
            const swing = Math.sin((b.gait + pair) * Math.PI * 2) * (0.45 + 0.25 * trot) * Math.min(1, b.speed * 3)
            // Lying, the legs fold under the body.
            const fold = lie * (i < 2 ? -1.45 : 1.45)
            batches.sheepLeg.add(joint(parent, hip, swing + fold), sheepTint[b.id])
          })
          if (b.startled && Math.random() < 0.6)
            hear(b.scale < 0.8 ? 'lamb' : 'bleat', b.x, ground(b.x, b.z) + 0.6, b.z, listener)
          else if (b.called)
            hear(b.scale < 0.8 ? 'lamb' : 'bleat', b.x, ground(b.x, b.z) + 0.6, b.z, listener, 0.7)
        }
        for (const b of hens?.beasts ?? []) {
          if (b.inside) continue
          const run = Math.min(1, b.speed / 0.8)
          // A hen's head bobs with each step and pecks while she grazes.
          const bob = Math.abs(Math.sin(b.gait * Math.PI * 2)) * 0.012
          const parent = frame(b, henJoints.height, bob, ground).clone()
          batches.henBody.add(parent, henTint[b.id])
          batches.henHead.add(
            joint(parent, henJoints.neck, 1.2 * b.head - 0.15 * run, Math.sin(seconds * 2 + b.id * 3) * 0.4 * (1 - b.head)),
            henTint[b.id],
          )
          henJoints.hips.forEach((hip, i) => {
            const swing = Math.sin((b.gait + i * 0.5) * Math.PI * 2) * 0.7 * Math.min(1, b.speed * 4)
            batches.henLeg.add(joint(parent, hip, swing), henTint[b.id])
          })
          if (b.startled) hear('cackle', b.x, ground(b.x, b.z) + 0.3, b.z, listener)
          else if (b.called) hear('cluck', b.x, ground(b.x, b.z) + 0.3, b.z, listener, 0.7)
        }
      }

      rooks.step(dt, player)
      for (const r of rooks.birds) {
        e.set(r.pitch, r.yaw, 0, 'YXZ')
        q.setFromEuler(e)
        v.set(r.x, r.y + 0.11 * ravenSize, r.z)
        const parent = body.compose(v, q, s.setScalar(ravenSize)).clone()
        batches.ravenBody.add(parent)
        // Folded along the back when perched; beating or gliding in flight.
        const beat = Math.sin(r.beat * Math.PI * 2) * 0.9 * r.flap
        const open = r.spread
        ravenShoulders.forEach((shoulder, i) => {
          const side = i === 0 ? 1 : -1
          const fold = (1 - open) * 1.35
          const m = joint(parent, shoulder, (1 - open) * 0.25, side * fold, side * (beat + (1 - open) * 0.15))
          ;(i === 0 ? batches.wingLeft : batches.wingRight).add(m)
        })
        if (r.tookOff) hear('wings', r.x, r.y, r.z, listener)
        if (r.cawed) hear('caw', r.x, r.y, r.z, listener)
      }
      const byStone = Math.hypot(player.x-bautaStone.x, player.z-bautaStone.z)<28
      if(omen && byStone) following=4
      else following=Math.max(0,following-dt)
      circle+=dt
      if(following && byStone) for(const offset of [0,Math.PI]){
        const a=circle*.93+offset
        const x=bautaStone.x+4*Math.sin(a), z=bautaStone.z+4*Math.cos(a)
        const h=height(bautaStone.x,bautaStone.z)+3.6+.35*Math.sin(2*a)+Math.max(0,3-following)*3
        v.set(x,h,z)
        q.setFromEuler(e.set(0,a+Math.PI/2,-.24,'YXZ'))
        const parent=body.compose(v,q,s.setScalar(ravenSize)).clone()
        batches.ravenBody.add(parent)
        const beat=Math.sin(circle*18+offset)*.45
        batches.wingLeft.add(joint(parent,ravenShoulders[0]!,0,0,beat))
        batches.wingRight.add(joint(parent,ravenShoulders[1]!,0,0,-beat))
      }
      for (const b of Object.values(batches)) b.end()
    },
    /** Splashes from the fjord's fish, played where they happen. */
    splash(x: number, z: number, size: number, at: Listener) {
      hear('splash', x, 0, z, at, size)
    },
  }
}
