import type { GameState } from '../save/session.ts'
import type { DeltaValue } from '../save/world-deltas.ts'
import { hitsFulmar, landing, mooring } from './berths.ts'
import { icyBed } from './ice.ts'
import { biteWindow, castRest, practice } from '../simulation/skills.ts'
import { biteFactor, ottarOnWeather, weatherAt } from '../simulation/weather.ts'
import { hookBonus, restFactor, wellSize } from '../economy/improvements.ts'
export { landing, mooring } from './berths.ts'

export const skiffId = 'ravnhavn:boat/ottar-skiff'
const nextCastId = 'ravnhavn:fishing/inner-fjord'
export const freshCod = 'northbound:fresh-cod'
const line = 'northbound:fishing-line'

export const fishingGround = { x: -7, z: -16, radius: 4.2 }

/** Live cod in the færing's well (src/economy/improvements.ts): they do not spoil until landed. */
export const wellId = 'ravnhavn:player/fish-well'
export function inWell(game: GameState) {
  const saved = game.deltas.get(wellId)
  return Number.isInteger(saved) && (saved as number) > 0 ? Math.min(saved as number, wellSize(game)) : 0
}
function setWell(game: GameState, count: number) {
  if (count > 0) game.deltas.set(wellId, count)
  else game.deltas.revert(wellId)
}
/** Moves cod from the well into the bag as far as it has room; returns how many. */
export function emptyWell(game: GameState) {
  const live = inWell(game)
  if (!live) return 0
  const moved = Math.min(live, game.bag.inventory.room({ item: freshCod, count: live }))
  if (!moved) return 0
  game.bag.inventory.addAll({ item: freshCod, count: moved })
  setWell(game, live - moved)
  return moved
}
const landed = (game: GameState, moved: number) => {
  if (!moved) return ''
  const left = inWell(game)
  return ` ${moved} cod from the well into your bag` + (left ? `; ${left} still swim in it.` : '.')
}
interface BoatPose {
  x: number
  z: number
  yaw: number
}
type Height = (x: number, z: number) => number

/** Conservative footprint for the 3.5 m hull, tested before each move. */
export function navigable(height: Height, { x, z, yaw }: BoatPose) {
  if (Math.hypot(x - mooring.x, z - mooring.z) > 44) return false
  const starboardX = Math.cos(yaw),
    starboardZ = -Math.sin(yaw)
  const foreX = Math.sin(yaw),
    foreZ = Math.cos(yaw)
  for (const along of [-1.48, 0, 1.48])
    for (const across of [-0.69, 0.69]) {
      const px = x + along * foreX + across * starboardX
      const pz = z + along * foreZ + across * starboardZ
      if (height(px, pz) > -0.42) return false
      if (Math.abs(px) < 1.43 && pz > -6.34 && pz < 4.3) return false
      if (hitsFulmar(px, pz)) return false
    }
  return true
}

