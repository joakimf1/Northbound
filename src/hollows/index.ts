import { Encounters, type Events, type Player } from './encounters.ts'
import type { Scene } from 'three'
import type { GameState } from '../save/session.ts'
import { below, doors, type Point, type Ground } from './layout.ts'
import { mystery, remembered, type Passage } from './lore.ts'
import { cavern } from './cavern.ts'
import { hillCountry } from './surface.ts'
import { witnesses } from './spirits.ts'

export function hiddenVales(scene: Scene, game: GameState, ground: Ground, passage: Passage, events: Events) {
  const encounter = new Encounters(game, events, passage)
  const spirits = witnesses(game, ground, encounter),
    underground = cavern()
  let country: ReturnType<typeof hillCountry> | undefined
  scene.add(underground.root, spirits.root)
  return {
    target: encounter.target,
    bodies: spirits.bodies,
    actor: (id: string) => (id.startsWith('ravnhavn:hollows/') ? spirits.root.getObjectByName(id) : undefined),
    interact: (p: Point, use = false, armed = false) =>
      encounter.interact(p, use, armed) ?? mystery(game, p, ground, passage, use),
    update(p: Point, enabled: boolean, dt: number, time: number, player: Player) {
      const inHills = enabled && Math.hypot(p.x - 89, p.z - 30) < 70
      const inside = inHills && below(p)
      if (inHills && !country) {
        country = hillCountry(ground)
        scene.add(country.root)
      }
      if (country) {
        country.root.visible = inHills && !inside
        if (country.root.visible)
          country.slabs.forEach((slab, i) => {
            const target = remembered(game, doors[i]!.id) ? 1.18 : 0
            slab.position.x += (target - slab.position.x) * (1 - Math.exp(-dt * 4))
          })
      }
      underground.show(inside, time, game, dt)
      encounter.update(p, dt, player, inHills)
      spirits.update(p, inHills, dt, time)
    },
  }
}
