// The smallholding's sheep and hens and the ravens of Ravnhavn in the game.
// Behaviour lives in herd.ts and ravens.ts, the bodies in beasts.ts and
// birds.ts; this file puts the two together and plays the calls.
import * as T from 'three'
import { regionHeight } from './region.ts'
import { iron, vik, sites } from './hrafnfjord.ts'
import { Herd, henKind, sheepKind, type Beast } from './herd.ts'
import { Rookery, perches, type Perch } from './ravens.ts'
import { bautaStone } from './routes.ts'
import { animalSounds, type AnimalSound } from './animal-sounds.ts'
import { beast, still, type Beast as Animal } from './beasts.ts'
import { flock as flockOf, poultry } from './birds.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'

/** Villsau colours: mostly white, some grey, brown and black. */
const fleeces = [0xf2ede2, 0xf6f1e6, 0x9a948b, 0x6d5241, 0x2c2724, 0xece5d6, 0xe8e2d4]
/** Hens: white, brown, speckled grey; the cockerel is red-brown. */
const plumage = [0xf4efe4, 0xa4643a, 0x8a8478, 0xb87742, 0xefe7d6, 0x5a4a3c, 0x9c4a24]

/** A common raven: about 0.6 m long with a 1.25 m span. */
const ravenSize = 1.3

export interface Listener {
  x: number
  y: number
  z: number
  /** The camera's yaw (radians, 0 = looking along -z), for left and right. */
  yaw: number
}

