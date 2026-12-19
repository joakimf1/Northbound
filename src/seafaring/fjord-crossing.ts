import type { GameState } from '../save/session.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { silver } from '../npc/market-job.ts'
import { weatherAt } from '../simulation/weather.ts'
import { quests, reeve } from '../npc/missing-boat.ts'
import { beside, ferryStops, type FerryPort, type Landing } from './crossing-layout.ts'

export const fare = 1
export const freightId = 'ravnhavn:quest/east-landing-freight'
export const passengerId = 'ravnhavn:ferry/passenger'
/** The current freight job: the day it was taken and the port it left from. */
export const freightJobId = 'ravnhavn:ferry/freight-job'
const captain = 'ravnhavn:npc/ferryman'
const stopTime = 12
const crossingTime = 14
const duration = 2 * (stopTime + crossingTime)
const departureBuffer = 1.5
type ShorePose = Landing & { grounded: boolean }

/**
 * One freight job a game day: on even days a sealed crate leaves Ravnhavn for
 * East Landing, on odd days Ironwood iron comes back the other way. Pay is the
 * same both ways (PROPOSED): two silver advance for the fare, six on delivery.
 */
export const freightOrigin = (day: number): FerryPort => (day % 2 === 0 ? 0 : 1)
const freightDay = (game: GameState) => Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)

function freightJob(game: GameState) {
  const saved = game.deltas.get(freightJobId)
  if (Array.isArray(saved) && typeof saved[0] === 'number' && (saved[1] === 0 || saved[1] === 1))
    return { day: saved[0], from: saved[1] as FerryPort }
}

export function crossingSchedule(seconds: number) {
  const t = ((seconds % duration) + duration) % duration
  if (t < stopTime) return { port: 0 as const, ratio: 0, waiting: stopTime - t }
  if (t < stopTime + crossingTime)
    return { port: undefined, ratio: (t - stopTime) / crossingTime, waiting: 0 }
  if (t < 2 * stopTime + crossingTime)
    return { port: 1 as const, ratio: 1, waiting: 2 * stopTime + crossingTime - t }
  return { port: undefined, ratio: (duration - t) / crossingTime, waiting: 0 }
}

/**
 * The ferry in a gale (src/simulation/weather.ts): a crossing under way when
 * the wind rises finishes its leg, then the ferry stays at that berth until
 * the gale has blown out. `clockRate` converts world-clock seconds to play
 * seconds, which drive the timetable.
 */
export function galeSchedule(playSeconds: number, clockSeconds: number, clockRate: number) {
  const now = crossingSchedule(playSeconds)
  if (!weatherAt(clockSeconds).gale) return now
  const watch = 3 * 3600
  let start = Math.floor(clockSeconds / watch) * watch
  while (weatherAt(start - 1).gale && clockSeconds - start < SECONDS_PER_DAY) start -= watch
  const began = playSeconds - (clockSeconds - start) / Math.max(clockRate, 1)
  const phase = ((began % duration) + duration) % duration
  const held = (port: FerryPort) => ({ port, ratio: port === 0 ? 0 : 1, waiting: Infinity })
  if (phase < stopTime) return held(0)
  if (phase < stopTime + crossingTime)
    return playSeconds < began + stopTime + crossingTime - phase ? now : held(1)
  if (phase < 2 * stopTime + crossingTime) return held(1)
  return playSeconds < began + duration - phase ? now : held(0)
}

export function ferryPose(t: number) {
  const a = ferryStops[0].boat
  const b = { x: 8, z: -8.12 }
  const c = { x: 12, z: -25.92 }
  const d = ferryStops[1].boat
  const s = 1 - t
  const coordinate = (p: number, q: number, r: number, v: number) =>
    s ** 3 * p + 3 * s * s * t * q + 3 * s * t * t * r + t ** 3 * v
  const tangent = (p: number, q: number, r: number, v: number) =>
    s * s * (q - p) + 2 * s * t * (r - q) + t * t * (v - r)
  return {
    x: coordinate(a.x, b.x, c.x, d.x),
    z: coordinate(a.z, b.z, c.z, d.z),
    yaw: Math.atan2(-tangent(a.x, b.x, c.x, d.x), -tangent(a.z, b.z, c.z, d.z)),
  }
}

