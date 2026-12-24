import { icyBed } from './ice.ts'
import { berth, landing, dock } from '../world/hrafnfjord.ts'
import { regionHeight } from '../world/region.ts'
import type { GameState } from '../save/session.ts'
import type { DeltaValue } from '../save/world-deltas.ts'
import { weatherAt } from '../simulation/weather.ts'
import { hitsFulmar, mooring as skiffBerth, sailingBerth, sailingLanding } from './berths.ts'
import { deck } from '../world/course.ts'
import { beside, eastSailingBerth, eastSailingLanding, hitsEastPier, type Landing } from './crossing-layout.ts'
export { sailingBerth, sailingLanding } from './berths.ts'

export const sailingBoatId = 'ravnhavn:boat/coastal-sailboat'

export interface BoatPose {
  x: number
  z: number
  yaw: number
}

type Height = (x: number, z: number) => number
const windAngle = -0.58 // The prevailing wind blows out of the cove.
const clearance = [
  [-2.56, 0], [-1.65, 0.57], [0, 0.95], [1.65, 0.57], [2.56, 0],
] as const

export function sailingWater(height: Height, { x, z, yaw }: BoatPose) {
  // Retain the sheltered training waters and open the westbound shipping lane.
  if (Math.hypot(x - sailingBerth.x, z - sailingBerth.z) > 100 &&
      (x < 0 || x > berth.x + 110 || z < -190 || z > 25)) return false
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  for (const [along, beam] of clearance) {
    for (const across of [-beam, 0, beam]) {
      const px = x + across * cos + along * sin
      const pz = z - across * sin + along * cos
      if (
        (Math.max(Math.abs(px),Math.abs(pz)) < 150 ? height(px,pz) : regionHeight(px,pz)) > -0.42 ||
        (Math.abs(px-dock.x)<dock.w/2+.15 && Math.abs(pz-dock.z)<dock.d/2+.15) ||
        hitsEastPier(px, pz) ||
        hitsFulmar(px, pz) ||
        (Math.abs(px) < 1.47 && pz > -6.42 && pz < 4.3) ||
        (Math.abs(px - skiffBerth.x) < 0.79 && Math.abs(pz - skiffBerth.z) < 1.88)
      ) return false
    }
  }
  return true
}

export function sailDrive(yaw: number, wind: number) {
  const following = Math.cos(yaw - windAngle)
  // A square sail stalls heading into the wind and fills on a reach.
  return Math.min(2.9, Math.max(0.6, wind)) * Math.max(0, (following + 0.4) / 1.4) * 2.35
}

const berths = [sailingBerth, eastSailingBerth, berth] as const
const landings = [{ ...sailingLanding, y: deck }, eastSailingLanding, landing] as const

