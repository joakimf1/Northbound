import { Group } from 'three'
import { Village } from '../npc/village.ts'
import type { Point } from '../npc/agent.ts'
import { regionHeight } from '../world/region.ts'
import { locals, type Local } from '../world/outpost-roster.ts'
import { spawnResident } from './residents.ts'
import { dressLocal } from './village-style.ts'

async function prepare(local: Local) {
  const npc = await spawnResident(local.model)
  const face = dressLocal(npc.root, local.model.id, locals.indexOf(local), local.dye)
  npc.root.name = local.resident.id
  npc.root.traverse(node => node.layers.set(1))
  return { npc, face, local }
}

type Actor = Awaited<ReturnType<typeof prepare>>

export function outpostLife() {
  const root = new Group()
  const models = new Map<string, Group>()
  const groups = new Map<Point, Local[]>()
  for (const local of locals) {
    const crew = groups.get(local.place) ?? []
    crew.push(local)
    groups.set(local.place, crew)
  }

  const settlements = Array.from(groups, ([place, crew]) => {
    const group = new Group()
    const actors = new Map<string, Actor>()
    let village: Village | undefined
    let loading = false
    let elapsed = 0
    let speaking = 0
    group.visible = false
    root.add(group)

    async function load() {
      loading = true
      await Promise.all(crew.map(async local => {
        try {
          const actor = await prepare(local)
          actors.set(local.resident.id, actor)
          models.set(local.resident.id, actor.npc.root)
          group.add(actor.npc.root)
        } catch (error) {
          console.warn('Worker model unavailable', local.resident.name, error)
        }
      }))
      village = new Village(crew.filter(l => actors.has(l.resident.id)).map(l => l.resident),
        regionHeight, id => actors.get(id)!.npc.durations)
    }

    function step(dt: number, player: Point, seconds: number) {
      const distance = Math.hypot(place.x - player.x, place.z - player.z)
      if (!loading && distance < 86) void load()
      const active = distance < 72 && !!village
      if (village && active) {
        if (!group.visible) village.syncSchedule(seconds, true)
        if (speaking > 0) {
          speaking -= dt
          if (speaking <= 0) for (const agent of village.agents) agent.talkTo(undefined)
        }
        village.step(dt, player, seconds)
        elapsed += dt
      }
      group.visible = active
    }
    function update(alpha: number, player: Point & { y: number }, dt: number) {
      if (!group.visible || !village) return
      for (const sample of village.sample(alpha)) {
        const { npc, face } = actors.get(sample.id)!
        npc.root.visible = !sample.hidden
        if (sample.hidden) continue
        const talking = village.get(sample.id)!.talking
        if (Math.hypot(sample.x - player.x, sample.z - player.z) < 44) {
          npc.update(sample, dt, player, talking, (x, _y, z) => regionHeight(x, z))
          face?.update(elapsed, talking)
        } else npc.place(sample)
      }
    }
    function neighbour(at: Point, greet: boolean) {
      if (!group.visible || !village) return
      let nearest = 2.5
      let found
      for (const agent of village.agents) {
        if (agent.hidden) continue
        const d = Math.hypot(agent.current.x - at.x, agent.current.z - at.z)
        if (d < nearest) {
          nearest = d
          found = agent
        }
      }
      if (!found) return
      const { resident, line } = actors.get(found.id)!.local
      if (!greet) return 'F · ' + resident.name + ' · ' + resident.role
      for (const agent of village.agents) agent.talkTo(undefined)
      found.talkTo(at, true)
      speaking = 4
      return resident.name + ' · ' + line
    }
    return { step, update, neighbour, bodies: () => group.visible ? village!.bodies() : [] }
  })
  return {
    root,
    step(dt: number, player: Point, seconds: number) {
      for (const town of settlements) town.step(dt, player, seconds)
    },
    update(alpha: number, player: Point & { y: number }, dt: number) {
      for (const town of settlements) town.update(alpha, player, dt)
    },
    actor: (id: string) => models.get(id),
    bodies: () => settlements.flatMap(town => town.bodies()),
    neighbour(at: Point, greet = false) {
      for (const town of settlements) {
        const message = town.neighbour(at, greet)
        if (message) return message
      }
    },
  }
}