type FishingStage = 'idle' | 'waiting' | 'bite' | 'landed'
export function fishingTrip(game: GameState, height: Height) {
  let at = { ...mooring },
    previous = at
  let aboard = false,
    speed = 0,
    stroke = 0,
    effort = 0
  let stage: FishingStage = 'idle',
    remaining = 0
  let castCount = 0
  const near = (point: { x: number; z: number }, distance: number) =>
    Math.hypot(at.x - point.x, at.z - point.z) < distance
  const inGround = () => near(fishingGround, fishingGround.radius)
  const canDock = () => near(mooring, 2.65) && Math.abs(speed) < 0.55
  const wait = () => {
    const next = game.deltas.get(nextCastId)
    return typeof next === 'number' ? Math.max(0, next - game.playSeconds) : 0
  }
  function stopFishing() {
    stage = 'idle'
    remaining = 0
  }
  function reset() {
    at = previous = { ...mooring }
    aboard = false
    speed = stroke = effort = 0
    stopFishing()
  }
  function step(dt: number, pull: number, steer: number) {
    previous = at
    if (!aboard) return
    if (stage !== 'idle' && (pull || steer)) stopFishing()
    if (stage === 'waiting' || stage === 'bite') {
      remaining -= dt
      if (remaining <= 0) {
        if (stage === 'waiting') {
          stage = 'bite'
          remaining = biteWindow(game) + hookBonus(game)
        } else stopFishing()
      }
    }
    effort +=
      (Math.max(Math.abs(pull), Math.abs(steer) * 0.64) - effort) *
      (1 - Math.exp(-dt * 5))
    stroke = (stroke + effort * dt * 5.1) % (2 * Math.PI)
    const power = 0.72 + 0.28 * Math.sin(stroke)
    speed += pull * (pull > 0 ? 3.3 : 2.5) * power * dt
    speed *= Math.exp(-dt * (pull ? 0.89 : 1.55))
    if (Math.abs(speed) < 0.015) speed = 0
    const bed = icyBed(game.clock.state.seconds, height, (b) => navigable(b, at))
    const yaw = at.yaw - steer * dt * (0.85 + 0.13 * Math.abs(speed))
    const turned = { ...at, yaw }
    const heading = navigable(bed, turned) ? turned : at
    const next = {
      x: at.x - Math.sin(heading.yaw) * speed * dt,
      z: at.z - Math.cos(heading.yaw) * speed * dt,
      yaw: heading.yaw,
    }
    if (navigable(bed, next)) at = next
    else {
      at = heading
      speed = 0
    }
  }
  const sky = () => weatherAt(game.clock.state.seconds)
  function interact() {
    if (!aboard) {
      if (sky().gale) return 'Ottar’s skiff stays tied up in a gale.' + landed(game, emptyWell(game))
      aboard = true
      return 'Skiff untied. W/S row forward or back. A/D steer.' + landed(game, emptyWell(game))
    }
    if (canDock()) {
      reset()
      return 'Skiff tied up.' + landed(game, emptyWell(game))
    }
    if (stage === 'waiting') {
      stopFishing()
      return 'Line reeled in.'
    }
    if (stage === 'bite' || stage === 'landed') {
      const live = inWell(game)
      const toWell = !game.bag.inventory.addAll({ item: freshCod, count: 1 })
      if (toWell && live >= wellSize(game)) {
        stage = 'landed'
        return wellSize(game)
          ? 'Your bag and the well are full. Make room to land the cod.'
          : 'Your bag is full. Make room to land the cod.'
      }
      if (toWell) setWell(game, live + 1)
      stopFishing()
      game.deltas.set(nextCastId, game.playSeconds + castRest(game) * restFactor(game))
      practice(game, 'fishing', 1)
      return toWell
        ? `Your bag is full: the cod goes into the well (${live + 1} of ${wellSize(game)}).`
        : 'Caught a fresh cod. Asmund buys it at the market.'
    }
    if (!inGround() || Math.abs(speed) >= 0.28) return
    if (sky().gale) return 'Too rough to fish. Row back to the pier.'
    if (!game.bag.inventory.count(line))
      return 'You need a fishing line. Ask Ottar on the pier.'
    if (wait() > 0) return
    speed = 0
    stage = 'waiting'
    remaining = (3.2 + (castCount++ % 3) * 0.7) * biteFactor(sky())
    return 'Line cast.'
  }
  function prompt() {
    if (!aboard) return sky().gale ? 'Skiff tied up · Gale' : 'F · Board Ottar’s skiff'
    if (canDock()) return 'F · Tie up and step ashore'
    if (stage === 'bite' || stage === 'landed') return 'F · Reel in the cod'
    if (stage === 'waiting') return 'Watch the float · F to reel in early'
    if (!inGround())
      return 'W/S · Row forward or back    A/D · Steer    M · Map'
    if (Math.abs(speed) >= 0.28) return 'Let the skiff slow to cast'
    if (sky().gale) return 'Too rough to fish · Row back to the pier'
    if (!game.bag.inventory.count(line)) return 'Fishing line required'
    if (wait() > 0) return 'Let the fishing ground rest'
    return 'F · Cast fishing line'
  }
  return {
    landing,
    get aboard() {
      return aboard
    },
    get stage() {
      return stage
    },
    get speed() {
      return speed
    },
    get effort() {
      return effort
    },
    get stroke() {
      return stroke
    },
    sample(alpha: number) {
      return {
        x: previous.x + (at.x - previous.x) * alpha,
        z: previous.z + (at.z - previous.z) * alpha,
        yaw: previous.yaw + (at.yaw - previous.yaw) * alpha,
      }
    },
    step,
    interact,
    prompt,
    reset,
    save() {
      if (aboard)
        game.deltas.set(skiffId, [
          at.x,
          at.z,
          Math.atan2(Math.sin(at.yaw), Math.cos(at.yaw)),
        ])
      else game.deltas.revert(skiffId)
    },
    restore(data: DeltaValue | undefined) {
      reset()
      if (!Array.isArray(data) || data.length !== 3) return
      const [x, z, yaw] = data
      if (
        typeof x !== 'number' ||
        typeof z !== 'number' ||
        typeof yaw !== 'number' ||
        ![x, z, yaw].every(Number.isFinite) ||
        !navigable(height, { x, z, yaw })
      )
        return
      at = previous = { x, z, yaw }
      aboard = true
    },
  }
}

const ottar = 'ravnhavn:npc/fisherman'
export function fishingReply(game: GameState, speaker: string, topic: string) {
  const inventory = game.bag.inventory
  if (speaker === ottar && topic === 'borrow-line') {
    if (inventory.count(line))
      return 'You have a line already. My skiff is tied to the west side of the pier. Take it to the cork buoy and let her settle before you cast.'
    return inventory.addAll({ item: line, count: 1 })
      ? 'Take this spare line. My skiff is on the west side of the pier. Look for the cork buoy.'
      : 'Make room for a line and come back.'
  }
  if (speaker === ottar && topic === 'weather') return ottarOnWeather(game.clock.state.seconds)
}
