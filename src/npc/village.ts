import { dailyFarmStop, sigrid } from '../world/market-day.ts'
// The simulated residents of Ravnhavn, stepped on the fixed tick. Pure: the
// game passes in heights and clip lengths, and reads samples and bodies.
import { Agent, type Obstacle, type Point } from './agent.ts'
import type { Resident } from '../world/roster.ts'
import type { ResidentBody } from '../character/motor.ts'

export class Village {
  readonly agents: Agent[]
  private worldSeconds: number | undefined

  constructor(
    residents: readonly Resident[],
    height: (x: number, z: number) => number,
    durations: (id: string) => ReadonlyMap<string, number> = () => new Map(),
  ) {
    this.agents = residents.map((r) => new Agent(r, height, durations(r.id)))
  }

  /** One fixed tick. Walkers give way to the player and to each other. */
  syncSchedule(seconds: number, seek = false) {
    const previous = this.worldSeconds
    this.worldSeconds = seconds
    const jumped =
      previous === undefined || seconds < previous || seconds - previous > 45
    this.get(sigrid)?.schedule(dailyFarmStop(seconds), seek || jumped)
  }

  step(dt: number, player?: Point, seconds?: number) {
    if (seconds !== undefined) this.syncSchedule(seconds)
    const others: Obstacle[] = this.agents.map((a) => ({
      id: a.id,
      x: a.current.x,
      z: a.current.z,
      walking: a.walking,
    }))
    if (player)
      others.push({ id: 'player', x: player.x, z: player.z, walking: false })
    for (const agent of this.agents) agent.step(dt, others)
  }

  sample(alpha: number) {
    return this.agents.map((agent) => agent.sample(alpha))
  }

  bodies(): ResidentBody[] {
    return this.agents.map(({ id, stature, current: { x, y, z } }) => ({
      id,
      x,
      y,
      z,
      stature,
    }))
  }

  get(id: string) {
    return this.agents.find((agent) => agent.id === id)
  }
}