/** `openTrade` opens the trade panel for the harbour at East Landing (K). */
export function fjordCrossing(game: GameState, openTrade?: () => boolean) {
  let from: FerryPort | undefined
  const schedule = () =>
    galeSchedule(game.playSeconds, game.clock.state.seconds, game.clock.rate)
  const gale = () => weatherAt(game.clock.state.seconds).gale
  const terminal = (at: ShorePose) => {
    if (beside(at, ferryStops[0].landing, 0.88)) return 0
    if (beside(at, ferryStops[1].landing, 0.9)) return 1
    return undefined
  }

  /** What K does at `port`: take on today's freight, deliver it, or neither. */
  function freightNext(port: FerryPort) {
    const state = game.standing.quest(freightId)
    const job = freightJob(game)
    if (state === 'active') {
      // Saves from before daily freight always carried it from Ravnhavn.
      const origin = job?.from ?? 0
      return port !== origin ? 'deliver' : undefined
    }
    const today = freightDay(game)
    if (port === freightOrigin(today) && job?.day !== today && !(state === 'done' && !job && today === 0))
      return 'accept'
  }

  return {
    get aboard() { return from !== undefined },
    get landing() { return ferryStops[schedule().port ?? from ?? 0].landing },
    canApproach(at: ShorePose) { return terminal(at) !== undefined },
    sample(_alpha: number) {
      const { ratio } = schedule()
      // Ease in and out at each berth before moving at cruising speed.
      const t = ratio * ratio * (3 - 2 * ratio)
      return ferryPose(t)
    },
    reset() { from = undefined },
    restore() {
      const saved = game.deltas.get(passengerId)
      from = saved === 0 || saved === 1 ? saved : undefined
    },
    save() {
      if (from === undefined) game.deltas.revert(passengerId)
      else game.deltas.set(passengerId, from)
    },
    interact(at: ShorePose) {
      const stop = schedule()
      if (from !== undefined) {
        if (stop.port === undefined || stop.waiting < departureBuffer) return
        // Leave at either port, including an early exit if plans change.
        from = undefined
        return 'You stepped ashore at ' + ferryStops[stop.port].name + '.'
      }
      const port = terminal(at)
      if (port !== undefined && gale())
        return 'No crossings in a gale. The ferryman waits for the wind to drop.'
      if (port === undefined || port !== stop.port || stop.waiting < departureBuffer) return
      if (!game.bag.inventory.take(silver, fare)) return 'The crossing costs one silver penny.'
      from = port
      return 'Fare paid. The ferry leaves for ' + ferryStops[port === 0 ? 1 : 0].name + '.'
    },
    prompt(at: ShorePose) {
      const stop = schedule()
      if (from !== undefined) {
        if (stop.port !== undefined && stop.waiting >= departureBuffer) return 'F · Step ashore'
        return 'Ferry · To ' + ferryStops[from === 0 ? 1 : 0].name
      }
      const port = terminal(at)
      const service = gale()
        ? 'Ferry · No crossings in the gale'
        : port === stop.port && stop.waiting >= departureBuffer
        ? 'F · Board ferry (1 silver)'
        : 'Wait for the ferry'
      if (port === undefined) return service
      const next = freightNext(port)
      if (next === 'deliver') return service + '   K · Deliver freight'
      // A story step at the harbour comes before the daily freight.
      const quest = port === 1 ? quests.placePrompt(game, reeve) : undefined
      if (quest) return service + '   ' + quest
      if (next === 'accept') return service + '   K · Accept freight job'
      if (port === 1 && openTrade) return service + '   K · Trade at the harbour'
      return service
    },
    work(at: ShorePose) {
      if (from !== undefined) return
      const port = terminal(at)
      if (port === undefined) return
      const next = freightNext(port)
      const story = port === 1 && next !== 'deliver' ? quests.placeWork(game, reeve) : undefined
      if (story) return story
      if (next === 'accept') {
        if (!game.bag.inventory.addAll({ item: silver, count: 2 }))
          return 'Make room for the fare advance.'
        game.deltas.set(freightJobId, [freightDay(game), port])
        game.standing.apply(captain, { kind: 'quest', id: freightId, state: 'active' })
        return port === 0
          ? 'Take the sealed freight to East Landing. Two silver for the ferry, or sail yourself.'
          : 'Take this crate of Ironwood iron to Ravnhavn’s pier. Two silver for the ferry, or sail yourself.' +
            (openTrade ? ' K again to trade at the harbour.' : '')
      }
      if (next === 'deliver') {
        if (!game.bag.inventory.addAll({ item: silver, count: 6 }))
          return 'Make room for your payment.'
        game.standing.apply(captain, { kind: 'quest', id: freightId, state: 'done' })
        return `Freight accepted at ${ferryStops[port].name}. Earned six silver pennies.`
      }
      if (port === 1 && openTrade?.()) return 'East Landing harbour: fish and grain wanted, salt and iron for sale.'
    },
  }
}
