import { dailyFarmStop, sigrid } from '../world/market-day.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
// The simulated residents of Ravnhavn, stepped on the fixed tick. Pure: the
// game passes in heights and clip lengths, and reads samples and bodies.
import { Agent, type Obstacle, type Point } from './agent.ts'
import { asleep, eveningHours, type Resident } from '../world/roster.ts'
import { isThingTime } from './thing-time.ts'
import type { ResidentBody } from '../character/motor.ts'

export class Village {
  readonly agents: Agent[]
  private readonly indoors: ((seconds: number) => boolean) | undefined
  private worldSeconds: number | undefined
  /** Residents called to the archery range, by id. */
  private readonly atRange = new Set<string>()

  /** `indoors` replaces the hours they sleep (visitors keep their own). */
  constructor(
    residents: readonly Resident[],
    height: (x: number, z: number) => number,
    durations: (id: string) => ReadonlyMap<string, number> = () => new Map(),
    indoors?: (seconds: number) => boolean,
  ) {
    this.indoors = indoors
    this.agents = residents.map((r) => new Agent(r, height, durations(r.id)))
  }

  /** One fixed tick. Walkers give way to the player and to each other. */
  syncSchedule(seconds: number, seek = false) {
    const previous = this.worldSeconds
    this.worldSeconds = seconds
    const jumped =
      previous === undefined || seconds < previous || seconds - previous > 45
    const hour = (seconds % SECONDS_PER_DAY) / 3600
    const evening = hour >= eveningHours.from && hour < eveningHours.to
    // The Thing gathers everyone in the hall (src/npc/thing.ts).
    const thing = isThingTime(seconds)
    for (const agent of this.agents) {
      const night = this.indoors?.(seconds) ?? asleep(agent.id, hour)
      let stop: number | undefined
      // To bed at home; the guard keeps his post through the night.
      if (night && agent.bed !== undefined) stop = agent.bed
      else if (night && agent.watch !== undefined) stop = agent.watch
      // Called to the archery range for a contest.
      else if (this.atRange.has(agent.id) && agent.range !== undefined)
        stop = agent.range
      // Evenings in the longhouse, and the afternoon of the Thing.
      else if ((evening || thing) && agent.evening !== undefined) stop = agent.evening
      else if (agent.id === sigrid) stop = dailyFarmStop(seconds)
      // By day: their post, or their round.
      else stop = agent.day > 1 ? undefined : 0
      agent.schedule(stop, seek || jumped)
    }
  }

  /** Calls a resident to the archery range (or sends them back to their day). */
  callToRange(id: string, call: boolean) {
    if (call) this.atRange.add(id)
    else this.atRange.delete(id)
  }

  /** `crowd`: people of another company, to walk round. */
  step(dt: number, player?: Point, seconds?: number, crowd: readonly Obstacle[] = []) {
    if (seconds !== undefined) this.syncSchedule(seconds)
    const others = [...this.about(), ...crowd]
    if (player)
      others.push({ id: 'player', x: player.x, z: player.z, walking: false })
    for (const agent of this.agents) agent.step(dt, others)
  }

  /** Everyone out of doors, as others see them. */
  about(): Obstacle[] {
    return this.agents.filter((a) => !a.hidden).map((a) => ({
      id: a.id,
      x: a.current.x,
      z: a.current.z,
      walking: a.walking,
    }))
  }

  sample(alpha: number) {
    return this.agents.map((agent) => agent.sample(alpha))
  }

  bodies(): ResidentBody[] {
    return this.agents.filter((a) => !a.hidden).map(({ id, stature, current: { x, y, z } }) => ({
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
