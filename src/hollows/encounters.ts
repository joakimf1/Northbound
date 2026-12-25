import type { GameState } from '../save/session.ts'
import type { Target } from '../combat/arms.ts'
import type { Defence } from '../combat/ambush.ts'
import { below, bed, den, doors, distance, grove, type Point } from './layout.ts'
import { manifests, remember, remembered, spirits, type Passage } from './lore.ts'
import { StoneDuel } from './duel.ts'

export interface Player {
  armed: boolean
  speed: number
  guard: Defence
  guardYaw?: number
  evading: boolean
}
export interface Events {
  say: (line: string) => void
  feedback: (s: 'swing' | 'hurt' | 'hit' | 'block' | 'parry') => void
  mighty: () => boolean
}
const victory = 'stone-oath'
const prize = 'oath-silver'
export class Encounters {
  fight = new StoneDuel()
  hidden = 0
  yieldTime = 0
  ready = false
  present = false
  private loaded: GameState['deltas']
  private game: GameState
  private events: Events
  private travel: Passage
  target: Target
  constructor(game: GameState, events: Events, travel: Passage) {
    this.game = game
    this.events = events
    this.travel = travel
    this.loaded = game.deltas
    const y = bed(den.x, den.z)
    const active = () => this.ready && this.present && this.fight.fighting && this.fight.hp > 0
    this.target = {
      id: 'ravnhavn:hollows/troll',
      capsule: { ...den, radius: 0.65, y0: y + 0.52, y1: y + 2.55 },
      active,
      health: () => ({
        name: 'Stone troll',
        hp: this.fight.hp,
        max: this.fight.max,
        player: 3 - this.fight.hits,
        warning: this.fight.warning,
        engaged: active(),
      }),
      struck: () => {
        if (!active() || !this.fight.strike(events.mighty())) return
        events.feedback('hit')
        if (!this.fight.hp) {
          this.yieldTime = 1.85
          remember(game, victory)
          events.say('The troll yields. Take his pledged silver at the ledge with N.')
        }
      },
    }
  }
  private sync() {
    if (this.loaded === this.game.deltas) return
    this.loaded = this.game.deltas
    this.hidden = 0
    this.yieldTime = 0
    this.present = false
    this.fight = new StoneDuel()
  }
  private available() {
    const hour = this.game.clock.date.hour
    return (
      manifests(this.game, spirits[1]) ||
      (remembered(this.game, 'troll') && !remembered(this.game, victory) && hour >= 19 && hour < 21)
    )
  }
  interact(p: Point, use: boolean, armed: boolean) {
    this.sync()
    const game = this.game
    if (!below(p)) {
      if (distance(p, grove) < 0.9 && this.hidden > 0) return 'Huldra · Step back from the lights.'
      if (distance(p, grove) < 4.8 && manifests(game, spirits[0]) && (this.hidden > 0 || armed))
        return armed ? 'Huldra · Put away your weapon.' : 'Huldra · Stand still among the lights.'
      return
    }
    if (distance(p, den) > 2.85) return
    if (remembered(game, victory) && !remembered(game, prize)) {
      if (!use) return '[N] Take the troll’s pledged silver'
      if (!game.bag.inventory.addAll({ item: 'northbound:silver-penny', count: 47 }))
        return 'Make room for the pledged silver.'
      remember(game, prize)
      return 'The stone oath · 47 silver pennies.'
    }
    if (this.fight.fighting) return ''
    if (!this.available()) return
    if (remembered(game, victory)) return
    if (!armed && remembered(game, 'troll')) return 'Stone troll · Draw steel to challenge him.'
    if (!armed) return use ? undefined : '[N] Hear the troll · Draw steel for a duel'
    if (!use) return '[N] Challenge the stone troll · Three hits and you fall'
    if (!this.ready) return 'Footsteps in the dark…'
    this.fight = new StoneDuel()
    this.fight.start()
    return ''
  }
  update(p: Point, dt: number, player: Player, enabled: boolean) {
    this.sync()
    const inside = enabled && below(p)
    this.yieldTime = inside ? Math.max(0, this.yieldTime - dt) : 0
    if (this.yieldTime > 0) return
    if (this.fight.fighting && (!inside || distance(p, den) > 6 || this.fight.hp === 0))
      this.fight = new StoneDuel()
    this.present = inside && (this.available() || this.fight.fighting)
    if (this.present && this.ready) {
      const result = this.fight.step(p, dt, player.guard, player.guardYaw, player.evading)
      if (result === 'defeat') {
        this.events.feedback('hurt')
        this.game.clock.skip(4 * 3600)
        this.fight = new StoneDuel()
        this.present = false
        const { x, z } = doors[1]!.foot
        this.travel({ x, z: z + 2, y: bed(x, z + 2) }, 0)
        this.events.say('You wake by the Whale Howe ladder. Four hours have passed.')
      } else if (result && result !== 'miss') this.events.feedback(result)
    }
    if (!enabled || inside || !manifests(this.game, spirits[0])) this.hidden = 0
    else if (dt > 0) {
      if (distance(p, grove) < 5 && (player.armed || player.speed > 2.35)) this.hidden = 3.2
      else if ((player.speed < 0.25 && distance(p, grove) >= 0.9) || distance(p, grove) > 5)
        this.hidden = Math.max(0, this.hidden - dt)
    }
  }
}
