import { Group } from 'three'
import { Village } from '../npc/village.ts'
import type { Obstacle, Point } from '../npc/agent.ts'
import { regionHeight } from '../world/region.ts'
import { locals, type Local } from '../world/outpost-roster.ts'
import { spawnResident } from './residents.ts'
import { dressLocal } from './village-style.ts'

async function prepare(local: Local, index: number) {
  const npc = await spawnResident(local.model)
  const face = dressLocal(npc.root, local.model.id, index, local.dye)
  npc.root.name = local.resident.id
  npc.root.traverse(node => node.layers.set(1))
  return { npc, face, local }
}

type Actor = Awaited<ReturnType<typeof prepare>>

interface Hours {
  /** They are in the place at all (their models are not loaded before). */
  here?: (seconds: number) => boolean
  /** Under a roof, instead of the hours they sleep. */
  indoors?: (seconds: number) => boolean
}

/** People who live beyond Ravnhavn, or come to it on market days (`Hours`). */
export function outpostLife(people: readonly Local[] = locals, { here = () => true, indoors }: Hours = {}) {
  const root = new Group()
  const models = new Map<string, Group>()
  const groups = new Map<Point, Local[]>()
  for (const local of people) {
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
    const said = new Map<string, number>()
    group.visible = false
    root.add(group)

    async function load() {
      loading = true
      await Promise.all(crew.map(async local => {
        try {
          const actor = await prepare(local, people.indexOf(local))
          actors.set(local.resident.id, actor)
          models.set(local.resident.id, actor.npc.root)
          group.add(actor.npc.root)
        } catch (error) {
          console.warn('Worker model unavailable', local.resident.name, error)
        }
      }))
      village = new Village(crew.filter(l => actors.has(l.resident.id)).map(l => l.resident),
        regionHeight, id => actors.get(id)!.npc.durations, indoors)
    }

    function step(dt: number, player: Point, seconds: number, crowd?: readonly Obstacle[]) {
      const due = here(seconds)
      const distance = Math.hypot(place.x - player.x, place.z - player.z)
      if (!loading && due && distance < 86) void load()
      const active = due && distance < 72 && !!village
      if (village && active) {
        if (!group.visible) village.syncSchedule(seconds, true)
        if (speaking > 0) {
          speaking -= dt
          if (speaking <= 0) for (const agent of village.agents) agent.talkTo(undefined)
        }
        village.step(dt, player, seconds, crowd)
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
      const turn = said.get(found.id) ?? 0
      said.set(found.id, turn + 1)
      return resident.name + ' · ' + (typeof line === 'string' ? line : line[turn % line.length])
    }
    return { step, update, neighbour, bodies: () => group.visible ? village!.bodies() : [],
      about: () => group.visible ? village!.about() : [] }
  })
  return {
    root,
    step(dt: number, player: Point, seconds: number, crowd?: readonly Obstacle[]) {
      for (const town of settlements) town.step(dt, player, seconds, crowd)
    },
    update(alpha: number, player: Point & { y: number }, dt: number) {
      for (const town of settlements) town.update(alpha, player, dt)
    },
    actor: (id: string) => models.get(id),
    bodies: () => settlements.flatMap(town => town.bodies()),
    about: () => settlements.flatMap(town => town.about()),
    neighbour(at: Point, greet = false) {
      for (const town of settlements) {
        const message = town.neighbour(at, greet)
        if (message) return message
      }
    },
  }
}