export function farmAnimals(
  scene: T.Scene,
  height: (x: number, z: number) => number,
) {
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

  const yard = poultry(hens.beasts.length)
  // Two more circle the memorial stone.
  const ravens = flockOf('raven', rooks.birds.length + 2)
  const group = new T.Group()
  group.name = 'ravnhavn:animals'
  group.add(yard.root, ravens.root)
  scene.add(group)

  const colour = (hex: number) => new T.Color(hex).convertSRGBToLinear()
  // One set of sheep serves every fold; the third is the ram.
  const flockDrawn: Animal[] = sheep.beasts.map((_, i) => {
    const animal = beast(i === 2 ? 'ram' : 'sheep', i)
    animal.coat.tint.value.copy(colour(fleeces[i % fleeces.length]!))
    animal.root.visible = false
    group.add(animal.root)
    return animal
  })
  const stance = still()
  const habits = sheep.beasts.map(() => ({ yaw: 0, turn: 0, look: 0 }))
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
  function frame(b: Beast, rise: number, lift: number, ground: typeof height, stoop = 0) {
    const k = b.scale
    const ahead = 0.35 * k
    const fx = Math.sin(b.yaw),
      fz = Math.cos(b.yaw)
    const y = ground(b.x, b.z)
    const pitch = Math.atan2(ground(b.x + fx * ahead, b.z + fz * ahead) - ground(b.x - fx * ahead, b.z - fz * ahead), 2 * ahead)
    const roll = Math.atan2(ground(b.x + fz * 0.2, b.z - fx * 0.2) - ground(b.x - fz * 0.2, b.z + fx * 0.2), 0.4)
    e.set(stoop - pitch, b.yaw, roll * 0.6, 'YXZ')
    q.setFromEuler(e)
    v.set(b.x, y + (rise + lift) * k, b.z)
    s.setScalar(k)
    return body.compose(v, q, s)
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
      yard.begin()
      ravens.begin()
      const kept = flock?.sheep?.beasts.length ?? 0
      flockDrawn.forEach((animal, i) => { if (i >= kept) animal.root.visible = false })
      if (flock) {
        const { sheep, hens } = flock
        const ground = flock.centre === holding ? height : regionHeight
        sheep?.step(dt, player, hour)
        hens?.step(dt, player, hour)
        for (const b of sheep?.beasts ?? []) {
          const animal = flockDrawn[b.id]!
          const distance = Math.hypot(b.x - player.x, b.z - player.z)
          animal.root.visible = distance < 95
          const y = ground(b.x, b.z)
          const c = Math.cos(b.yaw), s = Math.sin(b.yaw), k = b.scale
          stance.speed = b.speed / k ** 0.5
          stance.phase = animal.stride((b.speed * dt) / k, stance.speed)
          stance.time = seconds
          stance.seed = b.id * 1.37
          stance.graze = b.head * (1 - b.rest)
          stance.lie = b.rest
          const habit = habits[b.id]!
          const spun = Math.atan2(Math.sin(b.yaw - habit.yaw), Math.cos(b.yaw - habit.yaw))
          habit.yaw = b.yaw
          if (dt > 0) habit.turn += (spun / dt - habit.turn) * Math.min(1, dt * 6)
          const towards = Math.atan2(player.x - b.x, player.z - b.z) - b.yaw
          const glance = Math.atan2(Math.sin(towards), Math.cos(towards))
          const look = b.mode === 'watch' && Math.abs(glance) < 1.6 ? glance : 0.3 * Math.sin(seconds * 0.23 + b.id * 2) * (1 - b.head)
          habit.look += (look - habit.look) * Math.min(1, dt * 4)
          stance.turn = habit.turn
          stance.look = habit.look
          stance.ground = (left, front) => (ground(b.x + (left * c + front * s) * k, b.z + (front * c - left * s) * k) - y) / k
          animal.root.position.set(b.x, y, b.z)
          animal.root.rotation.y = b.yaw
          animal.root.scale.setScalar(k)
          if (animal.root.visible) animal.update(stance, distance)
          if (b.startled && Math.random() < 0.6)
            hear(b.scale < 0.8 ? 'lamb' : 'bleat', b.x, ground(b.x, b.z) + 0.6, b.z, listener)
          else if (b.called)
            hear(b.scale < 0.8 ? 'lamb' : 'bleat', b.x, ground(b.x, b.z) + 0.6, b.z, listener, 0.7)
        }
        for (const b of hens?.beasts ?? []) {
          if (b.inside) continue
          const run = Math.min(1, b.speed / 0.8)
          // Her head stays put while the body walks past it, then darts on.
          const beat = b.gait * 2 - Math.floor(b.gait * 2)
          const thrust = (beat < 0.7 ? beat / 0.7 : (1 - beat) / 0.3) * Math.min(1, b.speed * 5)
          const bob = Math.abs(Math.sin(b.gait * Math.PI * 2)) * 0.012
          const pecking = b.head * (1 + 0.16 * Math.sin(seconds * 9 + b.id * 5) * Math.max(0, Math.sin(seconds * 1.7 + b.id)))
          const parent = frame(b, 0.198 - 0.03 * b.head, bob, ground, 0.42 * b.head + 0.12 * run).clone()
          const glance = 0.55 * Math.tanh(4 * Math.sin(seconds * 1.3 + b.id * 3)) * (1 - b.head) * (1 - run)
          yard.add(
            b.id === 6 && b.scale > 1.1 ? 'cock' : 'hen', parent, henTint[b.id], 1.15 * pecking - 0.12 + 0.3 * thrust, glance,
            [0, 1].map((i) => Math.sin((b.gait + i * 0.5) * Math.PI * 2) * 0.62 * Math.min(1, b.speed * 4) - 0.42 * b.head - 0.12 * run) as [number, number],
          )
          if (b.startled) hear('cackle', b.x, ground(b.x, b.z) + 0.3, b.z, listener)
          else if (b.called) hear('cluck', b.x, ground(b.x, b.z) + 0.3, b.z, listener, 0.7)
        }
      }

      rooks.step(dt, player)
      for (const r of rooks.birds) {
        e.set(r.pitch, r.yaw, 0, 'YXZ')
        q.setFromEuler(e)
        v.set(r.x, r.y + 0.11 * ravenSize, r.z)
        ravens.add(body.compose(v, q, s.setScalar(ravenSize)), {
          open: r.spread, beat: r.beat, flap: r.flap, look: r.look ?? 0,
          nod: r.cawed ? 0.4 : 0.08 * Math.sin(seconds * 1.9 + r.id * 2),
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
        ravens.add(body.compose(v, q, s.setScalar(ravenSize)), { open: 1, beat: (circle * 18 + offset) / (2 * Math.PI), flap: .5, look: .35, nod: .2 })
      }
      yard.end()
      ravens.end()
    },
    /** Splashes from the fjord's fish, played where they happen. */
    splash(x: number, z: number, size: number, at: Listener) {
      hear('splash', x, 0, z, at, size)
    },
  }
}