export function sailingTrip(game: GameState, height: Height) {
  let station: 0 | 1 | 2 = 0
  let at: BoatPose = sailingBerth
  let previous = at
  let aboard = false
  let sail = false
  let speed = 0
  let stroke = 0
  let effort = 0
  let drive = 0

  function reset(port: 0 | 1 | 2 = 0) {
    station = port
    at = previous = berths[station]
    aboard = sail = false
    speed = stroke = effort = drive = 0
  }

  function sample(alpha: number) {
    return blend(previous, at, alpha)
  }

  function dockingPort() {
    if (sail || Math.abs(speed) >= 0.65 || Math.cos(at.yaw) < 0.82) return
    for (const port of [0, 1, 2] as const) {
      const berth = berths[port]
      if (Math.hypot(at.x - berth.x, at.z - berth.z) <= 1.85 &&
        [0.25, 0.5, 0.75, 1].every((t) => sailingWater(height, blend(at, berth, t))))
        return port
    }
  }

  return {
    get landing() { return landings[station] },
    canApproach(at: Landing & { grounded: boolean }) {
      return beside(at, landings[station], 1.05)
    },
    get aboard() { return aboard },
    get sail() { return sail },
    get speed() { return speed },
    get stroke() { return stroke },
    get effort() { return effort },
    sample,
    reset,
    step(dt: number, pull: number, steer: number, wind: number) {
      previous = at
      if (!aboard) return
      const targetEffort = sail ? 0 : Math.max(Math.abs(pull), 0.55 * Math.abs(steer))
      effort += (targetEffort - effort) * (1 - Math.exp(-dt * 5))
      stroke = (stroke + effort * dt * 4.8) % (2 * Math.PI)
      const bed = icyBed(game.clock.state.seconds, height, (b) => sailingWater(b, at))
      const yaw = angle(at.yaw - steer * dt * (0.65 + 0.18 * Math.min(3, Math.abs(speed))))
      const turned = { ...at, yaw }
      const heading = sailingWater(bed, turned) ? yaw : at.yaw
      drive = sail ? sailDrive(heading, wind) : 0
      speed += (sail ? drive : pull * (2.2 + 0.55 * Math.sin(stroke))) * dt
      speed *= Math.exp(-dt * (sail || pull ? 0.96 : 1.65))
      if (Math.abs(speed) < 0.012) speed = 0
      const next = {
        x: at.x - Math.sin(heading) * speed * dt,
        z: at.z - Math.cos(heading) * speed * dt,
        yaw: heading,
      }
      if (sailingWater(bed, next)) at = next
      else {
        at = { ...at, yaw: heading }
        speed = 0
      }
    },
    interact() {
      if (!aboard) {
        if (weatherAt(game.clock.state.seconds).gale) return 'Not in this gale. The sailboat stays tied up.'
        aboard = true
        return 'Sailboat untied. W/S row, A/D steer, J sets the sail.'
      }
      const port = dockingPort()
      if (port === undefined) return
      reset(port)
      return 'Sailboat tied up.'
    },
    toggleSail() {
      sail = !sail
      return sail ? 'Sail raised.' : 'Sail lowered. W/S to row.'
    },
    prompt() {
      if (!aboard)
        return weatherAt(game.clock.state.seconds).gale ? 'Sailboat tied up · Gale' : 'F · Board the sailboat'
      if (dockingPort() !== undefined) return 'F · Tie up   W/S · Row   A/D · Steer   J · Raise sail'
      if (!sail) return 'W/S · Row   A/D · Steer   J · Raise sail'
      return drive < 0.1
        ? 'Sail luffing · Turn away from the wind or lower sail with J'
        : 'A/D · Steer   J · Lower sail'
    },
    save() {
      if (aboard) game.deltas.set(sailingBoatId, [at.x, at.z, at.yaw, sail ? 1 : 0, station])
      else if (station !== 0) game.deltas.set(sailingBoatId, station)
      else game.deltas.revert(sailingBoatId)
    },
    restore(data: DeltaValue | undefined) {
      reset()
      if (data === 1 || data === 2) {
        reset(data)
        return
      }
      if (!Array.isArray(data) || (data.length !== 4 && data.length !== 5)) return
      const [x, z, yaw, raised, port = 0] = data
      if (
        typeof x !== 'number' || !Number.isFinite(x) ||
        typeof z !== 'number' || !Number.isFinite(z) ||
        typeof yaw !== 'number' || !Number.isFinite(yaw) ||
        (raised !== 0 && raised !== 1) ||
        (port !== 0 && port !== 1 && port !== 2) ||
        !sailingWater(height, { x, z, yaw })
      ) return
      at = previous = { x, z, yaw: angle(yaw) }
      station = port
      aboard = true
      sail = raised === 1
    },
  }
}

function angle(yaw: number) {
  return Math.atan2(Math.sin(yaw), Math.cos(yaw))
}

function blend(a: BoatPose, b: BoatPose, t: number): BoatPose {
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    yaw: a.yaw + angle(b.yaw - a.yaw) * t,
  }
}
