import { silver } from '../npc/market-job.ts'
import type { GameState } from '../save/session.ts'
import { asmund } from '../world/market-day.ts'
import type { DeltaValue } from '../save/world-deltas.ts'
import { landing, mooring } from './berths.ts'
export { landing, mooring } from './berths.ts'

export const skiffId = 'ravnhavn:boat/ottar-skiff'
const nextCastId = 'ravnhavn:fishing/inner-fjord'
export const freshCod = 'northbound:fresh-cod'
const line = 'northbound:fishing-line'
const price = 3

export const fishingGround = { x: -7, z: -16, radius: 4.2 }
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
          remaining = 2.7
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
    const yaw = at.yaw - steer * dt * (0.85 + 0.13 * Math.abs(speed))
    const turned = { ...at, yaw }
    const heading = navigable(height, turned) ? turned : at
    const next = {
      x: at.x - Math.sin(heading.yaw) * speed * dt,
      z: at.z - Math.cos(heading.yaw) * speed * dt,
      yaw: heading.yaw,
    }
    if (navigable(height, next)) at = next
    else {
      at = heading
      speed = 0
    }
  }
  function interact() {
    if (!aboard) {
      aboard = true
      return 'Skiff untied. W/S row forward or back. A/D steer.'
    }
    if (canDock()) {
      reset()
      return 'Skiff tied up.'
    }
    if (stage === 'waiting') {
      stopFishing()
      return 'Line reeled in.'
    }
    if (stage === 'bite' || stage === 'landed') {
      if (!game.bag.inventory.addAll({ item: freshCod, count: 1 })) {
        stage = 'landed'
        return 'Your bag is full. Make room to land the cod.'
      }
      stopFishing()
      game.deltas.set(nextCastId, game.playSeconds + 9)
      return 'Caught a fresh cod. Asmund buys it at the market.'
    }
    if (!inGround() || Math.abs(speed) >= 0.28) return
    if (!game.bag.inventory.count(line))
      return 'You need a fishing line. Ask Ottar on the pier.'
    if (wait() > 0) return
    speed = 0
    stage = 'waiting'
    remaining = 3.2 + (castCount++ % 3) * 0.7
    return 'Line cast.'
  }
  function prompt() {
    if (!aboard) return 'F · Board Ottar’s skiff'
    if (canDock()) return 'F · Tie up and step ashore'
    if (stage === 'bite' || stage === 'landed') return 'F · Reel in the cod'
    if (stage === 'waiting') return 'Watch the float · F to reel in early'
    if (!inGround())
      return 'W/S · Row forward or back    A/D · Steer    M · Map'
    if (Math.abs(speed) >= 0.28) return 'Let the skiff slow to cast'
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
  if (speaker !== asmund || topic !== 'sell-cod') return
  const count = inventory.count(freshCod)
  if (!count) return 'Bring me fresh cod from the fjord and I’ll buy it.'
  const next = inventory.clone()
  if (
    !next.take(freshCod, count) ||
    !next.addAll({ item: silver, count: count * price })
  )
    return 'Make room in your bag for the silver.'
  inventory.adopt(next)
  return `I’ll take the fish. Here are ${count * price} silver pennies.`
}
export function fishingPrompt(game: GameState, speaker: string, topic: string) {
  if (speaker !== asmund || topic !== 'sell-cod') return
  const count = game.bag.inventory.count(freshCod)
  return count
    ? `Sell fresh cod ×${count} (${count * price} silver).`
    : 'Do you buy fresh cod?'
}
