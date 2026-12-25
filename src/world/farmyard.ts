import { AnimationMixer, Group, Mesh, type Scene } from 'three'
import type { ResidentBody } from '../character/motor.ts'
import { regionalWorker } from '../character/residents.ts'
import { complete, flock, nursing, project, shiftsLeft, stage, farmDay } from '../economy/farm.ts'
import { hand, works } from '../economy/farmhand.ts'
import type { GameState } from '../save/session.ts'
import { beast, still } from './beasts.ts'
import { crafted } from './craft.ts'
import { buildLot } from './farm-buildings.ts'
import { farmSolids, lots, type Solid } from './farm-layout.ts'
import { hasHolding } from './holding-state.ts'

function worker(parent: Group, file: string, clip: string, name: string) {
  const group = new Group()
  group.name = 'ravnhavn:yard/' + name
  parent.add(group)
  let mixer: AnimationMixer | undefined
  let loading = false
  async function load() {
    const { root, clips } = await regionalWorker(file)
    root.traverse(o => {
      if (o instanceof Mesh) {
        o.castShadow = o.receiveShadow = true
        o.frustumCulled = false
      }
    })
    group.add(root)
    mixer = new AnimationMixer(root)
    const animation = clips.find(c => c.name === clip) ?? clips.find(c => c.name.startsWith('Idle'))
    if (animation) mixer.clipAction(animation).play()
  }
  return (dt: number, active: boolean, x: number, y: number, z: number, yaw: number) => {
    group.visible = active
    if (!active) return
    if (!loading) {
      loading = true
      void load().catch(e => console.warn('Farm worker unavailable', file, e))
    }
    group.position.set(x, y, z)
    group.rotation.y = yaw
    mixer?.update(dt)
  }
}

export function farmyard(scene: Scene, game: GameState, ground: (x: number, z: number) => number,
  collide: (solids: Solid[]) => void) {
  const root = new Group()
  scene.add(root)
  const yard = lots.map((lot, index) => {
    let model: ReturnType<typeof crafted> | undefined
    let phase = 0
    return {
      lot, get phase() { return phase },
      change(next: number) {
        if (next === phase) return false
        if (model) {
          root.remove(model)
          // Geometry belongs to this plan. The village shares its materials.
          model.traverse(o => { if (o instanceof Mesh) o.geometry.dispose() })
          model = undefined
        }
        phase = next
        if (phase) {
          model = crafted(511 + index, j => buildLot(j, lot, phase, ground),
            { name: 'ravnhavn:yard/' + lot.id + '/' + index, reach: 23 })
          root.add(model)
        }
        return true
      },
    }
  })

  const people = new Group()
  root.add(people)
  const inga = worker(people, 'farmer-woman', 'Kneel', 'inga')
  const arne = worker(people, 'peasant', 'Idle_02', 'arne')
  const settlers = [worker(people, 'merchant', 'Talk', 'merchant'), worker(people, 'fisherman', 'Idle', 'fisher')]
  const stock = new Group()
  root.add(stock)
  const animals = new Map<number, ReturnType<typeof beast>>()
  let next = 0
  let owned = false
  const bodies: ResidentBody[] = []
  function update(at: { x: number; z: number }, outside: boolean, dt: number, time: number) {
    bodies.length = 0
    if (time >= next) {
      next = time + .25
      owned = hasHolding(game)
      let changed = false
      for (const site of yard) if (site.change(owned ? stage(game, site.lot.id) : 0)) changed = true
      if (changed) collide(yard.flatMap(site => farmSolids(site.lot, site.phase)))
    }
    root.visible = owned && outside
    if (!root.visible) return
    const dist = Math.hypot(at.x + 22, at.z - 76)
    const hour = game.clock.state.seconds % 86400 / 3600
    const nearPier = Math.hypot(at.x + 13, at.z) < 40
    people.visible = (dist < 45 || nearPier) && hour >= 6 && hour < 21
    if (people.visible) {
      const work = project(game)
      const lot = lots.find(l => l.id === work?.id)
      const pier = lot?.id === 'pier'
      const x = lot?.x ?? -6.8, z = lot ? (pier ? 2.9 : lot.z - lot.d / 2 - 1.52) : 63.6
      inga(dt, shiftsLeft(game) > 0 && (pier ? nearPier : dist < 45), x, ground(x, z), z, pier ? Math.PI : 0)
      const job = hand(game)?.job
      const [ax, az]: [number, number] = job === 'fish' ? [-11, 2.8] : job === 'timber' ? [-2.5, 63.3] : [-13.5, 61.3]
      arne(dt, works(game, farmDay(game)) && (job === 'fish' ? nearPier : dist < 45),
        ax, ground(ax, az), az, job === 'fish' ? Math.PI : .15)
      settlers.forEach((show, i) => {
        const px = -25.8 + i * 1.6
        show(dt, dist < 45 && complete(game, 'hamlet'), px, ground(px, 80.8), 80.8, (1 - i * 2) * Math.PI / 2)
      })
      for (const person of people.children) {
        if (!person.visible || !person.children.length) continue
        const { x, y, z } = person.position
        bodies.push({ id: person.name, x, y, z, stature: person.name.endsWith('/inga') ? 1.15 : 1.72 })
      }
    }
    stock.visible = dist < 52 && complete(game, 'stable')
    if (!stock.visible) return
    for (const a of animals.values()) a.root.visible = false
    const { ram, grown, days } = flock(game)
    function graze(i: number, x: number, z: number, scale: number, yaw: number) {
      let a = animals.get(i)
      if (!a) {
        a = beast(i === 0 ? 'horse' : i === 1 ? 'ram' : 'sheep', 320 + i)
        a.root.name = 'ravnhavn:yard/livestock/' + i
        stock.add(a.root)
        animals.set(i, a)
      }
      const y = ground(x, z), c = Math.cos(yaw), s = Math.sin(yaw)
      // Use a new body when a small nursing lamb becomes a full-sized ewe.
      bodies.push({ id: a.root.name + (scale < .7 ? '/lamb' : ''), x, y, z,
        stature: i ? .85 * scale : 1.7, footprint: i ? .41 * scale : .68 })
      a.root.visible = true
      a.root.position.set(x, y, z)
      a.root.rotation.y = yaw
      a.root.scale.setScalar(scale)
      a.update(still({ time, seed: 320 + i, graze: .44 + .43 * Math.sin(time * .54 + i * 3),
        look: Math.sin(time * .8 + i) * .38,
        ground: (l, f) => (ground(x + (l * c + f * s) * scale, z + (f * c - l * s) * scale) - y) / scale,
      }), dist)
    }
    graze(0, -30.7, 72.9, 1, 1.75)
    if (ram) graze(1, -26.1, 73, 1, 2.1)
    const lamb = days > 0 && days <= nursing
    for (let i = 0; i < grown + Number(lamb); i++)
      graze(2 + i, -24.6 + 1.27 * i, 72.9 - .32 * (i % 2), i === grown ? .68 - .06 * days : .95, 2.8 + i * .9)
  }
  return { update, bodies, actor: (id: string) => id.startsWith('ravnhavn:yard/') ? root.getObjectByName(id.replace('/lamb', '')) : undefined }
}
